# BI inventory API integration (not enabled)

The `bi.api.create_inventory_router` factory defines a read-only endpoint
`GET /admin/bi/inventory`. It is **not registered in main.py**, and must
remain unregistered until the PostgreSQL migration is applied and verified.

## Authentication
Inject an existing JWT verification dependency that **raises** HTTP 401/403
for invalid or non-admin users. Do not reuse `require_admin(token, db)`
without an adapter: that legacy helper returns None on failure and accepts
a token from query parameters. The BI route must use an Authorization bearer
header and must not accept credentials in the URL.

The injected dependency should use `verify_token` and verify `user.isAdmin`
with the existing `get_db` dependency. Add integration tests for missing,
expired, and non-admin tokens before mounting the router.

## Database
Inject the existing SQLAlchemy engine after the migration has been applied.
Do not call `metadata.create_all` against the production database.

## Finance caveat
Current main.py explicitly states hosted Stripe checkout is retired and
pay-at-pickup is the active ordering flow. The earlier
`summarize_confirmed_sales` helper counts only legacy confirmed online
payments and **must not be presented as total revenue**. Implement a
verified Square/in-person payment reconciliation process before publishing
revenue or profit dashboards.
