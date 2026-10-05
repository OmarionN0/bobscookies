// spookyLineup.js — single source of truth for the temporary "Spooky Lineup"
// seasonal campaign: the on/off switch, the flavor data, and the visibility
// rules for where seasonal flavors are/aren't allowed to appear. Consumed by
// Home.jsx (takeover section), Menu.jsx (seasonal preview + permanent grid
// filtering), and Bundles.jsx (flavor-picker filtering) — so none of them
// duplicate this logic or drift out of sync with each other.
//
// Same override convention as VITE_HALLOWEEN_MODE: set VITE_SHOW_SPOOKY_LINEUP
// to "true"/"false" in .env to force it; unset defaults to on, since this is
// being shipped now, for the current season. To retire the campaign after
// Halloween, set VITE_SHOW_SPOOKY_LINEUP=false (same one-line change as
// holding off Halloween Mode itself) — Home.jsx's Fan Favorites code and
// Menu.jsx's permanent grid are both left fully intact underneath; turning
// this off restores them automatically, nothing else to change.
const override = import.meta.env.VITE_SHOW_SPOOKY_LINEUP;
export const showSpookyLineup = override === "false" ? false : true;

// Presentation only — name/photo/description/accent. Deliberately NO price
// here: pricing comes from the real `cookies` row in the database once one
// exists (matched by name, see SpookyMenuPreview.jsx), the same single
// source of truth every other flavor's price already comes from. Do not add
// a price/productId field here — that would be a second, driftable copy of
// data the backend already owns.
export const SPOOKY_FLAVORS = [
  {
    key: "spice-biscoff",
    name: "Spice Biscoff",
    description: "Warm spice, Biscoff flavor, and a haunting caramel finish.",
    image: "/images/seasonal/spooky-spice-biscoff.webp",
    alt: "Spice Biscoff Halloween cookie, red dough with caramel drizzle and candy eyes",
    accent: "#c0392b",
  },
  {
    key: "monster-chunk",
    name: "Monster Chunk",
    description: "A monster of a cookie loaded with chocolate chunks.",
    image: "/images/seasonal/spooky-monster-chunk.webp",
    alt: "Monster Chunk Halloween cookie, green dough loaded with chocolate chunks and candy eyes",
    accent: "#4a7c59",
  },
  {
    key: "cookie-monster",
    name: "Cookie Monster",
    description: "Cookies & cream gone monstrously blue.",
    image: "/images/seasonal/spooky-cookie-monster.webp",
    alt: "Cookie Monster Halloween cookie, blue dough with cookies and cream pieces, white drizzle, and candy eyes",
    accent: "#3a6ea5",
  },
  {
    key: "espresso-mm",
    name: "Espresso M&M",
    description: "Bold espresso flavor packed with colorful M&M's.",
    image: "/images/seasonal/spooky-espresso-mm.webp",
    alt: "Espresso M&M Halloween cookie topped with colorful M&M candies",
    accent: "#b5651d",
  },
];

const SPOOKY_NAMES = new Set(SPOOKY_FLAVORS.map(f => f.name));

// True for any cookie (real DB row) whose name matches one of the four
// seasonal flavors above, regardless of whether the campaign is currently
// on or off.
export function isSpookyFlavor(name) {
  return SPOOKY_NAMES.has(name);
}

// The permanent Menu grid never shows seasonal flavors — they only ever
// appear in the dedicated Spooky Lineup section (see SpookyMenuPreview.jsx),
// whether or not that section is currently active. Once the campaign ends
// and these cookie rows are deleted/marked out of stock, this filter simply
// has nothing to remove.
export function nonSeasonalCookies(cookies) {
  return cookies.filter(c => !isSpookyFlavor(c.name));
}

// The Bundles flavor-picker includes seasonal flavors ONLY while the
// campaign is active — set VITE_SHOW_SPOOKY_LINEUP=false and they vanish
// from the picker immediately, same as everywhere else, without needing
// their database rows touched.
export function bundleVisibleCookies(cookies) {
  return showSpookyLineup ? cookies : cookies.filter(c => !isSpookyFlavor(c.name));
}

// "The Spooky 4-Pack" is a real bundle row (reuses the existing sampler
// system — see main.py's BundleModel — no special seasonal bundle logic),
// so it needs the same flag-gated visibility as the flavor cookies above:
// present in /bundles' response regardless, but only shown while the
// campaign is active.
export const SPOOKY_BUNDLE_NAME = "The Spooky 4-Pack";
export function visibleBundles(bundles) {
  return showSpookyLineup ? bundles : bundles.filter(b => b.name !== SPOOKY_BUNDLE_NAME);
}

// True for any cart/order line that's a Spooky 4-Pack — unlike every other
// sampler, its flavor composition is fixed (one of each seasonal flavor) and
// must stay visible to the customer and to Admin, so Cart.jsx,
// OrderConfirmation.jsx, AdminOrders.jsx, and OrderHistory.jsx all check this
// before deciding to render the per-flavor breakdown instead of a single
// flattened line.
export function isSpookyFourPackLine(bundleName) {
  return bundleName === SPOOKY_BUNDLE_NAME;
}

// The Spooky 4-Pack requires one of EACH seasonal flavor, so it can only be
// ordered while all four are actually in stock. `cookies` is expected to
// already be filtered to in-stock rows (see Bundles.jsx's fetch), so this is
// just "are all four names present in what's currently orderable."
export function spookyFourPackAvailable(cookies) {
  return SPOOKY_FLAVORS.every(f => cookies.some(c => c.name === f.name));
}

// Splits a STORED order line's flavor string (e.g. "Spice Biscoff ×2,
// Monster Chunk ×2, Cookie Monster ×2, Espresso M&M ×2") back into
// [{name, count}] pairs — the frontend mirror of main.py's
// _parse_flavor_string/_FLAVOR_QTY_RE. Used by Admin Orders and Order
// History, which only ever get this flattened string back from the API, so
// a Spooky 4-Pack order's real composition at the time of purchase can be
// displayed without depending on today's SPOOKY_FLAVORS config (which could
// change after the order was placed).
export function parseFlavorString(flavorStr) {
  if (!flavorStr) return [];
  return flavorStr.split(",").map(token => token.trim()).filter(Boolean).map(token => {
    const match = token.match(/^(.*)\s×(\d+)$/);
    return match ? { name: match[1].trim(), count: parseInt(match[2], 10) } : { name: token, count: 1 };
  });
}
