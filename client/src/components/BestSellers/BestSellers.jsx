import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiHeart } from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../Common/SafeImage';
import Price from '../Common/Price';
import './BestSellers.css';

const BestSellers = () => {
  const [products, setProducts] = useState([]);
  const [brokenIds, setBrokenIds] = useState({});
  const { toggleWishlist, isWishlisted } = useStore();

  useEffect(() => {
    api
      .get('/products', { params: { collection: 'best-seller', limit: 6 } })
      .then((res) => setProducts(res.data.data || []))
      .catch(() => {});
  }, []);

  const markBroken = (id) => {
    setBrokenIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const visibleProducts = products.filter((p) => !brokenIds[p._id]).slice(0, 3);

  if (!visibleProducts.length) return null;

  return (
    <section className="best-sellers">
      <div className="section-header">
        <h2>Best Sellers</h2>
        <Link to="/products?collection=best-seller">View All</Link>
      </div>

      <div className="products-grid">
        {visibleProducts.map((product) => {
          const liked = isWishlisted(product._id);
          return (
            <article className="product-card" key={product._id}>
              <div className="product-image-wrap">
                <Link to={`/products/${product._id}`}>
                  <SafeImage
                    path={product.images?.[0]}
                    fallbacks={product.images}
                    alt={product.name}
                    onAllFailed={() => markBroken(product._id)}
                  />
                </Link>
                <button
                  type="button"
                  className="wishlist-btn"
                  onClick={() => toggleWishlist(product)}
                >
                  {liked ? <FaHeart color="#5A6D57" /> : <FiHeart />}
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

              <div className="product-colors">
                {(product.colorOptions || []).map((c) => (
                  <span
                    key={c.name}
                    className="color-dot"
                    style={{ backgroundColor: c.hex || '#808080' }}
                    title={c.name}
                  />
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default BestSellers;