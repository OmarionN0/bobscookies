"""
Run this once to update the existing database to the new bundle structure.

  python update_bundles.py

Changes applied:
  - 8 Pack:  price $26 → $28, savings $2 → $0, badge removed, description updated
  - 12 Pack: price $36 → $42, savings $6 → $0, description updated
  - Party packs and Custom Box marked inactive (hidden from the UI)
"""

from database import SessionLocal, BundleModel

db = SessionLocal()
try:
    updates = {
        "8 Pack":  dict(price=28.00, savings=0.0, badge=None,
                        description="8 cookies, your choice of flavors. Great for sharing."),
        "12 Pack": dict(price=42.00, savings=0.0, badge=None,
                        description="12 cookies, your choice of flavors. Stock up on your favorites."),
        "4 Pack":  dict(description="4 cookies, your choice of flavors. Mix and match or pick one."),
    }
    deactivate = {"Small Party Pack", "Medium Party Pack", "Large Party Pack", "Custom Box"}

    for bundle in db.query(BundleModel).all():
        if bundle.name in updates:
            for k, v in updates[bundle.name].items():
                setattr(bundle, k, v)
            print(f"  Updated: {bundle.name}")
        if bundle.name in deactivate:
            bundle.isActive = False
            print(f"  Deactivated: {bundle.name}")

    db.commit()
    print("Done.")
finally:
    db.close()
