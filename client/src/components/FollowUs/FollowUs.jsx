import follow1 from '../../assets/follow1.jpg';
import follow2 from '../../assets/follow2.jpg';
import follow3 from '../../assets/follow3.jpg';
import follow4 from '../../assets/follow4.jpg';
import follow5 from '../../assets/follow5.jpg';
import './FollowUs.css';

const FollowUs = () => {
  return (
    <section className="follow-us">
      <h2>Follow Us @Modimal</h2>

      <div className="follow-gallery">
        <div className="follow-main">
          <img src={follow1} alt="Modimal Instagram 1" />
        </div>

        <div className="follow-grid">
          <img src={follow2} alt="Modimal Instagram 2" />
          <img src={follow3} alt="Modimal Instagram 3" />
          <img src={follow4} alt="Modimal Instagram 4" />
          <img src={follow5} alt="Modimal Instagram 5" />
        </div>
      </div>
    </section>
  );
};

export default FollowUs;