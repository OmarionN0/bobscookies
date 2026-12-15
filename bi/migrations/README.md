# BI schema migration workflow

This is a **proposed migration**, not an applied migration.

1. Create a disposable PostgreSQL database or Neon branch from a sanitized
   development dataset. Never point local migration tests at production.
2. Back up the disposable database.
3. Confirm the four `bi_*` tables do not already exist.
4. Run `psql "$BI_DEV_DATABASE_URL" -v ON_ERROR_STOP=1 -f bi/migrations/0001_add_bi_inventory.sql`.
5. Check schema, constraints, and the existing storefront's smoke tests.
6. Do not merge or deploy until reviewed. Production migration needs an
   approved backup, change window, and explicit go-ahead.

No existing table is altered. `bi_recipe_versions.cookie_id` intentionally
does not have a foreign key to legacy `cookies.id` yet; confirm production
schema and deletion policy before enforcing it.

**Caution:** The SQL file is intended for a fresh target schema and will
fail if those BI tables already exist; it does not use IF NOT EXISTS because
silent schema drift would hide an unsafe or partially applied migration.
A proper Alembic revision history and deployment integration should be
established before production rollout.
