import { Link } from 'react-router-dom';
import heroImg from '../../assets/Hero.png';
import './Hero.css';

const Hero = () => {
  return (
    <section className="hero" style={{ backgroundImage: `url(${heroImg})` }}>
      <div className="hero-container">
        <div className="hero-content">
          <h1>
            Elegance In Simplicity,
            <br />
            Earth’s Harmony
          </h1>
          <Link to="/products?collection=new-in" className="hero-btn">
            New In
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Hero;