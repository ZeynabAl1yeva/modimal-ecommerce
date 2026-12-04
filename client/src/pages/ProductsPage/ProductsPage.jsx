import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiHeart, FiFilter, FiX } from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../../components/Common/SafeImage';
import Price from '../../components/Common/Price';
import './ProductsPage.css';

const ProductsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [facets, setFacets] = useState(null);
  const [pagination, setPagination] = useState(null);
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
  const page = Number(searchParams.get('page')) || 1;

  const selectedColors = color ? color.split(',') : [];
  const selectedSizes = size ? size.split(',') : [];

  useEffect(() => {
    const query = {};
    if (category) query.category = category;
    if (collection) query.collection = collection;
    if (color) query.color = color;
    if (size) query.size = size;
    if (inStock) query.inStock = inStock;
    if (onSale) query.onSale = onSale;
    if (search) query.search = search;

    api
      .get('/products/filters', { params: query })
      .then((res) => setFacets(res.data.data))
      .catch(() => {});
  }, [category, collection, color, size, inStock, onSale, search]);

  useEffect(() => {
    setLoading(true);
    const query = { page, limit: 12, sort };
    if (category) query.category = category;
    if (collection) query.collection = collection;
    if (color) query.color = color;
    if (size) query.size = size;
    if (inStock) query.inStock = inStock;
    if (onSale) query.onSale = onSale;
    if (search) query.search = search;

    api
      .get('/products', { params: query })
      .then((res) => {
        setProducts(res.data.data || []);
        setPagination(res.data.pagination || null);
      })
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [category, collection, color, size, inStock, onSale, search, sort, page]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key !== 'page') next.set('page', '1');
    setSearchParams(next);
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
        <h4>Availability & Sale</h4>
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

  return (
    <div className="products-page">
      <div className="products-page-header">
        <div>
          <h1>{category || collection ? (category || collection).replace(/-/g, ' ') : 'Shop All'}</h1>
          {pagination && <p>{pagination.total} items</p>}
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
          ) : products.length === 0 ? (
            <div className="empty-state">
              <p>No products match your selected filters.</p>
              <button type="button" onClick={clearAllFilters}>
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="catalog-grid">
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
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="pagination-bar">
              <button
                type="button"
                disabled={!pagination.hasPrevPage}
                onClick={() => updateParam('page', String(page - 1))}
              >
                Previous
              </button>
              <span>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() => updateParam('page', String(page + 1))}
              >
                Next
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