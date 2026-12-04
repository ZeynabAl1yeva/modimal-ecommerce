import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FiHeart } from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../../components/Common/SafeImage';
import Price from '../../components/Common/Price';
import './ProductDetailPage.css';

const ProductDetailPage = () => {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [activeImg, setActiveImg] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const { addToCart, toggleWishlist, isWishlisted } = useStore();

  useEffect(() => {
    setLoading(true);
    setError('');
    setActiveImg(0);
    setSelectedSize('');

    api
      .get(`/products/${id}`)
      .then((res) => {
        const data = res.data.data;
        setProduct(data);
        if (data.sizes?.length === 1) {
          setSelectedSize(data.sizes[0]);
        }
      })
      .catch((err) => setError(err.response?.data?.message || 'Product not found'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="detail-status">Loading product...</div>;
  if (error || !product) return <div className="detail-status">{error || 'Product not found'}</div>;

  const liked = isWishlisted(product._id);
  const canAdd = product.inStock && product.stockQuantity > 0 && (!product.sizes?.length || selectedSize);

  const handleAddToCart = () => {
    if (!canAdd) return;
    addToCart({
      type: 'product',
      productId: product._id,
      name: product.name,
      price: product.finalPrice ?? product.price,
      image: product.images?.[0],
      size: selectedSize || undefined,
      quantity: 1,
    });
  };

  return (
    <div className="product-detail-page">
      <div className="detail-grid">
        <div className="detail-gallery">
          <div className="detail-thumbs">
            {(product.images || []).map((img, idx) => (
              <button
                type="button"
                key={`${img}-${idx}`}
                className={`thumb-btn ${activeImg === idx ? 'active' : ''}`}
                onClick={() => setActiveImg(idx)}
              >
                <SafeImage path={img} alt={`${product.name} ${idx + 1}`} />
              </button>
            ))}
          </div>

          <div className="detail-main-img">
            <SafeImage path={product.images?.[activeImg]} alt={product.name} />
          </div>
        </div>

        <div className="detail-info">
          <h1>{product.name}</h1>
          {product.subtitle && <p className="detail-subtitle">{product.subtitle}</p>}

          <div className="detail-price">
            <Price item={product} />
          </div>

          <p className="detail-desc">{product.description}</p>

          {product.colorVariants?.length > 0 && (
            <div className="detail-section">
              <span className="detail-label">Colors</span>
              <div className="variant-swatches">
                {product.colorVariants.map((variant) =>
                  variant.productId ? (
                    <Link
                      key={variant.slug}
                      to={`/products/${variant.productId}`}
                      className={`variant-dot ${variant.productId === product._id ? 'active' : ''}`}
                      style={{ backgroundColor: variant.hex || '#808080' }}
                      title={variant.name}
                    />
                  ) : (
                    <span
                      key={variant.slug}
                      className="variant-dot"
                      style={{ backgroundColor: variant.hex || '#808080' }}
                      title={variant.name}
                    />
                  )
                )}
              </div>
            </div>
          )}

          {product.sizes?.length > 0 && (
            <div className="detail-section">
              <span className="detail-label">Size</span>
              <div className="detail-sizes">
                {product.sizes.map((s) => (
                  <button
                    type="button"
                    key={s}
                    className={`detail-size-btn ${selectedSize === s ? 'active' : ''}`}
                    onClick={() => setSelectedSize(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="detail-actions">
            <button
              type="button"
              className="add-bag-btn"
              disabled={!canAdd}
              onClick={handleAddToCart}
            >
              {!product.inStock || product.stockQuantity <= 0
                ? 'Out of Stock'
                : product.sizes?.length && !selectedSize
                  ? 'Select a Size'
                  : 'Add To Bag'}
            </button>

            <button
              type="button"
              className="detail-wish-btn"
              onClick={() => toggleWishlist(product)}
            >
              {liked ? <FaHeart color="#5A6D57" /> : <FiHeart />}
            </button>
          </div>

          <div className="detail-accordions">
            {product.fitting && (
              <details open>
                <summary>Fitting</summary>
                <p>{product.fitting}</p>
              </details>
            )}
            {product.productDetails?.length > 0 && (
              <details>
                <summary>Fabric & Details</summary>
                <ul>
                  {product.productDetails.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </details>
            )}
            {product.careInstructions && (
              <details>
                <summary>Care Instructions</summary>
                <p>{product.careInstructions}</p>
              </details>
            )}
            {product.shippingAndReturns && (
              <details>
                <summary>Shipping & Returns</summary>
                <p>{product.shippingAndReturns}</p>
              </details>
            )}
          </div>
        </div>
      </div>

      {product.bundles?.length > 0 && (
        <section className="related-bundles">
          <h2>Complete The Look (Bundles)</h2>
          <div className="bundles-row">
            {product.bundles.map((b) => (
              <Link to={`/bundles/${b._id}`} key={b._id} className="bundle-mini-card">
                <SafeImage path={b.images?.[0]} alt={b.name} />
                <div>
                  <h4>{b.name}</h4>
                  <Price item={b} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default ProductDetailPage;