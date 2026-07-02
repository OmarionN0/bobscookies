# Bob's Cookies — Production Deployment Guide

This guide walks through every step needed to take the site from your laptop
to a live URL at bobscookies.com.

Stack used:
- Backend: FastAPI on Render.com (free tier)
- Database: PostgreSQL on Neon.tech (free tier)
- Frontend: React/Vite on Vercel (free tier)
- Domain: Namecheap (~$12/year)

---

## STEP 1: Prepare the codebase

### Remove console.log statements from production code

Run this command to find every console.log in the project:

```bash
grep -rn "console.log" frontend/src/ main.py
```

In main.py, the password reset and 2FA print statements are intentional
development helpers — leave them until you wire up SendGrid.

For the frontend, the BrowserRouter comment in main.jsx is fine to keep.
The service worker registration logs can also stay; they only appear in
the browser console and do not affect users.

### Verify all API URLs use the environment variable

Every frontend file should use:
```js
const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
```

Run a quick check:
```bash
grep -rn "127.0.0.1:8000" frontend/src/
```

If any hardcoded URLs appear, replace them with the API constant.

---

## STEP 2: Set up environment variables

### Backend .env (at project root, next to main.py)

```bash
cp .env.example .env
```

Edit .env and fill in:

```
SECRET_KEY=<output of: python -c "import secrets; print(secrets.token_hex(32))">
DATABASE_URL=<paste your Neon PostgreSQL URL here after Step 3>
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
SENDGRID_API_KEY=<your SendGrid key when ready>
```

### Frontend .env (inside the frontend/ folder)

```bash
cp frontend/.env.example frontend/.env
```

Edit frontend/.env:

```
VITE_API_URL=http://127.0.0.1:8000
```

This will be updated to your Render URL in Step 6.

### Confirm .env is in .gitignore

The root .gitignore already covers this. Double-check:

```bash
cat .gitignore | grep ".env"
```

You should see `.env` listed. If not, add it:

```bash
echo ".env" >> .gitignore
```

---

## STEP 3: Set up PostgreSQL on Neon.tech

1. Go to neon.tech and create a free account.
2. Click "New Project". Name it `bobscookies`.
3. Choose a region close to your users (US East for Mississippi).
4. Neon creates a default database. Click "Connection Details".
5. Copy the connection string that looks like:
   `postgresql://username:password@host/dbname?sslmode=require`
6. Paste it into your backend .env as DATABASE_URL.

### Test the connection locally

```bash
cd /home/bob1800/projects/bobs-cookies
source venv/bin/activate
python -c "from database import engine; print('Connected!', engine.url)"
```

### Create tables on the production database

```bash
python database.py
```

SQLAlchemy's `Base.metadata.create_all` runs automatically when database.py
is imported, so this creates all tables including the new 2FA table.

---

## STEP 4: Push to GitHub

### Create the repository

1. Go to github.com and sign in.
2. Click the plus icon at the top right, then "New repository".
3. Name it `bobs-cookies` (or any name you prefer).
4. Set it to Private (your business data should stay private).
5. Do NOT initialize with README or .gitignore — you already have them.
6. Click "Create repository".

### Push your code

```bash
cd /home/bob1800/projects/bobs-cookies

# Initialize git if you have not done so yet
git init
git add .
git commit -m "Initial commit: Bob's Cookies production ready"

# Connect to GitHub (replace YOUR_USERNAME with your GitHub username)
git remote add origin https://github.com/YOUR_USERNAME/bobs-cookies.git
git branch -M main
git push -u origin main
```

### Verify the push succeeded

Visit `https://github.com/YOUR_USERNAME/bobs-cookies` in your browser.
You should see all your project files there.

**Confirm .env files are NOT visible in the repository.**
If you see a .env file in the GitHub file list, stop immediately and run:
```bash
git rm --cached .env
git commit -m "Remove .env from tracking"
git push
```

---

## STEP 5: Deploy backend to Render

1. Go to render.com and create a free account.
2. Click "New +" then "Web Service".
3. Click "Connect account" to link your GitHub account.
4. Find and select your `bobs-cookies` repository.
5. Fill in the service settings:

| Field | Value |
|---|---|
| Name | bobscookies-api |
| Branch | main |
| Root Directory | (leave empty) |
| Runtime | Python 3 |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn main:app --host 0.0.0.0 --port $PORT` |

6. Scroll down to "Environment Variables" and add:

| Key | Value |
|---|---|
| SECRET_KEY | your long random secret key |
| DATABASE_URL | your Neon PostgreSQL connection string |
| CORS_ORIGINS | http://localhost:5173 (will update after Vercel) |
| SENDGRID_API_KEY | your SendGrid key (add when ready) |
| FRONTEND_URL | https://bobscookiesco.com |

7. Click "Create Web Service".
8. Render will build and deploy. Watch the logs for any errors.
9. When done, copy your service URL: `https://bobscookies-api.onrender.com`

### Test the backend

Open your browser and visit: `https://bobscookies-api.onrender.com/`

You should see: `{"message": "Welcome to Bob's Cookies"}`

