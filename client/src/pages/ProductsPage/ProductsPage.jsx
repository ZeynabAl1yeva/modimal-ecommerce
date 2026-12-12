import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiHeart, FiFilter, FiX, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import api from '../../services/api';
import { getImageUrl } from '../../utils/imageUrl';
import { useStore } from '../../context/StoreContext';
import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import SafeImage from '../../components/Common/SafeImage';
import Price from '../../components/Common/Price';
import './ProductsPage.css';

const ITEMS_PER_PAGE = 9;
const imageStatusCache = new Map();

const COLOR_HEX_FALLBACK = {
  black: '#0c0c0c',
  white: '#ffffff',
  navy: '#1e2a44',
  blue: '#4a77a8',
  red: '#b83a2d',
  green: '#5a6d57',
  olive: '#6b705c',
  beige: '#d8cfc4',
  cream: '#f5f0e6',
  natural: '#e5dec9',
  'royal natural': '#d8cfc4',
  'mocha taupe': '#9e8b7e',
  wine: '#722f37',
  brown: '#6f4e37',
  grey: '#8e8e8e',
  gray: '#8e8e8e',
  pink: '#e2a9b3',
  purple: '#7d5ba6',
  yellow: '#e3c565',
  orange: '#d97b38',
};

const normalizeColorName = (val) =>
  String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');

const normalizeHex = (val) => {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return '';
  if (/^#[0-9a-f]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return s;
};

const checkSingleUrl = (url) => {
  if (!url) return Promise.resolve(false);
  if (imageStatusCache.has(url)) return Promise.resolve(imageStatusCache.get(url));

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      imageStatusCache.set(url, true);
      resolve(true);
    };
    img.onerror = () => {
      imageStatusCache.set(url, false);
      resolve(false);
    };
    img.src = url;
  });
};

const hasWorkingImage = async (images = []) => {
  const candidates = [...new Set((images || []).filter(Boolean))];
  for (const path of candidates) {
    const url = getImageUrl(path);
    if (await checkSingleUrl(url)) return true;
  }
  return false;
};

const getAllProductColors = (product, facetColors = []) => {
  const byHex = new Map();
  const byName = new Map();

  const addColor = (rawKey, name, hex) => {
    const cleanName = normalizeColorName(name || rawKey);
    if (!cleanName) return;

    const facetMatch = facetColors.find(
      (f) =>
        normalizeColorName(f.slug) === cleanName ||
        normalizeColorName(f.name) === cleanName
    );

    const resolvedHex = normalizeHex(
      hex || facetMatch?.hex || COLOR_HEX_FALLBACK[cleanName] || ''
    );

    const isPlaceholderName = /^first[-_ ]?color$/i.test(String(name || rawKey).trim());
    const displayName =
      name && !isPlaceholderName
        ? String(name).trim()
        : facetMatch?.name || String(name || rawKey).trim();

    if (resolvedHex) {
      const existing = byHex.get(resolvedHex);
      if (!existing || /^first[-_ ]?color$/i.test(existing.name)) {
        byHex.set(resolvedHex, {
          key: resolvedHex,
          name: displayName,
          hex: resolvedHex,
        });
      }
      return;
    }

    if (!byName.has(cleanName)) {
      byName.set(cleanName, {
        key: cleanName,
        name: displayName,
        hex: '#808080',
      });
    }
  };

  (product.colorVariants || []).forEach((v) => {
    addColor(v.slug || v.name, v.name, v.hex);
  });

  (product.colorOptions || []).forEach((c) => {
    if (typeof c === 'string') {
      addColor(c, c, null);
    } else if (c) {
      addColor(c.slug || c.name, c.name, c.hex);
    }
  });

  (product.colors || []).forEach((c) => {
    if (typeof c === 'string') {
      addColor(c, c, null);
    } else if (c) {
      addColor(c.slug || c.name, c.name, c.hex);
    }
  });

  const combined = [...byHex.values()];
  for (const item of byName.values()) {
    if (!combined.some((c) => normalizeColorName(c.name) === item.key)) {
      combined.push(item);
    }
  }

  return combined;
};

const ProductsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [allValidCatalog, setAllValidCatalog] = useState([]);
  const [rawFacets, setRawFacets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const { toggleWishlist, isWishlisted } = useStore();

  const category = searchParams.get('category') || '';
  const collection = searchParams.get('collection') || '';
  const color = searchParams.get('color') || '';
  const size = searchParams.get('size') || '';
  const inStock = searchParams.get('inStock') || '';
  const onSale = searchParams.get('onSale') || '';
  const search = searchParams.get('search') || '';
  const sort = searchParams.get('sort') || 'newest';
  const rawPage = Number(searchParams.get('page')) || 1;

  const selectedColors = color ? color.split(',') : [];
  const selectedSizes = size ? size.split(',') : [];

  useEffect(() => {
    let isCancelled = false;
    setLoading(true);

    const fetchAllCatalog = async () => {
      try {
        const [firstRes, facetRes] = await Promise.all([
          api.get('/products', { params: { page: 1, limit: 12 } }),
          api.get('/products/filters'),
        ]);

        let allItems = firstRes.data.data || [];
        const totalBackendPages = firstRes.data.pagination?.totalPages || 1;

        if (totalBackendPages > 1) {
          const pagePromises = [];
          for (let p = 2; p <= totalBackendPages; p++) {
            pagePromises.push(api.get('/products', { params: { page: p, limit: 12 } }));
          }
          const restResponses = await Promise.all(pagePromises);
          for (const r of restResponses) {
            allItems = allItems.concat(r.data.data || []);
          }
        }

        const checks = await Promise.all(
          allItems.map(async (item) => ({
            item,
            ok: await hasWorkingImage(item.images),
          }))
        );

        if (!isCancelled) {
          setAllValidCatalog(checks.filter((c) => c.ok).map((c) => c.item));
          setRawFacets(facetRes.data.data || null);
        }
      } catch {
        if (!isCancelled) setAllValidCatalog([]);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    fetchAllCatalog();

    return () => {
      isCancelled = true;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();

    const list = allValidCatalog.filter((p) => {
      if (category && p.category !== category) return false;
      if (collection && !(p.collections || []).includes(collection)) return false;
      if (selectedColors.length > 0) {
        const prodColors = (p.colors || []).map((c) => c.toLowerCase());
        if (!selectedColors.some((sc) => prodColors.includes(sc.toLowerCase()))) return false;
      }
      if (selectedSizes.length > 0) {
        const prodSizes = p.sizes || [];
        if (!selectedSizes.some((ss) => prodSizes.includes(ss))) return false;
      }
      if (inStock === 'true' && (!p.inStock || p.stockQuantity <= 0)) return false;
      if (onSale === 'true' && !p.discountEnabled) return false;
      if (q) {
        const hay = `${p.name} ${p.subtitle || ''} ${p.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sort === 'price_asc') {
      sorted.sort((a, b) => (a.finalPrice ?? a.price) - (b.finalPrice ?? b.price));
    } else if (sort === 'price_desc') {
      sorted.sort((a, b) => (b.finalPrice ?? b.price) - (a.finalPrice ?? a.price));
    } else if (sort === 'name_asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === 'name_desc') {
      sorted.sort((a, b) => b.name.localeCompare(a.name));
    }

    return sorted;
  }, [allValidCatalog, category, collection, selectedColors, selectedSizes, inStock, onSale, search, sort]);

  const facets = useMemo(() => {
    if (!rawFacets) return null;

    const matchesWithout = (omitKey) =>
      allValidCatalog.filter((p) => {
        if (omitKey !== 'category' && category && p.category !== category) return false;
        if (omitKey !== 'collection' && collection && !(p.collections || []).includes(collection))
          return false;
        if (omitKey !== 'color' && selectedColors.length > 0) {
          const prodColors = (p.colors || []).map((c) => c.toLowerCase());
          if (!selectedColors.some((sc) => prodColors.includes(sc.toLowerCase()))) return false;
        }
        if (omitKey !== 'size' && selectedSizes.length > 0) {
          const prodSizes = p.sizes || [];
          if (!selectedSizes.some((ss) => prodSizes.includes(ss))) return false;
        }
        if (inStock === 'true' && (!p.inStock || p.stockQuantity <= 0)) return false;
        if (onSale === 'true' && !p.discountEnabled) return false;
        return true;
      });

    const catBase = matchesWithout('category');
    const colBase = matchesWithout('collection');
    const colorBase = matchesWithout('color');

    return {
      categories: (rawFacets.categories || [])
        .map((c) => ({
          ...c,
          count: catBase.filter((p) => p.category === c.slug).length,
        }))
        .filter((c) => c.count > 0),
      collections: (rawFacets.collections || [])
        .map((col) => ({
          ...col,
          count: colBase.filter((p) => (p.collections || []).includes(col.slug)).length,
        }))
        .filter((col) => col.count > 0),
      colors: (rawFacets.colors || [])
        .map((clr) => ({
          ...clr,
          count: colorBase.filter((p) =>
            (p.colors || []).map((x) => x.toLowerCase()).includes(clr.slug.toLowerCase())
          ).length,
        }))
        .filter((clr) => clr.count > 0),
      sizes: rawFacets.sizes || [],
    };
  }, [rawFacets, allValidCatalog, category, collection, selectedColors, selectedSizes, inStock, onSale]);

  const totalItems = filteredProducts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const currentPage = Math.min(Math.max(1, rawPage), totalPages);

  useEffect(() => {
    if (!loading && rawPage !== currentPage) {
      const next = new URLSearchParams(searchParams);
      if (currentPage === 1) {
        next.delete('page');
      } else {
        next.set('page', String(currentPage));
      }
      setSearchParams(next, { replace: true });
    }
  }, [loading, rawPage, currentPage, searchParams, setSearchParams]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, currentPage]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleMultiParam = (key, val) => {
    const current = searchParams.get(key) ? searchParams.get(key).split(',') : [];
    const updated = current.includes(val)
      ? current.filter((item) => item !== val)
      : [...current, val];
    updateParam(key, updated.join(','));
  };

  const clearAllFilters = () => {
    setSearchParams({});
  };

  const getPageNumbers = (current, total) => {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    if (current <= 4) {
      return [1, 2, 3, 4, 5, '...', total];
    }
    if (current >= total - 3) {
      return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
    }
    return ['...', current - 2, current - 1, current, current + 1, current + 2, '...'];
  };

  const renderFilters = () => (
    <div className="filters-content">
      <div className="filters-top-bar">
        <h3>Filters</h3>
        {(category || collection || color || size || inStock || onSale || search) && (
          <button type="button" className="clear-filters-btn" onClick={clearAllFilters}>
            Clear All
          </button>
        )}
      </div>

      {facets?.categories?.length > 0 && (
        <div className="filter-group">
          <h4>Category</h4>
          <ul>
            {facets.categories.map((cat) => (
              <li key={cat.slug}>
                <label>
                  <input
                    type="checkbox"
                    checked={category === cat.slug}
                    onChange={() => updateParam('category', category === cat.slug ? '' : cat.slug)}
                  />
                  <span>
                    {cat.name} ({cat.count})
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {facets?.collections?.length > 0 && (
        <div className="filter-group">
          <h4>Collection</h4>
          <ul>
            {facets.collections.map((col) => (
              <li key={col.slug}>
                <label>
                  <input
                    type="checkbox"
                    checked={collection === col.slug}
                    onChange={() =>
                      updateParam('collection', collection === col.slug ? '' : col.slug)
                    }
                  />
                  <span>
                    {col.name} ({col.count})
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {facets?.colors?.length > 0 && (
        <div className="filter-group">
          <h4>Color</h4>
          <ul>
            {facets.colors.map((c) => (
              <li key={c.slug}>
                <label>
                  <input
                    type="checkbox"
                    checked={selectedColors.includes(c.slug)}
                    onChange={() => toggleMultiParam('color', c.slug)}
                  />
                  <span
                    className="filter-color-swatch"
                    style={{ backgroundColor: c.hex || '#808080' }}
                  />
                  <span>
                    {c.name} ({c.count})
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {facets?.sizes?.length > 0 && (
        <div className="filter-group">
          <h4>Size</h4>
          <div className="size-filter-grid">
            {facets.sizes.map((s) => (
              <button
                type="button"
                key={s.name}
                className={`size-chip ${selectedSizes.includes(s.name) ? 'active' : ''}`}
                onClick={() => toggleMultiParam('size', s.name)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="filter-group">
        <h4>Availability &amp; Sale</h4>
        <ul>
          <li>
            <label>
              <input
                type="checkbox"
                checked={inStock === 'true'}
                onChange={() => updateParam('inStock', inStock === 'true' ? '' : 'true')}
              />
              <span>In Stock Only</span>
            </label>
          </li>
          <li>
            <label>
              <input
                type="checkbox"
                checked={onSale === 'true'}
                onChange={() => updateParam('onSale', onSale === 'true' ? '' : 'true')}
              />
              <span>On Sale</span>
            </label>
          </li>
        </ul>
      </div>
    </div>
  );

  const breadcrumbItems =
    category || collection
      ? [
          { label: 'Shop All', to: '/products' },
          { label: (category || collection).replace(/-/g, ' ') },
        ]
      : search
        ? [
            { label: 'Shop All', to: '/products' },
            { label: `Search: "${search}"` },
          ]
        : [{ label: 'Shop All' }];

  return (
    <div className="products-page">
      <Breadcrumb items={breadcrumbItems} />

      <div className="products-page-header">
        <div>
          <h1>{category || collection ? (category || collection).replace(/-/g, ' ') : 'Shop All'}</h1>
          {!loading && <p>{totalItems} items</p>}
        </div>

        <div className="products-controls">
          <button
            type="button"
            className="mobile-filter-trigger"
            onClick={() => setMobileFilterOpen(true)}
          >
            <FiFilter /> Filter
          </button>

          <select value={sort} onChange={(e) => updateParam('sort', e.target.value)}>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name_asc">Name: A–Z</option>
            <option value="name_desc">Name: Z–A</option>
          </select>
        </div>
      </div>

      <div className="products-layout">
        <aside className="filters-sidebar">{renderFilters()}</aside>

        <div className="products-main">
          {loading ? (
            <p className="status-text">Loading products...</p>
          ) : paginatedProducts.length === 0 ? (
            <div className="empty-state">
              <p>No products match your selected filters.</p>
              <button type="button" onClick={clearAllFilters}>
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="catalog-grid">
              {paginatedProducts.map((product) => {
                const liked = isWishlisted(product._id);
                const allColors = getAllProductColors(product, rawFacets?.colors || []);

                return (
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

                    {allColors.length > 0 && (
                      <div className="product-colors">
                        {allColors.map((c) => (
                          <span
                            key={c.key}
                            className="color-dot"
                            style={{ backgroundColor: c.hex }}
                            title={c.name}
                          />
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {!loading && totalItems > ITEMS_PER_PAGE && (
            <div className="pagination-bar">
              <button
                type="button"
                className="page-arrow-btn"
                disabled={currentPage <= 1}
                onClick={() =>
                  updateParam('page', currentPage - 1 === 1 ? '' : String(currentPage - 1))
                }
                aria-label="Previous page"
              >
                <FiChevronLeft />
              </button>

              <div className="page-numbers-list">
                {getPageNumbers(currentPage, totalPages).map((item, idx) =>
                  item === '...' ? (
                    <span key={`dots-${idx}`} className="page-dots">
                      ...
                    </span>
                  ) : (
                    <button
                      type="button"
                      key={item}
                      className={`page-num-btn ${currentPage === item ? 'active' : ''}`}
                      onClick={() => updateParam('page', item === 1 ? '' : String(item))}
                    >
                      {item}
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                className="page-arrow-btn"
                disabled={currentPage >= totalPages}
                onClick={() => updateParam('page', String(currentPage + 1))}
                aria-label="Next page"
              >
                <FiChevronRight />
              </button>
            </div>
          )}
        </div>
      </div>

      {mobileFilterOpen && (
        <div className="mobile-filter-overlay" onClick={() => setMobileFilterOpen(false)}>
          <div className="mobile-filter-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-filter-head">
              <span>Filters</span>
              <button type="button" onClick={() => setMobileFilterOpen(false)}>
                <FiX />
              </button>
            </div>
            {renderFilters()}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductsPage;