import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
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

function isProductInWishlist(wishlistArr, productId) {
  if (!Array.isArray(wishlistArr) || !productId) return false;
  return wishlistArr.some((item) =>
    typeof item === 'string'
      ? item === productId
      : (item?._id || item?.id || item?.productId) === productId
  );
}

function VideoThumbButton({ src, poster, isActive, onSelect }) {
  const videoRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveVideoUrl(src);

  if (!resolvedSrc || failed) return null;

  const handleMouseEnter = () => {
    const el = videoRef.current;
    if (el) {
      el.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
    const el = videoRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
  };

  return (
    <button
      type="button"
      className={`product-thumb-btn product-video-thumb ${isActive ? 'is-active' : ''}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={onSelect}
      aria-label="Play product video"
    >
      <video
        ref={videoRef}
        src={resolvedSrc}
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
      />
      <span className="product-video-badge" aria-hidden="true">▶</span>
    </button>
  );
}

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const sizeDropdownRef = useRef(null);
  const store = useStore();
  const { wishlist = [], addToCart, toggleWishlist, addToWishlist, removeFromWishlist, setIsCartOpen } = store;

  const [product, setProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const [activeMedia, setActiveMedia] = useState({ type: 'image', index: 0 });
  const [openAccordions, setOpenAccordions] = useState({
    fitting: false,
    care: true,
    details: false,
    shipping: true,
  });
  const [bagMessage, setBagMessage] = useState('');

  useEffect(() => {
    function handleOutsideClick(event) {
      if (sizeDropdownRef.current && !sizeDropdownRef.current.contains(event.target)) {
        setSizeMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    let ignore = false;

    async function fetchProduct() {
      setLoading(true);
      setError('');
      setActiveMedia({ type: 'image', index: 0 });
      setSelectedSize('');
      setSizeMenuOpen(false);
      setBagMessage('');

      try {
        const response = await fetch(`${API_BASE}/api/products/${id}`);
        const json = await response.json();

        if (!response.ok || !json?.data) {
          throw new Error(json?.message || 'Məhsul tapılmadı');
        }

        const currentProduct = json.data;

        if (!ignore) {
          setProduct(currentProduct);
          setSelectedColor(
            currentProduct.defaultColor || currentProduct.colorVariants?.[0]?.slug || ''
          );
        }

        const categoryQuery = currentProduct.category
          ? `?category=${encodeURIComponent(currentProduct.category)}&limit=6`
          : '?limit=6';
        const relResponse = await fetch(`${API_BASE}/api/products${categoryQuery}`);
        const relJson = await relResponse.json();
        let items = Array.isArray(relJson?.data)
          ? relJson.data.filter((item) => item._id !== currentProduct._id)
          : [];

        if (items.length < 3) {
          const allResponse = await fetch(`${API_BASE}/api/products?limit=6`);
          const allJson = await allResponse.json();
          if (Array.isArray(allJson?.data)) {
            const extra = allJson.data.filter(
              (item) =>
                item._id !== currentProduct._id &&
                !items.some((existing) => existing._id === item._id)
            );
            items = [...items, ...extra];
          }
        }

        if (!ignore) {
          setRelatedProducts(items.slice(0, 3));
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
  const productVideos = getProductVideos(product, activeVariant);
  const resolvedVideos = productVideos.map(resolveVideoUrl).filter(Boolean);

  const mainImageUrl =
    activeMedia.type === 'image'
      ? galleryImages[activeMedia.index] || galleryImages[0] || ''
      : galleryImages[0] || '';

  const activeVideoUrl =
    activeMedia.type === 'video'
      ? resolvedVideos[activeMedia.index] || resolvedVideos[0] || null
      : null;

  const displayPrice = activeVariant?.finalPrice ?? product.finalPrice ?? product.price;
  const originalPrice = activeVariant?.price ?? product.price;
  const hasDiscount =
    Boolean(activeVariant?.discountEnabled ?? product.discountEnabled) &&
    displayPrice < originalPrice;

  const currentProductId = activeVariant?.productId || product._id;
  const wishlisted = isProductInWishlist(wishlist, currentProductId);

  const handleColorSelect = (variant) => {
    if (variant.productId && variant.productId !== product._id) {
      navigate(`/products/${variant.productId}`);
      return;
    }
    setSelectedColor(variant.slug);
    setActiveMedia({ type: 'image', index: 0 });
  };

  const handleToggleWishlist = (targetProduct) => {
    const targetId = targetProduct?._id || targetProduct?.id;
    if (!targetId) return;

    const alreadyWished = isProductInWishlist(wishlist, targetId);

    if (typeof toggleWishlist === 'function') {
      toggleWishlist(targetProduct);
    } else if (alreadyWished && typeof removeFromWishlist === 'function') {
      removeFromWishlist(targetId);
    } else if (!alreadyWished && typeof addToWishlist === 'function') {
      addToWishlist(targetProduct);
    }
  };

  const handleAddToBag = () => {
    if (!product.inStock) return;
    if (product.sizes?.length && !selectedSize) {
      setBagMessage('Please select a size');
      return;
    }

    const productForCart = activeVariant
      ? {
          ...product,
          _id: activeVariant.productId || product._id,
          name: activeVariant.productName || product.name,
          slug: activeVariant.productSlug || product.slug,
          price: activeVariant.price ?? product.price,
          finalPrice: activeVariant.finalPrice ?? product.finalPrice ?? product.price,
          images: activeVariant.images?.length ? activeVariant.images : product.images,
          selectedColor: activeVariant.name,
        }
      : product;

    if (typeof addToCart === 'function') {
      addToCart(productForCart, selectedSize, 1);
    }
    if (typeof setIsCartOpen === 'function') {
      setIsCartOpen(true);
    }
    setBagMessage('Added to cart');
  };

  const toggleAccordion = (key) => {
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const accordions = [
    { key: 'fitting', title: 'Fitting', content: product.fitting },
    { key: 'care', title: 'Fabric & Care', content: product.careInstructions },
    {
      key: 'details',
      title: 'Product Detail',
      content: product.productDetailsDescription || product.productDetails?.join('\n'),
    },
    { key: 'shipping', title: 'Shipping And Return', content: product.shippingAndReturns },
  ].filter((item) => item.content);

  const materialTitle =
    product.materialTitle ||
    (product.material ? 'Material & Craftsmanship' : product.baseProductName || 'Product Highlights');
  const materialBody =
    product.material || product.subtitle || product.productDetailsDescription || '';
  const materialTags = Array.isArray(product.productDetails)
    ? product.productDetails.slice(0, 3)
    : [];

  const hasThumbnails = resolvedVideos.length + galleryImages.length > 1;

  return (
    <main className="product-detail-page">
      <nav className="product-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        {product.category && (
          <>
            <Link to={`/products?category=${product.category}`}>
              {product.category.replace(/-/g, ' ')}
            </Link>
            <span>/</span>
          </>
        )}
        <span className="product-breadcrumb-current">{product.name}</span>
      </nav>

      <section className="product-detail-layout">
        <div className="product-left-column">
          <div className="product-gallery">
            {hasThumbnails && (
              <div className="product-thumbnails">
                {productVideos.map((videoPath, idx) => (
                  <VideoThumbButton
                    key={videoPath}
                    src={videoPath}
                    poster={galleryImages[0] || ''}
                    isActive={activeMedia.type === 'video' && activeMedia.index === idx}
                    onSelect={() => setActiveMedia({ type: 'video', index: idx })}
                  />
                ))}

                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    className={`product-thumb-btn ${
                      activeMedia.type === 'image' && activeMedia.index === idx ? 'is-active' : ''
                    }`}
                    onClick={() => setActiveMedia({ type: 'image', index: idx })}
                  >
                    <img src={imgUrl} alt={`${product.name} ${idx + 1}`} />
                  </button>
                ))}
              </div>
            )}

            <div className="product-main-column">
              <div className="product-main-image-wrap">
                {activeVideoUrl ? (
                  <video
                    key={activeVideoUrl}
                    src={activeVideoUrl}
                    poster={galleryImages[0] || ''}
                    className="product-main-video"
                    controls
                    autoPlay
                    playsInline
                  />
                ) : (
                  mainImageUrl && (
                    <img
                      src={mainImageUrl}
                      alt={product.name}
                      className="product-main-image"
                    />
                  )
                )}
              </div>
            </div>
          </div>

          {accordions.length > 0 && (
            <div className="product-accordions-box">
              {accordions.map((item) => {
                const isOpen = Boolean(openAccordions[item.key]);
                return (
                  <div key={item.key} className="product-accordion-item">
                    <button
                      type="button"
                      className={`product-accordion-trigger ${isOpen ? 'is-open' : ''}`}
                      onClick={() => toggleAccordion(item.key)}
                    >
                      <span>{item.title}</span>
                      <span className="product-accordion-icon">{isOpen ? '−' : '+'}</span>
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

        <div className="product-info-column">
          <h1 className="product-title">{product.name}</h1>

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
            <div className="product-sizes" ref={sizeDropdownRef}>
              <div className="product-size-header">
                <span className="product-size-guide">Size Guide</span>
              </div>

              <div className="product-size-dropdown">
                <button
                  type="button"
                  className={`product-size-trigger ${sizeMenuOpen ? 'is-open' : ''}`}
                  onClick={() => setSizeMenuOpen((prev) => !prev)}
                  aria-expanded={sizeMenuOpen}
                >
                  <span>{selectedSize ? `Size: ${selectedSize}` : 'Size'}</span>
                  <span className="product-size-chevron">{sizeMenuOpen ? '▴' : '▾'}</span>
                </button>

                {sizeMenuOpen && (
                  <ul className="product-size-menu" role="listbox">
                    {product.sizes.map((size) => (
                      <li key={size}>
                        <button
                          type="button"
                          className={`product-size-option ${
                            selectedSize === size ? 'is-selected' : ''
                          }`}
                          onClick={() => {
                            setSelectedSize(size);
                            setSizeMenuOpen(false);
                            setBagMessage('');
                          }}
                        >
                          {size}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={!product.inStock}
            onClick={handleAddToBag}
            className={`product-bag-btn ${!product.inStock ? 'is-disabled' : ''}`}
          >
            <span>{product.inStock ? 'Add To Cart' : 'Out Of Stock'}</span>
            <span className="product-btn-price">
              {hasDiscount && (
                <span className="product-btn-original-price">${originalPrice}</span>
              )}
              <span>${displayPrice}</span>
            </span>
          </button>

          {bagMessage && <p className="product-bag-feedback">{bagMessage}</p>}

          <div className="product-secondary-actions">
            <span className="product-action-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
                <path d="M3.27 6.96L12 12.01l8.73-5.05" />
                <path d="M12 22.08V12" />
              </svg>
              <span>Easy Return</span>
            </span>

            <button
              type="button"
              className="product-wishlist-btn"
              onClick={() => handleToggleWishlist(product)}
            >
              <span>{wishlisted ? '♥' : '♡'}</span>
              <span>{wishlisted ? 'Added To Wish List' : 'Add To Wish List'}</span>
            </button>
          </div>

          {(materialBody || materialTags.length > 0) && (
            <div className="product-material-card">
              <h2 className="product-material-title">{materialTitle}</h2>
              {materialBody && <p className="product-material-body">{materialBody}</p>}
              {materialTags.length > 0 && (
                <div className="product-material-tags">
                  {materialTags.map((tag) => (
                    <span key={tag} className="product-material-tag">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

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
        </div>
      </section>

      {relatedProducts.length > 0 && (
        <section className="product-related-section">
          <h2 className="product-related-heading">You May Also Like</h2>
          <div className="product-related-grid">
            {relatedProducts.map((item) => {
              const cardImg = resolveImageUrl(item.images?.[0] || item.productImages?.[0]);
              const cardPrice = item.finalPrice ?? item.price;
              const isCardWished = isProductInWishlist(wishlist, item._id);
              const swatches = item.colorVariants?.length
                ? item.colorVariants
                : item.colorOptions || [];

              return (
                <article key={item._id} className="related-product-card">
                  <div className="related-card-media">
                    <Link to={`/products/${item._id}`}>
                      {cardImg && <img src={cardImg} alt={item.name} />}
                    </Link>
                    <button
                      type="button"
                      className="related-card-wish"
                      aria-label="Add to wishlist"
                      onClick={() => handleToggleWishlist(item)}
                    >
                      {isCardWished ? '♥' : '♡'}
                    </button>
                  </div>

                  <div className="related-card-meta">
                    <div className="related-card-top">
                      <Link to={`/products/${item._id}`} className="related-card-title">
                        {item.baseProductName || item.name}
                      </Link>
                      <span className="related-card-price">${cardPrice}</span>
                    </div>

                    <p className="related-card-subtitle">{item.name}</p>

                    {swatches.length > 0 && (
                      <div className="related-card-swatches">
                        {swatches.slice(0, 4).map((sw, i) => (
                          <span
                            key={`${sw.name || sw.slug}-${i}`}
                            className="related-card-dot"
                            style={{ backgroundColor: sw.hex || '#000000' }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}