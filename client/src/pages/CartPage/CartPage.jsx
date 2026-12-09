import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiX } from 'react-icons/fi';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../../components/Common/SafeImage';
import './CartPage.css';

const CartPage = () => {
  const { cart, updateCartQty, removeFromCart } = useStore();
  const [stockMap, setStockMap] = useState({});
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    const fetchStocks = async () => {
      const productIds = [
        ...new Set(cart.map((item) => item.productId).filter(Boolean)),
      ];
      if (productIds.length === 0) return;

      const results = await Promise.all(
        productIds.map(async (id) => {
          try {
            const res = await api.get(`/products/${id}`);
            const prod = res.data?.data || res.data;
            return [id, prod];
          } catch {
            return [id, null];
          }
        })
      );

      if (!active) return;
      const nextMap = {};
      for (const [id, prod] of results) {
        if (prod) {
          nextMap[id] = prod;
        }
      }
      setStockMap(nextMap);
    };

    fetchStocks();
    return () => {
      active = false;
    };
  }, [cart.length]);

  const resolveItemStock = (item) => {
    const liveProd = item.productId ? stockMap[item.productId] : null;

    if (liveProd) {
      if (Array.isArray(liveProd.sizes) && item.size) {
        const sizeObj = liveProd.sizes.find(
          (s) => typeof s === 'object' && s.size === item.size
        );
        if (sizeObj && Number.isFinite(Number(sizeObj.stock))) {
          return Number(sizeObj.stock);
        }
      }
      if (Number.isFinite(Number(liveProd.stock))) {
        return Number(liveProd.stock);
      }
      if (Number.isFinite(Number(liveProd.countInStock))) {
        return Number(liveProd.countInStock);
      }
    }

    const fallback = Number(item.stock ?? item.countInStock);
    return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
  };

  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  const tax = subtotal * 0.08;
  const totalOrders = subtotal + tax;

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
          <h2>Your cart is empty</h2>
          <p>Looks like you haven&apos;t added anything to your cart yet.</p>
          <Link to="/products" className="cart-next-btn">
            Continue Shopping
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
              const maxStock = resolveItemStock(item);
              const isAtMax = maxStock !== null && item.quantity >= maxStock;
              const isAtMin = item.quantity <= 1;

              return (
                <div
                  className="full-cart-row"
                  key={`${item.productId || item.bundleId}-${item.size || 'default'}-${idx}`}
                >
                  <div className="full-cart-product-col">
                    <Link
                      to={item.productId ? `/products/${item.productId}` : '/bundles'}
                      className="full-cart-thumb"
                    >
                      <SafeImage path={item.image || item.images?.[0]} alt={item.name} />
                    </Link>

                    <div className="full-cart-prod-info">
                      <div className="full-cart-prod-title-row">
                        <Link to={item.productId ? `/products/${item.productId}` : '/bundles'}>
                          {item.name}
                        </Link>
                        <button
                          type="button"
                          className="full-cart-remove-btn"
                          onClick={() => removeFromCart(idx)}
                          aria-label="Remove item"
                        >
                          <FiX />
                        </button>
                      </div>

                      {item.size && <p>Size: {item.size}</p>}
                      {item.color && <p>Color: {item.color}</p>}
                      {maxStock !== null && (
                        <p className="full-cart-stock-note">
                          {isAtMax
                            ? `Max stock limit reached (${maxStock} available)`
                            : `In stock: ${maxStock}`}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="full-cart-price-col">
                    <span className="mobile-col-label">Price</span>
                    <span>${Number(item.price).toFixed(2)}</span>
                  </div>

                  <div className="full-cart-qty-col">
                    <span className="mobile-col-label">Quantity</span>
                    <div className="full-cart-qty-box">
                      <button
                        type="button"
                        onClick={() => updateCartQty(idx, -1)}
                        disabled={isAtMin}
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(idx, 1)}
                        disabled={isAtMax}
                        title={isAtMax ? `Only ${maxStock} in stock` : 'Increase quantity'}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="full-cart-total-col">
                    <span className="mobile-col-label">Total</span>
                    <span>${(Number(item.price) * item.quantity).toFixed(2)}</span>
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
                <span>${totalOrders.toFixed(2)}</span>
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