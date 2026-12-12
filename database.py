from sqlalchemy import create_engine, Column, Integer, String, Float, Boolean, JSON
from sqlalchemy.orm import sessionmaker, declarative_base
from datetime import datetime, timezone
import os

# Load DATABASE_URL from environment variables (.env file via python-dotenv).
# Falls back to the default SQLite path if the variable is not set.
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass  # python-dotenv not installed — reads from actual environment variables

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./bobs_cookies.db")

# Neon.tech (and some other PostgreSQL hosts) provide a URL that starts with
# "postgres://" but SQLAlchemy requires "postgresql://". Fix it automatically.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

# creates the database engine
if "postgresql" in DATABASE_URL:
    # Neon closes idle connections after a period of inactivity, so
    # pool_pre_ping tests each connection before use and transparently
    # reconnects if Neon already dropped it.
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=300,
        pool_size=5,
        max_overflow=10,
    )
else:
    # SQLite needs check_same_thread=False for FastAPI's async threading model.
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

# creates a session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# base class for all our database models
Base = declarative_base()

# NOTE: SQLite will NOT auto-add new columns to existing tables.
# If you add columns to a model, delete bobs_cookies.db and restart the server
# to apply the new schema from scratch.

# ── User Table ─────────────────────────────────────────────────────────────────
class UserModel(Base):
    __tablename__ = "users"
    id            = Column(Integer, primary_key=True, index=True)
    username      = Column(String, unique=True, index=True)
    email         = Column(String, unique=True, index=True)
    password      = Column(String)
    phonenumber   = Column(String)
    points        = Column(Integer, default=0)
    isAdmin       = Column(Boolean, default=False)
    # Birthday stored as "MM-DD" for the birthday club
    birthday      = Column(String, nullable=True)
    # Unique referral code auto-generated at registration
    referral_code = Column(String, nullable=True, unique=True, index=True)
    # ISO-format UTC timestamp set on account creation
    created_at    = Column(String, nullable=True)

    # ── Brute-force lockout ────────────────────────────────────────────────────
    failed_login_attempts = Column(Integer, default=0)
    # ISO-format UTC datetime; None means not locked
    locked_until          = Column(String, nullable=True)

    # ── Terms acceptance ───────────────────────────────────────────────────────
    termsAccepted    = Column(Boolean, default=False)
    marketingOptIn   = Column(Boolean, default=False)
    # ISO timestamp of when terms were accepted
    termsAcceptedAt  = Column(String, nullable=True)

    # ── Session invalidation (Security Feature 4) ──────────────────────────────
    # password_changed_at: tracks when the password was last changed.
    # token_version: incremented every time the password changes.
    # Any JWT that carries an older version number is rejected immediately,
    # forcing the user to log in again. This invalidates stolen tokens after
    # a password reset without needing a token blocklist.
    password_changed_at = Column(String, nullable=True)
    token_version       = Column(Integer, default=0)


