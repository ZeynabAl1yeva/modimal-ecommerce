import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FiHeart, FiTruck, FiPlus, FiMinus, FiChevronRight } from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import SafeImage from '../../components/Common/SafeImage';
import SafeVideo from '../../components/Common/SafeVideo';
import Price from '../../components/Common/Price';
import './ProductDetailPage.css';

const ProductDetailPage = () => {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [activeBundle, setActiveBundle] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [brokenRelatedIds, setBrokenRelatedIds] = useState({});
  const [activeImg, setActiveImg] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [openSection, setOpenSection] = useState('fabric');
  const [bundleSizes, setBundleSizes] = useState({});
  const [bundleStartIdx, setBundleStartIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const { addToCart, toggleWishlist, isWishlisted } = useStore();

  useEffect(() => {
    setLoading(true);
    setError('');
    setActiveImg(0);
    setSelectedSize('');
    setBundleSizes({});
    setBundleStartIdx(0);
    setBrokenRelatedIds({});

    api
      .get(`/products/${id}`)
      .then(async (res) => {
        const data = res.data.data;
        setProduct(data);

        if (data.sizes?.length === 1) {
          setSelectedSize(data.sizes[0]);
        }

        // Oxşar məhsulları çəkirik
        let others = [];
        if (data.category) {
          try {
            const relRes = await api.get('/products', {
              params: { category: data.category, limit: 6 },
            });
            others = (relRes.data.data || []).filter((item) => item._id !== data._id);
            setRelatedProducts(others);
          } catch {
            setRelatedProducts([]);
          }
        }

        // Bundle təyini: əvvəl məhsulun öz bundle-ı, yoxdursa ümumi /bundles, o da yoxdursa uyğun cütlük
        let chosenBundle = data.bundles?.[0] || null;

        if (!chosenBundle) {
          try {
            const bRes = await api.get('/bundles', { params: { page: 1, limit: 5 } });
            const allBundles = bRes.data.data || [];
            if (allBundles.length > 0) {
              const firstBundle = allBundles[0];
              if (firstBundle.products?.length >= 2) {
                chosenBundle = firstBundle;
              } else if (firstBundle._id) {
                const detailB = await api.get(`/bundles/${firstBundle._id}`);
                chosenBundle = detailB.data.data || firstBundle;
              }
            }
          } catch {
            // ignore bundle fetch error
          }
        }

        // Əgər bazada hazır bundle yoxdursa və ya məhsulları tam deyilsə, cari məhsul + uyğun məhsuldan bundle qururuq
        if (!chosenBundle || !(chosenBundle.products?.length >= 2)) {
          let partner = others[0];
          if (!partner) {
            try {
              const fallbackRes = await api.get('/products', { params: { page: 1, limit: 4 } });
              partner = (fallbackRes.data.data || []).find((p) => p._id !== data._id);
            } catch {
              // ignore
            }
          }

          if (partner) {
            const p1Orig = Number(data.price) || 160;
            const p1Sale = Number(data.finalPrice ?? data.price) || p1Orig;
            const p2Orig = Number(partner.price) || 160;
            const p2Sale = Number(partner.finalPrice ?? partner.price) || p2Orig;

            const totalOrig = +(p1Orig + p2Orig).toFixed(2);
            const totalDiscounted = +((p1Sale + p2Sale) * 0.95).toFixed(2);

            chosenBundle = {
              _id: `virtual-bundle-${data._id}-${partner._id}`,
              isVirtual: true,
              name: `${data.name} + ${partner.name} Set`,
              price: totalOrig,
              finalPrice: totalDiscounted,
              inStock: data.inStock && partner.inStock,
              images: [data.images?.[0], partner.images?.[0]].filter(Boolean),
              products: [
                {
                  productId: data._id,
                  quantity: 1,
                  product: {
                    ...data,
                    price: p1Orig,
                    finalPrice: +(p1Sale * 0.95).toFixed(2),
                  },
                },
                {
                  productId: partner._id,
                  quantity: 1,
                  product: {
                    ...partner,
                    price: p2Orig,
                    finalPrice: +(p2Sale * 0.95).toFixed(2),
                  },
                },
              ],
            };
          }
        }

        setActiveBundle(chosenBundle);

        if (chosenBundle?.products) {
          const initialSizes = {};
          chosenBundle.products.forEach((entry, idx) => {
            const pSizes = entry.product?.sizes?.length ? entry.product.sizes : ['S/M', 'M/L'];
            initialSizes[entry.productId || idx] = pSizes[0];
          });
          setBundleSizes(initialSizes);
        }
      })
      .catch((err) => setError(err.response?.data?.message || 'Product not found'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="detail-status">Loading product...</div>;
  if (error || !product) return <div className="detail-status">{error || 'Product not found'}</div>;

  const liked = isWishlisted(product._id);
  const hasSizes = product.sizes?.length > 0;
  const canAdd = product.inStock && product.stockQuantity > 0 && (!hasSizes || selectedSize);
  const visibleRelated = relatedProducts.filter((item) => !brokenRelatedIds[item._id]).slice(0, 3);
  const productVideos = Array.isArray(product.videos) ? product.videos.filter(Boolean) : [];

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

  const handleAddBundleToCart = () => {
    if (!activeBundle || !activeBundle.inStock) return;

    if (activeBundle.isVirtual) {
      (activeBundle.products || []).forEach((entry, idx) => {
        const itemProd = entry.product;
        if (!itemProd) return;
        const itemKey = entry.productId || idx;
        addToCart({
          type: 'product',
          productId: itemProd._id,
          name: itemProd.name,
          price: itemProd.finalPrice ?? itemProd.price,
          image: itemProd.images?.[0],
          size: bundleSizes[itemKey] || itemProd.sizes?.[0] || undefined,
          quantity: 1,
        });
      });
      return;
    }

    addToCart({
      type: 'bundle',
      bundleId: activeBundle._id,
      name: activeBundle.name,
      price: activeBundle.finalPrice ?? activeBundle.price,
      image: activeBundle.images?.[0] || product.images?.[0],
      sizes: bundleSizes,
      quantity: 1,
    });
  };

  const toggleAccordion = (key) => {
    setOpenSection((prev) => (prev === key ? '' : key));
  };

  const bundleProducts = activeBundle?.products || [];
  const visibleBundleItems = bundleProducts.slice(bundleStartIdx, bundleStartIdx + 2);
  const hasMoreBundleItems = bundleProducts.length > 2;

  const handleNextBundleSlide = () => {
    setBundleStartIdx((prev) => (prev + 2 >= bundleProducts.length ? 0 : prev + 1));
  };

  return (
    <div className="product-detail-page">
      <Breadcrumb
        items={[
          product.category
            ? {
                label: product.category.replace(/-/g, ' '),
                to: `/products?category=${product.category}`,
              }
            : { label: 'Collection', to: '/products' },
          { label: product.name },
        ]}
      />

      <div className="detail-top-grid">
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
            <SafeImage
              path={product.images?.[activeImg]}
              fallbacks={product.images}
              alt={product.name}
            />
            {(product.images || []).length > 1 && (
              <div className="mobile-gallery-dots">
                {product.images.map((_, idx) => (
                  <button
                    type="button"
                    key={idx}
                    className={activeImg === idx ? 'active' : ''}
                    onClick={() => setActiveImg(idx)}
                  />
                ))}
              </div>
            )}

            {productVideos.length > 0 && (
              <div className="product-videos-list">
                {productVideos.map((vidPath, vIdx) => (
                  <SafeVideo
                    key={`${vidPath}-${vIdx}`}
                    path={vidPath}
                    className="detail-product-video"
                    ariaLabel={`${product.name} video ${vIdx + 1}`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="detail-info">
          <div className="detail-title-row">
            <h1>{product.name}</h1>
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

          {hasSizes && (
            <div className="detail-section">
              <div className="size-header-row">
                <span className="size-guide-label">Size Guide</span>
              </div>
              <select
                className="detail-size-select"
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
              >
                <option value="">Size</option>
                {product.sizes.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            className="add-cart-btn"
            disabled={!canAdd}
            onClick={handleAddToCart}
          >
            {!product.inStock || product.stockQuantity <= 0
              ? 'Out Of Stock'
              : 'Add To Cart'}
          </button>

          <div className="detail-sub-actions">
            <span className="easy-return-text">
              <FiTruck /> Easy Return
            </span>
            <button
              type="button"
              className="wish-inline-btn"
              onClick={() => toggleWishlist(product)}
            >
              {liked ? <FaHeart color="#5A6D57" /> : <FiHeart />}
              <span>{liked ? 'Added To Wish List' : 'Add To Wish List'}</span>
            </button>
          </div>

          {/* Buy the Bundle Card */}
          {activeBundle && visibleBundleItems.length > 0 && (
            <div className="buy-bundle-box">
              <div className="buy-bundle-header">Buy the Bundle</div>

              <div className="buy-bundle-items">
                {visibleBundleItems.map((entry, idx) => {
                  const itemProd = entry.product || {};
                  const itemKey = entry.productId || `${bundleStartIdx}-${idx}`;
                  const itemSizes = itemProd.sizes?.length ? itemProd.sizes : ['S/M', 'M/L'];
                  const origPrice = Number(itemProd.price || 0);
                  const salePrice = Number(itemProd.finalPrice ?? origPrice);
                  const hasItemDiscount = origPrice > salePrice;

                  return (
                    <div className="bundle-item-col" key={itemKey}>
                      <Link
                        to={
                          entry.productId
                            ? `/products/${entry.productId}`
                            : `/bundles/${activeBundle._id}`
                        }
                        className="bundle-item-img"
                      >
                        <SafeImage
                          path={itemProd.images?.[0] || activeBundle.images?.[0]}
                          fallbacks={itemProd.images || activeBundle.images}
                          alt={itemProd.name || activeBundle.name}
                        />
                      </Link>

                      <h4 className="bundle-item-title">{itemProd.name || activeBundle.name}</h4>

                      {origPrice > 0 && (
                        <div className="bundle-item-price">
                          {hasItemDiscount && (
                            <span className="bundle-old-price">${origPrice.toFixed(2)}</span>
                          )}
                          <span className="bundle-sale-price">${salePrice.toFixed(2)}</span>
                        </div>
                      )}

                      <select
                        className="bundle-size-select"
                        value={bundleSizes[itemKey] || itemSizes[0]}
                        onChange={(e) =>
                          setBundleSizes((prev) => ({ ...prev, [itemKey]: e.target.value }))
                        }
                      >
                        {itemSizes.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}

                {visibleBundleItems.length === 2 && (
                  <span className="bundle-plus-badge" aria-hidden="true">
                    +
                  </span>
                )}

                {hasMoreBundleItems && (
                  <button
                    type="button"
                    className="bundle-more-arrow"
                    onClick={handleNextBundleSlide}
                    title="Next item"
                  >
                    <FiChevronRight />
                  </button>
                )}
              </div>

              <div className="buy-bundle-footer">
                <div className="buy-bundle-total">
                  {Number(activeBundle.price) > Number(activeBundle.finalPrice ?? activeBundle.price) && (
                    <span className="bundle-old-price">
                      ${Number(activeBundle.price).toFixed(2)}
                    </span>
                  )}
                  <span className="bundle-sale-price">
                    ${Number(activeBundle.finalPrice ?? activeBundle.price).toFixed(2)}
                  </span>
                </div>

                <button
                  type="button"
                  className="add-bundle-cart-btn"
                  disabled={!activeBundle.inStock}
                  onClick={handleAddBundleToCart}
                >
                  {activeBundle.inStock ? 'ADD BUNDLE TO CART' : 'OUT OF STOCK'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="detail-specs-grid">
        <div className="specs-accordion-box">
          <div className="spec-acc-item">
            <button type="button" className="spec-acc-head" onClick={() => toggleAccordion('fitting')}>
              <span>Fitting</span>
              {openSection === 'fitting' ? <FiMinus /> : <FiPlus />}
            </button>
            {openSection === 'fitting' && (
              <div className="spec-acc-body">
                <p>{product.fitting || 'Designed for a relaxed, flattering fit. Fits true to size.'}</p>
              </div>
            )}
          </div>

          <div className="spec-acc-item">
            <button type="button" className="spec-acc-head" onClick={() => toggleAccordion('fabric')}>
              <span>Fabric & Care</span>
              {openSection === 'fabric' ? <FiMinus /> : <FiPlus />}
            </button>
            {openSection === 'fabric' && (
              <div className="spec-acc-body">
                <strong>Fabric:</strong>
                <p>{product.material || 'Tailored Stretch, Certified European Natural Fibers.'}</p>
                <strong>Care:</strong>
                <p>
                  {product.careInstructions ||
                    'Cold Machine Wash, Line Dry. Do Not Tumble Dry Or Dry Clean, Do Not Use Bleach Or Fabric Softener.'}
                </p>
              </div>
            )}
          </div>

          <div className="spec-acc-item">
            <button type="button" className="spec-acc-head" onClick={() => toggleAccordion('details')}>
              <span>Product Detail</span>
              {openSection === 'details' ? <FiMinus /> : <FiPlus />}
            </button>
            {openSection === 'details' && (
              <div className="spec-acc-body">
                {product.productDetails?.length > 0 ? (
                  <ul>
                    {product.productDetails.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                ) : (
                  <p>{product.productDetailsDescription || product.subtitle || product.description}</p>
                )}
              </div>
            )}
          </div>

          <div className="spec-acc-item">
            <button type="button" className="spec-acc-head" onClick={() => toggleAccordion('shipping')}>
              <span>Shipping And Return</span>
              {openSection === 'shipping' ? <FiMinus /> : <FiPlus />}
            </button>
            {openSection === 'shipping' && (
              <div className="spec-acc-body">
                <strong>Shipping:</strong>
                <p>Is Free On US, Canada Orders Are $175.</p>
                <strong>Returns:</strong>
                <p>
                  {product.shippingAndReturns ||
                    'Unwashed, Unworn Items Are Eligible For Returns Or Exchanges Within 30 Days Of Purchase. Final Sale Items Are Not Eligible For Returns Or Exchanges.'}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="specs-material-box">
          <h3>{product.fabricTitle || 'Silk'}</h3>
          <p>
            This Material Is Our Signature High-Stretch Fabric That Drapes Like Silk And Is Soft To
            The Touch. OEKO-TEX® Certified And Made In A Mill 100% Powered By Renewable Energy
            (Solar And Biomass).
          </p>
          <div className="material-badges">
            <span>Quick Dry</span>
            <span>Chemical Free</span>
            <span>Machine Washable</span>
          </div>
        </div>
      </div>

      {visibleRelated.length > 0 && (
        <section className="you-may-also-like">
          <h2>You May Also Like</h2>
          <div className="related-grid">
            {visibleRelated.map((item) => {
              const itemLiked = isWishlisted(item._id);
              return (
                <article className="product-card" key={item._id}>
                  <div className="product-image-wrap">
                    <Link to={`/products/${item._id}`}>
                      <SafeImage
                        path={item.images?.[0]}
                        fallbacks={item.images}
                        alt={item.name}
                        onAllFailed={() =>
                          setBrokenRelatedIds((prev) =>
                            prev[item._id] ? prev : { ...prev, [item._id]: true }
                          )
                        }
                      />
                    </Link>
                    <button
                      type="button"
                      className="wishlist-btn"
                      onClick={() => toggleWishlist(item)}
                    >
                      {itemLiked ? <FaHeart color="#5A6D57" /> : <FiHeart />}
                    </button>
                  </div>

                  <div className="product-info">
                    <div>
                      <Link to={`/products/${item._id}`} className="product-title">
                        {item.name}
                      </Link>
                      <p className="product-subtitle">{item.subtitle || item.category}</p>
                    </div>
                    <Price item={item} />
                  </div>

                  <div className="product-colors">
                    {(item.colorOptions || []).map((color) => (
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
      )}
    </div>
  );
};

export default ProductDetailPage;