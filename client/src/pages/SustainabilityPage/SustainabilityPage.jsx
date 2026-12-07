import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import sustainabilityImg from '../../assets/Sustainability.jpg';
import './SustainabilityPage.css';

const SustainabilityPage = () => {
  return (
    <div className="sustainability-page">
      <Breadcrumb items={[{ label: 'Sustainability' }]} />

      <div
        className="sust-hero"
        style={{ backgroundImage: `url(${sustainabilityImg})` }}
      >
        <div className="sust-hero-overlay">
          <h1>Sustainability</h1>
          <p>Thoughtfully crafted garments designed for longevity and minimal environmental impact.</p>
        </div>
      </div>

      <div className="sust-content">
        <div className="sust-block">
          <h2>Natural & Certified Materials</h2>
          <p>
            We prioritize organic cotton, European flax linen, and low-impact fibers that feel gentle
            on the skin and return safely to the earth.
          </p>
        </div>

        <div className="sust-block">
          <h2>Ethical Production</h2>
          <p>
            Every Modimal piece is produced in small batches with partner ateliers committed to fair
            wages, safe working conditions, and transparent supply chains.
          </p>
        </div>

        <div className="sust-block">
          <h2>Circular Packaging</h2>
          <p>
            All orders ship in 100% recycled and compostable mailers with soy-based inks, eliminating
            single-use plastics from our delivery process.
          </p>
        </div>
      </div>
    </div>
  );
};

export default SustainabilityPage;