# ── Order Table ────────────────────────────────────────────────────────────────
class OrderModel(Base):
    __tablename__ = "orders"

    id           = Column(Integer, primary_key=True, index=True)
    name         = Column(String)
    username     = Column(String)
    email        = Column(String)
    quanity      = Column(String)       # total cookie count across all bundles
    instructions = Column(String)
    cookie       = Column(String)       # summary label, e.g. "Bundle Order"
    status       = Column(String, default="Pending")
    delivery     = Column(String, nullable=True, default="pickup")
    address      = Column(String, nullable=True)
    pickup_time  = Column(String, nullable=True)

    # ── Order number (sequential, format BC0001) ───────────────────────────────
    order_number = Column(String, nullable=True, unique=True, index=True)

    # ── Timestamps ────────────────────────────────────────────────────────────
    # created_at is used for the 1-hour cancellation window
    created_at   = Column(String, nullable=True,
                          default=lambda: datetime.now(timezone.utc).isoformat())

    # ── Cancellation ──────────────────────────────────────────────────────────
    cancelled             = Column(Boolean, default=False)
    cancelled_at          = Column(String, nullable=True)
    cancellation_reason   = Column(String, nullable=True)

    # ── Gift message ───────────────────────────────────────────────────────────
    is_gift          = Column(Boolean, default=False)
    gift_message     = Column(String, nullable=True)
    gift_recipient   = Column(String, nullable=True)

    # ── Stripe payment fields ──────────────────────────────────────────────────
    # stripe_session_id: the Checkout Session ID returned by stripe.checkout.Session.create()
    # stripe_payment_id: the PaymentIntent ID — only set once the webhook confirms payment
    # payment_status:    "unpaid" (created) → "pending" (awaiting webhook) → "paid" (confirmed)
    #
    # IMPORTANT: payment_status is set to "paid" ONLY inside the webhook handler.
    # The success URL can be faked by a customer, but webhooks come directly from
    # Stripe's servers and are verified with a signature — so the webhook is the
    # only trustworthy source of truth for payment confirmation.
    stripe_session_id = Column(String, nullable=True)
    stripe_payment_id = Column(String, nullable=True)
    payment_status    = Column(String, default="unpaid")

    # delivery_method / delivery_address mirror the existing delivery/address columns
    # but are used specifically in the Stripe checkout flow response
    delivery_method   = Column(String, nullable=True, default="pickup")
    delivery_address  = Column(String, nullable=True)

    # ── Reporting / notification bookkeeping ────────────────────────────────────
    # total_amount: order total in dollars, set from Stripe's amount_total once the
    # webhook confirms payment. Used by the daily/weekly/monthly revenue reports.
    total_amount           = Column(Float, nullable=True)
    # pending_alert_sent: set once the "order pending 48h" admin alert has fired
    # for this order, so the scheduled check doesn't re-notify every run.
    pending_alert_sent     = Column(Boolean, default=False)
    # reorder_reminder_sent: set once the "come back" reminder email has been sent
    # for this order (only relevant when it's the customer's most recent order).
    reorder_reminder_sent  = Column(Boolean, default=False)

    # ── Pickup lifecycle ─────────────────────────────────────────────────────────
    # Separate from `status` (bakery workflow: Pending/Baking/Ready/...) and
    # `payment_status` (Stripe-era: unpaid/pending/paid). pickup_status tracks
    # pickup logistics for EVERY order regardless of payment method:
    # "pending" -> "confirmed" (admin has set an official pickup datetime) ->
    # "picked_up" (customer collected their order — also when pay-at-pickup
    # payment is actually collected). points_awarded prevents double-crediting
    # rewards points if the picked_up transition fires more than once, or on
    # top of points already awarded via the Stripe webhook.
    pickup_status  = Column(String, default="pending")
    points_awarded = Column(Boolean, default=False)

    # payment_method: "online" (Stripe) or "pay_at_pickup" (Square, in person).
    # Customer-selected at checkout — see create_checkout_session in main.py.
    payment_method = Column(String, default="online")

    # ── Pickup date/time preference ─────────────────────────────────────────────
    # pickup_date/pickup_time_window are the CUSTOMER's preference, collected at
    # checkout — a preference, not a guarantee. official_pickup_datetime is the
    # real scheduled time the admin sets when moving pickup_status to
    # "confirmed", which triggers the pickup-confirmed email; pickup_reminder_sent
    # guards the ~24hr-before reminder job so it only fires once.
    pickup_date              = Column(String, nullable=True)   # "YYYY-MM-DD"
    pickup_time_window       = Column(String, nullable=True)   # "morning" | "afternoon" | "evening"
    official_pickup_datetime = Column(String, nullable=True)   # ISO datetime, admin-set
    pickup_reminder_sent     = Column(Boolean, default=False)

    # discount_applied/total_due are the reward-code discount and final total
    # computed at order-creation time (see create_checkout_session in main.py).
    # For Stripe-paid orders, total_amount (set from Stripe's real amount_total
    # once the webhook confirms payment) remains authoritative; total_due is
    # the pre-payment estimate. For pay-at-pickup orders there's no later
    # Stripe confirmation, so total_due is what's actually owed at pickup.
    discount_applied = Column(Float, default=0.0)
    total_due        = Column(Float, nullable=True)

    # Which PickupLocationModel row the customer selected at checkout — plain
    # int + index, no FK constraint, matching order_id on OrderItemModel below.
    # Nullable so orders placed before this feature existed remain valid.
    location_id = Column(Integer, nullable=True, index=True)


# ── Referral Table ─────────────────────────────────────────────────────────────
class ReferralModel(Base):
    __tablename__ = "referrals"
    id                = Column(Integer, primary_key=True, index=True)
    referrer_username = Column(String, index=True)
    referred_username = Column(String, unique=True, index=True)


# ── Cookie Flavor Table ────────────────────────────────────────────────────────
class CookieModel(Base):
    __tablename__ = "cookies"
    id               = Column(Integer, primary_key=True, index=True)
    name             = Column(String)
    description      = Column(String)
    price            = Column(Float)
    instock          = Column(Boolean, default=True)
    allergens        = Column(String)
    image            = Column(String)
    # Separate square-cropped version of the same photo, for the spots that
    # display it in a square box (admin list thumbnail, Bundles flavor
    # picker) instead of the 4:3 box `image` is cropped for (Menu card,
    # homepage showcase). Optional — falls back to `image` until re-uploaded.
    image_square     = Column(String, nullable=True)
    # Cookie of the Week — only one cookie should have is_featured=True at a time
    is_featured      = Column(Boolean, default=False)
    featured_tagline = Column(String, nullable=True)
    # When an admin added this flavor (ISO UTC). Drives the homepage "New
    # flavor" banner. NULL for cookies that existed before this column did,
    # so they're never announced as new.
    created_at       = Column(String, nullable=True)


# ── Fan Favorites (Home page carousel) ────────────────────────────────────────
# Admin-editable marketing copy for the rotating "Fan Favorites" section on the
# homepage. Independent from CookieModel — these are curated highlights, not
# necessarily tied 1:1 to an actual menu flavor.
class FanFavoriteModel(Base):
    __tablename__ = "fan_favorites"
    id          = Column(Integer, primary_key=True, index=True)
    name        = Column(String)
    description = Column(String)
    image       = Column(String, nullable=True)
    # Square-cropped companion to `image` — see CookieModel.image_square.
    image_square = Column(String, nullable=True)
    # Controls carousel order, ascending. Ties broken by id.
    sort_order  = Column(Integer, default=0)
    created_at  = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


