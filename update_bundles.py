"""
Run this once to migrate an existing database to the new bundle structure.

  python update_bundles.py

Changes applied:
  - 8 Pack:  price -> $28.00, "Most Popular" badge removed
  - 12 Pack: price -> $42.00
  - Old party packs (Small/Medium/Large Party Pack) removed
  - Custom Box ("Build Your Own Bundle") removed completely
  - New dozen-based party packs added: 3/4/5/6 Dozen

Safe to run more than once.
"""

from database import SessionLocal, BundleModel

db = SessionLocal()
try:
    updates = {
        "8 Pack":  dict(price=28.00, savings=0.0, badge=None,
                        description="8 cookies, your choice of flavors. Great for sharing."),
        "12 Pack": dict(price=42.00, savings=0.0,
                        description="12 cookies, your choice of flavors. Stock up on your favorites."),
    }
    for bundle in db.query(BundleModel).filter(BundleModel.name.in_(updates)).all():
        for k, v in updates[bundle.name].items():
            setattr(bundle, k, v)
        print(f"  Updated: {bundle.name}")

    remove_names = {"Small Party Pack", "Medium Party Pack", "Large Party Pack", "Custom Box"}
    for bundle in db.query(BundleModel).filter(BundleModel.name.in_(remove_names)).all():
        db.delete(bundle)
        print(f"  Removed: {bundle.name}")

    existing_party = {b.name for b in db.query(BundleModel).filter(BundleModel.category == "party")}
    new_party = [
        BundleModel(name="3 Dozen", quantity=36, price=115.00, savings=0.0,
            description="36 cookies, your choice of flavors. $3.19/cookie.",
            isActive=True, isSpecial=False, category="party", badge=None),
        BundleModel(name="4 Dozen", quantity=48, price=148.00, savings=0.0,
            description="48 cookies, your choice of flavors. $3.08/cookie.",
            isActive=True, isSpecial=False, category="party", badge=None),
        BundleModel(name="5 Dozen", quantity=60, price=180.00, savings=0.0,
            description="60 cookies, your choice of flavors. $3.00/cookie.",
            isActive=True, isSpecial=False, category="party", badge=None),
        BundleModel(name="6 Dozen", quantity=72, price=210.00, savings=0.0,
            description="72 cookies, your choice of flavors. $2.92/cookie.",
            isActive=True, isSpecial=False, category="party", badge=None),
    ]
    for b in new_party:
        if b.name not in existing_party:
            db.add(b)
            print(f"  Added: {b.name}")

    db.commit()
    print("Done.")
finally:
    db.close()
