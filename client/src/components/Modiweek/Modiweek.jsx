import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiHeart } from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import api from '../../services/api';
import { getImageUrl } from '../../utils/imageUrl';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../Common/SafeImage';
import './Modiweek.css';

const DAYS_ORDER = [
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
];

const FALLBACK_DAY_IMAGES = [
  '/images/beja-shirt-jacket-white-1.jpg',
  '/images/evora-dress-maison-print-1.jpg',
  '/images/rhea-skirt-royal-natural-1.jpg',
  '/images/beja-shirt-jacket-white.jpg',
];

const checkImageExists = (path) =>
  new Promise((resolve) => {
    const url = getImageUrl(path);
    if (!url) return resolve(false);
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });

const Modiweek = () => {
  const [dayCards, setDayCards] = useState(() =>
    DAYS_ORDER.map((day, idx) => ({
      day,
      image: FALLBACK_DAY_IMAGES[idx % FALLBACK_DAY_IMAGES.length],
      product: null,
    }))
  );
  const { wishlist = [], toggleWishlist } = useStore();

  useEffect(() => {
    let isMounted = true;

    const loadWidgetDays = async () => {
      try {
        const res = await api.get('/products', {
          params: { collection: 'modiweek', limit: 30 },
        });
        const rawModi = res.data?.data || [];

        const validated = await Promise.all(
          rawModi.map(async (prod) => {
            const validImgs = [];
            for (const imgPath of prod.images || []) {
              if (await checkImageExists(imgPath)) {
                validImgs.push(imgPath);
              }
            }
            return validImgs.length > 0 ? { ...prod, images: validImgs } : null;
          })
        );

        const modiweekProducts = validated.filter(Boolean);
        if (!modiweekProducts.length || !isMounted) return;

        const built = DAYS_ORDER.map((day, idx) => {
          const matched = modiweekProducts.filter(
            (p) =>
              p.modiweekDay?.toLowerCase() === day.toLowerCase() ||
              p.day?.toLowerCase() === day.toLowerCase()
          );

          const p1 =
            matched[0] ||
            modiweekProducts[(idx * 2) % modiweekProducts.length] ||
            null;

          const heroImage =
            p1?.images?.[0] ||
            FALLBACK_DAY_IMAGES[idx % FALLBACK_DAY_IMAGES.length];

          return {
            day,
            image: heroImage,
            product: p1,
          };
        });

        if (isMounted) {
          setDayCards(built);
        }
      } catch {
        // ilkin fallback dəyərlər qalır
      }
    };

    loadWidgetDays();
    return () => {
      isMounted = false;
    };
  }, []);

  const isLiked = (prod) => {
    if (!prod?._id) return false;
    return wishlist.some((w) => (w?._id || w?.productId || w) === prod._id);
  };

  return (
    <section className="modiweek-section">
      <div className="section-header">
        <h2>Modiweek</h2>
      </div>

      <div className="modiweek-grid">
        {dayCards.map(({ day, image, product }) => {
          const liked = isLiked(product);

          return (
            <div className="modiweek-card" key={day}>
              <div className="modiweek-img-wrap">
                <Link to={`/modiweek?day=${day}`}>
                  <SafeImage path={image} alt={day} />
                </Link>
                <button
                  type="button"
                  className="wish-btn"
                  onClick={() => {
                    if (product) {
                      toggleWishlist(product);
                    }
                  }}
                  aria-label={`Save ${day} look to wishlist`}
                >
                  {liked ? <FaHeart className="liked" /> : <FiHeart />}
                </button>
              </div>
              <Link to={`/modiweek?day=${day}`} className="modiweek-day-link">
                {day}
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default Modiweek;