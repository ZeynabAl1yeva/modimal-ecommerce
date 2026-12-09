import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiX, FiMinus, FiPlus } from 'react-icons/fi';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../Common/SafeImage';
import './CartDrawer.css';

const CartDrawer = () => {
  const {
    cart,
    isCartOpen,
    setIsCartOpen,
    updateCartQty,
    removeFromCart,
  } = useStore();
  const [stockMap, setStockMap] = useState({});
  const navigate = useNavigate();

  useEffect(() => {
    if (!isCartOpen) return;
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
  }, [isCartOpen, cart.length]);

  if (!isCartOpen) return null;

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

  const handleClose = () => setIsCartOpen(false);

  const handleGoTo = (path) => {
    setIsCartOpen(false);
    navigate(path);
  };

  return (
    <div className="cart-drawer-overlay" onClick={handleClose}>
      <aside className="cart-drawer-panel" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="cart-drawer-close"
          onClick={handleClose}
          aria-label="Close Cart"
        >
          <FiX />
        </button>

        {cart.length === 0 ? (
          <div className="cart-drawer-empty">
            <h2>Your Shopping Bag Is Empty</h2>
            <p>
              Discover Modimal
              <br />
              And Add Products To Your Bag
            </p>

            <div className="cart-empty-actions">
              <button type="button" onClick={() => handleGoTo('/products')}>
                Collection
              </button>
              <button type="button" onClick={() => handleGoTo('/products?collection=new-in')}>
                New In
              </button>
              <button type="button" onClick={() => handleGoTo('/products?collection=best-seller')}>
                Best Sellers
              </button>
            </div>
          </div>
        ) : (
          <div className="cart-drawer-filled">
            <h2 className="cart-drawer-title">Your Cart</h2>

            <div className="cart-drawer-list">
              {cart.map((item, idx) => {
                const key =
                  item.key || `${item.productId || item.bundleId}-${item.size || ''}-${idx}`;
                const itemColor = item.color || 'White';
                const maxStock = resolveItemStock(item);
                const isAtMax = maxStock !== null && item.quantity >= maxStock;
                const isAtMin = item.quantity <= 1;

                return (
                  <div className="cart-drawer-item" key={key}>
                    <div className="cart-drawer-img-box">
                      <SafeImage path={item.image || item.images?.[0]} alt={item.name} />
                      <span className="cart-drawer-qty-badge">{item.quantity}</span>
                    </div>

                    <div className="cart-drawer-details">
                      <div className="cart-drawer-item-top">
                        <Link
                          to={item.productId ? `/products/${item.productId}` : '/products'}
                          onClick={handleClose}
                        >
                          {item.name}
                        </Link>
                        <button
                          type="button"
                          className="cart-drawer-remove"
                          onClick={() => removeFromCart(idx)}
                          aria-label="Remove item"
                        >
                          <FiX />
                        </button>
                      </div>

                      {item.size && <p className="cart-drawer-meta">Size: {item.size}</p>}
                      <p className="cart-drawer-meta">Color: {itemColor}</p>
                      {maxStock !== null && (
                        <p className="cart-drawer-meta">
                          {isAtMax ? `Max stock: ${maxStock}` : `In stock: ${maxStock}`}
                        </p>
                      )}

                      <div className="cart-drawer-item-bottom">
                        <div className="modimal-qty-stepper">
                          <button
                            type="button"
                            onClick={() => updateCartQty(idx, -1)}
                            disabled={isAtMin}
                            aria-label="Decrease quantity"
                          >
                            <FiMinus />
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(idx, 1)}
                            disabled={isAtMax}
                            title={isAtMax ? `Only ${maxStock} in stock` : 'Increase quantity'}
                            aria-label="Increase quantity"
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

            <div className="cart-drawer-footer">
              <button
                type="button"
                className="cart-drawer-checkout-btn"
                onClick={() => handleGoTo('/cart')}
              >
                Check Out
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};

export default CartDrawer;