If you see an error, check the Render logs by clicking "Logs" in the sidebar.

---

## STEP 6: Deploy frontend to Vercel

1. Go to vercel.com and create a free account (sign in with GitHub).
2. Click "Add New..." then "Project".
3. Find your `bobs-cookies` repository and click "Import".
4. Configure the project:

| Field | Value |
|---|---|
| Framework Preset | Vite |
| Root Directory | frontend |
| Build Command | npm run build |
| Output Directory | dist |

5. Expand "Environment Variables" and add:

| Key | Value |
|---|---|
| VITE_API_URL | https://bobscookies-api.onrender.com |

6. Click "Deploy".
7. Vercel will build and deploy in about 60 seconds.
8. Copy your Vercel URL: `https://bobscookies.vercel.app`

---

## STEP 7: Update CORS on the backend

Now that you have the Vercel URL, update CORS_ORIGINS on Render:

1. Go to Render dashboard, open your `bobscookies-api` service.
2. Click "Environment" in the sidebar.
3. Update CORS_ORIGINS to:
   ```
   https://bobscookies.vercel.app,https://bobscookies.com,https://www.bobscookies.com
   ```
4. Click "Save Changes". Render will automatically redeploy.

---

## STEP 8: Connect a custom domain

### Purchase domain on Namecheap

1. Go to namecheap.com.
2. Search for `bobscookies.com`.
3. Add to cart and purchase (~$12/year). 
4. You will receive a confirmation email.

### Connect to Vercel

1. In your Vercel project, go to Settings then Domains.
2. Type `bobscookies.com` and click "Add".
3. Vercel shows you nameserver values like:
   ```
   ns1.vercel-dns.com
   ns2.vercel-dns.com
   ```
4. In Namecheap, go to Domain List, click Manage on your domain.
5. Under "Nameservers", select "Custom DNS".
6. Enter the Vercel nameservers.
7. Click the green checkmark to save.

DNS propagation takes 24 to 48 hours. You can check progress at:
`https://www.whatsmydns.net/#A/bobscookies.com`

---

## STEP 9: Test everything on the live site

Work through this checklist after DNS has propagated:

- [ ] `https://bobscookies.com` loads the homepage
- [ ] SSL padlock is green in the browser (https is working)
- [ ] Register a new test account
- [ ] Log in with the test account
- [ ] Browse the menu page and bundles page
- [ ] Add a bundle to cart
- [ ] Place a test order
- [ ] Check order shows in order history
- [ ] Log in as admin (check your email for 2FA code)
- [ ] Verify admin dashboard shows the test order
- [ ] Mark the order as complete — check notification appears
- [ ] Test the site on a mobile phone
- [ ] Test on Safari (iOS), Chrome (Android), Chrome desktop, and Firefox
- [ ] Check that the PWA install prompt appears (after 3 page loads on Android Chrome)
- [ ] Verify the contact page shows the right phone and email

---

## STEP 10: Go live checklist

Before announcing on social media:

- [ ] Delete all test orders from the admin panel
- [ ] Delete test user accounts (or keep one for monitoring)
- [ ] Set your real admin email in the database
- [ ] Upload real cookie photos (replace placeholder URLs in the menu)
- [ ] Verify the contact page has real phone number and email
- [ ] Test the forgot-password flow with a real email via SendGrid
- [ ] Announce on TikTok @MrBakenShake and Instagram @BobsCookies!

---

## ROLLBACK INSTRUCTIONS

### If the backend breaks after a new deploy on Render

1. Open your Render service dashboard.
2. Click "Events" in the left sidebar.
3. Find the last working deploy in the list.
4. Click the three dots next to it and select "Rollback to this deploy".
5. Render will revert to the previous version within about 2 minutes.

### If the frontend breaks after a new deploy on Vercel

1. Open your Vercel project dashboard.
2. Click "Deployments" in the top navigation.
3. Find the last working deployment (shown with a green "Ready" badge).
4. Click the three dots next to it and select "Promote to Production".
5. Vercel instantly switches traffic back to that version.

### If the database gets corrupted

Your Neon.tech dashboard has automatic backups.
1. Go to neon.tech and open your project.
2. Click "Branches" in the sidebar.
3. You can create a new branch from any point-in-time restore point.
4. Update DATABASE_URL in Render to point to the restored branch.

### Emergency local test command

To quickly test the backend locally with the production database:
```bash
cd /home/bob1800/projects/bobs-cookies
source venv/bin/activate
DATABASE_URL="your-neon-url" uvicorn main:app --reload
```

---

## ICON FILES NEEDED

The PWA requires two icon files in the `frontend/public/` folder:
- `icon-192.png` — 192x192 pixels
- `icon-512.png` — 512x512 pixels

Create these using any image editor or an online tool like:
`https://www.favicon-generator.org/`

Use the 🍪 cookie emoji on a `#1a1008` dark espresso background
with a `#c9963a` gold ring border to match the brand.

These files must exist before users can install the PWA.
Without them, the install prompt will still appear but the
installed icon on the home screen will show a generic placeholder.
