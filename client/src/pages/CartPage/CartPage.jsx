import { Link, useNavigate } from 'react-router-dom';
import { FiX, FiMinus, FiPlus } from 'react-icons/fi';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../../components/Common/SafeImage';
import './CartPage.css';

const CartPage = () => {
  const { cart, updateCartQuantity, removeFromCart } = useStore();
  const navigate = useNavigate();

  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  const tax = +(subtotal * 0.08).toFixed(2);
  const totalOrder = +(subtotal + tax).toFixed(2);

  return (
    <div className="full-cart-page">
      <div className="full-cart-top-bar">
        <button type="button" className="cart-nav-link" onClick={() => navigate(-1)}>
          Back
        </button>
        <h1>Your Cart</h1>
        <Link to="/products" className="cart-nav-link">
          Continue Shopping
        </Link>
      </div>

      {cart.length === 0 ? (
        <div className="full-cart-empty">
          <h2>Your Shopping Bag Is Empty</h2>
          <p>Discover Modimal And Add Products To Your Bag</p>
          <Link to="/products" className="cart-next-btn">
            Collection
          </Link>
        </div>
      ) : (
        <>
          <div className="full-cart-table-head">
            <span>Order Summary</span>
            <span>Price</span>
            <span>Quantity</span>
            <span>Total</span>
          </div>

          <div className="full-cart-rows">
            {cart.map((item, idx) => {
              const key = item.key || `${item.productId || item.bundleId}-${item.size || ''}-${idx}`;
              const unitPrice = Number(item.price);
              const lineTotal = unitPrice * item.quantity;

              return (
                <div className="full-cart-row" key={key}>
                  <div className="full-cart-product-col">
                    <div className="full-cart-thumb">
                      <SafeImage path={item.image} alt={item.name} />
                    </div>
                    <div className="full-cart-prod-info">
                      <div className="full-cart-prod-title-row">
                        <Link to={item.productId ? `/products/${item.productId}` : '/products'}>
                          {item.name}
                        </Link>
                        <button
                          type="button"
                          className="full-cart-remove-btn"
                          onClick={() =>
                            removeFromCart(item.key || item.productId || item.bundleId, item.size)
                          }
                          aria-label="Remove item"
                        >
                          <FiX />
                        </button>
                      </div>
                      {item.size && <p>Size: {item.size}</p>}
                      <p>Color: {item.color || 'White'}</p>
                    </div>
                  </div>

                  <div className="full-cart-price-col">
                    <span className="mobile-col-label">Price:</span>
                    <span>${unitPrice.toFixed(2)}</span>
                  </div>

                  <div className="full-cart-qty-col">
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
                  </div>

                  <div className="full-cart-total-col">
                    <span className="mobile-col-label">Total:</span>
                    <span>${lineTotal.toFixed(2)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="full-cart-summary-wrap">
            <div className="full-cart-summary-box">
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
                <span>Free</span>
              </div>
              <div className="summary-line total-order-line">
                <span>Total Orders:</span>
                <span>${totalOrder.toFixed(2)}</span>
              </div>

              <p className="summary-tax-note">
                The total amount you pay includes all applicable customs duties &amp; taxes. We
                guarantee no additional charges on delivery
              </p>

              <div className="summary-next-wrap">
                <button
                  type="button"
                  className="cart-next-btn"
                  onClick={() => navigate('/checkout')}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default CartPage;