import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import SafeImage from '../Common/SafeImage';
import './Collection.css';

const Collection = () => {
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    const loadCategoriesWithImages = async () => {
      try {
        const res = await api.get('/categories');
        const list = res.data.data || [];

        const enriched = await Promise.all(
          list.map(async (cat) => {
            if (cat.image) return cat;
            try {
              const prodRes = await api.get('/products', {
                params: { category: cat.slug, limit: 1 },
              });
              const firstImg = prodRes.data.data?.[0]?.images?.[0] || '';
              return { ...cat, image: firstImg };
            } catch {
              return { ...cat, image: '' };
            }
          })
        );

        setCategories(enriched.filter((c) => Boolean(c.image)).slice(0, 4));
      } catch {
        // ignore
      }
    };

    loadCategoriesWithImages();
  }, []);

  if (!categories.length) return null;

  return (
    <section className="collection">
      <h2>Collection</h2>

      <div className="collection-grid">
        {categories.map((cat) => (
          <Link
            key={cat._id}
            to={`/products?category=${cat.slug}`}
            className="collection-card"
          >
            <SafeImage path={cat.image} alt={cat.name} />
            <span className="collection-label">{cat.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default Collection;