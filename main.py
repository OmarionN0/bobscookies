from fastapi import FastAPI, Depends, Request, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

# ── Stripe ─────────────────────────────────────────────────────────────────────
# Install with: pip install stripe
# NEVER hardcode keys — they are loaded from the .env file at startup.
# Use TEST keys (sk_test_...) during development.
# Only switch to live keys (sk_live_...) when going to production.
import stripe
import cloudinary
import cloudinary.uploader
from pydantic import BaseModel
import bcrypt
from jose import jwt
from datetime import datetime, timedelta, timezone, time as dtime, date
from typing import Optional, List
import random
import secrets
import os
import html

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from database import (
    AuditLog,
    CookieModel, ReferralModel, FanFavoriteModel,
    BundleModel, OrderItemModel, SamplerFlavorModel,
    SessionLocal, UserModel, OrderModel,
    PasswordResetModel, DailyLimitModel, NotificationModel,
    TwoFactorCodeModel, CateringInquiryModel, PushSubscriptionModel,
    AdminNotificationModel, RewardRedemptionModel,
    PickupSettingsModel, PickupLocationModel, LocationPickupDateModel,
    TikTokVideoModel, PromoCodeModel, PromoCodeTierModel, CommentModel,
    generate_order_number, get_today_limit, get_pickup_settings,
)
import json
import re
from sqlalchemy.orm import Session
from zoneinfo import ZoneInfo
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

# SECRET_KEY must be set in .env — there is intentionally no insecure default here.
# Generate one with: python -c "import secrets; print(secrets.token_hex(32))"
SECRET_KEY           = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY environment variable is not set. "
                       "Add it to your .env file before starting the server.")

# ── Stripe configuration ───────────────────────────────────────────────────────
# Stripe ONLINE CHECKOUT is retired — pay-at-pickup (Square, in person) is the
# only order path now. stripe.api_key / STRIPE_WEBHOOK_SECRET and the Stripe
# package itself (see requirements.txt) are kept for a possible future Stripe
# Terminal (in-person card reader) integration, NOT for hosted checkout.
# create_checkout_session() and /webhook below are both disabled — the code
# stays intact underneath (unreachable), it isn't deleted.
stripe.api_key           = os.getenv("STRIPE_SECRET_KEY", "")
STRIPE_WEBHOOK_SECRET    = os.getenv("STRIPE_WEBHOOK_SECRET", "")

# Flat Mississippi sales tax rate, applied to the post-discount order total
# in create_checkout_session(). 0.07 is MS's general statewide rate as of this
# writing — VERIFY with MS Dept of Revenue / an accountant before launch,
# this is not tax advice.
MS_SALES_TAX_RATE       = float(os.getenv("MS_SALES_TAX_RATE", "0.07"))

# Base URL of the React frontend — used to build the Stripe success/cancel redirect URLs
FRONTEND_URL             = os.getenv("FRONTEND_URL", "http://localhost:5173")


# ── Rewards Program ────────────────────────────────────────────────────────────
# Points are earned at 30/cookie (see /orders and /webhook). These are the
# redemption tiers a customer can cash points in for. Keyed by points spent.
#
#   free_cookie:         flat dollar credit, sized to a single cookie
#   percent_off_capped:  percent off the order subtotal, capped in dollars so it
#                        can't blow up on a large party-pack order
#   free_bundle:         flat dollar credit equal to that bundle's price
REWARD_TIERS = {
    400:  {"type": "free_cookie",        "label": "Free Cookie",        "value": 3.50},
    1200: {"type": "percent_off_capped", "label": "25% off (up to $7)", "percent": 0.25, "cap": 7.00},
    2000: {"type": "free_bundle",        "label": "Free 4-Pack",        "value": 14.00},
    4000: {"type": "free_bundle",        "label": "Free 12-Pack",       "value": 42.00},
}

# Once a tier is claimed, the resulting code is a liability sitting unused —
# give it a shelf life instead of letting redeemed codes stockpile forever.
# Only the *claimed code* expires; the underlying points were already spent
# at claim time, so there's nothing to refund when a code lapses unused.
REDEMPTION_EXPIRY_DAYS = 60

# How many days before a claimed code expires to send the "use it soon"
# reminder — see job_reward_expiry_reminder, wired up with APScheduler below.
REDEMPTION_REMINDER_DAYS_BEFORE = 7


def generate_reward_code() -> str:
    return "BC-" + secrets.token_hex(4).upper()


# ── SQL Injection Prevention (Security Feature 1) ─────────────────────────────
# SQLAlchemy's ORM already parameterises all queries, but this adds a second
# layer of defence by rejecting inputs that contain SQL attack patterns before
# they ever reach the database layer.
#
# IMPORTANT: This intentionally allows apostrophes (') because names like
# "O'Brien" are perfectly valid. Only actual SQL syntax patterns are blocked.

_DANGEROUS_SQL = [";", "--", "/*", "*/", "xp_", "exec", "drop", "delete", "insert", "update"]

def validate_input(value: str, max_length: int = 255, field_name: str = "field") -> str:
    """
    Validates a string input against common SQL injection patterns.

    Raises ValueError (converted to HTTP 400 by callers) if:
    - The value is empty
    - The value exceeds max_length
    - The value contains SQL attack keywords or syntax

    Returns the stripped, safe value.
    """
    if not value or not value.strip():
        raise ValueError(f"{field_name} cannot be empty")
    if len(value) > max_length:
        raise ValueError(f"{field_name} exceeds the maximum allowed length of {max_length} characters")
    value_lower = value.lower()
    for pattern in _DANGEROUS_SQL:
        if pattern in value_lower:
            raise ValueError(f"{field_name} contains invalid content")
    return value.strip()


def validate_free_text(value: str, max_length: int = 500, field_name: str = "field") -> str:
    """
    Lighter validation for free-text fields like order instructions or gift messages.
    Allows common English words (delete, update, etc.) but still blocks
    genuine SQL injection sequences like '; DROP or --comments.
    """
    if not value:
        return ""
    if len(value) > max_length:
        raise ValueError(f"{field_name} is too long (max {max_length} characters)")
    # Only check for multi-character SQL attack sequences, not standalone words
    attack_sequences = [";--", "; --", "'; ", "\"; ", "/*", "*/", "xp_cmdshell", "1=1"]
    value_lower = value.lower()
    for seq in attack_sequences:
        if seq in value_lower:
            raise ValueError(f"{field_name} contains invalid content")
    return value.strip()


# ── Security Headers + CSP (Security Features 2 and 3) ────────────────────────

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Adds hardened HTTP security headers to every response.

    Headers and their purposes:
      X-Content-Type-Options  → prevents MIME-type sniffing attacks
      X-Frame-Options         → blocks clickjacking by denying iframe embedding
      X-XSS-Protection        → enables legacy browser XSS filter
      Referrer-Policy         → limits referrer information sent cross-origin
      Permissions-Policy      → disables dangerous browser features we don't need
      Strict-Transport-Security → forces HTTPS (only effective in production)
      Content-Security-Policy → whitelist of allowed resource origins
    """

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)

        # Prevent browsers from guessing the content type
        response.headers["X-Content-Type-Options"]  = "nosniff"

        # Deny embedding in any iframe — stops clickjacking
        response.headers["X-Frame-Options"]          = "DENY"

        # Legacy XSS protection for older browsers
        response.headers["X-XSS-Protection"]         = "1; mode=block"

        # Only send full referrer to same-origin requests
        response.headers["Referrer-Policy"]           = "strict-origin-when-cross-origin"

        # Disable features we explicitly do not need
        response.headers["Permissions-Policy"]        = "camera=(), microphone=(), geolocation=()"

        # Force HTTPS for 1 year (only applies in production with HTTPS)
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

        # ── Content Security Policy ────────────────────────────────────────────
        # Defines which sources are trusted for each resource type.
        # 'unsafe-inline' is required for React's dynamic styles and is a
        # known trade-off for React SPA deployments.
        # cdn.jsdelivr.net hosts the Tabler Icons web font.
        csp_parts = [
            "default-src 'self'",
            # Allow inline scripts (required by React) and our icon CDN
            "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
            # Allow inline styles, Google Fonts CSS, and Tabler Icons CSS
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
            # Allow font files from Google Fonts and Tabler Icons CDN
            "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net",
            # Allow images from self, data URIs, placeholder services, and future CDN uploads
            "img-src 'self' data: blob: https://placehold.co https://images.unsplash.com https://res.cloudinary.com",
            # Allow API calls to our backend and common dev/prod URLs
            "connect-src 'self' http://127.0.0.1:8000 http://localhost:8000 https://*.onrender.com wss://*.onrender.com",
            # Deny all iframe embedding (belt-and-suspenders with X-Frame-Options)
            "frame-ancestors 'none'",
            # Only allow base URIs from same origin
            "base-uri 'self'",
            # Forms can only submit to same origin
            "form-action 'self'",
        ]
        response.headers["Content-Security-Policy"] = "; ".join(csp_parts)

        return response


# ── VAPID keys for Web Push (Feature 9) ───────────────────────────────────────
# Generate with: npx web-push generate-vapid-keys
# Then add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to your .env file.
VAPID_PUBLIC_KEY  = os.getenv("VAPID_PUBLIC_KEY",  "")
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "")
VAPID_CLAIMS      = {"sub": "mailto:bobscookies@gmail.com"}
ALGORITHM            = "HS256"
TOKEN_EXPIRE_MINUTES = 30

# A 6-digit code has 1,000,000 possibilities and a 10-minute expiry (see
# verify_2fa below) — without a guess limit, that's a small enough space to
# brute-force within the window. Locking the code after this many wrong
# guesses (same code, not per-IP) forces a guesser back through the
# password+lockout-protected /login step for a fresh one.
MAX_2FA_ATTEMPTS = 5

# Enforced at registration (see register() below) — bcrypt's own cost factor
# is the real defense against offline cracking, but a 1-character password
# is still trivially guessable in an online attack regardless of hashing.
MIN_PASSWORD_LENGTH = 8

# How many reverse-proxy hops sit between the internet and this app, each of
# which appends its own observed IP to X-Forwarded-For (see get_client_ip
# below). Render alone = 1, the default. If a CDN (e.g. Cloudflare) is ever
# added in front of Render, that's 2 trusted hops — set
# TRUSTED_PROXY_COUNT=2 as an env var on Render, no code change needed.
TRUSTED_PROXY_COUNT = int(os.getenv("TRUSTED_PROXY_COUNT", "1"))


# ── Pydantic models ────────────────────────────────────────────────────────────

class Cookie(BaseModel):
    description: str
    quanity: int
    name: str
    price: float

class UpdateUser(BaseModel):
    email: str = None
    phonenumber: str = None
    password: str = None

class User(BaseModel):
    username: str
    password: str
    email: str
    phonenumber: str
    birthday: Optional[str] = None
    # Terms of Service acceptance (required to register)
    termsAccepted: bool = False
    # Optional marketing email opt-in
    marketingOptIn: bool = False

class LoginData(BaseModel):
    identifier: str
    password: str

class CookieCreate(BaseModel):
    name: str
    description: str
    price: float
    allergens: str = ""
    image: str = ""
    image_square: str = ""
    instock: bool = True

class ImageUrlUpdate(BaseModel):
    image_url: str
    image_square_url: str = ""

class FanFavoriteCreate(BaseModel):
    name: str
    description: str
    image: str = ""
    image_square: str = ""
    sort_order: int = 0

class TikTokVideoCreate(BaseModel):
    video_url: str = ""
    photo_urls: List[str] = []
    tiktok_url: str = ""
    caption: str = ""
    sort_order: int = 0

class BundleCreate(BaseModel):
    name: str
    quantity: int
    price: float
    savings: float = 0.0
    description: str
    isActive: bool = True
    isSpecial: bool = False
    category: str
    badge: Optional[str] = None
    sort_order: int = 0

class BundleOrderItem(BaseModel):
    bundle_name: str
    flavor: str
    cookie_count: int
    price: float
    savings: float = 0.0

class BundleOrder(BaseModel):
    name: str
    email: str
    instructions: str = ""
    delivery: str = "pickup"
    address: str = ""
    pickup_time: str = ""
    items: List[BundleOrderItem]
    # Gift message (Feature 6)
    is_gift: bool = False
    gift_message: str = ""
    gift_recipient: str = ""


class FeatureBody(BaseModel):
    tagline: str = ""


class CateringInquiryCreate(BaseModel):
    name: str
    email: str
    phone: str
    event_type: str
    event_date: str
    guests: int
    cookies_needed: int
    flavors: str = ""
    special_requests: str = ""
    source: str = ""


class PushSubscriptionCreate(BaseModel):
    endpoint: str
    p256dh: str
    auth: str

class OrderStatusUpdate(BaseModel):
    status: str

class PasswordResetRequest(BaseModel):
    email: str

class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str

class RewardRedeemRequest(BaseModel):
    tier_points: int

class RewardCodeValidateRequest(BaseModel):
    reward_code:    str
    subtotal_cents: int

class PickupStatusUpdate(BaseModel):
    status: str
    official_pickup_datetime: Optional[str] = None  # ISO datetime, required when status == "confirmed"


class DailyLimitUpdate(BaseModel):
    total_limit: Optional[int] = None
    is_open: Optional[bool] = None

class TimeSlot(BaseModel):
    start: str  # "HH:MM", 24hr
    end:   str  # "HH:MM", 24hr

class PickupSettingsUpdate(BaseModel):
    next_pickup_date:     str
    available_time_slots: list[TimeSlot]
    force:                bool = False  # bypass the active-orders warning (see below)

class PickupLocationCreate(BaseModel):
    name: str
    address: str
    notes: str = ""
    is_active: bool = True
    # None = use the shared default slots (PickupSettingsUpdate.available_time_slots above).
    time_slots: Optional[list[TimeSlot]] = None

class PickupLocationUpdate(BaseModel):
    name:       Optional[str]        = None
    address:    Optional[str]        = None
    notes:      Optional[str]        = None
    is_active:  Optional[bool]       = None
    # None/omitted = leave as-is; explicit null or [] clears a custom
    # override back to the shared default (see edit_location below).
    time_slots: Optional[list[TimeSlot]] = None

class LocationDateCreate(BaseModel):
    pickup_date: str          # "YYYY-MM-DD"
    is_active:   bool = True
    # None = this date uses the location's own time_slots (which itself
    # falls back to the shared default) — same pattern one tier up.
    time_slots:  Optional[list[TimeSlot]] = None

# Bulk add: many dates at once, all sharing the same is_active / time_slots.
MAX_BULK_LOCATION_DATES = 60

class LocationDateBulkCreate(BaseModel):
    pickup_dates: list[str]   # each "YYYY-MM-DD"
    is_active:    bool = True
    time_slots:   Optional[list[TimeSlot]] = None

class LocationDateUpdate(BaseModel):
    pickup_date: Optional[str]  = None
    is_active:   Optional[bool] = None
    time_slots:  Optional[list[TimeSlot]] = None

VALID_STATUSES = ["Pending", "Contacted", "Baking", "Ready", "Completed"]

# Pickup lifecycle — separate from VALID_STATUSES above, which governs the
# bakery workflow (Pending/Baking/Ready/...). This one tracks pickup logistics
# (official pickup time set + collected) for every order.
VALID_PICKUP_STATUSES = ["pending", "confirmed", "picked_up"]

_TIME_24H_RE = re.compile(r'^([01]?\d|2[0-3]):([0-5]\d)$')

def parse_24h_time(value: str):
    """Validates a "HH:MM" 24h string, returns (hour, minute) or None."""
    m = _TIME_24H_RE.match(value or "")
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))


def format_12h_label(hour: int, minute: int) -> str:
    """24h (hour, minute) -> "1:00 PM" style label."""
    meridiem = "AM" if hour < 12 else "PM"
    hour_12  = hour % 12 or 12
    return f"{hour_12}:{minute:02d} {meridiem}"


def slot_label(start: str, end: str) -> str:
    """"13:00","14:00" -> "1:00 PM - 2:00 PM". Built server-side (not trusted
    from the client) so the label always matches the real start/end times."""
    sh, sm = parse_24h_time(start)
    eh, em = parse_24h_time(end)
    return f"{format_12h_label(sh, sm)} - {format_12h_label(eh, em)}"


def build_time_slots(slots: list) -> tuple[list, Optional[str]]:
    """
    Validates a list of TimeSlot inputs and builds {start,end,label} dicts,
    auto-sorted chronologically. Returns (built_slots, None) on success or
    ([], error_message) on failure. Shared by PATCH /admin/pickup-settings
    (the default slots) and the locations endpoints (per-location overrides)
    — both accept the same raw {start,end} shape.
    """
    built = []
    for slot in slots:
        start_parsed = parse_24h_time(slot.start)
        end_parsed   = parse_24h_time(slot.end)
        if not start_parsed or not end_parsed:
            return [], f"Invalid time in slot {slot.start}-{slot.end} — use 24h HH:MM"
        if end_parsed <= start_parsed:
            return [], f"Slot end ({slot.end}) must be after start ({slot.start})"
        built.append({"start": slot.start, "end": slot.end, "label": slot_label(slot.start, slot.end)})
    built.sort(key=lambda s: s["start"])
    return built, None

# ── Notification system config ────────────────────────────────────────────────
ADMIN_NOTIFICATION_EMAIL = os.getenv("ADMIN_NOTIFICATION_EMAIL", "ordersbobscookies@gmail.com")
BAKERY_TIMEZONE          = ZoneInfo(os.getenv("TIMEZONE", "America/Chicago"))

# ── Cloudinary (admin image uploads) ──────────────────────────────────────────
# Render's filesystem is ephemeral — anything saved to local disk is wiped on
# every redeploy — so uploaded cookie photos go to Cloudinary instead. Uploads
# are disabled (with a clear error) until all three vars are set — config() is
# harmless to call with blank values, it doesn't connect to anything.
CLOUDINARY_CLOUD_NAME = os.getenv("CLOUDINARY_CLOUD_NAME", "")
CLOUDINARY_API_KEY    = os.getenv("CLOUDINARY_API_KEY", "")
CLOUDINARY_API_SECRET = os.getenv("CLOUDINARY_API_SECRET", "")

cloudinary.config(
    cloud_name=CLOUDINARY_CLOUD_NAME,
    api_key=CLOUDINARY_API_KEY,
    api_secret=CLOUDINARY_API_SECRET,
    secure=True,
)


# ── App setup ──────────────────────────────────────────────────────────────────

app = FastAPI()

# Security headers on every response — must be registered before CORS middleware
app.add_middleware(SecurityHeadersMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://bobscookiesco.com",
        "https://www.bobscookiesco.com",
        "https://bobscookies.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Rate limiting ────────────────────────────────────────────────────────────
# Keyed by get_client_ip (defined further below, near log_action — passed as
# a lambda here so the name is resolved lazily at request time rather than
# at this line, which runs during import before that def is reached) so
# limits are per real visitor, not per-proxy, behind Render. Applied
# per-endpoint with @limiter.limit(...) below on login, register,
# /admin/verify-2fa, and the promo/reward code validation endpoints — the
# endpoints most worth throttling (credential guessing, account creation
# spam, code brute-forcing), not every route in the app.
limiter = Limiter(key_func=lambda request: get_client_ip(request))
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_token(username: str, token_version: int = 0) -> str:
    """
    Issues a signed JWT containing the username, expiry, and token_version.
    token_version is the 'ver' claim — when a password changes the version
    increments, instantly invalidating all older tokens.
    The default of 0 keeps all existing call-sites working unchanged.
    """
    expire = datetime.now(timezone.utc) + timedelta(minutes=TOKEN_EXPIRE_MINUTES)
    return jwt.encode(
        {"sub": username, "exp": expire, "ver": token_version},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )


def verify_token(token: str, db: Session) -> UserModel:
    """
    Full token verification including session-invalidation checking.

    Raises HTTP 401 if:
    - The token is malformed, expired, or has an invalid signature
    - The user no longer exists in the database
    - The token's version doesn't match the user's current token_version
      (which happens after a password change)

    Backward-compatible: tokens without a 'ver' claim default to version 0,
    and users without token_version in the DB (old schema) also default to 0.
    """
    try:
        payload   = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username  = payload.get("sub")
        token_ver = payload.get("ver", 0)

        if not username:
            raise HTTPException(status_code=401, detail="Invalid token")

        user = db.query(UserModel).filter(UserModel.username == username).first()
        if not user:
            raise HTTPException(status_code=401, detail="User not found")

        # getattr with default=0 handles old databases that don't have the column
        stored_version = getattr(user, "token_version", 0) or 0
        if stored_version != token_ver:
            raise HTTPException(
                status_code=401,
                detail="Session expired. Please log in again.",
            )
        return user

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


def require_admin(token: str, db: Session):
    """
    Convenience wrapper: verifies the token (including version check) and
    confirms the account has admin privileges.
    Returns None instead of raising so callers can return a JSON error dict.
    """
    try:
        user = verify_token(token, db)
        return user if user.isAdmin else None
    except HTTPException:
        return None


def get_client_ip(request: Request) -> str:
    """
    Returns the real visitor IP, trusting exactly TRUSTED_PROXY_COUNT
    reverse-proxy hops (Render alone, by default) between the internet and
    this app.

    X-Forwarded-For is a comma-separated chain: each proxy that legitimately
    forwards a request APPENDS the IP it received the connection from to the
    end of the header — that appended value can't be forged, since it's the
    proxy's own observation of who connected to it, not something read from
    request content. Anything already in the header when it first arrived —
    including a value an attacker sets directly on their own request before
    it ever reaches a proxy — is NOT verified by anyone.

    This is why the trustworthy entry is TRUSTED_PROXY_COUNT places from the
    RIGHT, never the first entry: trusting the first entry (as an earlier
    version of this function did) lets an attacker defeat IP-based rate
    limiting outright, by sending a fresh fake X-Forwarded-For value on
    every request — each one looks like a "new" visitor to the limiter.

    If the header is missing, or has fewer entries than TRUSTED_PROXY_COUNT
    (meaning it didn't pass through as many trusted hops as configured — a
    direct request that bypassed the proxy, a misconfigured proxy count, or
    local dev/tests with no proxy at all), this falls back to
    request.client.host rather than guessing at an unverified entry.
    """
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        parts = [p.strip() for p in forwarded.split(",") if p.strip()]
        if len(parts) >= TRUSTED_PROXY_COUNT:
            return parts[-TRUSTED_PROXY_COUNT]
    return request.client.host if request.client else "unknown"


def log_action(
    db: Session,
    admin_username: str,
    action: str,
    target: str,
    old_value: str = None,
    new_value: str = None,
    request: Request = None,
):
    """
    Appends an immutable record to the audit log.

    The IP address is captured so suspicious activity can be traced to its
    origin. There is intentionally no delete endpoint for these records.
    """
    ip = get_client_ip(request) if request else "unknown"
    db.add(AuditLog(
        admin_username=admin_username,
        action=action,
        target=target,
        old_value=str(old_value) if old_value is not None else None,
        new_value=str(new_value) if new_value is not None else None,
        ip_address=ip,
    ))
    db.commit()


def send_push_notification(db: Session, username: str, title: str, body: str, url: str = "/orders/history"):
    """
    Sends a Web Push notification to all registered devices for a user.
    Silently skips if VAPID keys are not configured.
    Removes expired subscriptions (HTTP 410 Gone) automatically.

    `url` is where the notification should take the user when clicked —
    defaults to order history (customer notifications), pass "/admin" for
    admin notifications.
    """
    if not VAPID_PRIVATE_KEY:
        return   # VAPID not configured — skip silently

    try:
        from pywebpush import webpush, WebPushException
    except ImportError:
        return   # pywebpush not installed

    subs = db.query(PushSubscriptionModel).filter(
        PushSubscriptionModel.username == username
    ).all()

    payload = json.dumps({"title": title, "body": body, "icon": "/icon-192.png", "url": url})

    for sub in subs:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=payload,
                vapid_private_key=VAPID_PRIVATE_KEY,
                vapid_claims=VAPID_CLAIMS,
            )
        except Exception as ex:
            # HTTP 410 means the subscription expired — remove it
            resp = getattr(getattr(ex, "response", None), "status_code", None)
            if resp == 410:
                db.delete(sub)
                db.commit()


def create_notification(db: Session, username: str, message: str):
    """Creates an in-app notification for the given user."""
    notif = NotificationModel(
        username=username,
        message=message,
        read=False,
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(notif)
    # Caller is responsible for committing


def create_admin_notification(db: Session, ntype: str, message: str):
    """
    Creates a row in the shared admin inbox (bell icon in the admin navbar).
    Commits immediately — unlike create_notification, this is called both from
    request handlers and from standalone scheduled jobs that manage their own
    DB session, so it can't rely on a caller committing later.
    """
    db.add(AdminNotificationModel(
        type=ntype,
        message=message,
        is_read=False,
        created_at=datetime.now(timezone.utc).isoformat(),
    ))
    db.commit()


def send_admin_push(db: Session, title: str, body: str, url: str = "/admin"):
    """Pushes a browser notification to every admin account that has subscribed."""
    admins = db.query(UserModel).filter(UserModel.isAdmin == True).all()
    for admin in admins:
        send_push_notification(db, admin.username, title, body, url=url)


# ── Loyalty points: crediting + reward-tier nudges ────────────────────────────
# Every place that ADDS points goes through award_points() so customers are
# always told when their balance crosses a REWARD_TIERS threshold (otherwise
# they'd only find out by happening to open the Rewards page). Spending points
# (claiming a tier) and cancellation refunds still adjust user.points directly.

def next_reward_tier(points: int):
    """The cheapest tier the customer can't afford yet, as (tier_points, label),
    or None once they can afford the top tier."""
    for tier_points in sorted(REWARD_TIERS):
        if points < tier_points:
            return tier_points, REWARD_TIERS[tier_points]["label"]
    return None


def reward_progress(points: int) -> dict:
    """JSON-friendly progress summary (order success page)."""
    nxt = next_reward_tier(points)
    claimable = [REWARD_TIERS[t]["label"] for t in sorted(REWARD_TIERS) if points >= t]
    return {
        "points":           points,
        "next_tier_points": nxt[0] if nxt else None,
        "next_tier_label":  nxt[1] if nxt else None,
        "points_to_next":   (nxt[0] - points) if nxt else 0,
        "best_claimable":   claimable[-1] if claimable else None,
    }


def _reward_phrase(label: str) -> str:
    """"a Free Cookie" but "25% off (up to $7)" — no article before a number."""
    return label if label[:1].isdigit() else f"a {label}"


def reward_progress_sentence(points: int) -> str:
    """Plain-text version of reward_progress() for emails."""
    nxt = next_reward_tier(points)
    claimable = [REWARD_TIERS[t]["label"] for t in sorted(REWARD_TIERS) if points >= t]
    if claimable and nxt:
        return (f"You can claim {_reward_phrase(claimable[-1])} right now on the Rewards page, or keep "
                f"saving: {nxt[0] - points:,} more points gets you {_reward_phrase(nxt[1])}.")
    if claimable:
        return f"You can claim {_reward_phrase(claimable[-1])} right now on the Rewards page!"
    return f"Just {nxt[0] - points:,} more points until {_reward_phrase(nxt[1])}!"


def award_points(db: Session, user: UserModel, amount: int, reason: Optional[str] = None):
    """Credits points to a user. If `reason` is given it's sent as an in-app
    notification. If the new balance crosses one or more reward tiers, also
    sends an in-app + push "you unlocked a reward" nudge for the highest tier
    crossed. Caller is responsible for committing."""
    before = user.points or 0
    user.points = before + amount
    if reason:
        create_notification(db, user.username, reason)
    crossed = [t for t in sorted(REWARD_TIERS) if before < t <= user.points]
    if crossed:
        label = REWARD_TIERS[crossed[-1]]["label"]
        msg = (f"You have {user.points:,} points, enough to claim {_reward_phrase(label)}! "
               f"Head to the Rewards page to claim it.")
        create_notification(db, user.username, msg)
        send_push_notification(db, user.username, "You unlocked a reward! 🍪", msg, url="/rewards")


# ── Branded email template ─────────────────────────────────────────────────────
# Shared dark-espresso / gold shell used by every automated email in the
# notification system, so they all look consistent with the site's theme.
_EMAIL_BG      = "#1a1008"
_EMAIL_SURFACE = "#2a1c0e"
_EMAIL_GOLD    = "#c9963a"
_EMAIL_GOLD_LT = "#e8b86d"
_EMAIL_CREAM   = "#f5ead8"
_EMAIL_MUTED   = "#9a8070"


def _esc(value) -> str:
    """Escapes a value for safe interpolation into an HTML email body —
    turns <, >, &, and quotes into their HTML-entity equivalents so
    user-supplied text (a customer's name, a catering request, order
    instructions, ...) can never be interpreted as markup by the mail
    client that renders it. Converts to str first so it also accepts
    None and non-string values (ints, etc.) without raising."""
    return html.escape(str(value)) if value is not None else ""


def render_branded_email(heading: str, body_html: str) -> str:
    return f"""
    <div style="background:{_EMAIL_BG};padding:32px 16px;font-family:Georgia,'Times New Roman',serif;">
      <div style="max-width:520px;margin:0 auto;background:{_EMAIL_SURFACE};
                  border:1px solid rgba(201,150,58,0.25);border-radius:12px;padding:32px 28px;">
        <p style="color:{_EMAIL_GOLD};font-size:1.4rem;font-weight:700;margin:0 0 20px;letter-spacing:0.5px;">
          Bob's Cookies
        </p>
        <h2 style="color:{_EMAIL_GOLD_LT};font-size:1.15rem;margin:0 0 16px;">{heading}</h2>
        <div style="color:{_EMAIL_CREAM};font-size:0.98rem;line-height:1.7;">{body_html}</div>
        <p style="color:{_EMAIL_MUTED};font-size:0.78rem;margin-top:28px;
                  border-top:1px solid rgba(201,150,58,0.15);padding-top:16px;">
          Bob's Cookies · Starkville, MS
        </p>
      </div>
    </div>
    """


def send_branded_email(to_email: str, subject: str, heading: str, body_html: str):
    """Sends an email through SendGrid using the shared branded template. Skips
    silently if SendGrid isn't configured (e.g. local dev without an API key)."""
    if not os.environ.get("SENDGRID_API_KEY"):
        return
    from sendgrid import SendGridAPIClient
    from sendgrid.helpers.mail import Mail
    sg = SendGridAPIClient(os.environ.get("SENDGRID_API_KEY"))
    message = Mail(
        from_email="noreply@bobscookiesco.com",
        to_emails=to_email,
        subject=subject,
        html_content=render_branded_email(heading, body_html),
    )
    try:
        sg.send(message)
    except Exception as e:
        # Never let an email provider hiccup break payment confirmation, order
        # status updates, or a scheduled report — those all still need to
        # complete (and their DB/notification side effects still need to save)
        # even if SendGrid itself is down or misconfigured.
        print(f"send_branded_email failed (to={to_email}, subject={subject!r}): {e!r}")


