import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import SafeImage from '../../components/Common/SafeImage';
import Price from '../../components/Common/Price';
import './ModiweekPage.css';

const ModiweekPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [collection, setCollection] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const activeDay = searchParams.get('day') || '';

  useEffect(() => {
    setLoading(true);
    api
      .get('/collections/modiweek', {
        params: {
          ...(activeDay ? { day: activeDay } : {}),
          page: 1,
          limit: 12,
        },
      })
      .then((res) => {
        setCollection(res.data.data?.collection || null);
        setProducts(res.data.data?.products || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [activeDay]);

  const days = collection?.items || [];

  return (
    <div className="modiweek-page">
      <div className="modiweek-page-head">
        <h1>{collection?.name || 'Modiweek'}</h1>
        <p>{collection?.description || 'Curated daily outfits for every day of the week.'}</p>
      </div>

      {days.length > 0 && (
        <div className="modiweek-days-tabs">
          <button
            type="button"
            className={!activeDay ? 'active' : ''}
            onClick={() => setSearchParams({})}
          >
            All Days
          </button>
          {days.map((d) => (
            <button
              type="button"
              key={d.slug}
              className={activeDay === d.slug ? 'active' : ''}
              onClick={() => setSearchParams({ day: d.slug })}
            >
              {d.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className="modiweek-status">Loading looks...</p>
      ) : products.length === 0 ? (
        <p className="modiweek-status">No outfits assigned to this day yet.</p>
      ) : (
        <div className="modiweek-products-grid">
          {products.map((product) => (
            <article className="product-card" key={product._id}>
              <div className="product-image-wrap">
                <Link to={`/products/${product._id}`}>
                  <SafeImage path={product.images?.[0]} alt={product.name} />
                </Link>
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

export default ModiweekPage;