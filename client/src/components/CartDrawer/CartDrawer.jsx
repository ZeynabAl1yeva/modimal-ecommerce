import { Link, useNavigate } from 'react-router-dom';
import { FiX, FiMinus, FiPlus } from 'react-icons/fi';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../Common/SafeImage';
import './CartDrawer.css';

const CartDrawer = () => {
  const {
    cart,
    isCartOpen,
    setIsCartOpen,
    updateCartQuantity,
    removeFromCart,
  } = useStore();
  const navigate = useNavigate();

  if (!isCartOpen) return null;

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
                const key = item.key || `${item.productId || item.bundleId}-${item.size || ''}-${idx}`;
                const itemColor = item.color || 'White';
                return (
                  <div className="cart-drawer-item" key={key}>
                    <div className="cart-drawer-img-box">
                      <SafeImage path={item.image} alt={item.name} />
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
                          onClick={() => removeFromCart(item.key || item.productId || item.bundleId, item.size)}
                          aria-label="Remove item"
                        >
                          <FiX />
                        </button>
                      </div>

                      {item.size && <p className="cart-drawer-meta">Size: {item.size}</p>}
                      <p className="cart-drawer-meta">Color: {itemColor}</p>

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
                            aria-label="Decrease quantity"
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