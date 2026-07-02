from fastapi import FastAPI, Depends, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

# ── Stripe ─────────────────────────────────────────────────────────────────────
# Install with: pip install stripe
# NEVER hardcode keys — they are loaded from the .env file at startup.
# Use TEST keys (sk_test_...) during development.
# Only switch to live keys (sk_live_...) when going to production.
import stripe
from pydantic import BaseModel
import bcrypt
from jose import jwt
from datetime import datetime, timedelta, timezone
from typing import Optional, List
import random
import secrets
import os

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from database import (
    AuditLog,
    CookieModel, ReferralModel,
    BundleModel, OrderItemModel, SamplerFlavorModel,
    SessionLocal, UserModel, OrderModel,
    PasswordResetModel, DailyLimitModel, NotificationModel,
    TwoFactorCodeModel, CateringInquiryModel, PushSubscriptionModel,
    generate_order_number, get_today_limit,
)
import json
from sqlalchemy.orm import Session

# SECRET_KEY must be set in .env — there is intentionally no insecure default here.
# Generate one with: python -c "import secrets; print(secrets.token_hex(32))"
SECRET_KEY           = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY environment variable is not set. "
                       "Add it to your .env file before starting the server.")

# ── Stripe configuration ───────────────────────────────────────────────────────
# stripe.api_key authenticates every Stripe API call made by this backend.
# STRIPE_WEBHOOK_SECRET is used to verify that webhook events actually came from
# Stripe's servers and were not forged by a bad actor hitting /webhook directly.
stripe.api_key           = os.getenv("STRIPE_SECRET_KEY", "")
STRIPE_WEBHOOK_SECRET    = os.getenv("STRIPE_WEBHOOK_SECRET", "")

# Base URL of the React frontend — used to build the Stripe success/cancel redirect URLs
FRONTEND_URL             = os.getenv("FRONTEND_URL", "http://localhost:5173")

# ── Frontend URL (used in CSP connect-src) ────────────────────────────────────
# This allows the browser to make API calls back to this backend from the frontend.
FRONTEND_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")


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
_CORS_ORIGINS_STR    = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
CORS_ORIGINS         = [o.strip() for o in _CORS_ORIGINS_STR.split(",")]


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
    instock: bool = True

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

class DailyLimitUpdate(BaseModel):
    total_limit: Optional[int] = None
    is_open: Optional[bool] = None

VALID_STATUSES = ["Pending", "Baking", "Ready", "Delivered"]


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
    ip = request.client.host if (request and request.client) else "unknown"
    db.add(AuditLog(
        admin_username=admin_username,
        action=action,
        target=target,
        old_value=str(old_value) if old_value is not None else None,
        new_value=str(new_value) if new_value is not None else None,
        ip_address=ip,
    ))
    db.commit()


