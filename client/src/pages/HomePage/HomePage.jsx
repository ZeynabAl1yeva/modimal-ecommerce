import Hero from '../../components/Hero/Hero';
import BestSellers from '../../components/BestSellers/BestSellers';
import Collection from '../../components/Collection/Collection';
import Modiweek from '../../components/Modiweek/Modiweek';
import Sustainability from '../../components/Sustainability/Sustainability';
import FollowUs from '../../components/FollowUs/FollowUs';

const HomePage = () => {
  return (
    <main>
      <Hero />
      <BestSellers />
      <Collection />
      <Modiweek />
      <Sustainability />
      <FollowUs />
    </main>
  );
};

export default HomePage;