# ── TikTok Feed (Home page, below Fan Favorites) ────────────────────────────────
# Videos are self-hosted (uploaded by the admin to Cloudinary, same pattern as
# cookie photos) rather than TikTok's own oEmbed widget — TikTok's embed can't
# be autoplayed/looped or restyled to match the site (no JS API, no postMessage
# events for play/pause/ended; confirmed by testing the embed directly), so a
# native <video loop autoplay> of the admin's own clip is what actually delivers
# looping playback and site-matching styling.
#
# An entry is either a video (video_url set) or a TikTok "Photo Mode" slideshow
# (photo_urls set, a list of Cloudinary image URLs) — never both in practice,
# though video takes display priority if it somehow is. Exactly one is required.
class TikTokVideoModel(Base):
    __tablename__ = "tiktok_videos"
    id          = Column(Integer, primary_key=True, index=True)
    video_url   = Column(String, nullable=True)   # Cloudinary-hosted clip — what actually plays
    photo_urls  = Column(JSON, nullable=True)     # ordered list of image URLs, for a photo-mode slideshow
    tiktok_url  = Column(String, nullable=True)   # optional "View on TikTok" link
    caption     = Column(String, nullable=True)
    # Controls feed order, ascending. Ties broken by id.
    sort_order  = Column(Integer, default=0)
    created_at  = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


# ── Bundle System ──────────────────────────────────────────────────────────────
class BundleModel(Base):
    __tablename__ = "bundles"
    id          = Column(Integer, primary_key=True, index=True)
    name        = Column(String)
    quantity    = Column(Integer)
    price       = Column(Float)
    savings     = Column(Float, default=0.0)
    description = Column(String)
    isActive    = Column(Boolean, default=True)
    isSpecial   = Column(Boolean, default=False)
    category    = Column(String)   # "everyday" | "sampler" | "party" | "custom"
    badge       = Column(String, nullable=True)
    # Controls display order within its category on the Bundles page, ascending.
    # Ties broken by id — same convention as FanFavoriteModel.sort_order.
    sort_order  = Column(Integer, default=0)


# ── Promo Codes (admin-manageable, e.g. FIRSTBITE) ──────────────────────────────
# Replaces what used to be hardcoded FIRSTBITE_* constants in main.py. A promo
# code grants a free cookie when the cart contains a qualifying purchase — one
# code can have several qualifying "tiers" (e.g. FIRSTBITE covers both the
# 4 Pack and the 2 Pack), each independently defined by a cookie count + price
# rather than a specific bundle id, so it keeps matching even if a bundle gets
# renamed. See _promo_code_check_eligibility in main.py for how these are used.
class PromoCodeModel(Base):
    __tablename__ = "promo_codes"
    id          = Column(Integer, primary_key=True, index=True)
    code        = Column(String, unique=True, index=True)   # stored uppercase
    description = Column(String, nullable=True)             # admin-facing note only
    active      = Column(Boolean, default=True)
    # When True, only customers with no prior Completed/paid order may use
    # this code (checked against their account, not the order's typed-in
    # email — see main.py). Admin-configurable in case a future code isn't
    # meant to be first-time-only.
    first_time_customers_only = Column(Boolean, default=True)
    start_date  = Column(String)   # "YYYY-MM-DD", inclusive, checked in Central Time
    end_date    = Column(String)   # "YYYY-MM-DD", inclusive, checked in Central Time
    created_at  = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


# ── Customer Comments ("Leave a Little Love") ────────────────────────────────
# Public homepage comment feature — pending admin approval before going live.
# No account required to submit (matches the request: don't require auth
# unless the architecture makes it necessary, and it doesn't here), so there's
# no user_id foreign key — just the name/comment the customer typed in.
class CommentModel(Base):
    __tablename__ = "comments"
    id          = Column(Integer, primary_key=True, index=True)
    name        = Column(String)
    comment     = Column(String)
    rating      = Column(Integer, nullable=True)   # optional 1-5, may be omitted
    status      = Column(String, default="pending")  # pending | approved | rejected
    created_at  = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


class PromoCodeTierModel(Base):
    """One qualifying purchase shape for a promo code — e.g. "4 cookies at
    $14.00 -> 1 free" or "2 cookies at $7.00 -> 1 free". A code with several
    tiers works across multiple bundles at once."""
    __tablename__ = "promo_code_tiers"
    id                      = Column(Integer, primary_key=True, index=True)
    promo_code_id           = Column(Integer, index=True)
    qualifying_cookie_count = Column(Integer)
    qualifying_price        = Column(Float)
    free_cookie_count       = Column(Integer, default=1)


class OrderItemModel(Base):
    __tablename__ = "order_items"
    id          = Column(Integer, primary_key=True, index=True)
    order_id    = Column(Integer, index=True)
    cookie_name = Column(String)   # flavor(s) selected
    bundle_name = Column(String)
    quantity    = Column(Integer, default=1)
    price       = Column(Float)
    subtotal    = Column(Float)


class SamplerFlavorModel(Base):
    __tablename__ = "sampler_flavors"
    id          = Column(Integer, primary_key=True, index=True)
    bundle_id   = Column(Integer, index=True)
    cookie_name = Column(String)
    quantity    = Column(Integer, default=1)


# ── Reward Redemptions ────────────────────────────────────────────────────────
# Created when a customer spends points on a reward tier (see REWARD_TIERS in
# main.py). `code` is what they enter at checkout to apply the discount.
# `used` only flips to True once the Stripe webhook confirms the order that
# applied it was actually paid — mirrors how points themselves are only
# awarded in the webhook, never at checkout-session creation.
class RewardRedemptionModel(Base):
    __tablename__ = "reward_redemptions"
    id           = Column(Integer, primary_key=True, index=True)
    username     = Column(String, index=True)
    code         = Column(String, unique=True, index=True)
    tier_points  = Column(Integer)    # points spent — identifies which tier was claimed
    reward_type  = Column(String)     # "free_cookie" | "percent_off_capped" | "free_bundle"
    reward_label = Column(String)     # human-readable, e.g. "Free 4-Pack"
    created_at   = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())
    expires_at   = Column(String)     # set at claim time (see REDEMPTION_EXPIRY_DAYS in main.py)
    used         = Column(Boolean, default=False)
    used_at      = Column(String, nullable=True)
    order_id     = Column(Integer, nullable=True)
    expiry_reminder_sent = Column(Boolean, default=False)  # see job_reward_expiry_reminder in main.py


# ── Two-Factor Authentication Codes ───────────────────────────────────────────
# Admin-only. One row per verification attempt.
# Code is a 6-digit string. Expires after 10 minutes. Can only be used once.

class TwoFactorCodeModel(Base):
    __tablename__ = "two_factor_codes"
    id              = Column(Integer, primary_key=True, index=True)
    username        = Column(String, index=True)
    code            = Column(String)           # 6-digit string e.g. "483921"
    expires_at      = Column(String)           # ISO-format UTC datetime string
    used            = Column(Boolean, default=False)
    # Wrong-code guesses against THIS specific code. Locked (used=True, so it
    # can never be guessed again) once this reaches MAX_2FA_ATTEMPTS in
    # main.py's verify_2fa — the admin has to log in again for a fresh code.
    failed_attempts = Column(Integer, default=0)


# ── Password Reset Tokens ──────────────────────────────────────────────────────
class PasswordResetModel(Base):
    __tablename__ = "password_resets"
    id          = Column(Integer, primary_key=True, index=True)
    email       = Column(String, index=True)
    reset_token = Column(String, unique=True, index=True)
    expires_at  = Column(String)
    used        = Column(Boolean, default=False)


# ── Daily Cookie Limit ─────────────────────────────────────────────────────────
# One row per calendar day. Tracks how many cookies have been ordered and
# whether orders are open. Resets automatically each day by creating a new row.

class DailyLimitModel(Base):
    __tablename__ = "daily_limits"
    id              = Column(Integer, primary_key=True, index=True)
    date            = Column(String, unique=True, index=True)  # "YYYY-MM-DD"
    total_limit     = Column(Integer, default=100)
    cookies_ordered = Column(Integer, default=0)
    is_open         = Column(Boolean, default=True)


# ── Pickup Settings ──────────────────────────────────────────────────────────
# Single-row admin-editable settings, same "singleton row" idea as
# DailyLimitModel but keyed by a fixed id (1) instead of by date, since this
# holds the ONE currently-active pickup date/slot list, not a per-day record.
# Replaces the old customer-chosen pickup_date + morning/afternoon/evening
# enum: the admin now sets a single upcoming pickup date and a list of
# concrete time slots; customers just pick a slot from that list.
class PickupSettingsModel(Base):
    __tablename__ = "pickup_settings"
    id                    = Column(Integer, primary_key=True, index=True)
    next_pickup_date      = Column(String, nullable=True)          # "YYYY-MM-DD"
    available_time_slots  = Column(JSON, nullable=True, default=list)  # ["1:00-2:00 PM", ...]
    updated_at            = Column(String, nullable=True)


# ── Pickup / Delivery Locations ─────────────────────────────────────────────────
# Admin-managed spots customers can select at checkout — a bakery-run pickup
# spot, a campus dropoff, or "deliver to one place" (just add that place as a
# location like any other, no separate delivery-specific model needed).
# is_active=False hides a location from the public /locations list and the
# order form without deleting it, so past orders that reference it keep
# working. Time slots stay tied to the single global PickupSettingsModel
# above — every active location shares the same next_pickup_date/slots.
class PickupLocationModel(Base):
    __tablename__ = "pickup_locations"
    id         = Column(Integer, primary_key=True, index=True)
    name       = Column(String)
    address    = Column(String)
    notes      = Column(String, nullable=True)   # e.g. "campus gate", "leave with front desk"
    is_active  = Column(Boolean, default=True)
    created_at = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())
    # Per-location override of PickupSettingsModel.available_time_slots — an
    # admin who can't be everywhere at once can give each location its own
    # hours. NULL/empty means "use the shared default slots for all
    # locations" (PickupSettingsModel.available_time_slots); same
    # {start,end,label} shape either way.
    time_slots = Column(JSON, nullable=True)


