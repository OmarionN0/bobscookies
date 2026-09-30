// floatingCookiesConfig.js — shared position/timing data for the ambient
// floating-cookie background. Used by both FloatingCookies.jsx (normal) and
// FloatingCookiesHalloween.jsx (winged) so the two variants share identical
// motion/positioning/randomization — only the per-cookie visual differs.
export const FLOATING_COOKIES = [
  { left: "8%",  delay: "0s",    duration: "28s", size: "18px" },
  { left: "22%", delay: "6s",    duration: "34s", size: "16px" },
  { left: "45%", delay: "12s",   duration: "26s", size: "20px" },
  { left: "63%", delay: "3s",    duration: "38s", size: "16px" },
  { left: "80%", delay: "9s",    duration: "30s", size: "22px" },
];
