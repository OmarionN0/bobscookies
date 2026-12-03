"""Isolated schema checks; no imports of the production database module."""
import pytest
from sqlalchemy import create_engine, inspect, insert, select, func
from sqlalchemy.exc import IntegrityError

from bi.schema import metadata, ingredients, recipe_versions, recipe_ingredients, inventory_movements


@pytest.fixture
def connection():
    engine = create_engine("sqlite:///:memory:")
    metadata.create_all(engine)
    with engine.connect() as conn:
        yield conn
    engine.dispose()


def test_schema_creates_only_bi_tables(connection):
    names = set(inspect(connection).get_table_names())
    assert names == {"bi_ingredients", "bi_recipe_versions", "bi_recipe_ingredients", "bi_inventory_movements"}


def test_inventory_ledger_preserves_positive_and_negative_movements(connection):
    ingredient_id = connection.execute(
        insert(ingredients).values(name="Flour", base_unit="g")
    ).inserted_primary_key[0]
    connection.execute(insert(inventory_movements), [
        {"ingredient_id": ingredient_id, "quantity_delta": 1000, "reason": "purchase", "unit_cost": 0.002},
        {"ingredient_id": ingredient_id, "quantity_delta": -250, "reason": "production", "unit_cost": None},
    ])
    balance = connection.execute(select(func.sum(inventory_movements.c.quantity_delta))).scalar_one()
    assert balance == 750


def test_recipe_quantities_must_be_positive(connection):
    ingredient_id = connection.execute(insert(ingredients).values(name="Sugar", base_unit="g")).inserted_primary_key[0]
    recipe_id = connection.execute(insert(recipe_versions).values(cookie_id=1, version=1, yield_count=12)).inserted_primary_key[0]
    with pytest.raises(IntegrityError):
        connection.execute(insert(recipe_ingredients).values(recipe_version_id=recipe_id, ingredient_id=ingredient_id, quantity=0))


def test_invalid_movement_reason_rejected(connection):
    ingredient_id = connection.execute(insert(ingredients).values(name="Butter", base_unit="g")).inserted_primary_key[0]
    with pytest.raises(IntegrityError):
        connection.execute(insert(inventory_movements).values(ingredient_id=ingredient_id, quantity_delta=1, reason="unknown"))
