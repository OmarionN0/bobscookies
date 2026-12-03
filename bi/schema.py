"""Additive BI schema, isolated from the legacy SQLAlchemy Base.

IMPORTANT: Importing this module NEVER creates tables. A reviewed migration
must be applied to a disposable database before any production rollout.
"""
from sqlalchemy import (
    MetaData, Table, Column, Integer, String, Numeric, ForeignKey,
    CheckConstraint, UniqueConstraint, DateTime, func, Index,
)

metadata = MetaData()

ingredients = Table(
    "bi_ingredients", metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(160), nullable=False, unique=True),
    Column("base_unit", String(20), nullable=False),
    Column("reorder_threshold", Numeric(14, 4), nullable=False, server_default="0"),
    CheckConstraint("reorder_threshold >= 0", name="ck_bi_ingredient_reorder"),
)

recipe_versions = Table(
    "bi_recipe_versions", metadata,
    Column("id", Integer, primary_key=True),
    Column("cookie_id", Integer, nullable=False),  # legacy cookies.id; FK deferred pending migration audit
    Column("version", Integer, nullable=False),
    Column("yield_count", Integer, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    UniqueConstraint("cookie_id", "version", name="uq_bi_recipe_version"),
    CheckConstraint("version > 0", name="ck_bi_recipe_version_positive"),
    CheckConstraint("yield_count > 0", name="ck_bi_recipe_yield_positive"),
)

recipe_ingredients = Table(
    "bi_recipe_ingredients", metadata,
    Column("id", Integer, primary_key=True),
    Column("recipe_version_id", Integer, ForeignKey("bi_recipe_versions.id", ondelete="CASCADE"), nullable=False),
    Column("ingredient_id", Integer, ForeignKey("bi_ingredients.id"), nullable=False),
    Column("quantity", Numeric(14, 4), nullable=False),
    UniqueConstraint("recipe_version_id", "ingredient_id", name="uq_bi_recipe_ingredient"),
    CheckConstraint("quantity > 0", name="ck_bi_recipe_quantity"),
)

inventory_movements = Table(
    "bi_inventory_movements", metadata,
    Column("id", Integer, primary_key=True),
    Column("ingredient_id", Integer, ForeignKey("bi_ingredients.id"), nullable=False),
    Column("quantity_delta", Numeric(14, 4), nullable=False),
    Column("unit_cost", Numeric(14, 4), nullable=True),
    Column("reason", String(32), nullable=False),
    Column("reference", String(160), nullable=True),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    CheckConstraint("quantity_delta <> 0", name="ck_bi_movement_nonzero"),
    CheckConstraint("unit_cost IS NULL OR unit_cost >= 0", name="ck_bi_movement_cost"),
    CheckConstraint("reason IN ('purchase', 'production', 'waste', 'adjustment', 'return')", name="ck_bi_movement_reason"),
)
Index("ix_bi_movements_ingredient_created", inventory_movements.c.ingredient_id, inventory_movements.c.created_at)
