"""PostgreSQL-only integration tests for the additive BI migration.

The CI job runs the SQL migration first against an ephemeral PostgreSQL
service. These tests never connect to a production database.
"""
import os
from decimal import Decimal

import pytest
from sqlalchemy import create_engine, inspect, text

from bi.inventory import list_inventory_balances


@pytest.fixture(scope="module")
def engine():
    url = os.environ.get("BI_TEST_DATABASE_URL")
    if not url:
        pytest.skip("BI_TEST_DATABASE_URL not configured")
    if "localhost" not in url and "127.0.0.1" not in url:
        pytest.fail("Refusing to connect to a non-local PostgreSQL database")
    db = create_engine(url)
    try:
        yield db
    finally:
        db.dispose()


def test_migration_tables_and_constraints(engine):
    names = set(inspect(engine).get_table_names())
    assert {
        "bi_ingredients", "bi_recipe_versions",
        "bi_recipe_ingredients", "bi_inventory_movements",
    }.issubset(names)
    with engine.begin() as conn:
        result = conn.execute(text("""
            SELECT count(*) FROM pg_constraint
            WHERE conname IN (
                'ck_bi_ingredient_reorder', 'ck_bi_recipe_quantity',
                'ck_bi_movement_nonzero', 'ck_bi_movement_reason'
            )
        """)).scalar_one()
        assert result == 4


def test_postgres_inventory_balance(engine):
    with engine.begin() as conn:
        ingredient_id = conn.execute(text("""
            INSERT INTO bi_ingredients (name, base_unit, reorder_threshold)
            VALUES ('Integration Test Flour', 'g', 200)
            RETURNING id
        """)).scalar_one()
        conn.execute(text("""
            INSERT INTO bi_inventory_movements (ingredient_id, quantity_delta, reason)
            VALUES (:id, 1000, 'purchase'), (:id, -850, 'production')
        """), {"id": ingredient_id})
        rows = list_inventory_balances(conn)
        flour = next(row for row in rows if row["id"] == ingredient_id)
        assert Decimal(flour["balance"]) == Decimal("150")
        assert flour["needs_reorder"] is True