def calculate_order_totals(db: Session, user: UserModel, reward_code: str, subtotal_cents: int):
    """
    Shared by /rewards/validate-code (live preview) and create_checkout_session
    (final order creation) so the discount/tax math can never drift between
    what the customer previews and what actually gets charged.

    Returns (redemption_or_None, discount_cents, tax_cents, total_due_cents).
    Raises HTTPException(400) if reward_code is set but invalid/expired.
    """
    redemption = None
    discount_cents = 0
    if reward_code:
        redemption = db.query(RewardRedemptionModel).filter(
            RewardRedemptionModel.code == reward_code,
            RewardRedemptionModel.username == user.username,
            RewardRedemptionModel.used == False,
        ).first()
        if not redemption:
            raise HTTPException(status_code=400, detail="Invalid or already-used reward code")
        if redemption.expires_at and datetime.fromisoformat(redemption.expires_at) < datetime.now(timezone.utc):
            raise HTTPException(status_code=400, detail="This reward code has expired")

        tier = REWARD_TIERS.get(redemption.tier_points, {})
        if tier.get("type") == "percent_off_capped":
            discount_cents = min(int(subtotal_cents * tier["percent"]), int(tier["cap"] * 100))
        else:
            discount_cents = int(tier.get("value", 0) * 100)
        discount_cents = min(discount_cents, subtotal_cents)  # never discount below $0

    # Sales tax — computed here (not via Stripe) so pay-at-pickup orders still
    # get a correct total. Applied to the post-discount amount.
    # MS_SALES_TAX_RATE is a flat estimate; confirm the exact rate/rules with
    # MS Dept of Revenue before relying on this for real filings.
    taxable_cents   = subtotal_cents - discount_cents
    tax_cents       = round(taxable_cents * MS_SALES_TAX_RATE)
    total_due_cents = taxable_cents + tax_cents

    return redemption, discount_cents, tax_cents, total_due_cents


def order_items_summary(db: Session, order_id: int, fallback: str) -> str:
    """Returns 'Xx Bundle Name (Flavor), ...' for an order, falling back to the
    free-text description if no structured OrderItemModel rows exist."""
    items = db.query(OrderItemModel).filter(OrderItemModel.order_id == order_id).all()
    if not items:
        return fallback
    parts = []
    for i in items:
        flavor_part = f" ({i.cookie_name})" if i.cookie_name and i.cookie_name != "Mixed flavors" else ""
        parts.append(f"{i.bundle_name}{flavor_part}")
    return ", ".join(parts)


# ── Public ─────────────────────────────────────────────────────────────────────

@app.get("/")
def home():
    return {"message": "Welcome to Bob's Cookies"}


@app.get("/cookies")
def cookies(db: Session = Depends(get_db)):
    return db.query(CookieModel).all()


# ── Most Popular flavor tag ─────────────────────────────────────────────────────
# All-time counts (order volume is still small pre-launch, so a rolling window
# would be noisy). Requires a minimum number of distinct paid orders before the
# tag can appear, so it isn't misleading on thin data right after launch.
MOST_POPULAR_MIN_ORDERS = 10

# Matches the "Name ×N" tokens Bundles.jsx writes into a build-your-own bundle's
# flavor string (e.g. "Chocolate Chip ×2, Biscoff ×1") — see handleAddBuild's
# flavorStr. A bare name with no "×N" suffix means a quantity of 1.
_FLAVOR_QTY_RE = re.compile(r"^(.*)\s×(\d+)$")


def _parse_flavor_string(cookie_name: str) -> dict:
    """Splits an order line's free-text flavor string (e.g. "Chocolate Chip
    ×2, Biscoff ×1", or a bare "Biscoff" for a single-flavor line) back into
    {flavor_name: quantity} pairs. Shared by the Most Popular flavor counter
    and FIRSTBITE's free-flavor validation below — both need to recover
    individual flavors from what Bundles.jsx wrote as one display string."""
    counts: dict = {}
    if not cookie_name:
        return counts
    for token in cookie_name.split(","):
        token = token.strip()
        if not token:
            continue
        match = _FLAVOR_QTY_RE.match(token)
        name, qty = (match.group(1).strip(), int(match.group(2))) if match else (token, 1)
        counts[name] = counts.get(name, 0) + qty
    return counts


def _flavor_order_counts(db: Session) -> dict:
    """Returns {cookie_name: number of distinct paid, non-cancelled orders that
    included that flavor}. OrderItemModel.cookie_name is a free-text string per
    bundle line — for build-your-own bundles it can be a composite like
    "Chocolate Chip ×2, Biscoff ×1", so it's split back into individual flavors
    here. Sampler bundles ("Mixed flavors by Bob") don't record which flavors
    Bob picked, so they're excluded — same for anything that isn't a real,
    current flavor name."""
    known_names = {name for (name,) in db.query(CookieModel.name).all()}

    rows = db.query(OrderItemModel.order_id, OrderItemModel.cookie_name).join(
        OrderModel, OrderModel.id == OrderItemModel.order_id
    ).filter(
        OrderModel.payment_status == "paid",
        OrderModel.status != "Cancelled",
    ).all()

    orders_by_flavor: dict = {}
    for order_id, cookie_name in rows:
        for flavor in _parse_flavor_string(cookie_name):
            if flavor not in known_names:
                continue
            orders_by_flavor.setdefault(flavor, set()).add(order_id)

    return {flavor: len(order_ids) for flavor, order_ids in orders_by_flavor.items()}


@app.get("/cookies/most-popular")
def most_popular_cookie(db: Session = Depends(get_db)):
    """Which single flavor gets the "🔥 Most Popular" badge on the Menu page."""
    counts = _flavor_order_counts(db)
    if not counts:
        return {"flavor": None}
    flavor, order_count = max(counts.items(), key=lambda kv: kv[1])
    if order_count < MOST_POPULAR_MIN_ORDERS:
        return {"flavor": None}
    return {"flavor": flavor, "order_count": order_count}


# ── Promo codes (admin-manageable, e.g. FIRSTBITE) ──────────────────────────────
# Deliberately separate from calculate_order_totals()/RewardRedemptionModel
# (the existing reward-code system) rather than an extension of it — see the
# comment above _promo_code_check_eligibility for why: it isn't a discount off
# the subtotal, and it isn't a per-user pre-issued code. PromoCodeModel/
# PromoCodeTierModel (database.py) hold the admin-editable codes themselves —
# what used to be hardcoded FIRSTBITE_* constants here now lives in the DB, so
# an admin can create new codes (see /admin/promo-codes below) without a code
# change, and give one code several qualifying tiers (e.g. FIRSTBITE covering
# both the 4 Pack and the 2 Pack).
#
# Date windows are checked against BAKERY_TIMEZONE (Central Time — where the
# bakery actually operates, and what every other date/time in this app is
# already anchored to), not server/UTC time, so there's no ambiguity about an
# order placed late on a code's last day in one timezone but the next day in
# another.

class PromoOrderItem(BaseModel):
    bundle_name: str = ""
    flavor: str = ""
    cookie_count: int = 0
    price: float = 0.0

class PromoValidateRequest(BaseModel):
    code: str
    order_items: List[PromoOrderItem] = []
    free_flavors: List[str] = []


def _promo_free_bundle_name(code: str) -> str:
    return f"{code} Free Cookie"


def _tier_eligible_flavors(order_items: list, qualifying_cookie_count: int, qualifying_price: float) -> set:
    """Returns every flavor name present in a line matching this tier's
    qualifying cookie count + price — the pool the customer may pick their
    free cookie(s) from. Reuses _parse_flavor_string so a build-your-own box's
    "Chocolate Chip ×2, Biscoff ×2" gets split into individual flavor choices,
    same as the Most Popular flavor counter above. Skips any line priced at
    $0 — a synthesized free line from THIS or another promo can never itself
    be a qualifying purchase, and every real qualifying tier has a real price
    by definition, so this is a simpler, code-agnostic way to exclude it than
    matching a specific bundle_name string."""
    pool = set()
    for item in order_items:
        # Accepts either PromoOrderItem instances or plain dicts (the final
        # checkout endpoint passes dicts straight from the request body).
        cookie_count = item.cookie_count if hasattr(item, "cookie_count") else item.get("cookie_count", 0)
        price        = item.price        if hasattr(item, "price")        else item.get("price", 0)
        flavor       = item.flavor       if hasattr(item, "flavor")       else item.get("flavor", "")
        try:
            price = float(price)
            qualifies = price > 0 and int(cookie_count) == qualifying_cookie_count \
                and abs(price - qualifying_price) < 0.01
        except (TypeError, ValueError):
            qualifies = False
        if qualifies:
            pool.update(_parse_flavor_string(flavor).keys())
    return pool


def _promo_code_check_eligibility(db: Session, user: UserModel, code: str, order_items: list):
    """Raises HTTPException(400) with a specific, customer-facing reason if
    this code cannot apply at all to this customer/cart — used by both the
    live-preview endpoint below and /create-checkout-session, so eligibility
    can never be checked in only one place and skipped via the other.
    Returns (promo, tier, eligible_flavors) for whichever tier matched —
    the first one (by id) with a non-empty eligible-flavor pool."""
    promo = db.query(PromoCodeModel).filter(PromoCodeModel.code == code, PromoCodeModel.active == True).first()
    if not promo:
        raise HTTPException(status_code=400, detail="That promo code isn't valid.")

    today_central = datetime.now(BAKERY_TIMEZONE).date()
    start = datetime.strptime(promo.start_date, "%Y-%m-%d").date()
    end   = datetime.strptime(promo.end_date, "%Y-%m-%d").date()
    if not (start <= today_central <= end):
        raise HTTPException(status_code=400, detail=f"{promo.code} isn't active right now.")

    # "First-time customer" — every checkout requires a logged-in account, so
    # this checks that account's own order history rather than the freeform
    # name/email typed into the order form (typing a different email doesn't
    # create a different account, so it can't get around this check). A prior
    # order counts if it was ever actually paid for OR marked Completed —
    # either signal alone is solid evidence of a real past purchase, and
    # checking both closes the gap where an order was paid/picked-up but
    # never separately marked "Completed" by an admin.
    #
    # Residual, honestly-unfixable limitation: someone could still register a
    # brand-new account to get a code meant to be used once. That's inherent
    # to any account-based one-per-customer promo without stronger identity
    # proof (phone verification, payment-method fingerprinting, etc.) — not a
    # gap specific to this check, and out of scope to solve here.
    if promo.first_time_customers_only:
        prior_order = db.query(OrderModel).filter(
            OrderModel.username == user.username,
            (OrderModel.status == "Completed") | (OrderModel.payment_status == "paid"),
        ).first()
        if prior_order:
            raise HTTPException(status_code=400, detail=f"{promo.code} is only available to first-time customers — we show a previous order on your account.")

    tiers = db.query(PromoCodeTierModel).filter(
        PromoCodeTierModel.promo_code_id == promo.id
    ).order_by(PromoCodeTierModel.id).all()
    for tier in tiers:
        eligible_flavors = _tier_eligible_flavors(order_items, tier.qualifying_cookie_count, tier.qualifying_price)
        if eligible_flavors:
            return promo, tier, eligible_flavors

    qualifying_desc = " or ".join(
        f"{t.qualifying_cookie_count}-cookie (${t.qualifying_price:.2f})" for t in tiers
    ) or "qualifying"
    raise HTTPException(status_code=400, detail=f"Add a {qualifying_desc} box to your cart to use {promo.code}.")


@app.post("/promo/validate")
@limiter.limit("20/minute")
def validate_promo_code(request: Request, body: PromoValidateRequest, token: str, db: Session = Depends(get_db)):
    """Live preview (like /rewards/validate-code) — checks eligibility and, once
    flavors are chosen, returns the same subtotal/tax/total shape so the
    checkout page can show the breakdown before actually placing the order.
    Doesn't create or reserve anything."""
    user = verify_token(token, db)
    code = body.code.strip().upper()
    order_items = [item.model_dump() for item in body.order_items]
    promo, tier, eligible_flavors = _promo_code_check_eligibility(db, user, code, order_items)

    free_flavors = [f.strip() for f in body.free_flavors if f.strip()]
    if free_flavors:
        if len(free_flavors) != tier.free_cookie_count:
            raise HTTPException(status_code=400, detail=f"Please choose {tier.free_cookie_count} free flavor(s).")
        for f in free_flavors:
            if f not in eligible_flavors:
                raise HTTPException(status_code=400, detail="Please choose a flavor that's actually in your qualifying box.")

    # The free cookie(s) are never in order_items yet at preview time (only
    # synthesized server-side once the real order is placed), so they
    # contribute nothing here — subtotal is just the real cart as submitted.
    subtotal_cents  = round(sum(item.price for item in body.order_items) * 100)
    tax_cents       = round(subtotal_cents * MS_SALES_TAX_RATE)
    total_due_cents = subtotal_cents + tax_cents

    return {
        "valid":             True,
        "code":              promo.code,
        "eligible_flavors":  sorted(eligible_flavors),
        "free_cookie_count": tier.free_cookie_count,
        "qualifying_cookie_count": tier.qualifying_cookie_count,
        "qualifying_price":  tier.qualifying_price,
        "free_flavors":      free_flavors or None,
        "label":             f"{promo.code}: Free Cookie" if tier.free_cookie_count == 1 else f"{promo.code}: {tier.free_cookie_count} Free Cookies",
        "subtotal":          subtotal_cents / 100,
        "discount_applied":  0.0,   # not a dollar discount — see module comment above
        "tax":               tax_cents / 100,
        "total_due":         total_due_cents / 100,
    }


def promo_code_to_dict(promo: PromoCodeModel, db: Session) -> dict:
    tiers = db.query(PromoCodeTierModel).filter(
        PromoCodeTierModel.promo_code_id == promo.id
    ).order_by(PromoCodeTierModel.id).all()
    return {
        "id": promo.id, "code": promo.code, "description": promo.description,
        "active": promo.active, "first_time_customers_only": promo.first_time_customers_only,
        "start_date": promo.start_date, "end_date": promo.end_date,
        "tiers": [
            {"id": t.id, "qualifying_cookie_count": t.qualifying_cookie_count,
             "qualifying_price": t.qualifying_price, "free_cookie_count": t.free_cookie_count}
            for t in tiers
        ],
    }


class PromoCodeTierInput(BaseModel):
    qualifying_cookie_count: int
    qualifying_price: float
    free_cookie_count: int = 1

class PromoCodeCreate(BaseModel):
    code: str
    description: str = ""
    active: bool = True
    first_time_customers_only: bool = True
    start_date: str
    end_date: str
    tiers: List[PromoCodeTierInput] = []


