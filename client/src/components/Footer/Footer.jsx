import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FaInstagram, FaFacebookF, FaPinterestP, FaTiktok } from 'react-icons/fa';
import { FiArrowRight, FiMessageSquare } from 'react-icons/fi';
import './Footer.css';

const Footer = () => {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail('');
  };

  return (
    <footer className="footer">
      <div className="footer-container">
        <div className="footer-top">
          <div className="footer-newsletter">
            <h3>Join Our Club, Get 15% Off For Your Birthday</h3>
            <form className="newsletter-form" onSubmit={handleSubscribe}>
              <input
                type="email"
                placeholder="Enter Your Email Address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <button type="submit">
                <FiArrowRight />
              </button>
            </form>
            {subscribed && (
              <p className="newsletter-success">Thank you for joining Modimal Club!</p>
            )}
            <label className="newsletter-checkbox">
              <input type="checkbox" required />
              <span>
                By Submitting your email, you agree to receive advertising emails from Modimal.
              </span>
            </label>
          </div>

          <div className="footer-links">
            <div className="footer-col">
              <h4>About Modimal</h4>
              <ul>
                <li><Link to="/products">Collection</Link></li>
                <li><Link to="/sustainability">Sustainability</Link></li>
                <li><Link to="/sustainability">Privacy Policy</Link></li>
                <li><Link to="/sustainability">Support System</Link></li>
                <li><Link to="/sustainability">Terms & Condition</Link></li>
                <li><Link to="/sustainability">Copyright Notice</Link></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Help & Support</h4>
              <ul>
                <li><Link to="/products">Orders & Shipping</Link></li>
                <li><Link to="/products">Returns & Refunds</Link></li>
                <li><Link to="/sustainability">FAQs</Link></li>
                <li><Link to="/auth">Contact Us</Link></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Join Up</h4>
              <ul>
                <li><Link to="/auth">Modimal Club</Link></li>
                <li><Link to="/sustainability">Careers</Link></li>
                <li><Link to="/sustainability">Visit Us</Link></li>
              </ul>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <div>
            <div className="social-icons">
              <a href="https://instagram.com" target="_blank" rel="noreferrer"><FaInstagram /></a>
              <a href="https://facebook.com" target="_blank" rel="noreferrer"><FaFacebookF /></a>
              <a href="https://pinterest.com" target="_blank" rel="noreferrer"><FaPinterestP /></a>
              <a href="https://tiktok.com" target="_blank" rel="noreferrer"><FaTiktok /></a>
            </div>
            <p className="copyright">© 2023 Modimal. All Rights Reserved.</p>
          </div>

          <button type="button" className="chat-btn">
            <FiMessageSquare />
          </button>
        </div>
      </div>
    </footer>
  );
};

export default Footer;