# ── Per-Location Pickup Dates ────────────────────────────────────────────────
# A location with zero active rows here falls back entirely to the shared
# global PickupSettingsModel.next_pickup_date — same "off = default" pattern
# as PickupLocationModel.time_slots above, so locations that don't need this
# keep working exactly as before. Each date can further override the
# location's own time_slots (which itself falls back to the shared default),
# giving a 3-tier fallback: date-specific slots > location default slots >
# global default slots.
class LocationPickupDateModel(Base):
    __tablename__ = "location_pickup_dates"
    id          = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, index=True)   # plain int, no FK constraint — matches location_id on OrderModel
    pickup_date = Column(String)                # "YYYY-MM-DD"
    is_active   = Column(Boolean, default=True)
    time_slots  = Column(JSON, nullable=True)   # None = fall back to the location's own time_slots
    created_at  = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


# ── Notifications ──────────────────────────────────────────────────────────────
# Created automatically when an admin updates an order's status.

class NotificationModel(Base):
    __tablename__ = "notifications"
    id         = Column(Integer, primary_key=True, index=True)
    username   = Column(String, index=True)
    message    = Column(String)
    read       = Column(Boolean, default=False)
    created_at = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


# ── Admin Notifications ──────────────────────────────────────────────────────
# Separate from NotificationModel above (which is per-customer). This is the
# shared admin inbox: new orders, fraud/pending alerts, and the automated
# bake list / daily / weekly / monthly reports all post here.
class AdminNotificationModel(Base):
    __tablename__ = "admin_notifications"
    id         = Column(Integer, primary_key=True, index=True)
    # type: one of "new_order", "daily_recap", "weekly_report", "monthly_report",
    # "bake_list", "alert", "reorder"
    type       = Column(String, index=True)
    message    = Column(String)
    is_read    = Column(Boolean, default=False)
    created_at = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


# ── Catering Inquiries ─────────────────────────────────────────────────────────
class CateringInquiryModel(Base):
    __tablename__ = "catering_inquiries"
    id               = Column(Integer, primary_key=True, index=True)
    name             = Column(String)
    email            = Column(String)
    phone            = Column(String)
    event_type       = Column(String)
    event_date       = Column(String)
    guests           = Column(Integer)
    cookies_needed   = Column(Integer)
    flavors          = Column(String)        # comma-separated flavor names
    special_requests = Column(String, nullable=True)
    source           = Column(String, nullable=True)
    created_at       = Column(String, nullable=True)
    status           = Column(String, default="New")  # New | Contacted | Booked


# ── Push Notification Subscriptions ───────────────────────────────────────────
# One row per device per user. A user can have multiple devices.
class PushSubscriptionModel(Base):
    __tablename__ = "push_subscriptions"
    id       = Column(Integer, primary_key=True, index=True)
    username = Column(String, index=True)
    endpoint = Column(String, unique=True, index=True)
    p256dh   = Column(String)
    auth     = Column(String)


# ── Audit Log (Security Feature 5) ────────────────────────────────────────────
# Immutable record of every significant admin action.
# Rows are NEVER deleted — even admins cannot remove them.
# This provides an accountability trail for security audits and investigations.

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id             = Column(Integer, primary_key=True, index=True)
    admin_username = Column(String, index=True)
    action         = Column(String, index=True)   # e.g. "password_reset", "cookie_deleted"
    target         = Column(String)               # what was affected (username, order number, etc.)
    old_value      = Column(String, nullable=True)
    new_value      = Column(String, nullable=True)
    ip_address     = Column(String, nullable=True)
    timestamp      = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


# ── Create all tables ──────────────────────────────────────────────────────────
Base.metadata.create_all(bind=engine)


