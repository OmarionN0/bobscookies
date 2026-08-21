"""
One-off migration runner for Render's Shell tab.

Importing `database` runs create_all() (no-op — tables already exist) plus
_migrate_sqlite_columns() (no-op on Postgres) plus _migrate_postgres_columns()
(the actual fix — ADD COLUMN IF NOT EXISTS for every column that was added
to OrderModel/RewardRedemptionModel after those tables already existed in
production). This script adds nothing beyond that import — it exists purely
so the migration can be run and its result inspected as a single visible
step, decoupled from deploying new application code, using the exact same
DDL that's now baked into every app startup (no separate copy to drift).

Usage (Render dashboard -> backend service -> Shell tab):
    python migrate_production_columns.py
"""
import database

with database.engine.connect() as conn:
    rows = conn.exec_driver_sql(
        "SELECT column_name FROM information_schema.columns "
        "WHERE table_name = 'orders' ORDER BY column_name"
    ).fetchall()
    redemption_rows = conn.exec_driver_sql(
        "SELECT column_name FROM information_schema.columns "
        "WHERE table_name = 'reward_redemptions' ORDER BY column_name"
    ).fetchall()

print("Migration ran. Current columns:\n")
print("orders:")
for (col,) in rows:
    print(" -", col)
print("\nreward_redemptions:")
for (col,) in redemption_rows:
    print(" -", col)
