// FloatingCookies — renders 5 cookie emoji elements that drift slowly upward
// in the background. They are intentionally invisible at a glance: very low
// opacity, small size, and long animation durations so they feel like ambient
// texture rather than a distraction.

function FloatingCookies() {
  // Each cookie has its own horizontal starting position and animation delay
  // so they stagger naturally instead of all moving at the same time.
  const cookies = [
    { left: "8%",  delay: "0s",    duration: "28s", size: "18px" },
    { left: "22%", delay: "6s",    duration: "34s", size: "16px" },
    { left: "45%", delay: "12s",   duration: "26s", size: "20px" },
    { left: "63%", delay: "3s",    duration: "38s", size: "16px" },
    { left: "80%", delay: "9s",    duration: "30s", size: "22px" },
  ];

  return (
    // Wrapper is fixed so it stays behind all content and never scrolls
    <div className="floating-cookies-wrapper" aria-hidden="true">
      {cookies.map((c, i) => (
        <span
          key={i}
          className="floating-cookie"
          style={{
            left:             c.left,
            fontSize:         c.size,
            animationDelay:   c.delay,
            animationDuration: c.duration,
          }}
        >
          🍪
        </span>
      ))}
    </div>
  );
}

export default FloatingCookies;
