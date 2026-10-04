// Icon — thin wrapper around the Tabler Icons webfont already loaded
// site-wide (see index.html's <link>, and the existing "ti ti-user" profile
// icon in Navbar). Gives every functional icon (theme toggle, cart, warning,
// email, location, close) one consistent line-icon style instead of mixing
// system emoji in ad hoc.

function Icon({ name, size = 18, className = "", style = {}, ...rest }) {
  return (
    <i
      className={`ti ti-${name} icon ${className}`}
      style={{ fontSize: size, ...style }}
      aria-hidden="true"
      {...rest}
    />
  );
}

export default Icon;
