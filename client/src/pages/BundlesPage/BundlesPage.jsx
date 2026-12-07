import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import SafeImage from '../../components/Common/SafeImage';
import Price from '../../components/Common/Price';
import './BundlesPage.css';

const BundlesPage = () => {
  const { id } = useParams();
  const [bundles, setBundles] = useState([]);
  const [singleBundle, setSingleBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const { addToCart } = useStore();

  useEffect(() => {
    setLoading(true);
    if (id) {
      api
        .get(`/bundles/${id}`)
        .then((res) => setSingleBundle(res.data.data))
        .catch(() => setSingleBundle(null))
        .finally(() => setLoading(false));
    } else {
      api
        .get('/bundles', { params: { page: 1, limit: 12 } })
        .then((res) => setBundles(res.data.data || []))
        .catch(() => setBundles([]))
        .finally(() => setLoading(false));
    }
  }, [id]);

  if (loading) return <div className="bundles-status">Loading bundles...</div>;

  if (id) {
    if (!singleBundle) return <div className="bundles-status">Bundle not found.</div>;
    return (
      <div className="bundles-page">
        <Breadcrumb
          items={[
            { label: 'Bundles', to: '/bundles' },
            { label: singleBundle.name },
          ]}
        />

        <div className="bundle-detail-grid">
          <div className="bundle-detail-img">
            <SafeImage path={singleBundle.images?.[0]} alt={singleBundle.name} />
          </div>
          <div className="bundle-detail-info">
            <h1>{singleBundle.name}</h1>
            <p className="bundle-desc">{singleBundle.description}</p>
            <div className="bundle-price-box">
              <Price item={singleBundle} />
            </div>
            <h3>Included Items ({singleBundle.productCount})</h3>
            <ul className="bundle-items-list">
              {(singleBundle.products || []).map((entry) => (
                <li key={entry.productId}>
                  {entry.product ? (
                    <Link to={`/products/${entry.productId}`}>{entry.product.name}</Link>
                  ) : (
                    <span>Product item</span>
                  )}{' '}
                  × {entry.quantity}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="bundle-add-btn"
              disabled={!singleBundle.inStock}
              onClick={() =>
                addToCart({
                  type: 'bundle',
                  bundleId: singleBundle._id,
                  name: singleBundle.name,
                  price: singleBundle.finalPrice ?? singleBundle.price,
                  image: singleBundle.images?.[0],
                  quantity: 1,
                })
              }
            >
              {singleBundle.inStock ? 'Add Bundle To Bag' : 'Out of Stock'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bundles-page">
      <Breadcrumb items={[{ label: 'Bundles' }]} />

      <h1>Curated Bundles</h1>
      {bundles.length === 0 ? (
        <p className="bundles-status">No active bundles available.</p>
      ) : (
        <div className="bundles-grid">
          {bundles.map((b) => (
            <article className="bundle-card" key={b._id}>
              <Link to={`/bundles/${b._id}`} className="bundle-card-img">
                <SafeImage path={b.images?.[0]} alt={b.name} />
              </Link>
              <div className="bundle-card-body">
                <Link to={`/bundles/${b._id}`}>
                  <h3>{b.name}</h3>
                </Link>
                <p>{b.productCount} items included</p>
                <Price item={b} />
                <button
                  type="button"
                  className="bundle-add-btn"
                  disabled={!b.inStock}
                  onClick={() =>
                    addToCart({
                      type: 'bundle',
                      bundleId: b._id,
                      name: b.name,
                      price: b.finalPrice ?? b.price,
                      image: b.images?.[0],
                      quantity: 1,
                    })
                  }
                >
                  {b.inStock ? 'Add Bundle To Bag' : 'Out of Stock'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default BundlesPage;