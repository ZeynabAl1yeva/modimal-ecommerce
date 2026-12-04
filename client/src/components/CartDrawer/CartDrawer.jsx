import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiX, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../Common/SafeImage';
import './CartDrawer.css';

const CartDrawer = () => {
  const {
    user,
    token,
    cart,
    updateCartQty,
    removeFromCart,
    clearCart,
    isCartOpen,
    setIsCartOpen,
  } = useStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const navigate = useNavigate();

  if (!isCartOpen) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const handleCheckout = async () => {
    if (!token || !user) {
      setIsCartOpen(false);
      navigate('/auth');
      return;
    }

    if (!cart.length) return;

    setLoading(true);
    setError('');

    const payloadItems = cart.map((item) =>
      item.type === 'bundle'
        ? {
            type: 'bundle',
            bundleId: item.bundleId,
            quantity: item.quantity,
            ...(item.sizes ? { sizes: item.sizes } : {}),
          }
        : {
            type: 'product',
            productId: item.productId,
            quantity: item.quantity,
            ...(item.size ? { size: item.size } : {}),
          }
    );

    try {
      const res = await api.post('/payment/checkout', {
        paymentMethod: 'demo',
        idempotencyKey: crypto.randomUUID(),
        items: payloadItems,
      });
      setReceipt(res.data);
      clearCart();
    } catch (err) {
      setError(err.response?.data?.message || 'Checkout zamanı xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  };

  const closeDrawer = () => {
    setReceipt(null);
    setError('');
    setIsCartOpen(false);
  };

  return (
    <div className="cart-overlay" onClick={closeDrawer}>
      <aside className="cart-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="cart-header">
          <h3>Your Cart ({cart.reduce((s, i) => s + i.quantity, 0)})</h3>
          <button type="button" onClick={closeDrawer}>
            <FiX />
          </button>
        </div>

        <div className="cart-body">
          {receipt ? (
            <div className="checkout-success">
              <h4>Order Confirmed</h4>
              <p>Payment ID: {receipt.paymentId}</p>
              <p>
                Total Paid: ${receipt.total} {receipt.currency}
              </p>
              <p className="demo-note">{receipt.message}</p>
              <button type="button" className="cart-primary-btn" onClick={closeDrawer}>
                Continue Shopping
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="cart-empty">
              <p>Your shopping bag is empty.</p>
              <Link to="/products" className="cart-primary-btn" onClick={closeDrawer}>
                Shop All
              </Link>
            </div>
          ) : (
            cart.map((item, idx) => (
              <div className="cart-item" key={`${item.productId || item.bundleId}-${item.size || ''}-${idx}`}>
                <SafeImage path={item.image} alt={item.name} className="cart-item-img" />
                <div className="cart-item-details">
                  <div className="cart-item-top">
                    <h4>{item.name}</h4>
                    <button type="button" onClick={() => removeFromCart(idx)}>
                      <FiTrash2 />
                    </button>
                  </div>
                  {item.size && <p className="cart-item-meta">Size: {item.size}</p>}
                  <p className="cart-item-price">${(item.price * item.quantity).toFixed(2)}</p>
                  <div className="cart-qty-controls">
                    <button type="button" onClick={() => updateCartQty(idx, -1)}>-</button>
                    <span>{item.quantity}</span>
                    <button type="button" onClick={() => updateCartQty(idx, 1)}>+</button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && !receipt && (
          <div className="cart-footer">
            <div className="cart-subtotal">
              <span>Subtotal</span>
              <strong>${subtotal.toFixed(2)}</strong>
            </div>
            {error && <p className="cart-error">{error}</p>}
            <button
              type="button"
              className="cart-primary-btn"
              disabled={loading}
              onClick={handleCheckout}
            >
              {loading ? 'Processing...' : user ? 'Demo Checkout' : 'Log In to Checkout'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};

export default CartDrawer;