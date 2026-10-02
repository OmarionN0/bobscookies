// CookieImage — renders a cookie's photo wherever one is needed (menu cards,
// bundle flavor pickers, admin previews).
//
// Three cases:
//   1. src is a Cloudinary delivery URL for our configured cloud — re-render
//      it through the Cloudinary React SDK with auto format/quality and a
//      fixed target size, so it's optimized regardless of what was uploaded.
//   2. src is any other URL (Unsplash placeholder, a local /images/... path,
//      or a manually pasted URL) — render it as a plain <img>, unchanged.
//   3. No src at all — show a themed placeholder with the cookie's name.

import { AdvancedImage } from "@cloudinary/react";
import { Cloudinary } from "@cloudinary/url-gen";
import { pad } from "@cloudinary/url-gen/actions/resize";
import { color } from "@cloudinary/url-gen/qualifiers/background";

// Matches --surface in style.css — the card background these photos sit on,
// so any letterboxed space from the uncropped pad blends in instead of
// showing as a jarring box.
const PAD_BG_HEX = "#2a1c0e";

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const cld = CLOUD_NAME ? new Cloudinary({ cloud: { cloudName: CLOUD_NAME } }) : null;

// Cloudinary delivery URLs look like:
//   https://res.cloudinary.com/<cloud>/image/upload/<transformations?>/<version?>/<public_id>.<ext>
// Pull the public_id back out so the SDK can re-transform it. Returns null
// for anything that isn't one of our own Cloudinary URLs.
function extractPublicId(url) {
  if (!cld || !url) return null;
  const marker = `res.cloudinary.com/${CLOUD_NAME}/image/upload/`;
  const markerIndex = url.indexOf(marker);
  if (markerIndex === -1) return null;

  const segments = url.slice(markerIndex + marker.length).split("/");
  // Drop any baked-in transformation segment (contains a comma, e.g.
  // "w_1000,h_1000,c_limit") and the version segment (e.g. "v1234567").
  while (segments.length > 1 && (segments[0].includes(",") || /^v\d+$/.test(segments[0]))) {
    segments.shift();
  }
  const publicId = segments.join("/").replace(/\.[a-zA-Z0-9]+$/, "");
  return publicId || null;
}

function CookieImage({ src, name, width = 400, height = 400, className = "", style = {} }) {
  const publicId = extractPublicId(src);
  const fillStyle = { width: "100%", height: "100%", objectFit: "contain", display: "block", ...style };

  if (publicId) {
    const cldImage = cld.image(publicId)
      .resize(pad().width(width).height(height).background(color(PAD_BG_HEX)))
      .format("auto")
      .quality("auto");
    return <AdvancedImage cldImg={cldImage} alt={name} className={className} style={fillStyle} />;
  }

  if (src) {
    return <img src={src} alt={name} className={className} style={fillStyle} loading="lazy" />;
  }

  return (
    <div className={`cookie-image-placeholder ${className}`} style={style}>
      <span>{name}</span>
    </div>
  );
}

export default CookieImage;
