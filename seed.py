from database import SessionLocal, CookieModel

db = SessionLocal()

# add your cookies
cookies = [
    CookieModel(name="Chocolate Chip", description="Classic, soft, and baked fresh.", price=3.00, instock=True, allergens="", image="https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=400"
),
    CookieModel(name="Biscoff", description="Speculoos spice in every bite.", price=3.00, instock=True, allergens="", image="https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=400"
),
    CookieModel(name="Snicker Doodle", description="Cinnamon sugar dusted perfection.", price=3.00, instock=True, allergens="", image="https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=400"
),
    CookieModel(name="Triple Chocolate", description="For the serious chocolate lover", price=3.00, instock=True, allergens="",image="https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=400"
),
]

db.add_all(cookies) #opens the connection
db.commit() #gives the connection to whoever needs it
db.close() #closes connection
print("Cookies added!")