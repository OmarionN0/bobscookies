"""Read-only inventory balance calculations.

All quantities use the ingredient's declared base unit. Stock is computed
from the append-only movement ledger, not an independently editable balance.
"""
from decimal import Decimal
from sqlalchemy import select, func
from sqlalchemy.engine import Connection
from bi.schema import ingredients, inventory_movements


def list_inventory_balances(connection: Connection) -> list[dict]:
    """Return all ingredients, including those with no movements."""
    stmt = (
        select(
            ingredients.c.id,
            ingredients.c.name,
            ingredients.c.base_unit,
            ingredients.c.reorder_threshold,
            func.coalesce(func.sum(inventory_movements.c.quantity_delta), 0).label("balance"),
        )
        .select_from(
            ingredients.outerjoin(
                inventory_movements,
                ingredients.c.id == inventory_movements.c.ingredient_id,
            )
        )
        .group_by(
            ingredients.c.id,
            ingredients.c.name,
            ingredients.c.base_unit,
            ingredients.c.reorder_threshold,
        )
        .order_by(ingredients.c.name, ingredients.c.id)
    )
    results = []
    for row in connection.execute(stmt).mappings():
        balance = Decimal(str(row["balance"]))
        threshold = Decimal(str(row["reorder_threshold"]))
        results.append({
            "id": row["id"],
            "name": row["name"],
            "unit": row["base_unit"],
            "balance": str(balance),
            "reorder_threshold": str(threshold),
            "needs_reorder": balance <= threshold,
        })
    return results