@app.get("/admin/promo-codes")
def list_promo_codes(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    promos = db.query(PromoCodeModel).order_by(PromoCodeModel.id).all()
    return [promo_code_to_dict(p, db) for p in promos]


@app.post("/admin/promo-codes")
def add_promo_code(body: PromoCodeCreate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    code = body.code.strip().upper()
    if not code:
        return {"error": "Enter a code."}
    if db.query(PromoCodeModel).filter(PromoCodeModel.code == code).first():
        return {"error": f"A promo code '{code}' already exists."}
    if not body.tiers:
        return {"error": "Add at least one qualifying tier."}
    promo = PromoCodeModel(
        code=code, description=body.description, active=body.active,
        first_time_customers_only=body.first_time_customers_only,
        start_date=body.start_date, end_date=body.end_date,
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(promo)
    db.commit()
    db.refresh(promo)
    for t in body.tiers:
        db.add(PromoCodeTierModel(
            promo_code_id=promo.id, qualifying_cookie_count=t.qualifying_cookie_count,
            qualifying_price=t.qualifying_price, free_cookie_count=t.free_cookie_count,
        ))
    db.commit()
    return {"message": f"{code} added!", "id": promo.id}


@app.put("/admin/promo-codes/{promo_id}")
def edit_promo_code(promo_id: int, body: PromoCodeCreate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    promo = db.query(PromoCodeModel).filter(PromoCodeModel.id == promo_id).first()
    if not promo:
        return {"error": "Promo code not found"}
    code = body.code.strip().upper()
    if not code:
        return {"error": "Enter a code."}
    if code != promo.code and db.query(PromoCodeModel).filter(PromoCodeModel.code == code).first():
        return {"error": f"A promo code '{code}' already exists."}
    if not body.tiers:
        return {"error": "Add at least one qualifying tier."}
    promo.code        = code
    promo.description = body.description
    promo.active      = body.active
    promo.first_time_customers_only = body.first_time_customers_only
    promo.start_date  = body.start_date
    promo.end_date    = body.end_date
    # Simplest correct way to sync tiers with the submitted set: replace them
    # all rather than diffing — a promo's tiers are small and edited as a
    # whole in the admin form anyway, never referenced by id elsewhere.
    db.query(PromoCodeTierModel).filter(PromoCodeTierModel.promo_code_id == promo.id).delete()
    for t in body.tiers:
        db.add(PromoCodeTierModel(
            promo_code_id=promo.id, qualifying_cookie_count=t.qualifying_cookie_count,
            qualifying_price=t.qualifying_price, free_cookie_count=t.free_cookie_count,
        ))
    db.commit()
    return {"message": f"{code} updated!"}


@app.delete("/admin/promo-codes/{promo_id}")
def delete_promo_code(promo_id: int, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    promo = db.query(PromoCodeModel).filter(PromoCodeModel.id == promo_id).first()
    if not promo:
        return {"error": "Promo code not found"}
    db.query(PromoCodeTierModel).filter(PromoCodeTierModel.promo_code_id == promo.id).delete()
    db.delete(promo)
    db.commit()
    return {"message": "Promo code deleted"}


@app.get("/promo-codes/{code}")
def get_public_promo_code(code: str, db: Session = Depends(get_db)):
    """Public — minimal, sanitized promo code info for marketing display (the
    homepage FIRSTBITE banner). Returns null if the code doesn't exist, is
    disabled, or is outside its date window (checked in Central Time, same as
    checkout) — so the banner can hide itself, or describe the current tiers,
    the same way an admin editing the code in the promo panel would expect,
    without a second copy of the promo's details drifting out of sync in
    frontend source."""
    promo = db.query(PromoCodeModel).filter(
        PromoCodeModel.code == code.strip().upper(), PromoCodeModel.active == True
    ).first()
    if not promo:
        return None
    today_central = datetime.now(BAKERY_TIMEZONE).date()
    start = datetime.strptime(promo.start_date, "%Y-%m-%d").date()
    end   = datetime.strptime(promo.end_date, "%Y-%m-%d").date()
    if not (start <= today_central <= end):
        return None
    tiers = db.query(PromoCodeTierModel).filter(
        PromoCodeTierModel.promo_code_id == promo.id
    ).order_by(PromoCodeTierModel.id).all()
    return {
        "code": promo.code,
        "start_date": promo.start_date, "end_date": promo.end_date,
        "first_time_customers_only": promo.first_time_customers_only,
        "tiers": [
            {"qualifying_cookie_count": t.qualifying_cookie_count,
             "qualifying_price": t.qualifying_price, "free_cookie_count": t.free_cookie_count}
            for t in tiers
        ],
    }


# ── Customer Comments ("Leave a Little Love") ──────────────────────────────────
# Public homepage comment feature. No account required to submit — matches
# every other guest-facing form on the site (Contact, Catering) rather than
# gating on login. New comments start "pending" and only become publicly
# visible once an admin approves them via the endpoints below.

class CommentCreate(BaseModel):
    name: str
    comment: str
    rating: Optional[int] = None

def comment_to_public_dict(c: CommentModel) -> dict:
    """Only what's safe to show publicly — never exposes status or any
    internal/admin-only field."""
    return {"id": c.id, "name": c.name, "comment": c.comment, "rating": c.rating, "created_at": c.created_at}

def comment_to_admin_dict(c: CommentModel) -> dict:
    return {**comment_to_public_dict(c), "status": c.status}

@app.get("/comments")
def list_public_comments(db: Session = Depends(get_db)):
    """Approved comments only, newest first, capped so the homepage doesn't
    turn into an endless wall of text."""
    comments = (
        db.query(CommentModel)
        .filter(CommentModel.status == "approved")
        .order_by(CommentModel.id.desc())
        .limit(12)
        .all()
    )
    return [comment_to_public_dict(c) for c in comments]

@app.post("/comments")
def submit_comment(body: CommentCreate, db: Session = Depends(get_db)):
    name    = body.name.strip()
    comment = body.comment.strip()

    if not (2 <= len(name) <= 50):
        return {"error": "Name must be between 2 and 50 characters."}
    if not (3 <= len(comment) <= 500):
        return {"error": "Comment must be between 3 and 500 characters."}
    if body.rating is not None and not (1 <= body.rating <= 5):
        return {"error": "Rating must be between 1 and 5."}

    new_comment = CommentModel(
        name=name, comment=comment, rating=body.rating, status="pending",
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(new_comment)
    db.commit()
    db.refresh(new_comment)

    # Same fire-and-forget pattern as the new-order notification — never
    # raises, so a broken email setup can't block the customer's submission.
    send_branded_email(
        ADMIN_NOTIFICATION_EMAIL, "New comment awaiting approval - Bob's Cookies",
        "New Comment Submitted",
        f"<p><strong>{name}</strong> left a comment awaiting your approval:</p>"
        f"<p style='font-style:italic;'>“{comment}”</p>"
        + (f"<p>Rating: {body.rating}/5</p>" if body.rating else "")
        + "<p>Approve or reject it from the admin Comments panel.</p>",
    )

    return {"message": "Thanks for the love! Your comment was submitted and is awaiting approval.", "id": new_comment.id}

@app.get("/admin/comments")
def list_all_comments(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    comments = db.query(CommentModel).order_by(CommentModel.id.desc()).all()
    return [comment_to_admin_dict(c) for c in comments]

class CommentStatusUpdate(BaseModel):
    status: str  # "approved" | "rejected" | "pending"

@app.put("/admin/comments/{comment_id}/status")
def update_comment_status(comment_id: int, body: CommentStatusUpdate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    if body.status not in ("approved", "rejected", "pending"):
        return {"error": "Invalid status."}
    comment = db.query(CommentModel).filter(CommentModel.id == comment_id).first()
    if not comment:
        return {"error": "Comment not found"}
    comment.status = body.status
    db.commit()
    return {"message": f"Comment {body.status}."}

@app.delete("/admin/comments/{comment_id}")
def delete_comment(comment_id: int, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    comment = db.query(CommentModel).filter(CommentModel.id == comment_id).first()
    if not comment:
        return {"error": "Comment not found"}
    db.delete(comment)
    db.commit()
    return {"message": "Comment deleted"}


# ── Availability ───────────────────────────────────────────────────────────────

@app.get("/availability")
def get_availability(db: Session = Depends(get_db)):
    """Returns today's cookie availability — used by Menu and Bundles pages."""
    limit     = get_today_limit(db)
    remaining = max(0, limit.total_limit - limit.cookies_ordered)
    return {
        "is_open":        limit.is_open and remaining > 0,
        "remaining":      remaining,
        "total":          limit.total_limit,
        "cookies_ordered": limit.cookies_ordered,
        "date":           limit.date,
    }


# ── Bundles ────────────────────────────────────────────────────────────────────

def bundle_to_dict(bundle: BundleModel, db: Session) -> dict:
    flavors = db.query(SamplerFlavorModel).filter(
        SamplerFlavorModel.bundle_id == bundle.id
    ).all()
    return {
        "id": bundle.id, "name": bundle.name, "quantity": bundle.quantity,
        "price": bundle.price, "savings": bundle.savings,
        "description": bundle.description, "isActive": bundle.isActive,
        "isSpecial": bundle.isSpecial, "category": bundle.category,
        "badge": bundle.badge, "sort_order": bundle.sort_order,
        "sampler_flavors": [
            {"cookie_name": f.cookie_name, "quantity": f.quantity} for f in flavors
        ],
    }


# ── Pickup / Delivery Locations ─────────────────────────────────────────────────

def location_to_dict(location: PickupLocationModel) -> dict:
    return {
        "id": location.id, "name": location.name, "address": location.address,
        "notes": location.notes or "", "is_active": location.is_active,
        # None = this location uses the shared default slots, not its own.
        "time_slots": location.time_slots,
    }


def location_date_to_dict(d: LocationPickupDateModel) -> dict:
    return {
        "id": d.id, "location_id": d.location_id, "pickup_date": d.pickup_date,
        "is_active": d.is_active,
        # None = this date uses the location's own time_slots.
        "time_slots": d.time_slots,
    }


@app.get("/bundles")
def get_bundles(db: Session = Depends(get_db)):
    bundles = db.query(BundleModel).filter(BundleModel.isActive == True).order_by(
        BundleModel.sort_order, BundleModel.id
    ).all()
    return [bundle_to_dict(b, db) for b in bundles]


@app.get("/bundles/{bundle_id}")
def get_bundle(bundle_id: int, db: Session = Depends(get_db)):
    bundle = db.query(BundleModel).filter(BundleModel.id == bundle_id).first()
    if not bundle:
        return {"error": "Bundle not found"}
    return bundle_to_dict(bundle, db)


# ── Auth ───────────────────────────────────────────────────────────────────────

@app.post("/register")
@limiter.limit("5/minute")
def register(request: Request, user: User, db: Session = Depends(get_db)):
    # Terms acceptance is required to create an account
    if not user.termsAccepted:
        return {"error": "You must accept the Terms of Service to register"}

    # ── Input validation (SQL injection prevention) ────────────────────────────
    try:
        username_clean = validate_input(user.username, 50, "Username")
        email_clean    = validate_input(user.email,    255, "Email")
        phone_clean    = validate_input(str(user.phonenumber), 20, "Phone number")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    existing = db.query(UserModel).filter(UserModel.username == username_clean).first()
    if existing:
        return {"error": "Username already exists!"}

    if len(user.password) < MIN_PASSWORD_LENGTH:
        return {"error": f"Password must be at least {MIN_PASSWORD_LENGTH} characters long."}

    hashed = bcrypt.hashpw(user.password.encode("utf-8"), bcrypt.gensalt())

    referral_code = f"{user.username}{random.randint(1000, 9999)}"
    while db.query(UserModel).filter(UserModel.referral_code == referral_code).first():
        referral_code = f"{user.username}{random.randint(1000, 9999)}"

    db_user = UserModel(
        username=user.username, email=user.email,
        password=hashed.decode("utf-8"), phonenumber=user.phonenumber,
        birthday=user.birthday, referral_code=referral_code,
        created_at=datetime.now(timezone.utc).isoformat(),
        termsAccepted=True,
        marketingOptIn=user.marketingOptIn,
        termsAcceptedAt=datetime.now(timezone.utc).isoformat(),
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    # New accounts start at token_version=0
    token = create_token(db_user.username, getattr(db_user, "token_version", 0) or 0)
    return {"message": f"{db_user.username} registered!", "token": token, "username": db_user.username}


@app.post("/login")
@limiter.limit("10/minute")
def login(request: Request, data: LoginData, db: Session = Depends(get_db)):
    # Validate the identifier to reject SQL injection patterns
    try:
        identifier_clean = validate_input(data.identifier, 255, "Username or email")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    existing = db.query(UserModel).filter(
        (UserModel.username == identifier_clean) |
        (UserModel.email == identifier_clean)
    ).first()

    if not existing:
        # Logged under the typed identifier, not a real username — an
        # IP hitting many distinct unknown identifiers is the enumeration/
        # credential-stuffing pattern this is meant to make visible.
        log_action(db, identifier_clean, "login_failed_unknown_user", identifier_clean, request=request)
        return {"error": "User not found"}

    # ── Lockout check ──────────────────────────────────────────────────────────
    if existing.locked_until:
        locked_time = datetime.fromisoformat(existing.locked_until)
        if locked_time.tzinfo is None:
            locked_time = locked_time.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) < locked_time:
            total_secs  = (locked_time - datetime.now(timezone.utc)).seconds
            minutes_left = max(1, total_secs // 60)
            return {"error": f"Account locked. Try again in {minutes_left} minutes.", "locked": True}
        else:
            # Lock period has passed — reset automatically
            existing.locked_until          = None
            existing.failed_login_attempts = 0
            db.commit()

    # ── Password check ─────────────────────────────────────────────────────────
    if bcrypt.checkpw(data.password.encode("utf-8"), existing.password.encode("utf-8")):
        # Success — reset failure counter
        existing.failed_login_attempts = 0
        existing.locked_until          = None
        db.commit()

        # ── Admin accounts require a second factor before receiving a token ──
        if existing.isAdmin:
            code       = generate_2fa_code()
            expires_at = (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()

            # Invalidate any previous unused codes for this user
            db.query(TwoFactorCodeModel).filter(
                TwoFactorCodeModel.username == existing.username,
                TwoFactorCodeModel.used     == False,
            ).update({"used": True})

            db.add(TwoFactorCodeModel(
                username=existing.username,
                code=code,
                expires_at=expires_at,
                used=False,
            ))
            db.commit()

            # Send (or log) the code
            send_2fa_code(existing.username, existing.email, code)

            # Tell the frontend to show the 2FA verification screen.
            # No token is issued yet — the client must call /admin/verify-2fa next.
            return {
                "requires_2fa": True,
                "username":     existing.username,
                "message":      "Verification code sent to your admin email.",
            }

        # Regular users get a token immediately — include their current token_version
        tok_ver = getattr(existing, "token_version", 0) or 0
        token = create_token(existing.username, tok_ver)
        return {"message": "Login successful", "token": token, "username": existing.username}
    else:
        # Failed — increment counter and maybe lock
        existing.failed_login_attempts = (existing.failed_login_attempts or 0) + 1
        if existing.failed_login_attempts >= 5:
            lock_until             = datetime.now(timezone.utc) + timedelta(minutes=15)
            existing.locked_until  = lock_until.isoformat()
            db.commit()
            # Never log the attempted password itself — only that an
            # attempt happened and it was wrong.
            log_action(db, existing.username, "login_failed_account_locked", existing.username, request=request)
            return {"error": "Too many failed attempts. Account locked for 15 minutes.", "locked": True}
        remaining = 5 - existing.failed_login_attempts
        db.commit()
        log_action(db, existing.username, "login_failed_wrong_password", existing.username,
                   new_value=f"{remaining} attempts remaining", request=request)
        return {"error": f"Incorrect password. {remaining} attempts remaining.", "attempts_remaining": remaining}


@app.get("/me")
def me(token: str, db: Session = Depends(get_db)):
    # verify_token raises HTTP 401 (JSON) instead of crashing with a plain-text 500
    user = verify_token(token, db)
    return {
        "username":      user.username,
        "email":         user.email,
        "phonenumber":   user.phonenumber,
        "points":        user.points,
        "birthday":      user.birthday,
        "referral_code": user.referral_code,
        "isAdmin":       user.isAdmin,
    }


@app.put("/me/update")
def update_user(data: UpdateUser, token: str, db: Session = Depends(get_db)):
    # verify_token checks the session version — ensures this token is still valid
    user = verify_token(token, db)

    if data.email:
        try:
            user.email = validate_input(data.email, 255, "Email")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))

    if data.phonenumber:
        try:
            user.phonenumber = validate_input(data.phonenumber, 20, "Phone number")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))

    if data.password:
        hashed = bcrypt.hashpw(data.password.encode("utf-8"), bcrypt.gensalt())
        user.password             = hashed.decode("utf-8")
        user.password_changed_at  = datetime.now(timezone.utc).isoformat()
        # Increment token_version to invalidate all existing sessions.
        # The current user must log in again with the new password.
        current_ver       = getattr(user, "token_version", 0) or 0
        user.token_version = current_ver + 1

    db.commit()
    return {"message": "Profile updated"}


# ── Orders ─────────────────────────────────────────────────────────────────────

@app.post("/orders")
def place_order(order: BundleOrder, token: str, db: Session = Depends(get_db)):
    user     = verify_token(token, db)
    username = user.username
    total_cookies = sum(item.cookie_count for item in order.items)

    # ── Check daily availability ───────────────────────────────────────────────
    limit     = get_today_limit(db)
    remaining = limit.total_limit - limit.cookies_ordered
    if not limit.is_open or remaining <= 0:
        return {"error": "Sorry, we are sold out for today! Check back tomorrow."}
    if total_cookies > remaining:
        return {"error": f"Only {remaining} cookies remaining today. Please reduce your order."}

    # ── Generate unique order number ───────────────────────────────────────────
    order_num = generate_order_number(db)

    db_order = OrderModel(
        username=username, name=order.name, email=order.email,
        cookie="Bundle Order", quanity=str(total_cookies),
        instructions=order.instructions, status="Pending",
        delivery=order.delivery, address=order.address,
        pickup_time=order.pickup_time,
        order_number=order_num,
        created_at=datetime.now(timezone.utc).isoformat(),
        # Gift message fields
        is_gift=order.is_gift,
        gift_message=order.gift_message,
        gift_recipient=order.gift_recipient,
    )
    db.add(db_order)
    db.commit()
    db.refresh(db_order)

    for item in order.items:
        db.add(OrderItemModel(
            order_id=db_order.id, cookie_name=item.flavor,
            bundle_name=item.bundle_name, quantity=item.cookie_count,
            price=item.price, subtotal=item.price,
        ))

    # Award 30 points per cookie
    user         = db.query(UserModel).filter(UserModel.username == username).first()
    points_earned = total_cookies * 30
    award_points(db, user, points_earned)

    # Update daily cookie count
    limit.cookies_ordered += total_cookies
    db.commit()

    return {
        "message":      f"Order placed! You earned {points_earned} points!",
        "order_number": order_num,
        "points_earned": points_earned,
    }


@app.get("/orders/me")
def get_user_orders(token: str, db: Session = Depends(get_db)):
    user     = verify_token(token, db)
    username = user.username
    orders   = db.query(OrderModel).filter(OrderModel.username == username).all()
    result   = []
    for o in orders:
        items = db.query(OrderItemModel).filter(OrderItemModel.order_id == o.id).all()
        # Points earned mirrors the exact formula update_pickup_status uses
        # when it actually credits points (cookie count * 30) — only reported
        # once points_awarded is True, so this always matches the real balance
        # change rather than a pre-pickup guess.
        points_earned = int(o.quanity or 0) * 30 if o.points_awarded else None
        result.append({
            "id":             o.id,
            "order_number":   o.order_number,
            "status":         o.status or "Pending",
            "delivery":       o.delivery,
            "pickup_time":    o.pickup_time,
            "cookie":         o.cookie,
            "quanity":        o.quanity,
            "created_at":     o.created_at,
            "cancelled":      o.cancelled or False,
            "cancelled_at":   o.cancelled_at,
            "is_gift":        o.is_gift or False,
            "gift_recipient": o.gift_recipient,
            "gift_message":   o.gift_message,
            "pickup_status":  o.pickup_status or "pending",
            "total_paid":     o.total_due if o.total_due is not None else o.total_amount,
            "points_awarded": o.points_awarded or False,
            "points_earned":  points_earned,
            "items": [
                {"bundle_name": i.bundle_name, "flavor": i.cookie_name,
                 "price": i.price, "cookie_count": i.quantity}
                for i in items
            ],
        })
    return result


@app.get("/orders/{order_id}")
def get_single_order(order_id: int, token: str, db: Session = Depends(get_db)):
    user     = verify_token(token, db)
    username = user.username
    order    = db.query(OrderModel).filter(OrderModel.id == order_id).first()
    if not order:
        return {"error": "Order not found"}
    if order.username != username:
        return {"error": "Access denied"}
    items = db.query(OrderItemModel).filter(OrderItemModel.order_id == order.id).all()
    return {
        "id":           order.id,
        "order_number": order.order_number,
        "status":       order.status or "Pending",
        "delivery":     order.delivery,
        "pickup_time":  order.pickup_time,
        "created_at":   order.created_at,
        "items": [
            {"bundle_name": i.bundle_name, "flavor": i.cookie_name, "price": i.price}
            for i in items
        ],
    }


@app.put("/orders/{order_id}/cancel")
def cancel_order(order_id: int, token: str, db: Session = Depends(get_db)):
    """Customer cancels their own order within 1 hour of placing it."""
    user     = verify_token(token, db)
    username = user.username
    order    = db.query(OrderModel).filter(OrderModel.id == order_id).first()

    if not order:
        return {"error": "Order not found"}
    if order.username != username:
        return {"error": "Access denied"}
    if order.cancelled:
        return {"error": "This order is already cancelled."}
    if order.status in ["Baking", "Ready", "Delivered"]:
        return {"error": "Cannot cancel an order that is already being prepared."}

    # Check 1-hour cancellation window
    if order.created_at:
        order_time = datetime.fromisoformat(order.created_at)
        if order_time.tzinfo is None:
            order_time = order_time.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) - order_time > timedelta(hours=1):
            return {"error": "Orders can only be cancelled within 1 hour of placing."}

    # Remove the points that were awarded when the order was placed
    total_cookies = int(order.quanity or 0)
    user = db.query(UserModel).filter(UserModel.username == username).first()
    if user:
        user.points = max(0, user.points - total_cookies * 30)

    # Restore today's cookie count
    limit = get_today_limit(db)
    limit.cookies_ordered = max(0, limit.cookies_ordered - total_cookies)

    # If a reward code was applied to this order, reactivate it so the customer
    # can retry it on a new order — the discount was never actually used. Points
    # were already spent at claim time and stay spent; only the code itself is
    # restored, otherwise cancelling would refund the points AND leave the code
    # valid, granting the reward twice.
    redemption = db.query(RewardRedemptionModel).filter(
        RewardRedemptionModel.order_id == order.id,
        RewardRedemptionModel.used == True,
    ).first()
    if redemption:
        redemption.used     = False
        redemption.used_at  = None
        redemption.order_id = None

    order.cancelled   = True
    order.cancelled_at = datetime.now(timezone.utc).isoformat()
    order.status      = "Cancelled"
    db.commit()

    order_label = order.order_number or f"#{order.id}"
    return {"message": f"Order {order_label} cancelled. Your reward points have been restored."}


# ── Referral ───────────────────────────────────────────────────────────────────

@app.post("/referral/apply")
def apply_referral(referral_code: str, token: str, db: Session = Depends(get_db)):
    user     = verify_token(token, db)
    username = user.username
    referrer = db.query(UserModel).filter(UserModel.referral_code == referral_code).first()
    if not referrer:
        return {"error": "That referral code is not valid. Double check and try again!"}
    if referrer.username == username:
        return {"error": "You cannot use your own referral code!"}
    already_used = db.query(ReferralModel).filter(
        ReferralModel.referred_username == username
    ).first()
    if already_used:
        return {"error": "You have already used a referral code before."}
    current_user = db.query(UserModel).filter(UserModel.username == username).first()
    award_points(db, current_user, 100)
    award_points(db, referrer, 100, f"{username} used your referral code. You earned 100 bonus points!")
    db.add(ReferralModel(referrer_username=referrer.username, referred_username=username))
    db.commit()
    return {"message": f"Referral code accepted! You and {referrer.username} each earned 100 bonus points!"}


# ── Rewards ──────────────────────────────────────────────────────────────────────
@app.get("/rewards/tiers")
def get_reward_tiers():
    return [{"points": pts, **info} for pts, info in sorted(REWARD_TIERS.items())]


@app.post("/rewards/validate-code")
@limiter.limit("20/minute")
def validate_reward_code(request: Request, body: RewardCodeValidateRequest, token: str, db: Session = Depends(get_db)):
    """Live preview for the order form — shows the discount breakdown before
    checkout, without spending the code or creating an order. Uses the exact
    same math as create_checkout_session (calculate_order_totals), so the
    preview can never drift from what's actually charged at pickup."""
    user = verify_token(token, db)
    reward_code = body.reward_code.strip().upper()
    redemption, discount_cents, tax_cents, total_due_cents = calculate_order_totals(
        db, user, reward_code, body.subtotal_cents
    )
    return {
        "valid":            True,
        "reward_code":      redemption.code if redemption else None,
        "label":            redemption.reward_label if redemption else None,
        "subtotal":         body.subtotal_cents / 100,
        "discount_applied": discount_cents / 100,
        "tax":              tax_cents / 100,
        "total_due":        total_due_cents / 100,
    }


@app.post("/rewards/redeem")
def redeem_reward(body: RewardRedeemRequest, token: str, db: Session = Depends(get_db)):
    """Spends points on a reward tier and issues a single-use code to apply at checkout."""
    user = verify_token(token, db)
    tier = REWARD_TIERS.get(body.tier_points)
    if not tier:
        raise HTTPException(status_code=400, detail="Invalid reward tier")
    if user.points < body.tier_points:
        raise HTTPException(status_code=400, detail="Not enough points for this reward")

    user.points -= body.tier_points

    code = generate_reward_code()
    while db.query(RewardRedemptionModel).filter(RewardRedemptionModel.code == code).first():
        code = generate_reward_code()

    expires_at = (datetime.now(timezone.utc) + timedelta(days=REDEMPTION_EXPIRY_DAYS)).isoformat()
    redemption = RewardRedemptionModel(
        username=user.username, code=code, tier_points=body.tier_points,
        reward_type=tier["type"], reward_label=tier["label"], expires_at=expires_at,
    )
    db.add(redemption)
    db.commit()

    create_notification(
        db, user.username,
        f"You redeemed {tier['label']}! Use code {code} at checkout within {REDEMPTION_EXPIRY_DAYS} days.",
    )

    return {"message": f"Redeemed! Use code {code} at checkout.", "code": code, "label": tier["label"], "expires_at": expires_at}


@app.get("/rewards/my-redemptions")
def get_my_redemptions(token: str, db: Session = Depends(get_db)):
    user = verify_token(token, db)
    redemptions = (
        db.query(RewardRedemptionModel)
        .filter(RewardRedemptionModel.username == user.username)
        .order_by(RewardRedemptionModel.created_at.desc())
        .all()
    )
    now = datetime.now(timezone.utc)
    return [
        {
            "code": r.code, "label": r.reward_label, "used": r.used, "created_at": r.created_at,
            "expires_at": r.expires_at,
            "expired": bool(r.expires_at and not r.used and datetime.fromisoformat(r.expires_at) < now),
        }
        for r in redemptions
    ]


@app.get("/admin/rewards/redemptions")
def admin_get_redemptions(
    token:     str,
    username:  str = None,
    code:      str = None,
    status:    str = None,   # "used" | "unused" | "expired" (unused + past expiry)
    page:      int = 1,
    page_size: int = 20,
    db: Session = Depends(get_db),
):
    """Support/cost-tracking view of every reward code ever issued."""
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}

    query = db.query(RewardRedemptionModel)
    if username:
        query = query.filter(RewardRedemptionModel.username == username)
    if code:
        query = query.filter(RewardRedemptionModel.code == code.strip().upper())

    now = datetime.now(timezone.utc)

    def is_expired(r):
        return bool(r.expires_at and not r.used and datetime.fromisoformat(r.expires_at) < now)

    all_matching = query.all()
    if status == "used":
        all_matching = [r for r in all_matching if r.used]
    elif status == "unused":
        all_matching = [r for r in all_matching if not r.used and not is_expired(r)]
    elif status == "expired":
        all_matching = [r for r in all_matching if is_expired(r)]

    all_matching.sort(key=lambda r: r.id, reverse=True)
    total = len(all_matching)
    page_items = all_matching[(page - 1) * page_size: (page - 1) * page_size + page_size]

    # Cost estimate: for percent_off_capped tiers the actual discount varies per
    # order, so the cap (worst case) is used as a conservative upper bound.
    def tier_cost(r):
        tier = REWARD_TIERS.get(r.tier_points, {})
        return tier.get("cap", tier.get("value", 0))

    used_redemptions = [r for r in query.all() if r.used]
    summary = {
        "total_issued":            query.count(),
        "total_used":              len(used_redemptions),
        "total_unused_active":     len([r for r in query.all() if not r.used and not is_expired(r)]),
        "total_expired_unused":    len([r for r in query.all() if is_expired(r)]),
        "estimated_cost_redeemed": round(sum(tier_cost(r) for r in used_redemptions), 2),
    }

    return {
        "total":     total,
        "page":      page,
        "page_size": page_size,
        "summary":   summary,
        "redemptions": [
            {
                "id": r.id, "username": r.username, "code": r.code, "tier_points": r.tier_points,
                "label": r.reward_label, "used": r.used, "created_at": r.created_at,
                "expires_at": r.expires_at, "expired": is_expired(r),
                "used_at": r.used_at, "order_id": r.order_id,
            }
            for r in page_items
        ],
    }


# ── Notifications ──────────────────────────────────────────────────────────────

@app.get("/notifications")
def get_notifications(token: str, db: Session = Depends(get_db)):
    user     = verify_token(token, db)
    username = user.username
    notifs   = (
        db.query(NotificationModel)
        .filter(NotificationModel.username == username)
        .order_by(NotificationModel.id.desc())
        .limit(20)
        .all()
    )
    return [
        {"id": n.id, "message": n.message, "read": n.read, "created_at": n.created_at}
        for n in notifs
    ]


@app.put("/notifications/{notif_id}/read")
def mark_notification_read(notif_id: int, token: str, db: Session = Depends(get_db)):
    user     = verify_token(token, db)
    username = user.username
    notif    = db.query(NotificationModel).filter(
        NotificationModel.id == notif_id,
        NotificationModel.username == username,
    ).first()
    if notif:
        notif.read = True
        db.commit()
    return {"message": "Marked as read"}


@app.put("/notifications/read-all")
def mark_all_read(token: str, db: Session = Depends(get_db)):
    user     = verify_token(token, db)
    username = user.username
    db.query(NotificationModel).filter(
        NotificationModel.username == username,
        NotificationModel.read == False,
    ).update({"read": True})
    db.commit()
    return {"message": "All notifications marked as read"}


# ── Admin: Orders ──────────────────────────────────────────────────────────────

@app.get("/admin/orders")
def get_all_orders(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    orders = db.query(OrderModel).all()

    # Batch-fetch reward codes linked to these orders (avoids one query per
    # order) — shown alongside discount_applied/total_due so the admin knows
    # exactly what to charge on Square without doing mental math.
    order_ids = [o.id for o in orders]
    redemptions_by_order = {
        r.order_id: r.code
        for r in db.query(RewardRedemptionModel).filter(RewardRedemptionModel.order_id.in_(order_ids)).all()
    } if order_ids else {}

    # Batch-fetch phone numbers so the order list can show real contact info.
    usernames = list({o.username for o in orders})
    phone_by_username = {
        u.username: u.phonenumber
        for u in db.query(UserModel).filter(UserModel.username.in_(usernames)).all()
    } if usernames else {}

    # Batch-fetch locations — no FK constraint, so a deleted location just
    # means the lookup misses and the order shows no location (not a crash).
    location_ids = {o.location_id for o in orders if o.location_id}
    location_by_id = {
        l.id: {"id": l.id, "name": l.name, "address": l.address}
        for l in db.query(PickupLocationModel).filter(PickupLocationModel.id.in_(location_ids)).all()
    } if location_ids else {}

    result = []
    for o in orders:
        items = db.query(OrderItemModel).filter(OrderItemModel.order_id == o.id).all()
        result.append({
            "id":           o.id,
            "order_number": o.order_number,
            "username":     o.username,
            "name":         o.name,
            "email":        o.email,
            "phonenumber":  phone_by_username.get(o.username),
            "cookie":       o.cookie,
            "quanity":      o.quanity,
            "status":       o.status,
            "cancelled":    o.cancelled or False,
            "delivery":     getattr(o, "delivery", "pickup"),
            "pickup_time":  getattr(o, "pickup_time", ""),
            "created_at":   o.created_at,
            "payment_method":            getattr(o, "payment_method", "online"),
            "pickup_status":             getattr(o, "pickup_status", "pending"),
            "pickup_date":               getattr(o, "pickup_date", None),
            "pickup_time_window":        getattr(o, "pickup_time_window", None),
            "official_pickup_datetime":  getattr(o, "official_pickup_datetime", None),
            "total_due":                 getattr(o, "total_due", None),
            "discount_applied":          getattr(o, "discount_applied", 0.0),
            "reward_code":               redemptions_by_order.get(o.id),
            "location":                  location_by_id.get(o.location_id),
            "items": [
                {"bundle_name": i.bundle_name, "flavor": i.cookie_name,
                 "quantity": i.quantity, "price": i.price}
                for i in items
            ],
        })
    return result


@app.put("/admin/orders/{order_id}/status")
def update_order_status(order_id: int, update: OrderStatusUpdate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    if update.status not in VALID_STATUSES:
        return {"error": f"Invalid status. Use one of: {', '.join(VALID_STATUSES)}"}
    order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
    if not order:
        return {"error": "Order not found"}

    old_status   = order.status
    order.status = update.status
    order_label  = order.order_number or f"#{order.id}"
    # Audit: record the status transition
    log_action(db, admin.username, "order_status_update", order_label,
               old_value=old_status, new_value=update.status, request=request)

    # ── Create in-app notification for the customer ────────────────────────────
    # "Contacted" intentionally has no customer-facing notification or email —
    # it's an internal bookkeeping status for "we've reached out to arrange pickup".
    notif_messages = {
        "Baking":    f"Your order {order_label} is being baked right now! 🍪",
        "Ready":     f"Your order {order_label} is ready for pickup!",
        "Completed": f"Your order {order_label} is complete. Enjoy!",
    }
    push_titles = {
        "Baking":    "Your cookies are in the oven!",
        "Ready":     "Your order is ready!",
        "Completed": "Order complete!",
    }
    if update.status in notif_messages:
        msg = notif_messages[update.status]
        create_notification(db, order.username, msg)
        # Also fire a push notification to the customer's devices
        send_push_notification(db, order.username, push_titles[update.status], msg)

    # ── SendGrid emails for pickup-ready and completed ──────────────────────────
    if update.status == "Ready" and order.email:
        send_branded_email(
            order.email, "Your Bob's Cookies Order is Ready!", "Your order is ready!",
            f"<p>Hey {_esc(order.name)}, your order is ready for pickup! We will send you "
            f"pickup location details shortly. Thanks for your patience!</p>",
        )
    elif update.status == "Completed" and old_status != "Completed" and order.email:
        # Points are awarded elsewhere (Stripe /webhook, or the picked_up
        # transition for pay-at-pickup) — this email only reports them, it
        # never awards them. Only sent on the transition INTO Completed so an
        # admin re-saving the status doesn't email the customer twice.
        user = db.query(UserModel).filter(UserModel.username == order.username).first()
        order_total = order.total_amount if order.total_amount is not None else order.total_due

        if order.points_awarded:
            points_line = (
                f"You earned <strong>{int(order.quanity or 0) * 30} points</strong> "
                f"on this order."
            )
        else:
            # Pay-at-pickup order completed before it was marked picked_up —
            # points haven't been credited yet, so don't claim they have.
            points_line = "Your points for this order will be added once payment is collected."

        details = [f"<li>Order: <strong>{_esc(order_label)}</strong></li>"]
        if order_total is not None:
            details.append(f"<li>Order total: <strong>${order_total:,.2f}</strong></li>")
        details.append(f"<li>{points_line}</li>")
        if user:
            details.append(f"<li>Your points balance: <strong>{user.points:,} points</strong></li>")
            details.append(f"<li>{_esc(reward_progress_sentence(user.points or 0))}</li>")

        send_branded_email(
            order.email, "Thanks for your order - Bob's Cookies", "Thank you!",
            f"<p>Hey {_esc(order.name)}, thank you so much for your order! We hope you "
            f"enjoyed every bite.</p>"
            f"<ul style=\"padding-left:20px;margin:12px 0;\">{''.join(details)}</ul>"
            f"<p>We can't wait to see you again!</p>",
        )

    db.commit()
    return {"message": f"Order status updated to {update.status}", "status": update.status}


@app.put("/admin/orders/{order_id}/complete")
def mark_order_complete(order_id: int, token: str, db: Session = Depends(get_db)):
    """Legacy endpoint kept for backward compatibility."""
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
    if not order:
        return {"error": "Order not found"}
    order.status = "Completed"
    order_label  = order.order_number or f"#{order.id}"
    create_notification(db, order.username, f"Your order {order_label} is complete. Enjoy!")
    db.commit()
    return {"message": "Order marked as complete!"}


@app.patch("/admin/orders/{order_id}/status")
def update_pickup_status(order_id: int, update: PickupStatusUpdate, token: str, request: Request, db: Session = Depends(get_db)):
    """
    Pickup lifecycle: pending -> confirmed -> picked_up. Separate from
    PUT /admin/orders/{id}/status, which manages the bakery workflow field
    (Pending/Baking/Ready/...) — this one tracks pickup logistics.

    On transition to "confirmed": requires official_pickup_datetime (the real
    scheduled time, as opposed to the customer's pickup_date/pickup_time_window
    preference), and emails the customer a pickup-confirmed notice. The ~24hr
    reminder is sent later by job_pickup_reminder (APScheduler).

    On transition to "picked_up": marks payment collected, folds the reserved
    total_due into total_amount so revenue reports include this order, awards
    rewards points exactly once (guarded by points_awarded — this is the
    pay-at-pickup equivalent of what the Stripe webhook does for online
    orders), and marks any reward code used on this order as spent.
    """
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    if update.status not in VALID_PICKUP_STATUSES:
        return {"error": f"Invalid status. Use one of: {', '.join(VALID_PICKUP_STATUSES)}"}
    order = db.query(OrderModel).filter(OrderModel.id == order_id).first()
    if not order:
        return {"error": "Order not found"}

    if update.status == "confirmed":
        if not update.official_pickup_datetime:
            return {"error": "official_pickup_datetime is required to confirm an order"}
        try:
            official_dt = datetime.fromisoformat(update.official_pickup_datetime)
        except ValueError:
            return {"error": "Invalid official_pickup_datetime"}

    old_pickup_status   = order.pickup_status
    order.pickup_status = update.status
    order_label = order.order_number or f"#{order.id}"
    log_action(db, admin.username, "order_pickup_status_update", order_label,
               old_value=old_pickup_status, new_value=update.status, request=request)

    if update.status == "confirmed":
        order.official_pickup_datetime = update.official_pickup_datetime
        order.pickup_reminder_sent     = False  # reset in case this is a reschedule
        date_label = official_dt.strftime("%B %-d, %Y")
        time_label = official_dt.strftime("%-I:%M %p")
        send_branded_email(
            order.email, "Your Bob's Cookies pickup is confirmed!", "Pickup confirmed!",
            f"<p>Hey {_esc(order.name)}, your order is confirmed for pickup on {date_label} at "
            f"{time_label} in Starkville, MS. We can't wait for you to try your cookies!</p>",
        )

    if update.status == "picked_up":
        order.payment_status = "paid"
        if order.total_due is not None:
            order.total_amount = order.total_due

        # Award loyalty points exactly once, mirroring the webhook's formula.
        user = db.query(UserModel).filter(UserModel.username == order.username).first()
        if user and not order.points_awarded:
            points_earned = int(order.quanity or 0) * 30
            award_points(db, user, points_earned, f"You earned {points_earned} points for order {order_label}!")
            order.points_awarded = True

        # Spend any reward code linked to this order (see create_checkout_session,
        # which links it at reservation time but leaves it unused until now).
        redemption = db.query(RewardRedemptionModel).filter(
            RewardRedemptionModel.order_id == order.id,
            RewardRedemptionModel.used == False,
        ).first()
        if redemption:
            redemption.used    = True
            redemption.used_at = datetime.now(timezone.utc).isoformat()

    db.commit()
    return {"message": f"Order {order_label} status updated to {update.status}", "pickup_status": order.pickup_status}


# ── Admin: Daily Limit ─────────────────────────────────────────────────────────

@app.put("/admin/daily-limit")
def set_daily_limit(data: DailyLimitUpdate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    limit = get_today_limit(db)
    if data.total_limit is not None:
        limit.total_limit = data.total_limit
    if data.is_open is not None:
        limit.is_open = data.is_open
    db.commit()
    return {
        "message":      "Daily limit updated",
        "total_limit":  limit.total_limit,
        "is_open":      limit.is_open,
        "cookies_ordered": limit.cookies_ordered,
    }


# ── Admin: Pickup Settings ──────────────────────────────────────────────────────
# The ONE currently-active pickup date + list of selectable time slots.
# Replaces the old model where each customer picked their own preferred date
# — now the admin sets a single upcoming pickup date, and customers just pick
# a slot from the list. See create_checkout_session for how this combines
# with a customer's chosen slot into a real official_pickup_datetime.

@app.get("/pickup-settings")
def get_pickup_settings_public(db: Session = Depends(get_db)):
    """Public — the order form needs this before/without an admin session."""
    settings = get_pickup_settings(db)
    return {
        "next_pickup_date":     settings.next_pickup_date,
        "available_time_slots": settings.available_time_slots or [],
    }


@app.patch("/admin/pickup-settings")
def update_pickup_settings(data: PickupSettingsUpdate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}

    try:
        parsed_date = datetime.strptime(data.next_pickup_date, "%Y-%m-%d").date()
    except ValueError:
        return {"error": "Invalid next_pickup_date — use YYYY-MM-DD"}
    if parsed_date < datetime.now(BAKERY_TIMEZONE).date():
        return {"error": "next_pickup_date can't be in the past"}

    if not data.available_time_slots:
        return {"error": "At least one time slot is required"}

    # Validate every slot's start/end are real 24h times with end after start.
    # Structured hour/AM-PM pickers on the frontend make this basically
    # impossible to violate through the UI, but a direct API caller could.
    # build_time_slots also sorts chronologically — removes the whole "warn
    # if added out of order" problem by construction, not by policing input.
    built_slots, slot_error = build_time_slots(data.available_time_slots)
    if slot_error:
        return {"error": slot_error}

    settings = get_pickup_settings(db)
    old_date, old_slots = settings.next_pickup_date, settings.available_time_slots

    # ── Active-orders safety check ──────────────────────────────────────────
    # Changing or clearing the pickup date must NOT retroactively move orders
    # that customers already placed against the current date — each order
    # already stores its own pickup_date/time_window/official_pickup_datetime
    # snapshot at creation time, so this check is purely about warning the
    # admin, not about data correctness (existing orders are safe either way).
    date_changing = old_date and old_date != data.next_pickup_date
    if date_changing and not data.force:
        affected = db.query(OrderModel).filter(
            OrderModel.pickup_date == old_date,
            OrderModel.pickup_status.in_(["pending", "confirmed"]),
        ).count()
        if affected:
            return {
                "warning": (
                    f"{affected} order(s) are still pending pickup on {old_date}. "
                    f"Changing the date to {data.next_pickup_date} won't move those "
                    f"orders (they keep their original pickup time) — this only "
                    f"affects NEW orders. Continue?"
                ),
                "affected_order_count": affected,
            }

    settings.next_pickup_date     = data.next_pickup_date
    settings.available_time_slots = built_slots
    settings.updated_at           = datetime.now(timezone.utc).isoformat()
    db.commit()

    log_action(db, admin.username, "pickup_settings_update", "pickup_settings",
               old_value=f"{old_date} / {old_slots}", new_value=f"{settings.next_pickup_date} / {built_slots}",
               request=request)

    return {
        "message":               "Pickup settings updated",
        "next_pickup_date":      settings.next_pickup_date,
        "available_time_slots":  settings.available_time_slots,
    }


# ── Pickup / Delivery Locations ─────────────────────────────────────────────────
# "Deliver to one place" is just a location like any other here — no separate
# delivery-specific model. Time slots stay tied to the single global
# PickupSettingsModel above; every active location shares the same
# next_pickup_date/available_time_slots.

@app.get("/locations")
def get_active_locations(db: Session = Depends(get_db)):
    """Public — only active locations, for the order form."""
    locations = db.query(PickupLocationModel).filter(
        PickupLocationModel.is_active == True
    ).order_by(PickupLocationModel.name).all()
    return [location_to_dict(l) for l in locations]


@app.get("/admin/locations")
def get_all_locations(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    locations = db.query(PickupLocationModel).order_by(PickupLocationModel.id).all()
    return [location_to_dict(l) for l in locations]


@app.post("/admin/locations")
def add_location(location: PickupLocationCreate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    if not location.name.strip() or not location.address.strip():
        return {"error": "Name and address are required"}

    location_slots = None
    if location.time_slots:
        location_slots, slot_error = build_time_slots(location.time_slots)
        if slot_error:
            return {"error": slot_error}

    db_location = PickupLocationModel(
        name=location.name.strip(), address=location.address.strip(),
        notes=location.notes.strip(), is_active=location.is_active,
        time_slots=location_slots,
    )
    db.add(db_location)
    db.commit()
    db.refresh(db_location)

    log_action(db, admin.username, "location_added", db_location.name,
               new_value=db_location.address, request=request)
    return {"message": f"{db_location.name} added!", "id": db_location.id}


@app.patch("/admin/locations/{location_id}")
def edit_location(location_id: int, location: PickupLocationUpdate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_location = db.query(PickupLocationModel).filter(PickupLocationModel.id == location_id).first()
    if not db_location:
        return {"error": "Location not found"}

    old_active = db_location.is_active
    # time_slots needs validation/building, not a raw pass-through — handled
    # separately below. __fields_set__ (not just truthiness) distinguishes
    # "omitted, leave as-is" from "explicitly null/[], clear the override".
    updates = location.dict(exclude_unset=True, exclude={"time_slots"})
    if "name" in updates and not updates["name"].strip():
        return {"error": "Name cannot be empty"}
    if "address" in updates and not updates["address"].strip():
        return {"error": "Address cannot be empty"}
    for field, value in updates.items():
        setattr(db_location, field, value.strip() if isinstance(value, str) else value)

    if "time_slots" in location.__fields_set__:
        if not location.time_slots:   # None or [] -> clear the override, use the shared default
            db_location.time_slots = None
        else:
            built_slots, slot_error = build_time_slots(location.time_slots)
            if slot_error:
                return {"error": slot_error}
            db_location.time_slots = built_slots
    db.commit()

    # A pure active/inactive toggle gets its own clearer audit action label.
    if set(updates) == {"is_active"} and updates["is_active"] != old_active:
        log_action(db, admin.username, "location_toggled", db_location.name,
                   old_value=str(old_active), new_value=str(db_location.is_active), request=request)
    else:
        log_action(db, admin.username, "location_edited", db_location.name, request=request)
    return {"message": f"{db_location.name} updated!"}


@app.delete("/admin/locations/{location_id}")
def delete_location(location_id: int, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_location = db.query(PickupLocationModel).filter(PickupLocationModel.id == location_id).first()
    if not db_location:
        return {"error": "Location not found"}

    name = db_location.name
    # Orphaned date rows would just sit there unused (nothing queries them
    # without a valid location_id) — deleting them keeps the table tidy.
    db.query(LocationPickupDateModel).filter(LocationPickupDateModel.location_id == location_id).delete()
    db.delete(db_location)
    db.commit()
    log_action(db, admin.username, "location_deleted", name, request=request)
    return {"message": f"{name} deleted!"}


# ── Per-Location Pickup Dates ────────────────────────────────────────────────
# A location's date list is independent of every other location's — one spot
# can run multiple dates while another still just uses the shared global
# next_pickup_date (zero custom dates here = fall back entirely, same
# pattern as PickupLocationModel.time_slots). create_checkout_session
# resolves the 2-tier date fallback + 3-tier time-slot fallback together.

@app.get("/locations/{location_id}/dates")
def get_active_location_dates(location_id: int, db: Session = Depends(get_db)):
    """Public — active, upcoming dates only, for the order form's date picker."""
    today = datetime.now(BAKERY_TIMEZONE).date().isoformat()
    dates = db.query(LocationPickupDateModel).filter(
        LocationPickupDateModel.location_id == location_id,
        LocationPickupDateModel.is_active == True,
        LocationPickupDateModel.pickup_date >= today,
    ).order_by(LocationPickupDateModel.pickup_date).all()
    return [location_date_to_dict(d) for d in dates]


@app.get("/admin/locations/{location_id}/dates")
def get_all_location_dates(location_id: int, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    dates = db.query(LocationPickupDateModel).filter(
        LocationPickupDateModel.location_id == location_id
    ).order_by(LocationPickupDateModel.pickup_date).all()
    return [location_date_to_dict(d) for d in dates]


def _new_location_date_error(db: Session, location, pickup_date: str, is_active: bool) -> Optional[str]:
    """Validation shared by the single and bulk add-date endpoints. Returns an
    error message, or None if pickup_date can be added to this location."""
    try:
        parsed_date = datetime.strptime(pickup_date, "%Y-%m-%d").date()
    except ValueError:
        return f"Invalid pickup date {pickup_date!r} — use YYYY-MM-DD"
    if parsed_date < datetime.now(BAKERY_TIMEZONE).date():
        return f"{pickup_date} is in the past"
    if is_active:
        dup = db.query(LocationPickupDateModel).filter(
            LocationPickupDateModel.location_id == location.id,
            LocationPickupDateModel.pickup_date == pickup_date,
            LocationPickupDateModel.is_active == True,
        ).first()
        if dup:
            return f"{location.name} already has an active pickup date for {pickup_date}"
    return None


@app.post("/admin/locations/{location_id}/dates")
def add_location_date(location_id: int, data: LocationDateCreate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    location = db.query(PickupLocationModel).filter(PickupLocationModel.id == location_id).first()
    if not location:
        return {"error": "Location not found"}

    date_error = _new_location_date_error(db, location, data.pickup_date, data.is_active)
    if date_error:
        return {"error": date_error}

    date_slots = None
    if data.time_slots:
        date_slots, slot_error = build_time_slots(data.time_slots)
        if slot_error:
            return {"error": slot_error}

    db_date = LocationPickupDateModel(
        location_id=location_id, pickup_date=data.pickup_date,
        is_active=data.is_active, time_slots=date_slots,
    )
    db.add(db_date)
    db.commit()
    db.refresh(db_date)

    log_action(db, admin.username, "location_date_added", f"{location.name} / {data.pickup_date}", request=request)
    return {"message": f"Pickup date {data.pickup_date} added for {location.name}!", "id": db_date.id}


@app.post("/admin/locations/{location_id}/dates/bulk")
def add_location_dates_bulk(location_id: int, data: LocationDateBulkCreate, token: str, request: Request, db: Session = Depends(get_db)):
    """Adds several pickup dates to one location in a single request, all
    sharing the same is_active / time_slots. All-or-nothing: if any date is
    invalid, in the past, or already active here, nothing is saved and every
    problem is reported so the admin can fix them in one pass."""
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    location = db.query(PickupLocationModel).filter(PickupLocationModel.id == location_id).first()
    if not location:
        return {"error": "Location not found"}

    pickup_dates = sorted(set(data.pickup_dates))  # drop repeats within the request
    if not pickup_dates:
        return {"error": "Pick at least one date"}
    if len(pickup_dates) > MAX_BULK_LOCATION_DATES:
        return {"error": f"You can add up to {MAX_BULK_LOCATION_DATES} dates at once"}

    errors = [e for e in (_new_location_date_error(db, location, d, data.is_active) for d in pickup_dates) if e]
    if errors:
        return {"error": "No dates were added. " + "; ".join(errors)}

    date_slots = None
    if data.time_slots:
        date_slots, slot_error = build_time_slots(data.time_slots)
        if slot_error:
            return {"error": slot_error}

    for d in pickup_dates:
        db.add(LocationPickupDateModel(
            location_id=location_id, pickup_date=d,
            is_active=data.is_active, time_slots=date_slots,
        ))
    db.commit()

    log_action(db, admin.username, "location_date_added",
               f"{location.name} / {', '.join(pickup_dates)}", request=request)
    noun = "date" if len(pickup_dates) == 1 else "dates"
    return {"message": f"{len(pickup_dates)} pickup {noun} added for {location.name}!", "count": len(pickup_dates)}


@app.patch("/admin/locations/{location_id}/dates/{date_id}")
def edit_location_date(location_id: int, date_id: int, data: LocationDateUpdate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_date = db.query(LocationPickupDateModel).filter(
        LocationPickupDateModel.id == date_id, LocationPickupDateModel.location_id == location_id
    ).first()
    if not db_date:
        return {"error": "Pickup date not found"}

    provided = data.dict(exclude_unset=True, exclude={"time_slots"})
    if "pickup_date" in provided:
        try:
            parsed_date = datetime.strptime(provided["pickup_date"], "%Y-%m-%d").date()
        except ValueError:
            return {"error": "Invalid pickup_date — use YYYY-MM-DD"}
        if parsed_date < datetime.now(BAKERY_TIMEZONE).date():
            return {"error": "pickup_date can't be in the past"}

    new_date   = provided.get("pickup_date", db_date.pickup_date)
    new_active = provided.get("is_active", db_date.is_active)
    if new_active:
        dup = db.query(LocationPickupDateModel).filter(
            LocationPickupDateModel.location_id == location_id,
            LocationPickupDateModel.pickup_date == new_date,
            LocationPickupDateModel.is_active == True,
            LocationPickupDateModel.id != date_id,
        ).first()
        if dup:
            return {"error": f"This location already has another active pickup date for {new_date}"}

    for field, value in provided.items():
        setattr(db_date, field, value)

    if "time_slots" in data.__fields_set__:
        if not data.time_slots:   # None or [] -> fall back to the location's own time_slots
            db_date.time_slots = None
        else:
            built_slots, slot_error = build_time_slots(data.time_slots)
            if slot_error:
                return {"error": slot_error}
            db_date.time_slots = built_slots

    db.commit()
    log_action(db, admin.username, "location_date_edited", f"location #{location_id} / {db_date.pickup_date}", request=request)
    return {"message": "Pickup date updated!"}


@app.delete("/admin/locations/{location_id}/dates/{date_id}")
def delete_location_date(location_id: int, date_id: int, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_date = db.query(LocationPickupDateModel).filter(
        LocationPickupDateModel.id == date_id, LocationPickupDateModel.location_id == location_id
    ).first()
    if not db_date:
        return {"error": "Pickup date not found"}

    pickup_date = db_date.pickup_date
    db.delete(db_date)
    db.commit()
    log_action(db, admin.username, "location_date_deleted", f"location #{location_id} / {pickup_date}", request=request)
    return {"message": f"Pickup date {pickup_date} deleted!"}


# ── Admin: Users ───────────────────────────────────────────────────────────────

@app.get("/admin/users")
def get_all_users(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    users = db.query(UserModel).all()
    return [
        {
            "username":              u.username,
            "email":                 u.email,
            "phonenumber":           u.phonenumber,
            "points":                u.points,
            "isAdmin":               u.isAdmin,
            "failed_login_attempts": u.failed_login_attempts or 0,
            "locked_until":          u.locked_until,
        }
        for u in users
    ]


@app.get("/admin/users/search")
def search_user(query: str, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    user = db.query(UserModel).filter(
        (UserModel.username == query) |
        (UserModel.email == query) |
        (UserModel.phonenumber == query)
    ).first()
    if not user:
        return {"error": "User not found"}
    return {
        "username":              user.username,
        "email":                 user.email,
        "phonenumber":           user.phonenumber,
        "points":                user.points,
        "isAdmin":               user.isAdmin,
        "failed_login_attempts": user.failed_login_attempts or 0,
        "locked_until":          user.locked_until,
    }


@app.put("/admin/users/reset-password")
def reset_password(username: str, new_password: str, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    user = db.query(UserModel).filter(UserModel.username == username).first()
    if not user:
        return {"error": "User not found"}
    hashed = bcrypt.hashpw(new_password.encode("utf-8"), bcrypt.gensalt())
    user.password            = hashed.decode("utf-8")
    user.password_changed_at = datetime.now(timezone.utc).isoformat()
    # Increment version to invalidate all of this user's existing tokens
    current_ver       = getattr(user, "token_version", 0) or 0
    user.token_version = current_ver + 1
    db.commit()
    # Audit log
    log_action(db, admin.username, "password_reset", username, request=request)
    return {"message": f"Password reset for {username}!"}


@app.put("/admin/users/unlock")
def unlock_user(username: str, token: str, db: Session = Depends(get_db)):
    """Admin manually unlocks a locked account."""
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    user = db.query(UserModel).filter(UserModel.username == username).first()
    if not user:
        return {"error": "User not found"}
    user.failed_login_attempts = 0
    user.locked_until          = None
    db.commit()
    return {"message": f"{username} has been unlocked"}


# ── Admin: Image Upload ────────────────────────────────────────────────────────

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES     = 8 * 1024 * 1024   # 8MB

@app.post("/admin/upload-image")
async def upload_image(token: str, db: Session = Depends(get_db), file: UploadFile = File(...)):
    """
    Uploads an admin-provided image (cookie photo, etc.) to Cloudinary and
    returns its URL. The Admin Panel's image fields call this so admins can
    pick a file directly instead of hosting it somewhere and pasting a URL.
    """
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}

    if not (CLOUDINARY_CLOUD_NAME and CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET):
        return {"error": "Image upload isn't configured yet. Add CLOUDINARY_CLOUD_NAME, "
                          "CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to the backend environment."}

    if file.content_type not in ALLOWED_IMAGE_TYPES:
        return {"error": "Please upload a JPG, PNG, or WEBP image."}

    contents = await file.read()
    if len(contents) > MAX_IMAGE_BYTES:
        return {"error": "Image is too large (max 8MB)."}

    try:
        result = cloudinary.uploader.upload(
            contents,
            folder="bobs-cookies",
            resource_type="image",
            transformation=[{"width": 1000, "height": 1000, "crop": "limit", "quality": "auto"}],
        )
    except Exception as e:
        return {"error": f"Upload failed: {e}"}

    return {"url": result.get("secure_url")}


ALLOWED_VIDEO_TYPES = {"video/mp4", "video/quicktime", "video/webm"}
MAX_VIDEO_BYTES     = 50 * 1024 * 1024   # 50MB — comfortable for a short clip

@app.post("/admin/upload-video")
async def upload_video(token: str, db: Session = Depends(get_db), file: UploadFile = File(...)):
    """
    Uploads an admin-provided video clip (for the homepage TikTok section) to
    Cloudinary and returns its URL — same pattern as /admin/upload-image.
    """
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}

    if not (CLOUDINARY_CLOUD_NAME and CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET):
        return {"error": "Video upload isn't configured yet. Add CLOUDINARY_CLOUD_NAME, "
                          "CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to the backend environment."}

    if file.content_type not in ALLOWED_VIDEO_TYPES:
        return {"error": "Please upload an MP4, MOV, or WEBM video."}

    contents = await file.read()
    if len(contents) > MAX_VIDEO_BYTES:
        return {"error": "Video is too large (max 50MB)."}

    try:
        result = cloudinary.uploader.upload(
            contents,
            folder="bobs-cookies/tiktok",
            resource_type="video",
        )
    except Exception as e:
        return {"error": f"Upload failed: {e}"}

    return {"url": result.get("secure_url")}


@app.put("/admin/cookies/{cookie_id}/image")
def update_cookie_image(cookie_id: int, body: ImageUrlUpdate, token: str, db: Session = Depends(get_db)):
    """Sets a cookie's image field directly — used by the per-row upload
    button in the Admin Panel so a photo upload doesn't require opening the
    full edit form."""
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    cookie = db.query(CookieModel).filter(CookieModel.id == cookie_id).first()
    if not cookie:
        return {"error": "Cookie not found"}
    cookie.image = body.image_url
    if body.image_square_url:
        cookie.image_square = body.image_square_url
    db.commit()
    db.refresh(cookie)
    return {
        "id": cookie.id, "name": cookie.name, "description": cookie.description,
        "price": cookie.price, "instock": cookie.instock, "allergens": cookie.allergens,
        "image": cookie.image, "image_square": cookie.image_square, "is_featured": cookie.is_featured,
        "featured_tagline": cookie.featured_tagline,
    }


# ── Admin: Cookies ─────────────────────────────────────────────────────────────

@app.post("/admin/cookies")
def add_cookie(cookie: CookieCreate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_cookie = CookieModel(
        name=cookie.name, description=cookie.description, price=cookie.price,
        allergens=cookie.allergens, image=cookie.image, image_square=cookie.image_square,
        instock=cookie.instock,
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(db_cookie)
    db.commit()
    db.refresh(db_cookie)
    log_action(db, admin.username, "cookie_added", cookie.name, new_value=str(cookie.price), request=request)
    return {"message": f"{cookie.name} added to the menu!", "id": db_cookie.id}


@app.put("/admin/cookies/{cookie_id}")
def edit_cookie(cookie_id: int, cookie: CookieCreate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_cookie = db.query(CookieModel).filter(CookieModel.id == cookie_id).first()
    if not db_cookie:
        return {"error": "Cookie not found"}
    old_price = db_cookie.price
    db_cookie.name = cookie.name; db_cookie.description = cookie.description
    db_cookie.price = cookie.price; db_cookie.allergens = cookie.allergens
    db_cookie.image = cookie.image; db_cookie.image_square = cookie.image_square
    db_cookie.instock = cookie.instock
    db.commit()
    log_action(db, admin.username, "cookie_edited", cookie.name, old_value=str(old_price), new_value=str(cookie.price), request=request)
    return {"message": f"{cookie.name} updated!"}


@app.delete("/admin/cookies/{cookie_id}")
def delete_cookie(cookie_id: int, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_cookie = db.query(CookieModel).filter(CookieModel.id == cookie_id).first()
    if not db_cookie:
        return {"error": "Cookie not found"}
    cookie_name = db_cookie.name
    db.delete(db_cookie)
    db.commit()
    log_action(db, admin.username, "cookie_deleted", cookie_name, request=request)
    return {"message": "Cookie deleted successfully"}


# ── Admin: Bundles ─────────────────────────────────────────────────────────────

@app.get("/admin/bundles")
def get_all_bundles(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    bundles = db.query(BundleModel).order_by(BundleModel.sort_order, BundleModel.id).all()
    return [bundle_to_dict(b, db) for b in bundles]


@app.post("/admin/bundles")
def add_bundle(bundle: BundleCreate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_bundle = BundleModel(**bundle.dict())
    db.add(db_bundle)
    db.commit()
    db.refresh(db_bundle)
    return {"message": f"{bundle.name} added!", "id": db_bundle.id}


@app.put("/admin/bundles/{bundle_id}")
def edit_bundle(bundle_id: int, bundle: BundleCreate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_bundle = db.query(BundleModel).filter(BundleModel.id == bundle_id).first()
    if not db_bundle:
        return {"error": "Bundle not found"}
    for k, v in bundle.dict().items():
        setattr(db_bundle, k, v)
    db.commit()
    return {"message": f"{bundle.name} updated!"}


@app.delete("/admin/bundles/{bundle_id}")
def delete_bundle(bundle_id: int, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_bundle = db.query(BundleModel).filter(BundleModel.id == bundle_id).first()
    if not db_bundle:
        return {"error": "Bundle not found"}
    db.delete(db_bundle)
    db.commit()
    return {"message": "Bundle deleted"}


# ── Admin: Stats ───────────────────────────────────────────────────────────────

@app.get("/admin/stats")
def admin_stats(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}

    from database import OrderItemModel as OIM
    all_items      = db.query(OIM).all()
    all_orders     = db.query(OrderModel).all()
    all_users      = db.query(UserModel).all()
    order_created_at = {o.id: o.created_at for o in all_orders}

    total_revenue  = sum(i.subtotal or 0 for i in all_items)
    total_orders   = len(all_orders)
    total_customers = len(all_users)

    bundle_counts: dict = {}
    for i in all_items:
        if i.bundle_name:
            bundle_counts[i.bundle_name] = bundle_counts.get(i.bundle_name, 0) + 1

    most_popular    = max(bundle_counts, key=bundle_counts.get) if bundle_counts else "N/A"
    avg_order_value = (total_revenue / total_orders) if total_orders else 0.0

    now       = datetime.now(timezone.utc)
    today_str = now.date().isoformat()
    week_ago  = (now - timedelta(days=7)).isoformat()

    # Revenue is tracked per order ITEM (subtotal), but the date lives on the
    # parent ORDER — join through order_created_at instead of filtering items
    # directly, since OrderItemModel has no created_at of its own.
    week_revenue = sum(
        i.subtotal or 0 for i in all_items
        if order_created_at.get(i.order_id) and order_created_at[i.order_id] >= week_ago
    )
    today_revenue = sum(
        i.subtotal or 0 for i in all_items
        if order_created_at.get(i.order_id) and order_created_at[i.order_id][:10] == today_str
    )
    today_orders = sum(1 for o in all_orders if o.created_at and o.created_at[:10] == today_str)

    new_customers_this_week = sum(1 for u in all_users if u.created_at and u.created_at >= week_ago)

    return {
        "total_revenue":           round(total_revenue, 2),
        "week_revenue":            round(week_revenue, 2),
        "today_revenue":           round(today_revenue, 2),
        "total_orders":            total_orders,
        "today_orders":            today_orders,
        "most_popular":            most_popular,
        "avg_order_value":         round(avg_order_value, 2),
        "total_customers":         total_customers,
        "new_customers_this_week": new_customers_this_week,
    }


# ── Forgot / Reset Password ────────────────────────────────────────────────────

# ── Admin Two-Factor Authentication ───────────────────────────────────────────
# Only admin accounts go through this flow.
# Regular users log in directly without any extra step.

class TwoFactorVerify(BaseModel):
    username: str
    code: str


def generate_2fa_code() -> str:
    """Returns a cryptographically random 6-digit code as a zero-padded string."""
    return str(secrets.randbelow(1_000_000)).zfill(6)


def send_2fa_code(username: str, email: str, code: str):
    from sendgrid import SendGridAPIClient
    from sendgrid.helpers.mail import Mail
    sg = SendGridAPIClient(os.environ.get("SENDGRID_API_KEY"))
    message = Mail(
        from_email="noreply@bobscookiesco.com",
        to_emails=email,
        subject="Your Bob's Cookies admin verification code",
        html_content=f"<p>Your 2FA code is: <strong>{code}</strong></p>"
                     f"<p>It expires in 10 minutes.</p>",
    )
    sg.send(message)


@app.post("/admin/verify-2fa")
@limiter.limit("10/minute")
def verify_2fa(request: Request, data: TwoFactorVerify, db: Session = Depends(get_db)):
    """
    Step 2 of admin login: verify the 6-digit code.
    If valid, issue a JWT token.
    The code expires after 10 minutes and can only be used once.
    """
    # Find the most recent unused code for this username
    record = (
        db.query(TwoFactorCodeModel)
        .filter(
            TwoFactorCodeModel.username == data.username,
            TwoFactorCodeModel.used == False,
        )
        .order_by(TwoFactorCodeModel.id.desc())
        .first()
    )

    if not record:
        return {"error": "Invalid or expired verification code. Please log in again."}

    # Check expiry
    expires = datetime.fromisoformat(record.expires_at)
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > expires:
        return {"error": "Verification code has expired. Please log in again."}

    # Check the code matches (constant-time comparison via hmac to prevent timing attacks)
    import hmac
    if not hmac.compare_digest(record.code, data.code.strip()):
        record.failed_attempts = (record.failed_attempts or 0) + 1
        if record.failed_attempts >= MAX_2FA_ATTEMPTS:
            # Lock this code out entirely — even the correct code can no
            # longer be used against this row (matches login's "exhausted
            # attempts locks the account" behavior rather than just resetting
            # the counter), so the admin must log in again for a fresh code.
            record.used = True
            db.commit()
            log_action(db, data.username, "admin_2fa_locked", data.username, request=request)
            return {"error": "Too many incorrect attempts. Please log in again for a new code.", "locked": True}
        db.commit()
        remaining = MAX_2FA_ATTEMPTS - record.failed_attempts
        # Never log the attempted code itself — only that an attempt
        # happened and it was wrong.
        log_action(db, data.username, "admin_2fa_failed", data.username,
                   new_value=f"{remaining} attempts remaining", request=request)
        return {"error": f"Incorrect code. {remaining} attempt{'s' if remaining != 1 else ''} remaining."}

    # Mark the code as used so it cannot be reused
    record.used = True
    db.commit()

    # Retrieve the admin user and issue a full JWT
    user = db.query(UserModel).filter(UserModel.username == data.username).first()
    if not user or not user.isAdmin:
        return {"error": "Account not found."}

    tok_ver = getattr(user, "token_version", 0) or 0
    token = create_token(user.username, tok_ver)
    log_action(db, user.username, "admin_2fa_success", user.username, request=request)
    return {"message": "Verification successful", "token": token, "username": user.username}


def send_password_reset_email(email: str, token: str):
    from sendgrid import SendGridAPIClient
    from sendgrid.helpers.mail import Mail
    sg = SendGridAPIClient(os.environ.get("SENDGRID_API_KEY"))
    reset_url = f"{FRONTEND_URL}/reset-password?token={token}"
    message = Mail(
        from_email="noreply@bobscookiesco.com",
        to_emails=email,
        subject="Reset your Bob's Cookies password",
        html_content=f"<p>Click the link below to reset your password:</p>"
                     f"<p><a href=\"{reset_url}\">{reset_url}</a></p>"
                     f"<p>This link expires in 1 hour.</p>",
    )
    sg.send(message)


@app.post("/forgot-password")
def forgot_password(data: PasswordResetRequest, db: Session = Depends(get_db)):
    user = db.query(UserModel).filter(UserModel.email == data.email).first()
    if user:
        token  = secrets.token_urlsafe(32)
        expires = datetime.now(timezone.utc) + timedelta(hours=1)
        db.add(PasswordResetModel(
            email=data.email, reset_token=token,
            expires_at=expires.isoformat(), used=False,
        ))
        db.commit()
        send_password_reset_email(data.email, token)
    return {"message": "If that email is registered we sent you a reset link. Check your inbox!"}


@app.post("/reset-password")
def confirm_reset_password(data: PasswordResetConfirm, db: Session = Depends(get_db)):
    reset = db.query(PasswordResetModel).filter(
        PasswordResetModel.reset_token == data.token
    ).first()
    if not reset:
        return {"error": "This reset link is invalid. Please request a new one."}
    if reset.used:
        return {"error": "This reset link has already been used. Please request a new one."}
    expires = datetime.fromisoformat(reset.expires_at)
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > expires:
        return {"error": "This reset link has expired. Please request a new one."}
    user = db.query(UserModel).filter(UserModel.email == reset.email).first()
    if not user:
        return {"error": "Account not found."}
    hashed = bcrypt.hashpw(data.new_password.encode("utf-8"), bcrypt.gensalt())
    user.password            = hashed.decode("utf-8")
    user.password_changed_at = datetime.now(timezone.utc).isoformat()
    # Invalidate all existing sessions for this user
    current_ver       = getattr(user, "token_version", 0) or 0
    user.token_version = current_ver + 1
    reset.used         = True
    db.commit()
    return {"message": "Password reset successfully! You can now log in with your new password."}


# ── Cookie of the Week ─────────────────────────────────────────────────────────

@app.get("/featured")
def get_featured_cookie(db: Session = Depends(get_db)):
    """Returns the currently featured cookie (Cookie of the Week)."""
    cookie = db.query(CookieModel).filter(CookieModel.is_featured == True).first()
    if not cookie:
        return None
    return {
        "id": cookie.id, "name": cookie.name, "description": cookie.description,
        "price": cookie.price, "allergens": cookie.allergens, "image": cookie.image,
        "is_featured": cookie.is_featured, "featured_tagline": cookie.featured_tagline,
        "instock": cookie.instock,
    }


@app.put("/admin/cookies/{cookie_id}/feature")
def feature_cookie(cookie_id: int, body: FeatureBody, token: str, db: Session = Depends(get_db)):
    """Admin sets the Cookie of the Week. Automatically unfeatures all others."""
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}

    # Unfeature every cookie first so only one can be featured
    db.query(CookieModel).update({"is_featured": False, "featured_tagline": None})

    cookie = db.query(CookieModel).filter(CookieModel.id == cookie_id).first()
    if not cookie:
        return {"error": "Cookie not found"}

    cookie.is_featured      = True
    cookie.featured_tagline = body.tagline or None
    db.commit()
    return {"message": f"{cookie.name} is now the Cookie of the Week!"}


@app.put("/admin/cookies/{cookie_id}/unfeature")
def unfeature_cookie(cookie_id: int, token: str, db: Session = Depends(get_db)):
    """Admin removes the Cookie of the Week spotlight."""
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db.query(CookieModel).update({"is_featured": False, "featured_tagline": None})
    db.commit()
    return {"message": "Cookie of the Week cleared"}


# ── Fan Favorites (Home page carousel) ─────────────────────────────────────────

def fan_favorite_to_dict(f: FanFavoriteModel) -> dict:
    return {
        "id": f.id, "name": f.name, "description": f.description,
        "image": f.image, "image_square": f.image_square, "sort_order": f.sort_order,
    }


@app.get("/fan-favorites")
def get_fan_favorites(db: Session = Depends(get_db)):
    """Public — powers the rotating Fan Favorites carousel on the homepage."""
    favorites = db.query(FanFavoriteModel).order_by(
        FanFavoriteModel.sort_order, FanFavoriteModel.id
    ).all()
    return [fan_favorite_to_dict(f) for f in favorites]


@app.post("/admin/fan-favorites")
def add_fan_favorite(favorite: FanFavoriteCreate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_favorite = FanFavoriteModel(
        name=favorite.name, description=favorite.description,
        image=favorite.image, image_square=favorite.image_square, sort_order=favorite.sort_order,
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(db_favorite)
    db.commit()
    db.refresh(db_favorite)
    return {"message": f"{favorite.name} added to Fan Favorites!", "id": db_favorite.id}


@app.put("/admin/fan-favorites/{favorite_id}")
def edit_fan_favorite(favorite_id: int, favorite: FanFavoriteCreate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_favorite = db.query(FanFavoriteModel).filter(FanFavoriteModel.id == favorite_id).first()
    if not db_favorite:
        return {"error": "Fan favorite not found"}
    db_favorite.name         = favorite.name
    db_favorite.description  = favorite.description
    db_favorite.image        = favorite.image
    db_favorite.image_square = favorite.image_square
    db_favorite.sort_order   = favorite.sort_order
    db.commit()
    return {"message": f"{favorite.name} updated!"}


@app.put("/admin/fan-favorites/{favorite_id}/image")
def update_fan_favorite_image(favorite_id: int, body: ImageUrlUpdate, token: str, db: Session = Depends(get_db)):
    """Sets a fan favorite's image directly — used by the per-row upload
    button in the Admin Panel, same pattern as cookie photo uploads."""
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    favorite = db.query(FanFavoriteModel).filter(FanFavoriteModel.id == favorite_id).first()
    if not favorite:
        return {"error": "Fan favorite not found"}
    favorite.image = body.image_url
    if body.image_square_url:
        favorite.image_square = body.image_square_url
    db.commit()
    db.refresh(favorite)
    return fan_favorite_to_dict(favorite)


@app.delete("/admin/fan-favorites/{favorite_id}")
def delete_fan_favorite(favorite_id: int, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_favorite = db.query(FanFavoriteModel).filter(FanFavoriteModel.id == favorite_id).first()
    if not db_favorite:
        return {"error": "Fan favorite not found"}
    db.delete(db_favorite)
    db.commit()
    return {"message": "Fan favorite deleted"}


# ── TikTok Feed (Home page, below Fan Favorites) ────────────────────────────────
# Videos are the admin's own uploaded clips (Cloudinary, via /admin/upload-video
# below), not TikTok's oEmbed widget — testing that widget directly showed it
# exposes no play/pause/ended events and no JS API, so it can't be made to loop
# or restyled to match the site. A native <video loop autoplay> of the same
# clip the admin already posted to TikTok delivers both; tiktok_url is kept
# only as an optional "View on TikTok" link for likes/comments.

def tiktok_video_to_dict(v: TikTokVideoModel) -> dict:
    return {
        "id": v.id, "video_url": v.video_url, "photo_urls": v.photo_urls or [],
        "tiktok_url": v.tiktok_url, "caption": v.caption, "sort_order": v.sort_order,
    }


@app.get("/tiktok/feed")
def get_tiktok_feed(db: Session = Depends(get_db)):
    """Public — powers the homepage TikTok section."""
    videos = db.query(TikTokVideoModel).order_by(
        TikTokVideoModel.sort_order, TikTokVideoModel.id
    ).limit(6).all()
    return [tiktok_video_to_dict(v) for v in videos]


@app.get("/admin/tiktok")
def list_tiktok_videos(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    videos = db.query(TikTokVideoModel).order_by(
        TikTokVideoModel.sort_order, TikTokVideoModel.id
    ).all()
    return [tiktok_video_to_dict(v) for v in videos]


@app.post("/admin/tiktok")
def add_tiktok_video(video: TikTokVideoCreate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    if not video.video_url and not video.photo_urls:
        return {"error": "Upload a video file or at least one photo first."}
    db_video = TikTokVideoModel(
        video_url=video.video_url or None, photo_urls=video.photo_urls or None,
        tiktok_url=video.tiktok_url or None,
        caption=video.caption or None, sort_order=video.sort_order,
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(db_video)
    db.commit()
    db.refresh(db_video)
    return {"message": "Video added!", "id": db_video.id}


@app.put("/admin/tiktok/{video_id}")
def edit_tiktok_video(video_id: int, video: TikTokVideoCreate, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_video = db.query(TikTokVideoModel).filter(TikTokVideoModel.id == video_id).first()
    if not db_video:
        return {"error": "Video not found"}
    if not video.video_url and not video.photo_urls:
        return {"error": "A video file or at least one photo is required."}
    db_video.video_url  = video.video_url or None
    db_video.photo_urls = video.photo_urls or None
    db_video.tiktok_url = video.tiktok_url or None
    db_video.caption    = video.caption or None
    db_video.sort_order = video.sort_order
    db.commit()
    return {"message": "Video updated!"}


@app.delete("/admin/tiktok/{video_id}")
def delete_tiktok_video(video_id: int, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_video = db.query(TikTokVideoModel).filter(TikTokVideoModel.id == video_id).first()
    if not db_video:
        return {"error": "Video not found"}
    db.delete(db_video)
    db.commit()
    return {"message": "Video removed"}


# ── Catering Inquiries ─────────────────────────────────────────────────────────

def send_catering_notification(inquiry: CateringInquiryModel):
    from sendgrid import SendGridAPIClient
    from sendgrid.helpers.mail import Mail
    sg = SendGridAPIClient(os.environ.get("SENDGRID_API_KEY"))
    message = Mail(
        from_email="noreply@bobscookiesco.com",
        to_emails="bobscookies@gmail.com",
        subject=f"New catering inquiry from {inquiry.name}",
        html_content=f"<p>New catering inquiry from <strong>{_esc(inquiry.name)}</strong> "
                     f"&lt;{_esc(inquiry.email)}&gt;</p>"
                     f"<p>Event: {_esc(inquiry.event_type)} on {_esc(inquiry.event_date)} "
                     f"({_esc(inquiry.guests)} guests)</p>"
                     f"<p>Cookies needed: {_esc(inquiry.cookies_needed)}</p>"
                     f"<p>Flavors: {_esc(inquiry.flavors)}</p>"
                     f"<p>Special requests: {_esc(inquiry.special_requests) or 'None'}</p>",
    )
    sg.send(message)


@app.post("/catering")
def submit_catering(data: CateringInquiryCreate, db: Session = Depends(get_db)):
    """Saves a catering inquiry and emails Bob a notification."""
    inquiry = CateringInquiryModel(
        name=data.name, email=data.email, phone=data.phone,
        event_type=data.event_type, event_date=data.event_date,
        guests=data.guests, cookies_needed=data.cookies_needed,
        flavors=data.flavors, special_requests=data.special_requests,
        source=data.source,
        created_at=datetime.now(timezone.utc).isoformat(),
        status="New",
    )
    db.add(inquiry)
    db.commit()
    db.refresh(inquiry)

    send_catering_notification(inquiry)

    return {"message": "Thank you! We will be in touch within 24 hours."}


@app.get("/admin/catering")
def get_catering_inquiries(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    inquiries = db.query(CateringInquiryModel).order_by(CateringInquiryModel.id.desc()).all()
    return [
        {
            "id": i.id, "name": i.name, "email": i.email, "phone": i.phone,
            "event_type": i.event_type, "event_date": i.event_date,
            "guests": i.guests, "cookies_needed": i.cookies_needed,
            "flavors": i.flavors, "special_requests": i.special_requests,
            "source": i.source, "created_at": i.created_at, "status": i.status,
        }
        for i in inquiries
    ]


@app.put("/admin/catering/{inquiry_id}/status")
def update_catering_status(inquiry_id: int, status: str, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    inquiry = db.query(CateringInquiryModel).filter(CateringInquiryModel.id == inquiry_id).first()
    if not inquiry:
        return {"error": "Inquiry not found"}
    if status not in ["New", "Contacted", "Booked"]:
        return {"error": "Invalid status"}
    inquiry.status = status
    db.commit()
    return {"message": f"Status updated to {status}"}


# ── Push Notifications ─────────────────────────────────────────────────────────

@app.get("/push/vapid-public-key")
def get_vapid_public_key():
    """Returns the VAPID public key so the frontend can subscribe."""
    return {"key": VAPID_PUBLIC_KEY}


@app.post("/push/subscribe")
def push_subscribe(data: PushSubscriptionCreate, token: str, db: Session = Depends(get_db)):
    """Saves or updates a push subscription for the logged-in user."""
    user     = verify_token(token, db)
    username = user.username

    # Upsert: if this endpoint already exists, update it; otherwise create
    existing = db.query(PushSubscriptionModel).filter(
        PushSubscriptionModel.endpoint == data.endpoint
    ).first()
    if existing:
        existing.username = username
        existing.p256dh   = data.p256dh
        existing.auth     = data.auth
    else:
        db.add(PushSubscriptionModel(
            username=username,
            endpoint=data.endpoint,
            p256dh=data.p256dh,
            auth=data.auth,
        ))
    db.commit()
    return {"message": "Subscribed to push notifications"}


@app.delete("/push/unsubscribe")
def push_unsubscribe(endpoint: str, token: str, db: Session = Depends(get_db)):
    """Removes a push subscription for the logged-in user."""
    user     = verify_token(token, db)
    username = user.username
    db.query(PushSubscriptionModel).filter(
        PushSubscriptionModel.username == username,
        PushSubscriptionModel.endpoint == endpoint,
    ).delete()
    db.commit()
    return {"message": "Unsubscribed"}


# ── Admin Notifications ─────────────────────────────────────────────────────────
# The admin inbox: new orders, fraud/pending alerts, and the bake list / daily /
# weekly / monthly reports all post here. Powers the bell icon in the admin panel.

@app.get("/admin/notifications")
def get_admin_notifications(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    notifs = db.query(AdminNotificationModel).order_by(AdminNotificationModel.id.desc()).all()
    return [
        {"id": n.id, "type": n.type, "message": n.message,
         "is_read": n.is_read, "created_at": n.created_at}
        for n in notifs
    ]


@app.put("/admin/notifications/{notif_id}/read")
def mark_admin_notification_read(notif_id: int, token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    notif = db.query(AdminNotificationModel).filter(AdminNotificationModel.id == notif_id).first()
    if not notif:
        return {"error": "Notification not found"}
    notif.is_read = True
    db.commit()
    return {"message": "Marked as read"}


@app.put("/admin/notifications/read-all")
def mark_all_admin_notifications_read(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db.query(AdminNotificationModel).filter(
        AdminNotificationModel.is_read == False
    ).update({"is_read": True})
    db.commit()
    return {"message": "All notifications marked as read"}


@app.get("/admin/notifications/unread-count")
def get_admin_notifications_unread_count(token: str, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    count = db.query(AdminNotificationModel).filter(
        AdminNotificationModel.is_read == False
    ).count()
    return {"count": count}


# ── Audit Log (Security Feature 5) ────────────────────────────────────────────
# Read-only endpoint. There is intentionally NO delete endpoint.
# Audit logs are permanent records — even admins cannot remove entries.

@app.get("/admin/audit-logs")
def get_audit_logs(
    token:          str,
    action:         str = None,
    admin_username: str = None,
    start_date:     str = None,
    end_date:       str = None,
    page:           int = 1,
    page_size:      int = 20,
    db: Session = Depends(get_db),
):
    """
    Returns a paginated, filterable view of the audit log.
    Supports filtering by action type, admin username, and date range.
    """
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}

    query = db.query(AuditLog)

    if action:
        query = query.filter(AuditLog.action == action)
    if admin_username:
        query = query.filter(AuditLog.admin_username == admin_username)
    if start_date:
        # ISO date string comparison works on SQLite because timestamps are stored
        # as ISO strings in the same zero-padded format
        query = query.filter(AuditLog.timestamp >= start_date)
    if end_date:
        # Include everything up to the end of the specified day
        query = query.filter(AuditLog.timestamp <= end_date + "T23:59:59")

    total = query.count()
    logs  = (
        query
        .order_by(AuditLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "total":     total,
        "page":      page,
        "page_size": page_size,
        "logs": [
            {
                "id":             l.id,
                "admin_username": l.admin_username,
                "action":         l.action,
                "target":         l.target,
                "old_value":      l.old_value,
                "new_value":      l.new_value,
                "ip_address":     l.ip_address,
                "timestamp":      l.timestamp,
            }
            for l in logs
        ],
    }


# ════════════════════════════════════════════════════════════════════════════════
# STRIPE PAYMENT INTEGRATION
# ════════════════════════════════════════════════════════════════════════════════
#
# Payment flow:
#   1. Customer fills in their order form on the frontend.
#   2. Frontend calls POST /create-checkout-session.
#   3. This route creates a PENDING order in our DB (so we don't lose it if the
#      customer abandons the checkout page) and then creates a Stripe Checkout
#      Session.  It returns the Stripe-hosted checkout URL.
#   4. The frontend redirects the customer to that URL.
#   5. The customer pays on Stripe's secure hosted page (card, Cash App, etc.).
#   6. Stripe sends a signed webhook event to POST /webhook.
#   7. The webhook verifies the Stripe signature and marks the order as PAID,
#      then awards reward points to the customer.
#   8. Stripe also redirects the customer to /order-success.
#
# Why trust the webhook over the success URL?
#   The success URL can be manually typed by anyone — a bad actor could visit
#   /order-success?order_id=5 to claim an order was paid.  The webhook, on the
#   other hand, is sent directly from Stripe's servers and is protected by an
#   HMAC signature.  We only mark orders as "paid" inside the webhook.
#
# Test card numbers (Stripe test mode):
#   Success:           4242 4242 4242 4242
#   Card declined:     4000 0000 0000 0002
#   Requires 3D auth:  4000 0025 0000 3155
#   Use any future expiry date, any 3-digit CVV, and any ZIP code.
#
# To test webhooks locally, install the Stripe CLI and run:
#   stripe listen --forward-to localhost:8000/webhook
#   Copy the "whsec_..." secret it prints and put it in .env as STRIPE_WEBHOOK_SECRET.
# ════════════════════════════════════════════════════════════════════════════════


@app.post("/create-checkout-session")
async def create_checkout_session(
    request: Request,
    token: str,
    db: Session = Depends(get_db),
):
    """
    Step 1 of the Stripe flow.

    1. Verifies the customer's JWT token.
    2. Saves a PENDING order to the database immediately so we have a record
       even if the customer abandons the Stripe checkout page.
    3. Creates a Stripe Checkout Session with the order's line items.
    4. Returns the Stripe-hosted checkout URL for the frontend to redirect to.

    The order is marked "Pending Payment" at this stage.  It only becomes
    "Pending" (the bakery's normal workflow status) after the webhook confirms
    the payment was received.
    """
    # ── Authenticate the customer ─────────────────────────────────────────────
    user = verify_token(token, db)

    # ── Parse the request body ────────────────────────────────────────────────
    try:
        data = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid request body")

    items                = data.get("items", [])
    order_description    = data.get("description", "")
    customer_name        = data.get("name", "")
    customer_email       = data.get("email", "")
    special_instructions = data.get("instructions", "")
    delivery_method      = data.get("delivery_method", "pickup")
    delivery_address     = data.get("delivery_address", "")
    total_cookies        = data.get("total_cookies", 0)
    is_gift              = data.get("is_gift", False)
    gift_message         = data.get("gift_message", "")
    gift_recipient       = data.get("gift_recipient", "")
    referral_code        = data.get("referral_code", "")
    reward_code          = data.get("reward_code", "").strip().upper()
    # Stripe online checkout is retired — pay-at-pickup is the only order path
    # now, regardless of what the client sends. Kept as a variable (rather
    # than inlined) so the Stripe branch further down still reads naturally
    # as intact-but-unreachable code, not deleted.
    payment_method       = "pay_at_pickup"
    # Time slot chosen from the admin-set PickupSettingsModel — there's no
    # customer-chosen date anymore, only a slot within the one active
    # upcoming pickup date the admin has configured. Identified by its
    # unambiguous 24h "start" key (e.g. "13:00"), not its display label.
    time_slot_start      = data.get("time_slot_start", "")
    # Structured per-flavor breakdown (bundle_name, flavor, cookie_count, price).
    # Separate from `items` above (which is Stripe-formatted). Used so the bake
    # list and revenue reports can aggregate by flavor instead of parsing the
    # free-text order description.
    order_items          = data.get("order_items", [])
    location_id          = data.get("location_id")
    # Which LocationPickupDateModel row the customer chose — only required
    # when that location actually has active custom dates (see below).
    location_date_id     = data.get("location_date_id")
    promo_code           = data.get("promo_code", "").strip().upper()
    free_flavors         = [f.strip() for f in data.get("free_flavors", []) if str(f).strip()]

    if not items:
        raise HTTPException(status_code=400, detail="Cart is empty")
    if not customer_name or not customer_email:
        raise HTTPException(status_code=400, detail="Name and email are required")

    # ── Promo code (e.g. FIRSTBITE) ──────────────────────────────────────────
    # Only one code per order — reward_code (the existing loyalty system) and
    # promo_code are mutually exclusive, not stackable.
    if promo_code and reward_code:
        raise HTTPException(status_code=400, detail="Only one promo or reward code can be applied per order — please remove one and try again.")
    if promo_code:
        # Re-checked here in full even though the frontend already called
        # /promo/validate for the live preview — that preview never reserves
        # anything, so eligibility (especially "first-time customer", which
        # can change between preview and submit) must be re-verified against
        # the real order, not trusted from an earlier response. Any failure
        # here rejects the whole submission with the same message the preview
        # would have shown — it never silently drops the code and completes
        # the order anyway.
        promo, tier, eligible_flavors = _promo_code_check_eligibility(db, user, promo_code, order_items)
        if len(free_flavors) != tier.free_cookie_count:
            raise HTTPException(status_code=400, detail=f"Please choose {tier.free_cookie_count} free flavor(s) for {promo.code}.")
        for f in free_flavors:
            if f not in eligible_flavors:
                raise HTTPException(status_code=400, detail="Please choose a flavor that's actually in your qualifying box.")
        # The free line(s) are always built here from the validated flavors,
        # never trusted from client-submitted order_items — that's what makes
        # "limit free cookies to the tier's count" and "can't be applied more
        # than once" hold even against a tampered request, not just a
        # well-behaved frontend.
        free_bundle_name = _promo_free_bundle_name(promo.code)
        order_items = order_items + [
            {"bundle_name": free_bundle_name, "flavor": f, "cookie_count": 1, "price": 0.0}
            for f in free_flavors
        ]

    # ── Pickup/delivery location (required) ─────────────────────────────────────
    # Must be an active location — an admin deactivating a spot mid-order (rare,
    # but possible) shouldn't let a customer check out against a spot that's no
    # longer being used.
    if not location_id:
        raise HTTPException(status_code=400, detail="Please select a pickup location")
    location = db.query(PickupLocationModel).filter(
        PickupLocationModel.id == location_id, PickupLocationModel.is_active == True
    ).first()
    if not location:
        raise HTTPException(status_code=400, detail="That location is no longer available")

    # ── Pickup date + time slot (required) ─────────────────────────────────────
    # pickup_date is customer-chosen only when the location has its own
    # active custom dates; otherwise it's whatever the admin has set as the
    # shared global next pickup date. If nothing's configured either way,
    # ordering is effectively paused (matches the frontend's "Ordering
    # temporarily paused" state — this 400 is the server-side backstop).
    #
    # Time slots resolve in 3 tiers: the chosen date's own slots (if any) >
    # the location's own default slots (if any) > the shared global default.
    # An admin covering multiple spots isn't in two places at once, and may
    # not even run every location on the same dates.
    pickup_settings = get_pickup_settings(db)
    today = datetime.now(BAKERY_TIMEZONE).date().isoformat()
    active_location_dates = db.query(LocationPickupDateModel).filter(
        LocationPickupDateModel.location_id == location.id,
        LocationPickupDateModel.is_active == True,
        LocationPickupDateModel.pickup_date >= today,
    ).all()

    matched_date_row = None
    if active_location_dates:
        if not location_date_id:
            raise HTTPException(status_code=400, detail="Please select a pickup date")
        matched_date_row = next((d for d in active_location_dates if d.id == location_date_id), None)
        if not matched_date_row:
            raise HTTPException(status_code=400, detail="That pickup date is no longer available")
        pickup_date = matched_date_row.pickup_date
    else:
        pickup_date = pickup_settings.next_pickup_date

    effective_slots = (
        (matched_date_row.time_slots if matched_date_row else None)
        or location.time_slots
        or pickup_settings.available_time_slots
    )
    if not pickup_date or not effective_slots:
        raise HTTPException(status_code=400, detail="Ordering is temporarily paused — no pickup date is currently available")
    if not time_slot_start:
        raise HTTPException(status_code=400, detail="Please select a pickup time slot")
    matched_slot = next(
        (s for s in effective_slots if s["start"] == time_slot_start), None
    )
    if not matched_slot:
        raise HTTPException(status_code=400, detail="That time slot is no longer available")

    pickup_time_window = matched_slot["label"]  # human-readable snapshot, e.g. "1:00 PM - 2:00 PM"
    parsed_pickup_date = datetime.strptime(pickup_date, "%Y-%m-%d").date()

    # Combine the admin's pickup date with the slot's start time into a real
    # timestamp — this is what lets the order skip the old manual
    # "admin confirms later" step (see the payment_method branch below) and
    # unblocks job_pickup_reminder from firing on this order directly. Slots
    # are always valid 24h times by construction (validated in
    # PATCH /admin/pickup-settings), so this never fails to parse.
    slot_hour, slot_minute = parse_24h_time(matched_slot["start"])
    official_pickup_datetime = datetime.combine(
        parsed_pickup_date, dtime(slot_hour, slot_minute), tzinfo=BAKERY_TIMEZONE
    ).isoformat()

    # Legacy human-readable label — keeps every existing display/email that
    # reads order.pickup_time (admin panel, confirmation emails) meaningful
    # without needing to touch each of them individually.
    pickup_time = f"{parsed_pickup_date.strftime('%b %-d')} — {pickup_time_window}"

    # ── Build Stripe line items ───────────────────────────────────────────────
    # Each line item uses "price_data" so we don't need pre-created Stripe Products.
    # unit_amount is always in the SMALLEST currency unit (cents for USD).
    line_items = []
    for item in items:
        unit_amount = item.get("price_cents", 0)
        quantity    = item.get("quantity", 1)
        if unit_amount <= 0 or quantity <= 0:
            continue   # skip malformed items

        line_items.append({
            "price_data": {
                "currency":     "usd",
                "unit_amount":  unit_amount,
                "product_data": {
                    "name":        item.get("name", "Cookie Bundle"),
                    "description": item.get("description", ""),
                },
            },
            "quantity": quantity,
        })

    if not line_items:
        raise HTTPException(status_code=400, detail="No valid items in cart")

    # ── Reward code discount + tax + total due ─────────────────────────────────
    # The code was issued by POST /rewards/redeem when the customer spent
    # points on a tier. It's only marked "used" once payment is actually
    # collected (the pay-at-pickup admin action) — abandoning checkout leaves
    # the code valid to retry. Same calculation as the live preview in
    # /rewards/validate-code, via calculate_order_totals, so the two can't drift.
    subtotal_cents = sum(li["price_data"]["unit_amount"] * li["quantity"] for li in line_items)
    redemption, discount_cents, tax_cents, total_due_cents = calculate_order_totals(
        db, user, reward_code, subtotal_cents
    )

    # ── Create the pending order in our database FIRST ────────────────────────
    # We save it now (before redirecting) so:
    #  a) The order exists even if the customer abandons Stripe's checkout page.
    #  b) The order ID is available to embed in the Stripe session metadata and
    #     in the success/cancel redirect URLs.
    pending_order = OrderModel(
        username=user.username,
        name=customer_name,
        email=customer_email,
        cookie=order_description,
        quanity=str(total_cookies),
        instructions=special_instructions,
        status="Pending Payment",          # special pre-payment status
        payment_status="unpaid",
        delivery=delivery_method,
        address=delivery_address,
        delivery_method=delivery_method,
        delivery_address=delivery_address,
        pickup_time=pickup_time,
        payment_method=payment_method,
        pickup_date=pickup_date,
        pickup_time_window=pickup_time_window,
        official_pickup_datetime=official_pickup_datetime,
        # Skips the old "admin confirms later" step whenever the slot parsed
        # to a real timestamp above — see PATCH /admin/orders/{id}/status for
        # the fallback path when it didn't.
        pickup_status="confirmed" if official_pickup_datetime else "pending",
        order_number=generate_order_number(db),
        created_at=datetime.now(timezone.utc).isoformat(),
        is_gift=is_gift,
        gift_message=gift_message,
        gift_recipient=gift_recipient,
        # discount_applied/total_due are the reserved-at-order-time figures.
        # For Stripe orders, total_amount (set from Stripe's real amount_total
        # in the webhook) remains authoritative once payment is confirmed —
        # these are the pre-payment estimate. For pay-at-pickup orders, there
        # is no later Stripe confirmation, so total_due IS what's owed.
        discount_applied=discount_cents / 100,
        total_due=total_due_cents / 100,
        location_id=location.id,
    )
    db.add(pending_order)
    db.commit()
    db.refresh(pending_order)

    # ── Persist per-flavor line items ─────────────────────────────────────────
    # Needed for the bake list and revenue/flavor reports. Harmless if the order
    # is later abandoned (unpaid) — those rows just never get counted since the
    # reports filter by payment_status == "paid".
    for item in order_items:
        bundle_name  = item.get("bundle_name", "")
        flavor       = item.get("flavor", "")
        cookie_count = item.get("cookie_count", 0)
        price        = item.get("price", 0)
        if not bundle_name or cookie_count <= 0:
            continue
        db.add(OrderItemModel(
            order_id=pending_order.id, cookie_name=flavor,
            bundle_name=bundle_name, quantity=cookie_count,
            price=price, subtotal=price,
        ))
    db.commit()

    # ── Pay-at-pickup: skip Stripe, reserve the order instead ─────────────────
    # Always taken — payment_method is forced above since Stripe online
    # checkout is retired. No online payment is collected; the customer pays
    # in person at pickup, so there's nothing for Stripe (or its webhook) to
    # do here.
    if payment_method == "pay_at_pickup":
        pending_order.status = "Pending"
        # pickup_status was already set correctly at construction time above
        # ("confirmed" if the slot parsed to a real datetime, else "pending").
        # Link the code to this order now so PATCH .../status can find and
        # mark it used once payment is actually collected at pickup — it
        # stays unused (and re-enterable elsewhere) until then, same as the
        # Stripe path only marks a code used once the webhook confirms payment.
        if redemption:
            redemption.order_id = pending_order.id
        db.commit()

        # ── Initial reservation email ──────────────────────────────────────
        order_item_rows = db.query(OrderItemModel).filter(
            OrderItemModel.order_id == pending_order.id
        ).all()
        if order_item_rows:
            items_html = "".join(
                f"<li>{i.quantity}x {_esc(i.bundle_name)}"
                f"{f' ({_esc(i.cookie_name)})' if i.cookie_name and i.cookie_name != 'Mixed flavors' else ''}"
                f" — ${i.price:.2f}</li>"
                for i in order_item_rows
            )
        else:
            items_html = f"<li>{_esc(order_description)}</li>"
        discount_line = (
            f"Discount: -${discount_cents / 100:.2f}<br>" if discount_cents > 0 else ""
        )
        # The pickup date/slot is normally already known at order time (see
        # official_pickup_datetime above), so the reservation email states it
        # directly instead of the old "we'll reach out to confirm" framing —
        # that framing is now just the fallback for the rare unparseable-slot case.
        date_label = parsed_pickup_date.strftime("%B %-d, %Y")
        if official_pickup_datetime:
            pickup_intro = f"we received your order! Your pickup is scheduled for <strong>{date_label}, {pickup_time_window}</strong>"
            confirmation_message = f"Your order has been placed! Pickup is scheduled for {date_label}, {pickup_time_window}."
        else:
            pickup_intro = "we received your order and will reach out within 24 hours to confirm your pickup time"
            confirmation_message = "Your order has been placed! We will reach out within 24 hours to arrange your pickup."
        send_branded_email(
            pending_order.email, "Order Received - Bob's Cookies", "Order received!",
            f"<p>Hey {_esc(pending_order.name)}, {pickup_intro} in Starkville, MS.</p>"
            f"<p><strong>Pickup location:</strong> {location.name} — {location.address}"
            f"{f'<br><em>{location.notes}</em>' if location.notes else ''}</p>"
            f"<p><strong>Order Summary:</strong></p>"
            f"<ul>{items_html}</ul>"
            f"<p>Subtotal: ${subtotal_cents / 100:.2f}<br>"
            f"{discount_line}"
            f"Tax: ${tax_cents / 100:.2f}<br>"
            f"<strong>Total Due at Pickup: ${total_due_cents / 100:.2f}</strong></p>"
            f"<p>Payment is collected in person at pickup — card, chip, or swipe accepted.</p>",
        )

        # ── Admin notification email ────────────────────────────────────────
        # Same order details as the customer email above, reformatted for a
        # quick glance at the shop's inbox — enough to see what came in
        # without opening the admin panel. Reuses send_branded_email, which
        # already never raises (a SendGrid hiccup here can't affect the order
        # that was already committed above, or this response). There's no
        # retry loop in this endpoint and both emails fire exactly once per
        # request, so nothing here can double-send for a given order — the
        # only way to get two notifications is two actual orders (e.g. a
        # customer double-submitting), which is an existing, separate
        # question of order-creation idempotency, not an email bug.
        send_branded_email(
            ADMIN_NOTIFICATION_EMAIL, f"New Order {pending_order.order_number} - {pending_order.name}",
            "New Order Received",
            f"<p>New order <strong>{pending_order.order_number}</strong> just came in.</p>"
            f"<p><strong>Customer:</strong> {_esc(pending_order.name)}<br>"
            f"<strong>Email:</strong> {_esc(pending_order.email)}<br>"
            f"<strong>Phone:</strong> {_esc(user.phonenumber) or 'N/A'}</p>"
            f"<p><strong>Pickup location:</strong> {location.name} — {location.address}"
            f"{f'<br><em>{location.notes}</em>' if location.notes else ''}</p>"
            f"<p><strong>Pickup time:</strong> {date_label}, {pickup_time_window}</p>"
            f"<p><strong>Order Summary:</strong></p>"
            f"<ul>{items_html}</ul>"
            f"<p>Subtotal: ${subtotal_cents / 100:.2f}<br>"
            f"{discount_line}"
            f"Tax: ${tax_cents / 100:.2f}<br>"
            f"<strong>Total Due at Pickup: ${total_due_cents / 100:.2f}</strong></p>"
            + (f"<p><strong>Notes:</strong> {_esc(special_instructions)}</p>" if special_instructions else ""),
        )

        return {
            "pay_at_pickup":    True,
            "order_id":         pending_order.id,
            "order_number":     pending_order.order_number,
            "subtotal":         subtotal_cents / 100,
            "discount_applied": discount_cents / 100,
            "tax":              tax_cents / 100,
            "total_due":        total_due_cents / 100,
            "reward_code":      redemption.code if redemption else None,
            "pickup_date":      pickup_date,
            "time_slot":        pickup_time_window,
            "location_name":    location.name,
            "location_address": location.address,
            "message":          confirmation_message,
        }

    # ── Create the Stripe Checkout Session ────────────────────────────────────
    try:
        # Reward discount → Stripe coupon. Stripe checkout doesn't take a raw
        # dollar-off number, so a one-time coupon is created for exactly this
        # order's discount amount.
        discounts_param = None
        if discount_cents > 0:
            coupon = stripe.Coupon.create(
                amount_off=discount_cents, currency="usd", duration="once",
                name=redemption.reward_label,
            )
            discounts_param = [{"coupon": coupon.id}]

        session = stripe.checkout.Session.create(
            payment_method_types=["card", "cashapp"],
            # Apple Pay and Google Pay are automatically shown when the customer's
            # device and browser support them — no extra configuration needed.
            payment_method_options={
                "cashapp": {"setup_future_usage": None},
            },
            line_items=line_items,
            discounts=discounts_param,
            mode="payment",
            customer_email=customer_email,
            # success_url: where Stripe redirects after payment.
            # {CHECKOUT_SESSION_ID} is a Stripe template placeholder — it is NOT a
            # Python variable.  The doubled braces escape the f-string so Stripe
            # receives the literal text {CHECKOUT_SESSION_ID} and substitutes the
            # real session ID at redirect time.
            success_url=(
                f"{FRONTEND_URL}/order-success"
                f"?session_id={{CHECKOUT_SESSION_ID}}"
                f"&order_id={pending_order.id}"
            ),
            # cancel_url: where Stripe redirects if the customer clicks "Back".
            cancel_url=f"{FRONTEND_URL}/order",
            # metadata is stored on the Stripe session and returned in webhook events.
            # We store what we need to identify and update the order inside /webhook.
            metadata={
                "order_id":     str(pending_order.id),
                "username":     user.username,
                "order_number": pending_order.order_number,
                "referral_code": referral_code,
                "redemption_id": str(redemption.id) if redemption else "",
            },
        )
    except stripe.StripeError as e:
        # Roll back the pending order if Stripe fails so we don't have orphan records
        db.delete(pending_order)
        db.commit()
        raise HTTPException(status_code=500, detail=f"Stripe error: {str(e)}")

    # ── Store the Stripe session ID on the order ──────────────────────────────
    # This lets us look up the order if the webhook arrives before or after
    # the customer returns to /order-success.
    pending_order.stripe_session_id = session.id
    db.commit()

    return {"checkout_url": session.url}


def send_order_confirmation_email(db: Session, order: OrderModel, amount_total_cents: int):
    """Customer-facing 'Order Confirmed' email, sent right after Stripe payment succeeds."""
    total = amount_total_cents / 100
    items_line = order_items_summary(db, order.id, order.cookie)
    body = (
        f"<p>Hey {_esc(order.name)}, your order has been confirmed! We will reach out "
        f"within 24 hours to arrange your pickup in the Starkville MS area. "
        f"Thanks for ordering from Bob's Cookies!</p>"
        f"<p style=\"color:{_EMAIL_MUTED};margin-top:20px;\">"
        f"Order {order.order_number} &middot; {_esc(items_line)} &middot; Total: ${total:.2f}</p>"
    )
    send_branded_email(order.email, "Order Confirmed - Bob's Cookies", "Your order is confirmed!", body)


def send_admin_new_order_email(db: Session, order: OrderModel, amount_total_cents: int):
    """Full order details emailed to the shop's inbox for every new paid order."""
    total  = amount_total_cents / 100
    items_line = order_items_summary(db, order.id, order.cookie)
    user   = db.query(UserModel).filter(UserModel.username == order.username).first()
    phone  = user.phonenumber if user else "N/A"
    body = (
        f"<p>New order <strong>{order.order_number}</strong> just came in.</p>"
        f"<p><strong>Customer:</strong> {_esc(order.name)}<br>"
        f"<strong>Email:</strong> {_esc(order.email)}<br>"
        f"<strong>Phone:</strong> {_esc(phone)}</p>"
        f"<p><strong>Items:</strong> {_esc(items_line)}<br>"
        f"<strong>Quantity:</strong> {order.quanity} cookies<br>"
        f"<strong>Total:</strong> ${total:.2f}</p>"
        f"<p><strong>Pickup time:</strong> {_esc(order.pickup_time) or 'Not specified'}</p>"
        + (f"<p><strong>Notes:</strong> {_esc(order.instructions)}</p>" if order.instructions else "")
    )
    send_branded_email(
        ADMIN_NOTIFICATION_EMAIL,
        f"New Order {order.order_number} from {order.name}",
        "New Order Received",
        body,
    )


@app.post("/webhook")
async def stripe_webhook(
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Stripe webhook endpoint.

    Stripe calls this URL automatically after payment events.  We verify the
    signature using STRIPE_WEBHOOK_SECRET to ensure the request really came from
    Stripe (not from a bad actor spoofing the endpoint).

    CRITICAL: This is the ONLY place we mark an order as paid.
    We never trust the /order-success redirect URL for payment confirmation.

    To test locally:
        stripe listen --forward-to localhost:8000/webhook
        Copy the whsec_... secret into .env as STRIPE_WEBHOOK_SECRET.
    """
    # Stripe online checkout is retired — payment is collected in person
    # (Square) at pickup, so there's nothing here to confirm. Everything
    # below stays intact and unreachable, not deleted, in case Stripe
    # checkout is ever needed again.
    return {"status": "disabled", "reason": "stripe_checkout_retired"}

    payload    = await request.body()
    sig_header = request.headers.get("stripe-signature")

    if not sig_header:
        raise HTTPException(status_code=400, detail="Missing Stripe signature")

    # Verify the webhook signature — this is the HMAC proof that Stripe sent it
    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, STRIPE_WEBHOOK_SECRET
        )
    except ValueError:
        # Payload was not valid JSON or bytes
        raise HTTPException(status_code=400, detail="Invalid webhook payload")
    except stripe.SignatureVerificationError:
        # Signature did not match — do not process this event
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    # ── Handle checkout.session.completed ────────────────────────────────────
    # This event fires when the customer successfully completes payment on Stripe.
    if event["type"] == "checkout.session.completed":
        session       = event["data"]["object"]
        order_id      = session.get("metadata", {}).get("order_id")
        username      = session.get("metadata", {}).get("username")
        referral_code = session.get("metadata", {}).get("referral_code", "")
        redemption_id = session.get("metadata", {}).get("redemption_id", "")

        if not order_id:
            return {"status": "ignored"}   # event not related to our orders

        order = db.query(OrderModel).filter(
            OrderModel.id == int(order_id)
        ).first()

        if order:
            amount_total_cents = session.get("amount_total", 0)

            # Update order status — now moves into the normal bakery workflow
            order.status            = "Pending"
            order.payment_status    = "paid"
            order.stripe_payment_id = session.get("payment_intent")
            order.total_amount      = amount_total_cents / 100
            db.commit()

            # Email the customer their order confirmation
            if order.email:
                send_order_confirmation_email(db, order, amount_total_cents)

            # ── Admin: new order notification (in-app + email + browser push) ────
            order_label = order.order_number or f"#{order.id}"
            items_line  = order_items_summary(db, order.id, order.cookie)
            create_admin_notification(
                db, "new_order",
                f"New order {order_label} from {order.name} - {items_line} - "
                f"Total: ${order.total_amount:.2f}",
            )
            send_admin_new_order_email(db, order, amount_total_cents)
            send_admin_push(
                db, "New order received! 🍪",
                f"{order_label} from {order.name} - ${order.total_amount:.2f}",
            )

            # ── Fraud check: more than 3 orders from the same customer in 24h ────
            # Fires once, right when the count first crosses the threshold, so it
            # doesn't re-alert on every subsequent order from the same customer.
            if username:
                day_ago = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
                recent_order_count = db.query(OrderModel).filter(
                    OrderModel.username == username,
                    OrderModel.payment_status == "paid",
                    OrderModel.created_at >= day_ago,
                ).count()
                if recent_order_count == 4:
                    create_admin_notification(
                        db, "alert",
                        f"Unusual activity: {order.name} has placed {recent_order_count} "
                        f"orders in the last 24 hours. Review their account.",
                    )

            # Award loyalty points (30 per cookie) to the customer. Guarded by
            # points_awarded so this can't double-credit if an order is ever
            # also marked picked_up (see PATCH /admin/orders/{id}/status).
            user = db.query(UserModel).filter(
                UserModel.username == username
            ).first()
            if user and not order.points_awarded:
                points_earned = int(order.quanity or 0) * 30
                award_points(db, user, points_earned,
                             f"You earned {points_earned} points for order {order.order_number or f'#{order.id}'}!")
                order.points_awarded = True
                db.commit()

            # Apply referral code bonus if one was provided at checkout
            if referral_code and username:
                referrer = db.query(UserModel).filter(
                    UserModel.referral_code == referral_code
                ).first()
                already_used = db.query(ReferralModel).filter(
                    ReferralModel.referred_username == username
                ).first()
                if referrer and referrer.username != username and not already_used:
                    award_points(db, referrer, 100, f"{username} used your referral code. You earned 100 bonus points!")
                    if user:
                        award_points(db, user, 100)
                    db.add(ReferralModel(
                        referrer_username=referrer.username,
                        referred_username=username,
                    ))
                    db.commit()

            # Mark the reward redemption code as used, now that payment is confirmed
            if redemption_id:
                redemption = db.query(RewardRedemptionModel).filter(
                    RewardRedemptionModel.id == int(redemption_id)
                ).first()
                if redemption and not redemption.used:
                    redemption.used    = True
                    redemption.used_at = datetime.now(timezone.utc).isoformat()
                    redemption.order_id = order.id
                    db.commit()

            # Audit log — "system" as admin_username since no human triggered this
            log_action(
                db=db,
                admin_username="system",
                action="payment_received",
                target=order.order_number or f"#{order.id}",
                new_value=f"${(session.get('amount_total', 0) / 100):.2f}",
            )

    # Return 200 to acknowledge receipt — Stripe will retry if we return non-200
    return {"status": "success"}


# ══════════════════════════════════════════════════════════════════════════════
#  AUTOMATED REPORTING & SCHEDULED TASKS
# ══════════════════════════════════════════════════════════════════════════════
# Wired up to APScheduler at the bottom of this file. Each job opens its own DB
# session since it runs on a background thread, outside FastAPI's normal
# request/response dependency injection. Every job skips silently if there's
# nothing to report, per spec.

def _aggregate_flavors(db: Session, order_ids: list) -> dict:
    """Returns {flavor_name: total_quantity} across the given order ids."""
    if not order_ids:
        return {}
    rows = db.query(OrderItemModel.cookie_name, OrderItemModel.quantity).filter(
        OrderItemModel.order_id.in_(order_ids)
    ).all()
    counts: dict = {}
    for name, qty in rows:
        key = name or "Mixed flavors"
        counts[key] = counts.get(key, 0) + (qty or 0)
    return counts


def job_check_pending_orders():
    """Runs hourly. Flags orders that have sat in 'Pending' for 48+ hours
    without being marked as contacted."""
    db = SessionLocal()
    try:
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=48)).isoformat()
        stale_orders = db.query(OrderModel).filter(
            OrderModel.status == "Pending",
            OrderModel.payment_status == "paid",
            OrderModel.created_at <= cutoff,
            OrderModel.pending_alert_sent == False,
        ).all()
        for order in stale_orders:
            order_label = order.order_number or f"#{order.id}"
            create_admin_notification(
                db, "alert",
                f"Order {order_label} from {order.name} has been pending for 48 hours. "
                f"Don't forget to reach out!",
            )
            order.pending_alert_sent = True
        if stale_orders:
            db.commit()
    finally:
        db.close()


def job_bake_list():
    """Runs 8am daily. Aggregates cookie quantities across every paid order
    that hasn't been completed yet, so Bob knows what to bake today."""
    db = SessionLocal()
    try:
        open_orders = db.query(OrderModel).filter(
            OrderModel.payment_status == "paid",
            OrderModel.status.in_(["Pending", "Contacted", "Baking", "Ready"]),
        ).all()
        if not open_orders:
            return   # nothing to bake — skip

        order_ids     = [o.id for o in open_orders]
        flavor_counts = _aggregate_flavors(db, order_ids)

        if flavor_counts:
            top = sorted(flavor_counts.items(), key=lambda kv: -kv[1])
            lines         = "\n".join(f"- {qty}x {flavor}" for flavor, qty in top)
            html_lines    = "".join(f"<li>{qty}x {flavor}</li>" for flavor, qty in top)
            total_cookies = sum(flavor_counts.values())
        else:
            # Fallback for orders with no structured item data
            lines         = "\n".join(f"- {o.quanity}x {o.cookie}" for o in open_orders)
            html_lines    = "".join(f"<li>{o.quanity}x {o.cookie}</li>" for o in open_orders)
            total_cookies = sum(int(o.quanity or 0) for o in open_orders)

        message = (
            f"Good morning! Here is your bake list for today:\n{lines}\n"
            f"Total: {total_cookies} cookies across {len(open_orders)} orders"
        )
        create_admin_notification(db, "bake_list", message)

        email_body = (
            f"<p>Good morning! Here is your bake list for today:</p><ul>{html_lines}</ul>"
            f"<p>Total: {total_cookies} cookies across {len(open_orders)} orders</p>"
        )
        send_branded_email(ADMIN_NOTIFICATION_EMAIL, "Today's Bake List - Bob's Cookies",
                            "Today's Bake List", email_body)
    finally:
        db.close()


def job_daily_recap():
    """Runs 9pm daily. Summarizes today's orders, revenue, and flavor mix."""
    db = SessionLocal()
    try:
        now         = datetime.now(BAKERY_TIMEZONE)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        today_start_utc = today_start.astimezone(timezone.utc).isoformat()

        todays_orders = db.query(OrderModel).filter(
            OrderModel.payment_status == "paid",
            OrderModel.created_at >= today_start_utc,
        ).all()
        if not todays_orders:
            return   # nothing happened today — skip

        total_orders    = len(todays_orders)
        total_revenue   = sum(o.total_amount or 0 for o in todays_orders)
        pending_count   = sum(1 for o in todays_orders if o.status == "Pending")
        completed_count = sum(1 for o in todays_orders if o.status == "Completed")

        flavor_counts = _aggregate_flavors(db, [o.id for o in todays_orders])
        top_flavors   = sorted(flavor_counts.items(), key=lambda kv: -kv[1])[:5]
        flavor_lines  = "\n".join(f"- {qty}x {flavor}" for flavor, qty in top_flavors) or "- No flavor data"

        date_str = now.strftime("%B %d, %Y")
        message = (
            f"Daily Recap for {date_str}:\n"
            f"Total orders: {total_orders}\n"
            f"Total revenue: ${total_revenue:.2f}\n"
            f"Most ordered flavors:\n{flavor_lines}\n"
            f"Pending orders not yet contacted: {pending_count}\n"
            f"Completed orders: {completed_count}"
        )
        create_admin_notification(db, "daily_recap", message)

        email_body = (
            f"<p><strong>Total orders:</strong> {total_orders}<br>"
            f"<strong>Total revenue:</strong> ${total_revenue:.2f}<br>"
            f"<strong>Pending orders not yet contacted:</strong> {pending_count}<br>"
            f"<strong>Completed orders:</strong> {completed_count}</p>"
            f"<p><strong>Most ordered flavors:</strong></p><ul>"
            + "".join(f"<li>{qty}x {flavor}</li>" for flavor, qty in top_flavors) + "</ul>"
        )
        send_branded_email(ADMIN_NOTIFICATION_EMAIL, f"Bob's Cookies Daily Recap - {date_str}",
                            "Daily Recap", email_body)
    finally:
        db.close()


def job_weekly_report():
    """Runs Sunday 9pm. Summarizes the week (Mon-Sun) — revenue, flavors, new
    vs returning customers, comparison to last week, busiest day."""
    db = SessionLocal()
    try:
        now              = datetime.now(BAKERY_TIMEZONE)
        week_start       = (now - timedelta(days=now.weekday())).replace(
            hour=0, minute=0, second=0, microsecond=0)
        prev_week_start  = week_start - timedelta(days=7)
        week_start_utc      = week_start.astimezone(timezone.utc).isoformat()
        prev_week_start_utc = prev_week_start.astimezone(timezone.utc).isoformat()

        week_orders = db.query(OrderModel).filter(
            OrderModel.payment_status == "paid",
            OrderModel.created_at >= week_start_utc,
        ).all()
        if not week_orders:
            return   # no orders this week — skip

        prev_week_orders = db.query(OrderModel).filter(
            OrderModel.payment_status == "paid",
            OrderModel.created_at >= prev_week_start_utc,
            OrderModel.created_at < week_start_utc,
        ).all()

        total_orders  = len(week_orders)
        total_revenue = sum(o.total_amount or 0 for o in week_orders)
        prev_revenue  = sum(o.total_amount or 0 for o in prev_week_orders)

        flavor_counts = _aggregate_flavors(db, [o.id for o in week_orders])
        top_flavors   = sorted(flavor_counts.items(), key=lambda kv: -kv[1])[:5]

        # ── New vs returning customers ──────────────────────────────────────────
        new_customers, returning_customers = 0, 0
        for uname in {o.username for o in week_orders}:
            u = db.query(UserModel).filter(UserModel.username == uname).first()
            if u and u.created_at and u.created_at >= week_start_utc:
                new_customers += 1
            else:
                returning_customers += 1

        # ── Comparison to previous week ─────────────────────────────────────────
        if prev_revenue > 0:
            pct_change = ((total_revenue - prev_revenue) / prev_revenue) * 100
            comparison = f"{'up' if pct_change >= 0 else 'down'} {abs(pct_change):.0f}% vs last week"
        else:
            comparison = "no data from last week to compare"

        # ── Busiest day of the week ─────────────────────────────────────────────
        day_counts: dict = {}
        for o in week_orders:
            created = datetime.fromisoformat(o.created_at)
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            day_name = created.astimezone(BAKERY_TIMEZONE).strftime("%A")
            day_counts[day_name] = day_counts.get(day_name, 0) + 1
        busiest_day = max(day_counts, key=day_counts.get) if day_counts else "N/A"

        week_label   = week_start.strftime("%B %d, %Y")
        flavor_lines = "\n".join(f"- {qty}x {flavor}" for flavor, qty in top_flavors) or "- No flavor data"

        message = (
            f"Weekly Report - Week of {week_label}:\n"
            f"Total orders: {total_orders}\n"
            f"Total revenue: ${total_revenue:.2f} ({comparison})\n"
            f"Most popular flavors:\n{flavor_lines}\n"
            f"New customers: {new_customers}\n"
            f"Returning customers: {returning_customers}\n"
            f"Busiest day: {busiest_day}"
        )
        create_admin_notification(db, "weekly_report", message)

        email_body = (
            f"<p><strong>Total orders:</strong> {total_orders}<br>"
            f"<strong>Total revenue:</strong> ${total_revenue:.2f} ({comparison})<br>"
            f"<strong>New customers:</strong> {new_customers}<br>"
            f"<strong>Returning customers:</strong> {returning_customers}<br>"
            f"<strong>Busiest day:</strong> {busiest_day}</p>"
            f"<p><strong>Most popular flavors:</strong></p><ul>"
            + "".join(f"<li>{qty}x {flavor}</li>" for flavor, qty in top_flavors) + "</ul>"
        )
        send_branded_email(ADMIN_NOTIFICATION_EMAIL, f"Bob's Cookies Weekly Report - Week of {week_label}",
                            "Weekly Report", email_body)
    finally:
        db.close()


def job_monthly_report():
    """Runs on the last day of the month at 9pm. Summarizes the full month."""
    db = SessionLocal()
    try:
        now              = datetime.now(BAKERY_TIMEZONE)
        month_start      = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        month_start_utc  = month_start.astimezone(timezone.utc).isoformat()

        month_orders = db.query(OrderModel).filter(
            OrderModel.payment_status == "paid",
            OrderModel.created_at >= month_start_utc,
        ).all()
        if not month_orders:
            return   # no orders this month — skip

        total_orders     = len(month_orders)
        total_revenue    = sum(o.total_amount or 0 for o in month_orders)
        avg_order_value  = total_revenue / total_orders if total_orders else 0
        total_cookies    = sum(int(o.quanity or 0) for o in month_orders)
        # Points are awarded per cookie (30/cookie) at checkout time — see /webhook.
        total_points_given = total_cookies * 30

        flavor_counts = _aggregate_flavors(db, [o.id for o in month_orders])
        top_flavors   = sorted(flavor_counts.items(), key=lambda kv: -kv[1])[:5]

        # ── New customers this month ────────────────────────────────────────────
        new_customers = 0
        for uname in {o.username for o in month_orders}:
            u = db.query(UserModel).filter(UserModel.username == uname).first()
            if u and u.created_at and u.created_at >= month_start_utc:
                new_customers += 1

        # ── Busiest week of the month ───────────────────────────────────────────
        week_counts: dict = {}
        for o in month_orders:
            created = datetime.fromisoformat(o.created_at)
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            local    = created.astimezone(BAKERY_TIMEZONE)
            week_num = ((local.day - 1) // 7) + 1
            week_counts[week_num] = week_counts.get(week_num, 0) + 1
        busiest_week = max(week_counts, key=week_counts.get) if week_counts else None
        busiest_week_label = f"Week {busiest_week}" if busiest_week else "N/A"

        month_label  = month_start.strftime("%B %Y")
        flavor_lines = "\n".join(f"- {qty}x {flavor}" for flavor, qty in top_flavors) or "- No flavor data"

        message = (
            f"Monthly Report - {month_label}:\n"
            f"Total orders: {total_orders}\n"
            f"Total revenue: ${total_revenue:.2f}\n"
            f"Best selling flavors:\n{flavor_lines}\n"
            f"New customers: {new_customers}\n"
            f"Busiest week: {busiest_week_label}\n"
            f"Total rewards points given out: {total_points_given}\n"
            f"Average order value: ${avg_order_value:.2f}"
        )
        create_admin_notification(db, "monthly_report", message)

        email_body = (
            f"<p><strong>Total orders:</strong> {total_orders}<br>"
            f"<strong>Total revenue:</strong> ${total_revenue:.2f}<br>"
            f"<strong>New customers:</strong> {new_customers}<br>"
            f"<strong>Busiest week:</strong> {busiest_week_label}<br>"
            f"<strong>Total rewards points given out:</strong> {total_points_given}<br>"
            f"<strong>Average order value:</strong> ${avg_order_value:.2f}</p>"
            f"<p><strong>Best selling flavors:</strong></p><ul>"
            + "".join(f"<li>{qty}x {flavor}</li>" for flavor, qty in top_flavors) + "</ul>"
        )
        send_branded_email(ADMIN_NOTIFICATION_EMAIL, f"Bob's Cookies Monthly Report - {month_label}",
                            "Monthly Report", email_body)
    finally:
        db.close()


def job_reorder_reminder():
    """Runs daily 10am. Emails customers whose most recent paid order was
    placed exactly 30 days ago, inviting them back."""
    db = SessionLocal()
    try:
        today       = datetime.now(BAKERY_TIMEZONE).date()
        target_date = today - timedelta(days=30)

        usernames = [row[0] for row in db.query(OrderModel.username).filter(
            OrderModel.payment_status == "paid"
        ).distinct().all()]

        sent_count = 0
        for uname in usernames:
            # Only the customer's MOST RECENT paid order matters — if that one
            # is 30 days old today, they haven't ordered again since.
            last_order = db.query(OrderModel).filter(
                OrderModel.username == uname,
                OrderModel.payment_status == "paid",
            ).order_by(OrderModel.created_at.desc()).first()

            if not last_order or last_order.reorder_reminder_sent:
                continue

            order_date = datetime.fromisoformat(last_order.created_at)
            if order_date.tzinfo is None:
                order_date = order_date.replace(tzinfo=timezone.utc)
            order_local_date = order_date.astimezone(BAKERY_TIMEZONE).date()

            if order_local_date == target_date:
                send_branded_email(
                    last_order.email, "We miss you at Bob's Cookies!", "We miss you!",
                    f"<p>Hey {last_order.name}, it's been a while since your last order! "
                    f"Come back and treat yourself. Your rewards points are waiting for you.</p>",
                )
                last_order.reorder_reminder_sent = True
                sent_count += 1

        if sent_count:
            db.commit()
            create_admin_notification(
                db, "reorder", f"Sent {sent_count} reorder reminder email(s) to customers today.",
            )
    finally:
        db.close()


def job_reward_expiry_reminder():
    """Runs daily. Notifies customers whose claimed-but-unused reward code
    expires in REDEMPTION_REMINDER_DAYS_BEFORE days, so it doesn't lapse
    silently. Each redemption is only reminded once (expiry_reminder_sent)."""
    db = SessionLocal()
    try:
        today        = datetime.now(BAKERY_TIMEZONE).date()
        target_date  = today + timedelta(days=REDEMPTION_REMINDER_DAYS_BEFORE)

        candidates = db.query(RewardRedemptionModel).filter(
            RewardRedemptionModel.used == False,
            RewardRedemptionModel.expiry_reminder_sent == False,
            RewardRedemptionModel.expires_at.isnot(None),
        ).all()

        sent_count = 0
        for redemption in candidates:
            expires_at = datetime.fromisoformat(redemption.expires_at)
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            expires_local_date = expires_at.astimezone(BAKERY_TIMEZONE).date()

            if expires_local_date == target_date:
                create_notification(
                    db, redemption.username,
                    f"Your reward code {redemption.code} ({redemption.reward_label}) expires in "
                    f"{REDEMPTION_REMINDER_DAYS_BEFORE} days — use it before it lapses!",
                )
                redemption.expiry_reminder_sent = True
                sent_count += 1

        if sent_count:
            db.commit()
            create_admin_notification(
                db, "reward_expiry", f"Sent {sent_count} reward-code expiry reminder(s) to customers today.",
            )
    finally:
        db.close()


def job_pickup_reminder():
    """Runs hourly (needs finer granularity than a daily date match, since
    official_pickup_datetime is a specific time, not just a day). Emails
    customers whose confirmed order's official pickup time is within the next
    24 hours. Each order is only reminded once (pickup_reminder_sent)."""
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)

        candidates = db.query(OrderModel).filter(
            OrderModel.pickup_status == "confirmed",
            OrderModel.pickup_reminder_sent == False,
            OrderModel.official_pickup_datetime.isnot(None),
        ).all()

        sent_count = 0
        for order in candidates:
            official_dt = datetime.fromisoformat(order.official_pickup_datetime)
            if official_dt.tzinfo is None:
                official_dt = official_dt.replace(tzinfo=timezone.utc)

            hours_until = (official_dt - now).total_seconds() / 3600
            if 0 < hours_until <= 24:
                local_dt   = official_dt.astimezone(BAKERY_TIMEZONE)
                time_label = local_dt.strftime("%-I:%M %p")
                send_branded_email(
                    order.email, "Your Bob's Cookies pickup is tomorrow!", "See you soon!",
                    f"<p>Hey {_esc(order.name)}, just a reminder that your cookie order is ready for "
                    f"pickup tomorrow at {time_label}. See you soon!</p>",
                )
                order.pickup_reminder_sent = True
                sent_count += 1

        if sent_count:
            db.commit()
            create_admin_notification(
                db, "pickup_reminder", f"Sent {sent_count} pickup reminder email(s) to customers.",
            )
    finally:
        db.close()


# ── APScheduler wiring ──────────────────────────────────────────────────────────
scheduler = BackgroundScheduler(timezone=BAKERY_TIMEZONE)


@app.on_event("startup")
def start_scheduler():
    if scheduler.running:
        return
    scheduler.add_job(job_check_pending_orders, CronTrigger(minute=0),
                       id="pending_check", replace_existing=True)
    scheduler.add_job(job_bake_list, CronTrigger(hour=8, minute=0),
                       id="bake_list", replace_existing=True)
    scheduler.add_job(job_daily_recap, CronTrigger(hour=21, minute=0),
                       id="daily_recap", replace_existing=True)
    scheduler.add_job(job_weekly_report, CronTrigger(day_of_week="sun", hour=21, minute=0),
                       id="weekly_report", replace_existing=True)
    scheduler.add_job(job_monthly_report, CronTrigger(day="last", hour=21, minute=0),
                       id="monthly_report", replace_existing=True)
    scheduler.add_job(job_reorder_reminder, CronTrigger(hour=10, minute=0),
                       id="reorder_reminder", replace_existing=True)
    scheduler.add_job(job_reward_expiry_reminder, CronTrigger(hour=9, minute=30),
                       id="reward_expiry_reminder", replace_existing=True)
    scheduler.add_job(job_pickup_reminder, CronTrigger(minute=15),
                       id="pickup_reminder", replace_existing=True)
    scheduler.start()


@app.on_event("shutdown")
def stop_scheduler():
    if scheduler.running:
        scheduler.shutdown(wait=False)


@app.get("/order-success")
def order_success(
    order_id: int,
    token: str,
    db: Session = Depends(get_db),
):
    """
    Returns order details for the success page.

    The frontend calls this after Stripe redirects the customer back.
    We verify the token to ensure only the customer who placed the order
    can view its details.

    Note: points are awarded inside the webhook, not here.  By the time the
    customer lands on this page the webhook may or may not have already arrived.
    We show what we have and the order history page will reflect the final state.
    """
    user  = verify_token(token, db)
    order = db.query(OrderModel).filter(
        OrderModel.id       == order_id,
        OrderModel.username == user.username,
    ).first()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    return {
        "order_number":   order.order_number,
        "status":         order.status,
        "payment_status": order.payment_status,
        "cookie":         order.cookie,
        "quanity":        order.quanity,
        "name":           order.name,
        "email":          order.email,
        "instructions":   order.instructions,
        "delivery_method": order.delivery_method or order.delivery,
        "is_gift":        order.is_gift or False,
        "gift_recipient": order.gift_recipient,
        "points_earned":  int(order.quanity or 0) * 30,
        "reward_progress": reward_progress(
            (user.points or 0) + (0 if order.points_awarded else int(order.quanity or 0) * 30)
        ),
    }
