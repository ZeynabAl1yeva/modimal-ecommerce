import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { getImageUrl } from '../../utils/imageUrl';
import SafeImage from '../Common/SafeImage';
import './Collection.css';

const checkImageExists = (path) =>
  new Promise((resolve) => {
    const url = getImageUrl(path);
    if (!url) return resolve(false);
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });

const Collection = () => {
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    const loadValidCategories = async () => {
      try {
        const res = await api.get('/categories');
        const list = res.data.data || [];

        const enriched = await Promise.all(
          list.map(async (cat) => {
            const candidatePaths = [];
            if (cat.image) candidatePaths.push(cat.image);

            try {
              const prodRes = await api.get('/products', {
                params: { category: cat.slug, limit: 6 },
              });
              for (const prod of prodRes.data.data || []) {
                for (const imgPath of prod.images || []) {
                  if (imgPath && !candidatePaths.includes(imgPath)) {
                    candidatePaths.push(imgPath);
                  }
                }
              }
            } catch {
              // ignore product fetch error
            }

            for (const path of candidatePaths) {
              const isValid = await checkImageExists(path);
              if (isValid) {
                return { ...cat, image: path };
              }
            }

            return { ...cat, image: '' };
          })
        );

        setCategories(enriched.filter((c) => Boolean(c.image)).slice(0, 4));
      } catch {
        // ignore category fetch error
      }
    };

    loadValidCategories();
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