# ── SQLite auto-migration for newly-added columns ─────────────────────────────
# create_all() only creates missing TABLES, never adds columns to existing ones.
# For local SQLite dev databases we patch that gap here so existing data (users,
# past orders) survives when new columns are introduced. Production Postgres
# still needs a manual migration, same as every other column added to this file.
def _migrate_sqlite_columns():
    if "sqlite" not in DATABASE_URL:
        return
    with engine.connect() as conn:
        existing = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(orders)")}
        new_columns = {
            "total_amount":          "ALTER TABLE orders ADD COLUMN total_amount FLOAT",
            "pending_alert_sent":    "ALTER TABLE orders ADD COLUMN pending_alert_sent BOOLEAN DEFAULT 0",
            "reorder_reminder_sent": "ALTER TABLE orders ADD COLUMN reorder_reminder_sent BOOLEAN DEFAULT 0",
            "pickup_status":         "ALTER TABLE orders ADD COLUMN pickup_status VARCHAR DEFAULT 'pending'",
            "points_awarded":        "ALTER TABLE orders ADD COLUMN points_awarded BOOLEAN DEFAULT 0",
            "discount_applied":      "ALTER TABLE orders ADD COLUMN discount_applied FLOAT DEFAULT 0.0",
            "total_due":             "ALTER TABLE orders ADD COLUMN total_due FLOAT",
            "payment_method":            "ALTER TABLE orders ADD COLUMN payment_method VARCHAR DEFAULT 'online'",
            "pickup_date":               "ALTER TABLE orders ADD COLUMN pickup_date VARCHAR",
            "pickup_time_window":        "ALTER TABLE orders ADD COLUMN pickup_time_window VARCHAR",
            "official_pickup_datetime":  "ALTER TABLE orders ADD COLUMN official_pickup_datetime VARCHAR",
            "pickup_reminder_sent":      "ALTER TABLE orders ADD COLUMN pickup_reminder_sent BOOLEAN DEFAULT 0",
            "location_id":               "ALTER TABLE orders ADD COLUMN location_id INTEGER",
        }
        # pickup_locations is new enough it may already exist without
        # time_slots, depending on when the table was first created —
        # migrate it the same way the orders columns above are.
        existing_locations = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(pickup_locations)")}
        if "time_slots" not in existing_locations:
            conn.exec_driver_sql("ALTER TABLE pickup_locations ADD COLUMN time_slots TEXT")
        for column, ddl in new_columns.items():
            if column not in existing:
                conn.exec_driver_sql(ddl)

        existing_redemptions = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(reward_redemptions)")}
        if "expires_at" not in existing_redemptions:
            conn.exec_driver_sql("ALTER TABLE reward_redemptions ADD COLUMN expires_at VARCHAR")
        if "expiry_reminder_sent" not in existing_redemptions:
            conn.exec_driver_sql("ALTER TABLE reward_redemptions ADD COLUMN expiry_reminder_sent BOOLEAN DEFAULT 0")

        # tiktok_videos has been reshaped twice: from an earlier oEmbed-URL
        # design (url NOT NULL, embed_html, thumbnail_url, author_name,
        # title, cached_at) to self-hosted clips (video_url NOT NULL), then
        # to make video_url nullable (photo_urls added as an alternative, for
        # a TikTok "Photo Mode" slideshow — an entry has one or the other).
        # SQLite can't drop a NOT NULL constraint via ALTER TABLE, and no
        # video ever successfully saved under either earlier design (the
        # feature was rebuilt each time before that shipped), so a database
        # still on either old design is dropped and recreated fresh rather
        # than patched column-by-column.
        tiktok_info   = list(conn.exec_driver_sql("PRAGMA table_info(tiktok_videos)"))
        existing_tiktok = {row[1] for row in tiktok_info}
        video_url_notnull = next((row[3] for row in tiktok_info if row[1] == "video_url"), None)
        if ("url" in existing_tiktok and "video_url" not in existing_tiktok) or video_url_notnull:
            conn.exec_driver_sql("DROP TABLE tiktok_videos")
            existing_tiktok = set()
        # photo_urls (Photo Mode slideshow support) added after video_url —
        # a database that already has video_url but predates this needs it too.
        if existing_tiktok and "photo_urls" not in existing_tiktok:
            conn.exec_driver_sql("ALTER TABLE tiktok_videos ADD COLUMN photo_urls TEXT")

        existing_bundles = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(bundles)")}
        if "sort_order" not in existing_bundles:
            conn.exec_driver_sql("ALTER TABLE bundles ADD COLUMN sort_order INTEGER DEFAULT 0")

        existing_cookies = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(cookies)")}
        if "image_square" not in existing_cookies:
            conn.exec_driver_sql("ALTER TABLE cookies ADD COLUMN image_square VARCHAR")
        if "created_at" not in existing_cookies:
            conn.exec_driver_sql("ALTER TABLE cookies ADD COLUMN created_at VARCHAR")
        existing_favorites = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(fan_favorites)")}
        if "image_square" not in existing_favorites:
            conn.exec_driver_sql("ALTER TABLE fan_favorites ADD COLUMN image_square VARCHAR")

        existing_2fa = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(two_factor_codes)")}
        if "failed_attempts" not in existing_2fa:
            conn.exec_driver_sql("ALTER TABLE two_factor_codes ADD COLUMN failed_attempts INTEGER DEFAULT 0")

        conn.commit()


_migrate_sqlite_columns()
Base.metadata.create_all(bind=engine)   # recreate tiktok_videos if just dropped above


