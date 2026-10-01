import { Link } from "react-router-dom";
import Icon from "./Icon";

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-content">

        {/* Brand */}
        <div className="footer-brand">
          <h3 className="brand-mark">
            <img src="/images/brand/bobs-cookie.png" alt="" className="footer-cookie-mark" />
            Bob's Cookies
          </h3>
          <p>Comfort in every bite.</p>
          <p>Starkville, MS</p>
        </div>

        {/* Legal Links */}
        <div className="footer-links">
          <h4>Legal</h4>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms of Service</Link>
          <Link to="/cookie-policy">Cookie Policy</Link>
          <Link to="/refunds">Refund Policy</Link>
        </div>

        {/* Social Media Links */}
        <div className="footer-links">
          <h4>Follow Us</h4>
          <a href="https://www.instagram.com/bobscookies.co" target="_blank" rel="noopener noreferrer" className="social-link">
            <Icon name="brand-instagram" size={16} /> Instagram
          </a>
          <a href="https://www.tiktok.com/@bobscookie.co" target="_blank" rel="noopener noreferrer" className="social-link">
            <Icon name="brand-tiktok" size={16} /> TikTok
          </a>
        </div>

        {/* Services */}
        <div className="footer-links">
          <h4>Services</h4>
          <Link to="/bundles">Order Bundles</Link>
          <Link to="/catering">Catering and Events</Link>
        </div>

        {/* Contact */}
        <div className="footer-links">
          <h4>Contact</h4>
          <a href="mailto:ordersbobscookies@gmail.com" className="social-link">
            <Icon name="mail" size={15} /> ordersbobscookies@gmail.com
          </a>

          <span className="social-link" style={{ cursor: "default" }}>
            <Icon name="map-pin" size={15} /> Starkville, MS
          </span>
        </div>

      </div>

      {/* Copyright */}
      <div className="footer-bottom">
        <p>© 2026 Bob's Cookies. All rights reserved.</p>
      </div>
    </footer>
  );
}

export default Footer;
