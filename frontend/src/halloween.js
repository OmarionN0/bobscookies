// halloween.js — single source of truth for Halloween Mode.
//
// isHalloweenActive is the ONE flag every Halloween-specific piece of the
// site checks (logo, floating cookies, palette, jump-scare, flavor reskins).
// To fully revert the site to normal, this is the only file that needs to
// evaluate to false — nothing else has its own separate on/off logic.
//
// Automatic for the whole month of October by default. VITE_HALLOWEEN_MODE
// in .env can force it on (testing before Oct 1) or off (disable for the
// season without code changes) — set it to the string "true" or "false".
const override = import.meta.env.VITE_HALLOWEEN_MODE;
export const isHalloweenActive =
  override === "true" ? true
  : override === "false" ? false
  : new Date().getMonth() === 9; // October — JS months are 0-indexed

// Reskins — presentation-only. Keys are the REAL CookieModel.name values
// (what cart, checkout, the bake list, FIRSTBITE's flavor matching, and the
// Most Popular flavor tag all key off of). Only the rendered text changes;
// nothing here ever touches the underlying flavor identity.
//
// Intentionally empty — flavor names are picked manually (not auto-reskinned)
// for now. Add entries here (e.g. "Red Velvet": { name: "Vampire's Kiss" })
// to bring reskins back; set octoberExclusive: true on an entry to hide that
// flavor outside Halloween Mode (see halloweenVisibleCookies below).
export const HALLOWEEN_FLAVOR_RESKINS = {};

// The display name to render for a real flavor name — unchanged outside
// Halloween Mode, or if the flavor has no configured reskin.
export function halloweenDisplayName(realName) {
  if (!isHalloweenActive) return realName;
  return HALLOWEEN_FLAVOR_RESKINS[realName]?.name || realName;
}

// Filters a /cookies list down to what should actually be shown right now —
// hides october-exclusive flavors outside Halloween Mode. Everything else
// passes through untouched (reskinned flavors like Red Velvet stay visible
// year-round, just under their real name when the flag is off).
export function halloweenVisibleCookies(cookies) {
  return cookies.filter(c => !(HALLOWEEN_FLAVOR_RESKINS[c.name]?.octoberExclusive && !isHalloweenActive));
}
