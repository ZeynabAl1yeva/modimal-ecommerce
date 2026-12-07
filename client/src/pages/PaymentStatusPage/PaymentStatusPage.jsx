import { Link, useNavigate } from 'react-router-dom';
import { FiCheckCircle, FiAlertCircle, FiChevronLeft } from 'react-icons/fi';
import './PaymentStatusPage.css';

export const PaymentSuccessPage = () => {
  return (
    <div className="payment-status-page">
      <div className="payment-status-box">
        <FiCheckCircle className="status-icon success-icon" />
        <h1 className="status-title success-title">Payment Successful</h1>

        <p className="status-main-msg">
          Thank You For Choosing Modimal, Your Order Will Be Generated Based On Your Delivery
          Request.
        </p>
        <p className="status-sub-msg">The Receipt Has Been Sent To Your Email</p>

        <div className="status-contact-block">
          <p className="contact-prompt">Please Contact Us For Any Query</p>
          <p>+1(929)460-3208</p>
          <p>OR</p>
          <p>Hello @ Modimal.Com</p>
        </div>
      </div>
    </div>
  );
};

export const PaymentFailedPage = () => {
  const navigate = useNavigate();

  return (
    <div className="payment-status-page">
      <div className="payment-status-box">
        <FiAlertCircle className="status-icon failed-icon" />
        <h1 className="status-title failed-title">Sorry, Payment Failed</h1>

        <p className="status-main-msg">
          Unfortunately. Your Order Cannot Be Completed.
          <br />
          Please Ensure That The Billing Address You Provided Is The Same One Where Your
          Debit/Credit Card Is Registered.
          <br />
          Alternatively, Please Try A Different Payment Method.
        </p>

        <button
          type="button"
          className="status-retry-btn"
          onClick={() => navigate('/checkout')}
        >
          Pay Now
        </button>

        <div>
          <Link to="/account" className="status-back-orders">
            <FiChevronLeft /> Back To My Orders
          </Link>
        </div>
      </div>
    </div>
  );
};