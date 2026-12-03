"""Inventory tests run entirely in disposable in-memory SQLite."""
from sqlalchemy import create_engine, insert

from bi.inventory import list_inventory_balances
from bi.schema import metadata, ingredients, inventory_movements


def test_inventory_includes_unpurchased_ingredients_and_flags_reorder():
    engine = create_engine("sqlite:///:memory:")
    metadata.create_all(engine)
    try:
        with engine.begin() as connection:
            flour_id = connection.execute(
                insert(ingredients).values(name="Flour", base_unit="g", reorder_threshold=200)
            ).inserted_primary_key[0]
            connection.execute(
                insert(ingredients).values(name="Vanilla", base_unit="ml", reorder_threshold=10)
            )
            connection.execute(insert(inventory_movements), [
                {"ingredient_id": flour_id, "quantity_delta": 1000, "reason": "purchase"},
                {"ingredient_id": flour_id, "quantity_delta": -850, "reason": "production"},
            ])
            rows = list_inventory_balances(connection)
        assert [r["name"] for r in rows] == ["Flour", "Vanilla"]
        assert rows[0]["balance"] == "150.0000"
        assert rows[0]["needs_reorder"] is True
        assert rows[1]["needs_reorder"] is True
    finally:
        engine.dispose()


def test_inventory_not_flagged_above_threshold():
    engine = create_engine("sqlite:///:memory:")
    metadata.create_all(engine)
    try:
        with engine.begin() as connection:
            ingredient_id = connection.execute(
                insert(ingredients).values(name="Chocolate", base_unit="g", reorder_threshold=50)
            ).inserted_primary_key[0]
            connection.execute(insert(inventory_movements).values(
                ingredient_id=ingredient_id, quantity_delta=100, reason="purchase"
            ))
            result = list_inventory_balances(connection)
        assert result[0]["needs_reorder"] is False
    finally:
        engine.dispose()
