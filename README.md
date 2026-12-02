# Bob's Cookies

Full stack e-commerce platform for my homemade cookie business, live at **[bobscookiesco.com](https://bobscookiesco.com)**. I built it solo. Customers order cookies for pickup in Starkville, MS: they browse flavors, build bundles, pay through Stripe, and earn rewards points.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React, Vite, React Router, Stripe.js, Cloudinary |
| Backend | Python, FastAPI, SQLAlchemy, APScheduler |
| Database | PostgreSQL (Neon) in production, SQLite locally |
| Payments and email | Stripe hosted checkout with webhooks, SendGrid |
| Hosting | Vercel (frontend), Render (API) |

## Architecture

```
React SPA (Vercel)  ──REST/JSON──▶  FastAPI (Render)  ──▶  PostgreSQL (Neon)
                                        │
                                        ├──▶ Stripe Checkout + webhooks
                                        ├──▶ SendGrid (order + reminder emails)
                                        └──▶ APScheduler (scheduled notification jobs)
```

The API exposes about 95 REST endpoints across customers, orders, rewards, promotions, and admin tools.

## Features

**For customers**
- Menu, bundles (packs, samplers, party packs), cart, and Stripe checkout
- Pickup ordering by location, with per location time slots and daily order limits
- Accounts with JWT auth and bcrypt password hashing, order history, and password reset
- Rewards points, reward tiers, redemption codes, and referrals
- First time customer promo and promo codes, validated server side
- In app notifications, a flavor quiz, and an auto calculated "Most Popular" tag based on real order history

**For the admin (me)**
- Order dashboard with status updates and completion
- Menu, bundle, location, pickup hour, and daily limit management
- Promo code and rewards management, comment moderation, and business settings

## Engineering highlights

- **Server side enforcement.** Promo eligibility, reward redemptions, and order limits are all checked in the API, not just the UI, so a modified request can't get a free cookie.
- **Promo logic kept separate from rewards.** The first time customer promo uses its own data model and rules, checks the account's real order history, respects the bakery's time zone at expiration boundaries, and can't be stacked with reward codes.
- **Production database migrations.** I wrote a migration script after missing Postgres columns broke revenue and order reporting in production, and every schema change now registers in both the SQLite and Postgres paths.
- **Tests.** A pytest suite covers promo rules and order email notifications (`tests/`).

## Running locally

```bash
# Backend
pip install -r requirements.txt
cp .env.example .env        # fill in your own keys
uvicorn main:app --reload

# Frontend
cd frontend
npm install
npm run dev
```

See `DEPLOY.md` for production setup.
