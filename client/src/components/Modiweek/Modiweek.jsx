import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import SafeImage from '../Common/SafeImage';
import './Modiweek.css';

const Modiweek = () => {
  const [days, setDays] = useState([]);

  useEffect(() => {
    api
      .get('/collections/modiweek')
      .then((res) => setDays(res.data.data?.collection?.items || []))
      .catch(() => {});
  }, []);

  if (!days.length) return null;

  return (
    <section className="modiweek">
      <h2>Modiweek</h2>

      <div className="modiweek-list">
        {days.map((day) => (
          <Link
            key={day.slug}
            to={`/modiweek?day=${day.slug}`}
            className="modiweek-card"
          >
            <div className="modiweek-image">
              <SafeImage path={day.image} alt={day.name} />
            </div>
            <p>{day.name}</p>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default Modiweek;