# ── Postgres auto-migration for newly-added columns ────────────────────────────
# Same gap as _migrate_sqlite_columns() above, but for production (Neon/Postgres).
# create_all() never added these columns to an orders/reward_redemptions table
# that already existed pre-pay-at-pickup, so every one of them was silently
# missing in production — any query touching a full order row (admin orders
# list, stats, checkout, /orders/me) fails with an UndefinedColumn error.
# ADD COLUMN IF NOT EXISTS is idempotent and additive-only (no data loss), so
# this is safe to run unconditionally on every startup.
def _migrate_postgres_columns():
    if "postgresql" not in DATABASE_URL:
        return
    with engine.connect() as conn:
        for ddl in [
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS total_amount FLOAT",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS pending_alert_sent BOOLEAN DEFAULT FALSE",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS reorder_reminder_sent BOOLEAN DEFAULT FALSE",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS pickup_status VARCHAR DEFAULT 'pending'",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS points_awarded BOOLEAN DEFAULT FALSE",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_applied FLOAT DEFAULT 0.0",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS total_due FLOAT",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR DEFAULT 'online'",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS pickup_date VARCHAR",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS pickup_time_window VARCHAR",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS official_pickup_datetime VARCHAR",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS pickup_reminder_sent BOOLEAN DEFAULT FALSE",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS location_id INTEGER",
            "ALTER TABLE pickup_locations ADD COLUMN IF NOT EXISTS time_slots JSON",
            "ALTER TABLE reward_redemptions ADD COLUMN IF NOT EXISTS expires_at VARCHAR",
            "ALTER TABLE reward_redemptions ADD COLUMN IF NOT EXISTS expiry_reminder_sent BOOLEAN DEFAULT FALSE",
            # tiktok_videos was reshaped from an earlier oEmbed-URL design
            # (url, embed_html, thumbnail_url, author_name, title, cached_at)
            # to self-hosted clips (video_url, tiktok_url, caption).
            "ALTER TABLE tiktok_videos ADD COLUMN IF NOT EXISTS video_url VARCHAR",
            "ALTER TABLE tiktok_videos ADD COLUMN IF NOT EXISTS tiktok_url VARCHAR",
            "ALTER TABLE tiktok_videos ADD COLUMN IF NOT EXISTS caption VARCHAR",
            # photo_urls (Photo Mode slideshow support) added after video_url.
            "ALTER TABLE tiktok_videos ADD COLUMN IF NOT EXISTS photo_urls JSON",
            # Lets an admin reorder bundles within their category on the Bundles page.
            "ALTER TABLE bundles ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0",
            # Square-cropped companion photo for square display spots (admin
            # list thumbnail, Bundles flavor picker) — see CookieModel.image_square.
            "ALTER TABLE cookies ADD COLUMN IF NOT EXISTS image_square VARCHAR",
            # Homepage "New flavor" banner — see CookieModel.created_at.
            "ALTER TABLE cookies ADD COLUMN IF NOT EXISTS created_at VARCHAR",
            "ALTER TABLE fan_favorites ADD COLUMN IF NOT EXISTS image_square VARCHAR",
            # Wrong-code guess counter for admin 2FA — see TwoFactorCodeModel.
            "ALTER TABLE two_factor_codes ADD COLUMN IF NOT EXISTS failed_attempts INTEGER DEFAULT 0",
        ]:
            conn.exec_driver_sql(ddl)

        # Both the old design's "url" column and video_url itself started out
        # NOT NULL; inserts now may set neither (a photo-mode entry) or just
        # one, so a table still carrying either constraint rejects valid
        # inserts. Unlike SQLite, Postgres can drop a NOT NULL constraint
        # directly — no need to touch the table's actual data.
        existing_tiktok = {row[0] for row in conn.exec_driver_sql(
            "SELECT column_name FROM information_schema.columns WHERE table_name = 'tiktok_videos'"
        )}
        if "url" in existing_tiktok:
            conn.exec_driver_sql("ALTER TABLE tiktok_videos ALTER COLUMN url DROP NOT NULL")
        if "video_url" in existing_tiktok:
            conn.exec_driver_sql("ALTER TABLE tiktok_videos ALTER COLUMN video_url DROP NOT NULL")

        conn.commit()


_migrate_postgres_columns()


