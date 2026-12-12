import { Link } from 'react-router-dom';
import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import { getImageUrl } from '../../utils/imageUrl';
import './MaterialsPage.css';

const MATERIALS_LIST = [
  {
    id: 'cotton',
    title: 'Cotton',
    image: '/images/materials-cotton.jpg',
    fallback:
      'https://images.unsplash.com/photo-1595341888016-a392ef81b7de?auto=format&fit=crop&w=900&q=80',
    paragraphs: [
      'We Use Certified Organic Cotton Which Is Grown Without The Use Of Conventional Synthetic Pesticides And Fertilizers. As A Result, We Are Minimizing Emissions In Our Farming Practices, Protecting Soil Health And Biodiversity, And Protecting The Health Of Surrounding Communities.',
      'All Of Our Organic Cotton Fabrics Are Made Using Organic Cotton Yarns That Are Certified By The Global Organic Textile Standard (GOTS).',
    ],
    reverse: false,
  },
  {
    id: 'wool',
    title: 'Wool',
    image: '/images/materials-wool.jpg',
    fallback:
      'https://images.unsplash.com/photo-1584992236310-6edddc08acff?auto=format&fit=crop&w=900&q=80',
    paragraphs: [
      'Wool Is A Natural Fiber With Great Performance Features Such As Thermoregulating Properties, Durability, And Natural Water Repellency, Making It A Versatile Material To Include In Our Line. At This Point In Our Journey, Animal Welfare Is Extremely Important To Us, And Therefore We Only Source RWS (Responsible Wool Standard) Certified Wool From Humane And Eco-Friendly Farms That Align With Our Animal Welfare Guidelines.',
    ],
    reverse: true,
  },
  {
    id: 'linen',
    title: 'Linen',
    image: '/images/materials-linen.jpg',
    fallback:
      'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=900&q=80',
    paragraphs: [
      'Prized Throughout The Ages, Flax Linen Is A Sustainable Material Made From The Flax Plant. Flax Is Naturally Pest-Resistant, Thus Requires Less Pesticides, While Its Biology Enables It To Hold Moisture Better And Breathe Very Well In Comparison To Cotton And The Soil. It Also Absorbs Carbon Dioxide From The Atmosphere And Is Beneficial In Improving Soil Health.',
    ],
    reverse: false,
  },
  {
    id: 'silk',
    title: 'Silk',
    image: '/images/materials-silk.jpg',
    fallback:
      'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=900&q=80',
    paragraphs: [
      'Organic Silk Comes From Responsible Silk Farming That Produces Raw Silk Through A Traditional Method. The Silkworms Are Fed Mulberry Tree Leaves From Organic Agriculture With Zero Pesticides. The Entire Process Has Minimal Impact And Results In A Luxurious Fabric That Is Gentle On Both The Environment And Your Skin. We Are Working Toward Increasing Our Use Of Organic Silk In Our Collections.',
    ],
    reverse: true,
  },
  {
    id: 'cashmere',
    title: 'Cashmere',
    image: '/images/materials-cashmere.jpg',
    fallback:
      'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=900&q=80',
    paragraphs: [
      'We Are Proud To Source Our Cashmere Through The Good Cashmere Standard By The Aid By Trade Foundation (AbTF). The Standard Is An Independent Verification System That Supports Certified Cashmere Producers For The Well-Being Of Cashmere Goats, Protects The Environment And Supports The Herders That Raise Them.',
    ],
    reverse: false,
  },
];

const MaterialsPage = () => {
  const handleFallback = (fallbackUrl) => (e) => {
    e.currentTarget.onerror = null;
    e.currentTarget.src = fallbackUrl;
  };

  return (
    <main className="mat-page">
      <div className="mat-container">
        <Breadcrumb
          items={[
            { label: 'Sustainability', to: '/sustainability' },
            { label: 'Materials' },
          ]}
        />

        <h1 className="mat-page-title">Sustainably Sourced Materials</h1>

        <div className="mat-intro">
          <p>
            At Modimal, We Are Driven Increasingly By The Need To Design For The Future. That Is Why
            We Are Committed To Sourcing Quality Materials That Will Have Less Impact On The
            Environment.
          </p>
          <p>
            By March 2020, 84% Of The 300+ Materials We&apos;ve Utilized Are More Sustainably
            Sourced. Our Goal Is To Use Only 100% Sustainably Sourced Materials By 2025.
          </p>
          <p>
            There Are Five Kinds Of Fabrics In Our Collections That Are Organic And Responsible
            Sourced, And We Highlight These So You Can Make Conscious Choices When You Shop.
          </p>
        </div>

        <section className="mat-list">
          {MATERIALS_LIST.map((item) => (
            <article
              key={item.id}
              id={item.id}
              className={`mat-row ${item.reverse ? 'is-reversed' : ''}`}
            >
              <div className="mat-media">
                <img
                  src={getImageUrl(item.image)}
                  alt={item.title}
                  onError={handleFallback(item.fallback)}
                />
              </div>

              <div className="mat-content">
                <h2>{item.title}</h2>
                {item.paragraphs.map((text, idx) => (
                  <p key={idx}>{text}</p>
                ))}
              </div>
            </article>
          ))}
        </section>

        <div className="mat-footer-notes">
          <p>
            We Are Continually Exploring More Sustainable Alternatives That Offer The Same Quality
            And Performance. We Are Soon Introducing Fabrics To Our Collections Which Are Recycling
            And Repurposing. By Giving A New Life To Leftover Fabrics Through Recycling And
            Repurposing, We Can Reduce Our Demand On The World&apos;s Limited Natural Resources.
            Recycled Fabrics Also Make Up Less The Impact Across Both The Production And Consumer
            Stages Of A Product&apos;s Life.
          </p>
          <p>
            We Track Our Material Usage And Progress Annually As Part Of Textile Exchange&apos;s
            Corporate Fiber And Materials Benchmark. View Our Latest Report{' '}
            <Link to="/sustainability" className="mat-inline-link">
              Here.
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
};

export default MaterialsPage;