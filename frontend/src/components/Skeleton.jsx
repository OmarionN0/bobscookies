// Skeleton — base shimmer placeholder shown while data loads.
// width and height accept any CSS value string (e.g. "100%", "120px").
// rounded=true gives pill-shaped (for badges, buttons, etc.)

function Skeleton({ width, height, rounded, style = {} }) {
  return (
    <div
      className="skeleton"
      style={{
        width:        width  || "100%",
        height:       height || "20px",
        borderRadius: rounded ? "50px" : "var(--radius)",
        ...style,
      }}
    />
  );
}

export default Skeleton;
