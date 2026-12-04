import { Link } from 'react-router-dom';
import sustainabilityImg from '../../assets/Sustainability.jpg';
import './Sustainability.css';

const Sustainability = () => {
  return (
    <section
      className="sustainability"
      style={{ backgroundImage: `url(${sustainabilityImg})` }}
    >
      <div className="sustainability-container">
        <div className="sustainability-content">
          <p>
            Stylish Sustainability In Clothing Promotes Eco-Friendly Choices For A Greater Future
          </p>
          <Link to="/sustainability" className="sustainability-btn">
            Sustainability
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Sustainability;