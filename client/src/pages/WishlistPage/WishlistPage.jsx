import { Link } from 'react-router-dom';
import { FiTrash2 } from 'react-icons/fi';
import { useStore } from '../../context/StoreContext';
import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import SafeImage from '../../components/Common/SafeImage';
import Price from '../../components/Common/Price';
import './WishlistPage.css';

const WishlistPage = () => {
  const { wishlist, toggleWishlist } = useStore();

  return (
    <div className="wishlist-page">
      <Breadcrumb items={[{ label: 'Wishlist' }]} />

      <h1>My Wishlist ({wishlist.length})</h1>

      {wishlist.length === 0 ? (
        <div className="wishlist-empty">
          <p>Your wishlist is currently empty.</p>
          <Link to="/products">Explore Collection</Link>
        </div>
      ) : (
        <div className="wishlist-grid">
          {wishlist.map((product) => (
            <article className="product-card" key={product._id}>
              <div className="product-image-wrap">
                <Link to={`/products/${product._id}`}>
                  <SafeImage
                    path={product.images?.[0]}
                    fallbacks={product.images}
                    alt={product.name}
                  />
                </Link>
                <button
                  type="button"
                  className="wishlist-btn"
                  onClick={() => toggleWishlist(product)}
                  title="Remove"
                >
                  <FiTrash2 />
                </button>
              </div>
              <div className="product-info">
                <div>
                  <Link to={`/products/${product._id}`} className="product-title">
                    {product.name}
                  </Link>
                  <p className="product-subtitle">{product.subtitle || product.category}</p>
                </div>
                <Price item={product} />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default WishlistPage;