def send_push_notification(db: Session, username: str, title: str, body: str):
    """
    Sends a Web Push notification to all registered devices for a user.
    Silently skips if VAPID keys are not configured.
    Removes expired subscriptions (HTTP 410 Gone) automatically.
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

    payload = json.dumps({"title": title, "body": body, "icon": "/icon-192.png"})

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


# ── Public ─────────────────────────────────────────────────────────────────────

@app.get("/")
def home():
    return {"message": "Welcome to Bob's Cookies"}


@app.get("/cookies")
def cookies(db: Session = Depends(get_db)):
    return db.query(CookieModel).all()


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
        "badge": bundle.badge,
        "sampler_flavors": [
            {"cookie_name": f.cookie_name, "quantity": f.quantity} for f in flavors
        ],
    }


@app.get("/bundles")
def get_bundles(db: Session = Depends(get_db)):
    bundles = db.query(BundleModel).filter(BundleModel.isActive == True).all()
    return [bundle_to_dict(b, db) for b in bundles]


@app.get("/bundles/{bundle_id}")
def get_bundle(bundle_id: int, db: Session = Depends(get_db)):
    bundle = db.query(BundleModel).filter(BundleModel.id == bundle_id).first()
    if not bundle:
        return {"error": "Bundle not found"}
    return bundle_to_dict(bundle, db)


# ── Auth ───────────────────────────────────────────────────────────────────────

@app.post("/register")
def register(user: User, db: Session = Depends(get_db)):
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
def login(data: LoginData, db: Session = Depends(get_db)):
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
            return {"error": "Too many failed attempts. Account locked for 15 minutes.", "locked": True}
        remaining = 5 - existing.failed_login_attempts
        db.commit()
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
    user.points  += points_earned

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
            "items": [
                {"bundle_name": i.bundle_name, "flavor": i.cookie_name, "price": i.price}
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
    current_user.points += 100
    referrer.points     += 100
    db.add(ReferralModel(referrer_username=referrer.username, referred_username=username))
    db.commit()
    return {"message": f"Referral code accepted! You and {referrer.username} each earned 100 bonus points!"}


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
    result = []
    for o in orders:
        items = db.query(OrderItemModel).filter(OrderItemModel.order_id == o.id).all()
        result.append({
            "id":           o.id,
            "order_number": o.order_number,
            "username":     o.username,
            "name":         o.name,
            "email":        o.email,
            "cookie":       o.cookie,
            "quanity":      o.quanity,
            "status":       o.status,
            "cancelled":    o.cancelled or False,
            "delivery":     getattr(o, "delivery", "pickup"),
            "pickup_time":  getattr(o, "pickup_time", ""),
            "created_at":   o.created_at,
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
    notif_messages = {
        "Baking":    f"Your order {order_label} is being baked right now! 🍪",
        "Ready":     f"Your order {order_label} is ready for pickup!",
        "Delivered": f"Your order {order_label} has been delivered. Enjoy!",
    }
    push_titles = {
        "Baking":    "Your cookies are in the oven!",
        "Ready":     "Your order is ready!",
        "Delivered": "Order delivered!",
    }
    if update.status in notif_messages:
        msg = notif_messages[update.status]
        create_notification(db, order.username, msg)
        # Also fire a push notification to the customer's devices
        send_push_notification(db, order.username, push_titles[update.status], msg)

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
    order.status = "Delivered"
    order_label  = order.order_number or f"#{order.id}"
    create_notification(db, order.username, f"Your order {order_label} has been delivered. Enjoy!")
    db.commit()
    return {"message": "Order marked as complete!"}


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


# ── Admin: Cookies ─────────────────────────────────────────────────────────────

@app.post("/admin/cookies")
def add_cookie(cookie: CookieCreate, token: str, request: Request, db: Session = Depends(get_db)):
    admin = require_admin(token, db)
    if not admin:
        return {"error": "Access denied"}
    db_cookie = CookieModel(
        name=cookie.name, description=cookie.description, price=cookie.price,
        allergens=cookie.allergens, image=cookie.image, instock=cookie.instock,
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
    db_cookie.image = cookie.image; db_cookie.instock = cookie.instock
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
    return [bundle_to_dict(b, db) for b in db.query(BundleModel).all()]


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
    total_revenue  = sum(i.subtotal or 0 for i in all_items)
    total_orders   = len(all_orders)
    total_customers = len(all_users)

    bundle_counts: dict = {}
    for i in all_items:
        if i.bundle_name:
            bundle_counts[i.bundle_name] = bundle_counts.get(i.bundle_name, 0) + 1

    most_popular    = max(bundle_counts, key=bundle_counts.get) if bundle_counts else "N/A"
    avg_order_value = (total_revenue / total_orders) if total_orders else 0.0

    week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    new_customers_this_week = sum(1 for u in all_users if u.created_at and u.created_at >= week_ago)

    return {
        "total_revenue":           round(total_revenue, 2),
        "week_revenue":            round(total_revenue, 2),
        "today_revenue":           round(total_revenue, 2),
        "total_orders":            total_orders,
        "today_orders":            total_orders,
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
def verify_2fa(data: TwoFactorVerify, db: Session = Depends(get_db)):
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
        return {"error": "Incorrect code. Please try again."}

    # Mark the code as used so it cannot be reused
    record.used = True
    db.commit()

    # Retrieve the admin user and issue a full JWT
    user = db.query(UserModel).filter(UserModel.username == data.username).first()
    if not user or not user.isAdmin:
        return {"error": "Account not found."}

    tok_ver = getattr(user, "token_version", 0) or 0
    token = create_token(user.username, tok_ver)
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


# ── Catering Inquiries ─────────────────────────────────────────────────────────

def send_catering_notification(inquiry: CateringInquiryModel):
    from sendgrid import SendGridAPIClient
    from sendgrid.helpers.mail import Mail
    sg = SendGridAPIClient(os.environ.get("SENDGRID_API_KEY"))
    message = Mail(
        from_email="noreply@bobscookiesco.com",
        to_emails="bobscookies@gmail.com",
        subject=f"New catering inquiry from {inquiry.name}",
        html_content=f"<p>New catering inquiry from <strong>{inquiry.name}</strong> "
                     f"&lt;{inquiry.email}&gt;</p>"
                     f"<p>Event: {inquiry.event_type} on {inquiry.event_date} "
                     f"({inquiry.guests} guests)</p>"
                     f"<p>Cookies needed: {inquiry.cookies_needed}</p>"
                     f"<p>Flavors: {inquiry.flavors}</p>"
                     f"<p>Special requests: {inquiry.special_requests or 'None'}</p>",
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
    pickup_time          = data.get("pickup_time", "")
    referral_code        = data.get("referral_code", "")

    if not items:
        raise HTTPException(status_code=400, detail="Cart is empty")
    if not customer_name or not customer_email:
        raise HTTPException(status_code=400, detail="Name and email are required")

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
        order_number=generate_order_number(db),
        created_at=datetime.now(timezone.utc).isoformat(),
        is_gift=is_gift,
        gift_message=gift_message,
        gift_recipient=gift_recipient,
    )
    db.add(pending_order)
    db.commit()
    db.refresh(pending_order)

    # ── Create the Stripe Checkout Session ────────────────────────────────────
    try:
        session = stripe.checkout.Session.create(
            payment_method_types=["card", "cashapp"],
            # Apple Pay and Google Pay are automatically shown when the customer's
            # device and browser support them — no extra configuration needed.
            payment_method_options={
                "cashapp": {"setup_future_usage": None},
            },
            line_items=line_items,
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


def send_order_confirmation_email(order: OrderModel, amount_total_cents: int):
    from sendgrid import SendGridAPIClient
    from sendgrid.helpers.mail import Mail
    sg = SendGridAPIClient(os.environ.get("SENDGRID_API_KEY"))
    message = Mail(
        from_email="noreply@bobscookiesco.com",
        to_emails=order.email,
        subject=f"Your Bob's Cookies order {order.order_number} is confirmed!",
        html_content=f"<p>Hi {order.name}, thanks for your order!</p>"
                     f"<p>Order number: <strong>{order.order_number}</strong></p>"
                     f"<p>{order.cookie} — {order.quanity} cookies</p>"
                     f"<p>Total paid: ${(amount_total_cents / 100):.2f}</p>"
                     f"<p>We'll notify you when it's ready.</p>",
    )
    sg.send(message)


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

        if not order_id:
            return {"status": "ignored"}   # event not related to our orders

        order = db.query(OrderModel).filter(
            OrderModel.id == int(order_id)
        ).first()

        if order:
            # Update order status — now moves into the normal bakery workflow
            order.status           = "Pending"
            order.payment_status   = "paid"
            order.stripe_payment_id = session.get("payment_intent")
            db.commit()

            # Email the customer their order confirmation
            if order.email:
                send_order_confirmation_email(order, session.get("amount_total", 0))

            # Award loyalty points (30 per cookie) to the customer
            user = db.query(UserModel).filter(
                UserModel.username == username
            ).first()
            if user:
                points_earned = int(order.quanity or 0) * 30
                user.points  += points_earned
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
                    referrer.points += 100
                    if user:
                        user.points += 100
                    db.add(ReferralModel(
                        referrer_username=referrer.username,
                        referred_username=username,
                    ))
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
    }
