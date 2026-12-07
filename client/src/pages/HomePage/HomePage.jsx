import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiX } from 'react-icons/fi';
import Hero from '../../components/Hero/Hero';
import BestSellers from '../../components/BestSellers/BestSellers';
import Collection from '../../components/Collection/Collection';
import Modiweek from '../../components/Modiweek/Modiweek';
import Sustainability from '../../components/Sustainability/Sustainability';
import FollowUs from '../../components/FollowUs/FollowUs';
import './HomePage.css';

const HomePage = () => {
  const [showWelcome, setShowWelcome] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (sessionStorage.getItem('modimal_show_welcome') === 'true') {
      setShowWelcome(true);
      sessionStorage.removeItem('modimal_show_welcome');
    }
  }, []);

  const handleCloseWelcome = () => {
    setShowWelcome(false);
  };

  const handleCreateStyle = () => {
    setShowWelcome(false);
    navigate('/products');
  };

  return (
    <div className="home-page">
      <Hero />
      <BestSellers />
      <Collection />
      <Modiweek />
      <Sustainability />
      <FollowUs />

      {showWelcome && (
        <div className="welcome-modal-backdrop" onClick={handleCloseWelcome}>
          <div className="welcome-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="welcome-modal-close"
              onClick={handleCloseWelcome}
              aria-label="Close"
            >
              <FiX />
            </button>

            <h2>Welcome To Modimal</h2>
            <p className="welcome-tagline">Elegance In Simplicity, Earth’s Harmony</p>
            <p className="welcome-question">Is It Your First Experience On Modimal?</p>

            <button
              type="button"
              className="welcome-cta-btn"
              onClick={handleCreateStyle}
            >
              Create Your Own Style
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default HomePage;