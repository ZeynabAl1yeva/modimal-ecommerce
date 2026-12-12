import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import './ProductDetailPage.css';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/api\/?$/, '');
const MEDIA_BASE = (
  import.meta.env.VITE_MEDIA_URL ||
  import.meta.env.VITE_IMAGE_URL ||
  API_BASE
).replace(/\/api\/?$/, '');

function resolveImageUrl(path) {
  if (!path || typeof path !== 'string') return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${MEDIA_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

function resolveVideoUrl(path) {
  if (!path || typeof path !== 'string') return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  if (!path.startsWith('/videos/') || !/\.mp4$/i.test(path)) return null;
  return `${MEDIA_BASE}${path}`;
}

function getProductVideos(product, activeVariant) {
  if (!product || typeof product !== 'object') return [];
  const variantVideos = Array.isArray(activeVariant?.videos) ? activeVariant.videos : [];
  const productVideos = Array.isArray(product.videos) ? product.videos : [];
  return [...new Set([...variantVideos, ...productVideos].filter(Boolean))];
}

function ProductVideoItem({ src, poster }) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveVideoUrl(src);

  if (!resolvedSrc || failed) return null;

  return (
    <video
      src={resolvedSrc}
      poster={poster}
      className="product-detail-video"
      controls
      playsInline
      preload="metadata"
      onError={() => setFailed(true)}
    />
  );
}

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [openAccordion, setOpenAccordion] = useState('fitting');
  const [wishlisted, setWishlisted] = useState(false);
  const [bagMessage, setBagMessage] = useState('');

  useEffect(() => {
    let ignore = false;

    async function fetchProduct() {
      setLoading(true);
      setError('');
      setActiveImageIndex(0);
      setSelectedSize('');
      setBagMessage('');

      try {
        const response = await fetch(`${API_BASE}/api/products/${id}`);
        const json = await response.json();

        if (!response.ok || !json?.data) {
          throw new Error(json?.message || 'Məhsul tapılmadı');
        }

        if (!ignore) {
          setProduct(json.data);
          setSelectedColor(
            json.data.defaultColor || json.data.colorVariants?.[0]?.slug || ''
          );
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Xəta baş verdi');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    fetchProduct();
    return () => {
      ignore = true;
    };
  }, [id]);

  if (loading) {
    return <div className="product-page-status">Loading...</div>;
  }

  if (error || !product) {
    return <div className="product-page-status">{error || 'Product not found'}</div>;
  }

  const activeVariant =
    product.colorVariants?.find((variant) => variant.slug === selectedColor) ||
    product.colorVariants?.[0] ||
    null;

  const rawImages = activeVariant?.images?.length
    ? activeVariant.images
    : product.images?.length
      ? product.images
      : product.productImages || [];

  const galleryImages = rawImages.map(resolveImageUrl).filter(Boolean);
  const mainImageUrl = galleryImages[activeImageIndex] || galleryImages[0] || '';
  const productVideos = getProductVideos(product, activeVariant);

  const displayPrice = activeVariant?.finalPrice ?? product.finalPrice ?? product.price;
  const originalPrice = activeVariant?.price ?? product.price;
  const hasDiscount =
    Boolean(activeVariant?.discountEnabled ?? product.discountEnabled) &&
    displayPrice < originalPrice;

  const handleColorSelect = (variant) => {
    if (variant.productId && variant.productId !== product._id) {
      navigate(`/products/${variant.productId}`);
      return;
    }
    setSelectedColor(variant.slug);
    setActiveImageIndex(0);
  };

  const handleAddToBag = () => {
    if (!product.inStock) return;
    if (product.sizes?.length && !selectedSize) {
      setBagMessage('Please select a size');
      return;
    }
    setBagMessage('Added to bag');
  };

  const toggleAccordion = (key) => {
    setOpenAccordion((prev) => (prev === key ? '' : key));
  };

  const accordions = [
    { key: 'fitting', title: 'Fitting', content: product.fitting },
    { key: 'care', title: 'Fabric & Care', content: product.careInstructions },
    {
      key: 'details',
      title: 'Product Details',
      content: product.productDetailsDescription || product.productDetails?.join('\n'),
    },
    { key: 'shipping', title: 'Shipping & Returns', content: product.shippingAndReturns },
  ].filter((item) => item.content);

  return (
    <main className="product-detail-page">
      <nav className="product-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        {product.category && (
          <>
            <Link to={`/collection?category=${product.category}`}>
              {product.category.replace(/-/g, ' ')}
            </Link>
            <span>/</span>
          </>
        )}
        <span>{product.name}</span>
      </nav>

      <section className="product-detail-layout">
        <div className="product-gallery">
          {galleryImages.length > 1 && (
            <div className="product-thumbnails">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  className={`product-thumb-btn ${idx === activeImageIndex ? 'is-active' : ''}`}
                  onClick={() => setActiveImageIndex(idx)}
                >
                  <img src={imgUrl} alt={`${product.name} ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}

          <div className="product-main-column">
            {mainImageUrl && (
              <div className="product-main-image-wrap">
                <img
                  src={mainImageUrl}
                  alt={product.name}
                  className="product-main-image"
                />
              </div>
            )}

            {productVideos.length > 0 && (
              <div className="product-videos">
                {productVideos.map((videoPath) => (
                  <ProductVideoItem
                    key={videoPath}
                    src={videoPath}
                    poster={mainImageUrl}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="product-info-column">
          <div className="product-title-row">
            <h1>{product.name}</h1>
            <div className="product-price-box">
              {hasDiscount && (
                <span className="product-original-price">${originalPrice}</span>
              )}
              <span className="product-final-price">${displayPrice}</span>
            </div>
          </div>

          {product.description && (
            <p className="product-description">{product.description}</p>
          )}

          {product.colorVariants?.length > 0 && (
            <div className="product-colors">
              <span className="product-field-label">Colors</span>
              <div className="product-color-swatches">
                {product.colorVariants.map((variant) => (
                  <button
                    key={variant.slug}
                    type="button"
                    title={variant.name}
                    aria-label={variant.name}
                    className={`color-swatch ${
                      (activeVariant?.slug || selectedColor) === variant.slug ? 'is-selected' : ''
                    }`}
                    style={{ backgroundColor: variant.hex || '#000000' }}
                    onClick={() => handleColorSelect(variant)}
                  />
                ))}
              </div>
            </div>
          )}

          {product.sizes?.length > 0 && (
            <div className="product-sizes">
              <div className="product-size-header">
                <span className="product-size-guide">Size Guide</span>
              </div>
              <select
                value={selectedSize}
                onChange={(e) => {
                  setSelectedSize(e.target.value);
                  setBagMessage('');
                }}
                className="product-size-select"
              >
                <option value="">Size</option>
                {product.sizes.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            disabled={!product.inStock}
            onClick={handleAddToBag}
            className={`product-bag-btn ${!product.inStock ? 'is-disabled' : ''}`}
          >
            {product.inStock ? 'Add To Bag' : 'Out Of Stock'}
          </button>

          {bagMessage && <p className="product-bag-feedback">{bagMessage}</p>}

          <div className="product-secondary-actions">
            <span>Easy Return</span>
            <button
              type="button"
              className="product-wishlist-btn"
              onClick={() => setWishlisted((prev) => !prev)}
            >
              {wishlisted ? '♥ Added To Wish List' : '♡ Add To Wish List'}
            </button>
          </div>

          {product.bundles?.length > 0 && (
            <div className="product-bundle-box">
              <h2>Buy the Bundle</h2>
              <div className="product-bundle-grid">
                {product.bundles.map((bundle) => (
                  <Link
                    key={bundle._id || bundle.slug}
                    to={`/bundles/${bundle.slug || bundle._id}`}
                    className="product-bundle-card"
                  >
                    {bundle.image && (
                      <img src={resolveImageUrl(bundle.image)} alt={bundle.name} />
                    )}
                    <span>{bundle.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {accordions.length > 0 && (
            <div className="product-accordions">
              {accordions.map((item) => {
                const isOpen = openAccordion === item.key;
                return (
                  <div key={item.key} className="product-accordion-item">
                    <button
                      type="button"
                      className="product-accordion-trigger"
                      onClick={() => toggleAccordion(item.key)}
                    >
                      <span>{item.title}</span>
                      <span>{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && (
                      <div className="product-accordion-content">{item.content}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}