import { useState } from 'react';
import {
  FiMail,
  FiMessageSquare,
  FiPhone,
  FiChevronDown,
  FiX,
  FiSend,
} from 'react-icons/fi';
import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import './ContactPage.css';

const ContactPage = () => {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    subject: '',
    orderNumber: '',
    message: '',
    agreed: false,
  });
  const [statusMessage, setStatusMessage] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: 'Hello! Welcome to Modimal Customer Care. How can we help you today?',
    },
  ]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.agreed) return;

    setStatusMessage(
      'Thank you for contacting us! Our Customer Care team will respond within 1-2 business days.'
    );
    setFormData({
      fullName: '',
      email: '',
      subject: '',
      orderNumber: '',
      message: '',
      agreed: false,
    });
  };

  const handleChatSend = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;

    setChatMessages((prev) => [
      ...prev,
      { sender: 'user', text: trimmed },
      {
        sender: 'bot',
        text: 'Thanks for your message. A Modimal stylist will be with you shortly.',
      },
    ]);
    setChatInput('');
  };

  return (
    <div className="contact-page">
      <Breadcrumb items={[{ label: 'Contact Us' }]} />

      <h1 className="contact-page-title">Contact Us</h1>

      <div className="contact-intro-box">
        <p>
          We Always Love Hearing From Our Customers! Please Do Not Hesitate To Contact Us Should
          You Have Any Questions Regarding Our Products And Sizing Recommendations Or Inquiries
          About Your Current Order.
        </p>
        <p>
          Contact Our Customer Care Team Through The Contact Form Below, Email Us At
          Hello@Modimal.Com Or Live Chat With Us Via Our Chat Widget On The Bottom Right Hand
          Corner Of This Page.
        </p>
        <p>We Will Aim To Respond To You Within 1-2 Business Days.</p>
      </div>

      <section className="contact-form-wrapper">
        <div className="contact-write-heading">
          <FiMail />
          <h2>Write Us</h2>
        </div>

        <h3 className="contact-info-subheading">Your Information</h3>

        <form className="contact-form" onSubmit={handleSubmit}>
          <input
            type="text"
            name="fullName"
            placeholder="Full Name"
            value={formData.fullName}
            onChange={handleChange}
            required
          />

          <input
            type="email"
            name="email"
            placeholder="Email"
            value={formData.email}
            onChange={handleChange}
            required
          />

          <div className="contact-select-wrap">
            <select
              name="subject"
              value={formData.subject}
              onChange={handleChange}
              className={!formData.subject ? 'is-placeholder' : ''}
              required
            >
              <option value="" disabled>
                Subject
              </option>
              <option value="product-sizing">Product &amp; Sizing</option>
              <option value="order-inquiry">Current Order Inquiry</option>
              <option value="returns-exchanges">Returns &amp; Exchanges</option>
              <option value="other">Other</option>
            </select>
            <FiChevronDown className="contact-select-icon" />
          </div>

          <input
            type="text"
            name="orderNumber"
            placeholder="Order Number"
            value={formData.orderNumber}
            onChange={handleChange}
          />

          <textarea
            name="message"
            placeholder="Message"
            rows={2}
            value={formData.message}
            onChange={handleChange}
            required
          />

          <label className="contact-privacy-check">
            <input
              type="checkbox"
              name="agreed"
              checked={formData.agreed}
              onChange={handleChange}
              required
            />
            <span>I Have Read And Understood The Contact Us Privacy And Policy.</span>
          </label>

          {statusMessage && <p className="contact-success-msg">{statusMessage}</p>}

          <div className="contact-submit-row">
            <button type="submit" className="contact-send-btn">
              Send
            </button>
          </div>
        </form>
      </section>

      <section className="contact-cards-grid">
        <div className="contact-channel-card">
          <FiMessageSquare className="contact-channel-icon" />
          <h3>Chat With Us</h3>
          <p>We Are Here And Ready To Chat</p>
          <button
            type="button"
            className="contact-outline-btn"
            onClick={() => setChatOpen(true)}
          >
            Start Chat
          </button>
        </div>

        <div className="contact-channel-card">
          <FiPhone className="contact-channel-icon" />
          <h3>Call Us</h3>
          <p>We&apos;re Here To Talk To You</p>
          <a href="tel:+19294603208" className="contact-outline-btn">
            +1(929)460-3208
          </a>
        </div>

        <div className="contact-channel-card">
          <FiMail className="contact-channel-icon" />
          <h3>Email Us</h3>
          <p>You Are Welcome To Send Us An Email</p>
          <a href="mailto:Hello@Modimal.com" className="contact-outline-btn">
            Send Email
          </a>
        </div>
      </section>

      {chatOpen && (
        <div className="contact-chat-widget">
          <div className="contact-chat-header">
            <span>Modimal Live Chat</span>
            <button type="button" onClick={() => setChatOpen(false)} aria-label="Close chat">
              <FiX />
            </button>
          </div>

          <div className="contact-chat-body">
            {chatMessages.map((msg, idx) => (
              <div key={idx} className={`contact-chat-bubble ${msg.sender}`}>
                {msg.text}
              </div>
            ))}
          </div>

          <form className="contact-chat-footer" onSubmit={handleChatSend}>
            <input
              type="text"
              placeholder="Type your message..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button type="submit" aria-label="Send chat message">
              <FiSend />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default ContactPage;