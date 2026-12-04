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
  const [loading, setLoading] = useState(true);
  const { toggleWishlist, isWishlisted } = useStore();

  useEffect(() => {
    api
      .get('/products', { params: { collection: 'best-seller', limit: 3 } })
      .then((res) => setProducts(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return null;
  if (!products.length) return null;

  return (
    <section className="best-sellers">
      <div className="section-header">
        <h2>Best Sellers</h2>
        <Link to="/products?collection=best-seller">View All</Link>
      </div>

      <div className="products-grid">
        {products.map((product) => {
          const liked = isWishlisted(product._id);
          return (
            <article className="product-card" key={product._id}>
              <div className="product-image-wrap">
                <Link to={`/products/${product._id}`}>
                  <SafeImage path={product.images?.[0]} alt={product.name} />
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
                {(product.colorOptions || []).map((color) => (
                  <span
                    key={color.name}
                    className="color-dot"
                    style={{ backgroundColor: color.hex || '#808080' }}
                    title={color.name}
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