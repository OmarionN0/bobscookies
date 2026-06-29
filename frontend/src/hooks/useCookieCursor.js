import { useEffect } from "react";

// useCookieCursor — leaves a trail of tiny 🍪 emojis that fade out as the user moves their mouse.
// Call this once at the top level of App.jsx; it wires up and cleans up its own event listener.
export function useCookieCursor() {
  useEffect(() => {
    let lastFire = 0;

    function spawnCrumb(e) {
      const now = Date.now();
      // Throttle: only spawn one crumb every 80 ms so we don't flood the DOM
      if (now - lastFire < 80) return;
      lastFire = now;

      const crumb = document.createElement("div");
      crumb.className = "cookie-crumb";
      crumb.textContent = "🍪";
      // Position at the cursor (CSS centers it via translate(-50%,-50%))
      crumb.style.left = e.clientX + "px";
      crumb.style.top  = e.clientY + "px";
      document.body.appendChild(crumb);

      // Remove from DOM once the CSS animation finishes (0.75 s)
      setTimeout(() => crumb.remove(), 750);
    }

    window.addEventListener("mousemove", spawnCrumb);
    // Clean up when App unmounts (avoids stale listeners)
    return () => window.removeEventListener("mousemove", spawnCrumb);
  }, []); // empty deps — run once on mount
}
