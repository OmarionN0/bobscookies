# Bob's Cookies BI release gate

**Status: NOT approved for production.** Keep `BI_INVENTORY_ENABLED=false`
until the PostgreSQL migration has been applied and validated.

## CI gate
All three jobs in `.github/workflows/bi-tests.yml` must be green:
- Python BI tests, including the real-app feature flag smoke test
- PostgreSQL 16 migration and ledger tests against an ephemeral service
- React/Vite production build

Run the full existing application test suite separately; the BI CI job
does not yet cover all legacy storefront behavior.

## Database gate
1. Take a verified database backup and document restoration procedure.
2. Apply `bi/migrations/0001_add_bi_inventory.sql` to a disposable Neon
   development branch first; check the exact schema and constraints.
3. Verify all existing orders, customer records and storefront tables are
   unchanged. The migration creates only new `bi_*` tables.
4. Only after a separate production change approval, apply migration to
   production, verify tables, then enable `BI_INVENTORY_ENABLED=true`.
5. If the API fails, disable the feature flag first. Do not drop BI tables
   or delete production data as a quick rollback.

## API and frontend gate
- Unauthenticated request -> 401.
- Non-admin authenticated request -> 403.
- Admin request -> inventory list.
- Frontend `/admin/inventory` shows an unavailable message when API is
  disabled, and a normal empty state when no ingredients exist.
- Verify checkout, order placement, pickup, admin login, and customer login
  on a staging deployment before merging.

## Financial reporting limitation
The current checkout path is pay-at-pickup. Legacy Stripe-paid-only
reporting cannot represent all current sales. Do not show BI gross sales,
net revenue, or profitability as authoritative until in-person Square
collections, taxes, refunds, and costs are reconciled.

## Remaining work
- Review full GitHub Actions results and fix failures.
- Add migration version tracking (Alembic or equivalent) before subsequent
  schema changes.
- Build authenticated ingredient/purchase/movement writes with validation
  and audit trails; current inventory UI is intentionally read-only.
- Create staging deployment and perform end-to-end smoke tests.