# ── Seed the FIRSTBITE promo code ───────────────────────────────────────────────
# FIRSTBITE used to be hardcoded in main.py (4 Pack only, Sept 1-30 2026,
# first-time customers only). Now that promo codes are admin-manageable rows,
# this preserves that exact existing behavior — and adds the 2 Pack tier — as
# a one-time seed, so upgrading to the new system doesn't silently turn the
# live promo off until an admin manually recreates it. Only runs if no
# "FIRSTBITE" row exists yet; an admin who edits or deletes it afterward
# controls it from the admin panel from then on, this never re-creates it.
def _seed_firstbite_promo():
    session = SessionLocal()
    try:
        existing = session.query(PromoCodeModel).filter(PromoCodeModel.code == "FIRSTBITE").first()
        if existing:
            return
        promo = PromoCodeModel(
            code="FIRSTBITE",
            description="First-time customers get a free cookie on a 4 Pack or 2 Pack.",
            active=True, first_time_customers_only=True,
            start_date="2026-09-01", end_date="2026-09-30",
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        session.add(promo)
        session.commit()
        session.refresh(promo)
        session.add_all([
            PromoCodeTierModel(promo_code_id=promo.id, qualifying_cookie_count=4,
                                qualifying_price=14.00, free_cookie_count=1),
            PromoCodeTierModel(promo_code_id=promo.id, qualifying_cookie_count=2,
                                qualifying_price=7.00, free_cookie_count=1),
        ])
        session.commit()
    finally:
        session.close()


_seed_firstbite_promo()


# ── Order number generator ─────────────────────────────────────────────────────
def generate_order_number(db):
    """Returns the next sequential order number in BC#### format (e.g. BC0001)."""
    last = db.query(OrderModel).filter(
        OrderModel.order_number.isnot(None)
    ).order_by(OrderModel.id.desc()).first()

    if not last or not last.order_number:
        return "BC0001"
    try:
        last_num = int(last.order_number[2:])
        return f"BC{str(last_num + 1).zfill(4)}"
    except (ValueError, IndexError):
        return "BC0001"


# ── Pickup settings helper ───────────────────────────────────────────────────
def get_pickup_settings(db):
    """Gets or creates the single PickupSettingsModel row (id=1)."""
    record = db.query(PickupSettingsModel).filter(PickupSettingsModel.id == 1).first()
    if not record:
        record = PickupSettingsModel(id=1, next_pickup_date=None, available_time_slots=[])
        db.add(record)
        db.commit()
        db.refresh(record)

    # Drop any slot not in the current {start,end,label} shape — e.g. plain
    # strings left over from before the structured-slot rework. A malformed
    # slot must never reach the API or crash checkout's `s["start"]` lookup.
    slots = record.available_time_slots or []
    valid_slots = [s for s in slots if isinstance(s, dict) and "start" in s and "end" in s and "label" in s]
    if valid_slots != slots:
        record.available_time_slots = valid_slots
        db.commit()
        db.refresh(record)

    return record


# ── Daily limit helper ─────────────────────────────────────────────────────────
def get_today_limit(db):
    """Gets or creates today's DailyLimitModel row."""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    record = db.query(DailyLimitModel).filter(DailyLimitModel.date == today).first()
    if not record:
        record = DailyLimitModel(
            date=today, total_limit=100, cookies_ordered=0, is_open=True
        )
        db.add(record)
        db.commit()
        db.refresh(record)
    return record


# ── Bundle Seeding ─────────────────────────────────────────────────────────────
def seed_bundles():
    db = SessionLocal()
    try:
        if db.query(BundleModel).count() > 0:
            return

        bundles = [
            # ── Regular Packs (customer picks flavors) ───────────────────────
            BundleModel(name="4 Pack", quantity=4, price=14.00, savings=0.0,
                description="4 cookies, your choice of flavors. Mix and match or pick one.",
                isActive=True, isSpecial=False, category="everyday", badge=None),
            BundleModel(name="8 Pack", quantity=8, price=28.00, savings=0.0,
                description="8 cookies, your choice of flavors. Great for sharing.",
                isActive=True, isSpecial=False, category="everyday", badge=None),
            BundleModel(name="12 Pack", quantity=12, price=42.00, savings=0.0,
                description="12 cookies, your choice of flavors. Stock up on your favorites.",
                isActive=True, isSpecial=False, category="everyday", badge=None),
            # ── Samplers (Bob picks the mix) ────────────────────────────────
            BundleModel(name="Mini Sampler", quantity=6, price=21.00, savings=0.0,
                description="Bob's top 6 picks. A little taste of everything we love.",
                isActive=True, isSpecial=False, category="sampler", badge=None),
            BundleModel(name="Classic Sampler", quantity=12, price=38.00, savings=0.0,
                description="One of every flavor in the shop. The full Bob's Cookies experience.",
                isActive=True, isSpecial=False, category="sampler", badge="Staff Pick"),
            BundleModel(name="Deluxe Sampler", quantity=24, price=72.00, savings=0.0,
                description="Two of every flavor. For serious cookie enthusiasts.",
                isActive=True, isSpecial=False, category="sampler", badge=None),
            # ── Party Packs (customer picks flavors, bulk discount) ──────────
            BundleModel(name="3 Dozen", quantity=36, price=115.00, savings=0.0,
                description="36 cookies, your choice of flavors. $3.19/cookie.",
                isActive=True, isSpecial=False, category="party", badge=None),
            BundleModel(name="4 Dozen", quantity=48, price=148.00, savings=0.0,
                description="48 cookies, your choice of flavors. $3.08/cookie.",
                isActive=True, isSpecial=False, category="party", badge=None),
            BundleModel(name="5 Dozen", quantity=60, price=180.00, savings=0.0,
                description="60 cookies, your choice of flavors. $3.00/cookie.",
                isActive=True, isSpecial=False, category="party", badge=None),
            BundleModel(name="6 Dozen", quantity=72, price=210.00, savings=0.0,
                description="72 cookies, your choice of flavors. $2.92/cookie.",
                isActive=True, isSpecial=False, category="party", badge=None),
        ]
        for b in bundles:
            db.add(b)
        db.commit()
        print("Bundles seeded successfully.")
    finally:
        db.close()


def seed_fan_favorites():
    db = SessionLocal()
    try:
        if db.query(FanFavoriteModel).count() > 0:
            return

        favorites = [
            FanFavoriteModel(name="Brown Butter Toffee", sort_order=0,
                description="Rich brown butter dough packed with caramel toffee bits and finished with a pinch of sea salt.",
                image="https://placehold.co/600x360"),
            FanFavoriteModel(name="Biscoff Dream", sort_order=1,
                description="Creamy Biscoff spread swirled through every bite with a crispy spiced cookie crumble on top.",
                image="https://placehold.co/600x360"),
            FanFavoriteModel(name="Classic Chocolate Chip", sort_order=2,
                description="The one that started it all. Gooey semi-sweet chocolate chips in a buttery golden dough.",
                image="https://placehold.co/600x360"),
            FanFavoriteModel(name="Strawberry Shortcake", sort_order=3,
                description="Soft vanilla cookie base loaded with freeze dried strawberries and a white chocolate drizzle.",
                image="https://placehold.co/600x360"),
        ]
        for f in favorites:
            db.add(f)
        db.commit()
        print("Fan favorites seeded successfully.")
    finally:
        db.close()


seed_bundles()
seed_fan_favorites()
