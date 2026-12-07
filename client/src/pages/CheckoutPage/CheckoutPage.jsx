import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FiUser,
  FiSearch,
  FiSmartphone,
  FiChevronLeft,
  FiX,
  FiMinus,
  FiPlus,
  FiMail,
  FiMapPin,
  FiHome,
  FiFlag,
  FiInfo,
} from 'react-icons/fi';
import { FaCcAmex, FaCcVisa, FaCcMastercard, FaPaypal } from 'react-icons/fa';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../../components/Common/SafeImage';
import logoImg from '../../assets/Logo.png';
import './CheckoutPage.css';

const CheckoutPage = () => {
  const { cart, user, updateCartQuantity, removeFromCart, clearCart } = useStore();
  const navigate = useNavigate();

  // 'info' | 'shipping' | 'payment'
  const [step, setStep] = useState('info');

  // Contact & Shipping Form
  const [email, setEmail] = useState(user?.email || '');
  const [newsletter, setNewsletter] = useState(false);
  const [country, setCountry] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [company, setCompany] = useState('');
  const [address, setAddress] = useState('');
  const [apartment, setApartment] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [saveInfo, setSaveInfo] = useState(false);

  // Shipping Options
  const [expectedDate, setExpectedDate] = useState('Monday, August 14');
  const [guaranteedOption, setGuaranteedOption] = useState('');

  // Billing & Payment
  const [sameBilling, setSameBilling] = useState(true);
  const [altBilling, setAltBilling] = useState(false);
  const [billName, setBillName] = useState('');
  const [billEmail, setBillEmail] = useState('');
  const [billCountry, setBillCountry] = useState('');
  const [billAddress1, setBillAddress1] = useState('');
  const [billAddress2, setBillAddress2] = useState('');
  const [billCity, setBillCity] = useState('');
  const [billZip, setBillZip] = useState('');
  const [billPhone, setBillPhone] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('visa');
  const [cardNumber, setCardNumber] = useState('');
  const [expiryMonth, setExpiryMonth] = useState('');
  const [expiryYear, setExpiryYear] = useState('');
  const [securityCode, setSecurityCode] = useState('');

  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  const tax = +(subtotal * 0.08).toFixed(2);
  const shippingFee = guaranteedOption ? 24 : 0;
  const totalOrder = +(subtotal + tax + shippingFee).toFixed(2);

  const handleInfoSubmit = (e) => {
    e.preventDefault();
    setStep('shipping');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleShippingSubmit = (e) => {
    e.preventDefault();
    setStep('payment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = (e) => {
    e.preventDefault();
    const cleanCard = cardNumber.replace(/\s+/g, '');

    // Kart nömrəsi ən azı 12 rəqəm deyilsə və ya 0000 ilə bitirsə Payment Failed səhifəsinə yönləndirir
    if (cleanCard.length < 12 || cleanCard.endsWith('0000') || !expiryMonth || !expiryYear || securityCode.length < 3) {
      navigate('/payment-failed');
      return;
    }

    if (typeof clearCart === 'function') {
      clearCart();
    }
    navigate('/payment-success', { state: { email: email || billEmail } });
  };

  return (
    <div className="checkout-page">
      <div className={`checkout-layout ${step === 'payment' ? 'payment-layout' : ''}`}>
        {/* Sol Sütun */}
        <div className="checkout-left-col">
          <Link to="/" className="checkout-logo">
            <img src={logoImg} alt="Modimal" />
          </Link>

          <nav className="checkout-steps-crumb" aria-label="Checkout Steps">
            <Link to="/cart">Cart</Link>
            <span>/</span>
            <button
              type="button"
              className={step === 'info' ? 'active' : ''}
              onClick={() => setStep('info')}
            >
              Info
            </button>
            <span>/</span>
            <button
              type="button"
              className={step === 'shipping' ? 'active' : ''}
              onClick={() => setStep('shipping')}
            >
              Shipping
            </button>
            <span>/</span>
            <button
              type="button"
              className={step === 'payment' ? 'active' : ''}
              onClick={() => setStep('payment')}
            >
              Payment
            </button>
          </nav>

          {/* ADDIM 1: INFO */}
          {step === 'info' && (
            <form onSubmit={handleInfoSubmit} className="checkout-form-section">
              <div className="checkout-section-head">
                <h2>Contact</h2>
                {!user && (
                  <span>
                    Have An Account? <Link to="/auth">Log In</Link>
                  </span>
                )}
              </div>

              <div className="checkout-input-icon-wrap">
                <FiUser className="field-icon-left" />
                <input
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <label className="checkout-checkbox-label">
                <input
                  type="checkbox"
                  checked={newsletter}
                  onChange={(e) => setNewsletter(e.target.checked)}
                />
                <span>Email Me With News And Offers</span>
              </label>

              <h2 className="shipping-heading">Shipping Address</h2>

              <div className="checkout-input-icon-wrap">
                <input
                  type="text"
                  placeholder="Country/Region"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  required
                />
                {country && (
                  <button
                    type="button"
                    className="field-icon-right-btn"
                    onClick={() => setCountry('')}
                    aria-label="Clear country"
                  >
                    <FiX />
                  </button>
                )}
              </div>

              <div className="checkout-two-col-inputs">
                <input
                  type="text"
                  placeholder="First Name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
                <input
                  type="text"
                  placeholder="Last Name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>

              <input
                type="text"
                placeholder="Company(Optional)"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
              />

              <div className="checkout-input-icon-wrap">
                <input
                  type="text"
                  placeholder="Address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  required
                />
                <FiSearch className="field-icon-right" />
              </div>

              <input
                type="text"
                placeholder="Apartment,Suite,Etc.(Optional)"
                value={apartment}
                onChange={(e) => setApartment(e.target.value)}
              />

              <div className="checkout-two-col-inputs">
                <input
                  type="text"
                  placeholder="Postal Code"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  required
                />
                <input
                  type="text"
                  placeholder="City"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                />
              </div>

              <div className="checkout-input-icon-wrap">
                <input
                  type="tel"
                  placeholder="Phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
                <FiSmartphone className="field-icon-right" />
              </div>

              <label className="checkout-checkbox-label">
                <input
                  type="checkbox"
                  checked={saveInfo}
                  onChange={(e) => setSaveInfo(e.target.checked)}
                />
                <span>Save This Information For Next Time</span>
              </label>

              <div className="checkout-bottom-nav">
                <Link to="/cart" className="checkout-back-link">
                  <FiChevronLeft /> Return To Cart
                </Link>
                <button type="submit" className="checkout-primary-btn">
                  Continue To Shipping
                </button>
              </div>
            </form>
          )}

          {/* ADDIM 2: SHIPPING */}
          {step === 'shipping' && (
            <form onSubmit={handleShippingSubmit} className="checkout-form-section">
              <div className="shipping-review-box">
                <div className="shipping-review-row">
                  <span className="review-label">Contact</span>
                  <span className="review-val">{email}</span>
                  <button type="button" onClick={() => setStep('info')}>
                    Change
                  </button>
                </div>
                <div className="shipping-review-row">
                  <span className="review-label">Ship To</span>
                  <span className="review-val">
                    {[address, city, country].filter(Boolean).join(', ')}
                  </span>
                  <button type="button" onClick={() => setStep('info')}>
                    Change
                  </button>
                </div>
              </div>

              <h2 className="delivery-title">Delivery Options</h2>

              <div className="delivery-block">
                <div className="delivery-head-row">
                  <div>
                    <strong>Express Courier (Air)</strong>
                    <p>3 to 4 Business Days</p>
                  </div>
                  <span className="delivery-price-tag">Free</span>
                </div>

                <div className="expected-date-grid">
                  <span className="expected-label">Expected Date:</span>
                  <div className="expected-radios">
                    {[
                      'Monday, August 14',
                      'Wednesday, August 16',
                      'Tuesday, August 22',
                      'Friday, August 25',
                    ].map((dateStr) => (
                      <label key={dateStr} className="radio-option-label">
                        <input
                          type="radio"
                          name="expectedDate"
                          checked={expectedDate === dateStr && !guaranteedOption}
                          onChange={() => {
                            setExpectedDate(dateStr);
                            setGuaranteedOption('');
                          }}
                        />
                        <span>{dateStr}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="delivery-block guaranteed-block">
                <div className="guaranteed-grid">
                  <div>
                    <strong>Guaranteed By:</strong>
                    <p>UPS Next Day Air Saver</p>
                  </div>

                  <div className="guaranteed-options">
                    {[
                      'Wednesday, August 11th By 8 PM',
                      'Wednesday, August 11th By Noon',
                    ].map((opt) => (
                      <div className="guaranteed-row" key={opt}>
                        <label className="radio-option-label">
                          <input
                            type="radio"
                            name="guaranteedOpt"
                            checked={guaranteedOption === opt}
                            onChange={() => setGuaranteedOption(opt)}
                          />
                          <span>{opt}</span>
                        </label>
                        <strong>$24.00</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="checkout-bottom-nav">
                <button
                  type="button"
                  className="checkout-back-link"
                  onClick={() => setStep('info')}
                >
                  <FiChevronLeft /> Return To Information
                </button>
                <button type="submit" className="checkout-primary-btn">
                  Continue To Payment
                </button>
              </div>
            </form>
          )}

          {/* ADDIM 3: PAYMENT (SOL TƏRƏF - BILLING ADDRESS) */}
          {step === 'payment' && (
            <div className="billing-section">
              <h2 className="payment-col-heading">Billing Address</h2>

              <div className="billing-checks">
                <label className="checkout-checkbox-label">
                  <input
                    type="checkbox"
                    checked={sameBilling}
                    onChange={(e) => {
                      setSameBilling(e.target.checked);
                      if (e.target.checked) setAltBilling(false);
                    }}
                  />
                  <span>Default (Same As Billing Address)</span>
                </label>

                <label className="checkout-checkbox-label">
                  <input
                    type="checkbox"
                    checked={altBilling}
                    onChange={(e) => {
                      setAltBilling(e.target.checked);
                      if (e.target.checked) setSameBilling(false);
                    }}
                  />
                  <span>Add An Alternative Delivery Address</span>
                </label>
              </div>

              <div className="billing-inputs-stack">
                <div className="checkout-input-icon-wrap">
                  <FiUser className="field-icon-left" />
                  <input
                    type="text"
                    placeholder="Name"
                    value={billName}
                    onChange={(e) => setBillName(e.target.value)}
                  />
                </div>
                <div className="checkout-input-icon-wrap">
                  <FiMail className="field-icon-left" />
                  <input
                    type="email"
                    placeholder="Email"
                    value={billEmail}
                    onChange={(e) => setBillEmail(e.target.value)}
                  />
                </div>
                <div className="checkout-input-icon-wrap">
                  <FiFlag className="field-icon-left" />
                  <input
                    type="text"
                    placeholder="Country"
                    value={billCountry}
                    onChange={(e) => setBillCountry(e.target.value)}
                  />
                </div>
                <div className="checkout-input-icon-wrap">
                  <FiHome className="field-icon-left" />
                  <input
                    type="text"
                    placeholder="Address Line1"
                    value={billAddress1}
                    onChange={(e) => setBillAddress1(e.target.value)}
                  />
                </div>
                <div className="checkout-input-icon-wrap">
                  <FiHome className="field-icon-left" />
                  <input
                    type="text"
                    placeholder="Address Line2"
                    value={billAddress2}
                    onChange={(e) => setBillAddress2(e.target.value)}
                  />
                </div>
                <div className="checkout-input-icon-wrap">
                  <FiMapPin className="field-icon-left" />
                  <input
                    type="text"
                    placeholder="City / Suburb"
                    value={billCity}
                    onChange={(e) => setBillCity(e.target.value)}
                  />
                </div>
                <div className="checkout-input-icon-wrap">
                  <FiMapPin className="field-icon-left" />
                  <input
                    type="text"
                    placeholder="Zip / Postcode"
                    value={billZip}
                    onChange={(e) => setBillZip(e.target.value)}
                  />
                </div>
                <div className="checkout-input-icon-wrap">
                  <FiSmartphone className="field-icon-left" />
                  <input
                    type="tel"
                    placeholder="Phone"
                    value={billPhone}
                    onChange={(e) => setBillPhone(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sağ Sütun: Info & Shipping-də Your Cart | Payment-də Payment Form */}
        {step !== 'payment' ? (
          <aside className="checkout-right-cart">
            <h2>Your Cart</h2>

            <div className="checkout-cart-items">
              {cart.map((item, idx) => {
                const key = item.key || `${item.productId || item.bundleId}-${item.size || ''}-${idx}`;
                return (
                  <div className="cart-drawer-item" key={key}>
                    <div className="cart-drawer-img-box">
                      <SafeImage path={item.image} alt={item.name} />
                      <span className="cart-drawer-qty-badge">{item.quantity}</span>
                    </div>

                    <div className="cart-drawer-details">
                      <div className="cart-drawer-item-top">
                        <Link to={item.productId ? `/products/${item.productId}` : '/products'}>
                          {item.name}
                        </Link>
                        <button
                          type="button"
                          className="cart-drawer-remove"
                          onClick={() =>
                            removeFromCart(item.key || item.productId || item.bundleId, item.size)
                          }
                        >
                          <FiX />
                        </button>
                      </div>

                      {item.size && <p className="cart-drawer-meta">Size: {item.size}</p>}
                      <p className="cart-drawer-meta">Color: {item.color || 'White'}</p>

                      <div className="cart-drawer-item-bottom">
                        <div className="modimal-qty-stepper">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(
                                item.key || item.productId || item.bundleId,
                                item.quantity - 1,
                                item.size
                              )
                            }
                          >
                            <FiMinus />
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(
                                item.key || item.productId || item.bundleId,
                                item.quantity + 1,
                                item.size
                              )
                            }
                          >
                            <FiPlus />
                          </button>
                        </div>

                        <span className="cart-drawer-price">
                          $ {Number(item.price * item.quantity).toFixed(0)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="checkout-cart-totals">
              <div className="summary-line">
                <span>Subtotal ({totalCount})</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>
              <div className="summary-line">
                <span>Tax</span>
                <span>${tax.toFixed(2)}</span>
              </div>
              <div className="summary-line">
                <span>Shipping</span>
                <span>{shippingFee === 0 ? 'Free' : `$${shippingFee.toFixed(2)}`}</span>
              </div>
              <div className="summary-line total-order-line">
                <span>Total Orders:</span>
                <span>${totalOrder.toFixed(2)}</span>
              </div>

              <p className="summary-tax-note">
                The total amount you pay includes all applicable customs duties &amp; taxes. We
                guarantee no additional charges on delivery
              </p>
            </div>
          </aside>
        ) : (
          <form onSubmit={handlePlaceOrder} className="checkout-right-payment">
            <h2 className="payment-col-heading">Payment</h2>

            <p className="payment-sub-label">Please Choose Your Payment Method</p>

            <div className="payment-methods-row">
              <button
                type="button"
                className={`pay-brand-btn amex ${paymentMethod === 'amex' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('amex')}
              >
                <FaCcAmex />
              </button>
              <button
                type="button"
                className={`pay-brand-btn visa ${paymentMethod === 'visa' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('visa')}
              >
                <FaCcVisa />
              </button>
              <button
                type="button"
                className={`pay-brand-btn master ${paymentMethod === 'master' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('master')}
              >
                <FaCcMastercard />
              </button>
              <button
                type="button"
                className={`pay-brand-btn paypal ${paymentMethod === 'paypal' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('paypal')}
              >
                <FaPaypal /> <span>PayPal</span>
              </button>
            </div>

            <div className="payment-fields-grid">
              <label>Card Number*</label>
              <input
                type="text"
                placeholder=""
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                required
              />

              <label>Expiry Date*</label>
              <div className="expiry-pair">
                <input
                  type="text"
                  placeholder="Month"
                  value={expiryMonth}
                  onChange={(e) => setExpiryMonth(e.target.value)}
                  maxLength={2}
                  required
                />
                <input
                  type="text"
                  placeholder="Year"
                  value={expiryYear}
                  onChange={(e) => setExpiryYear(e.target.value)}
                  maxLength={4}
                  required
                />
              </div>

              <label>Security Code*</label>
              <div className="cvv-row">
                <input
                  type="password"
                  value={securityCode}
                  onChange={(e) => setSecurityCode(e.target.value)}
                  maxLength={4}
                  required
                />
                <span className="what-is-this">
                  <FiInfo /> What Is This?
                </span>
              </div>
            </div>

            <button type="submit" className="pay-place-order-btn">
              Pay And Place Order
            </button>

            <p className="payment-legal-note">
              By Clicking On &apos;pay And Place Order&apos;,You Agree (I) To Make Your Purchase From
              Global -E As Merchant Of Record For This Transaction, Subject To Global-E&apos;s{' '}
              <Link to="/sustainability">Term Of Sale</Link>;(Ii) That Your Information Will Be
              Handled By Global-E In Accordance With The Global-E{' '}
              <Link to="/sustainability">Privacy Policy</Link>; And (Iii) That Global-E Will Share
              Your Information (Excluding The Payment Details)With Modimal.
            </p>
          </form>
        )}
      </div>
    </div>
  );
};

export default CheckoutPage;