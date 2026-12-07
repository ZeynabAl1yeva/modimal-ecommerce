import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiHeart } from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../Common/SafeImage';
import './Modiweek.css';

const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const Modiweek = () => {
  const [items, setItems] = useState([]);
  const { wishlist = [], toggleWishlist } = useStore();

  useEffect(() => {
    const fetchModiweek = async () => {
      try {
        const res = await api.get('/products', {
          params: { collection: 'modiweek', limit: 7 },
        });
        setItems(res.data?.data || []);
      } catch {
        setItems([]);
      }
    };
    fetchModiweek();
  }, []);

  const isLiked = (id) =>
    wishlist.some((w) => (w?._id || w?.productId || w) === id);

  return (
    <section className="modiweek-section">
      <div className="section-header">
        <h2>Modiweek</h2>
      </div>

      <div className="modiweek-grid">
        {DAYS.map((day, index) => {
          const prod = items[index];
          if (!prod) return null;

          return (
            <div className="modiweek-card" key={day}>
              <div className="modiweek-img-wrap">
                <Link to={`/modiweek?day=${day}`}>
                  <SafeImage path={prod.images?.[0]} alt={day} />
                </Link>
                <button
                  type="button"
                  className="wish-btn"
                  onClick={() => toggleWishlist(prod)}
                  aria-label="Wishlist"
                >
                  {isLiked(prod._id) ? <FaHeart className="liked" /> : <FiHeart />}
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