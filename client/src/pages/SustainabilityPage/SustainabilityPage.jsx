import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import { getImageUrl } from '../../utils/imageUrl';
import './SustainabilityPage.css';

const MISSION_PILLARS = [
  {
    title: 'Minimalism',
    description:
      'We Believe Less Is More. Our Thoughtfully Design Pieces Embrace Minimalism Ensuring That Each Item Is Versatile, Timeless And Remains Relevant In Your Wardrobe. By Choosing Quality Over Quantity, We Encourage Intentional Consumption.',
  },
  {
    title: 'Circular',
    description:
      "Embracing The Circular Economy We Design With Longevity In Mind. Our Products Are Made Using The Highest Quality Materials To Ensure That They Last. When You're Ready To Part With Your Clothes, We're Committed To Reusing And Recycling Them.",
  },
  {
    title: 'Ethical',
    description:
      'Every Stitch Tells A Story. Our Garments Are Meticulously Crafted By Skilled Artisans Who Share Our Values Of Ethical And Fair Labor Practices. This Dedication To Craftsmanship Not Only Ensures Exceptional Quality But Also Supports A Network Of Talented Individuals.',
  },
  {
    title: 'Transparency',
    description:
      'We Value Openness And Transparency. As Part Of Our Journey To Continuously Improve Our Practices, We Are Committed To Sharing Every Step Of Our Process. From Sourcing To Production, We Want You To Know The Story Behind Each Piece You Wear. We Are Committed To Complete Transparency In Our Supply Chain.',
  },
  {
    title: 'Eco - Friendly Materials',
    description:
      'We Are Dedicated To Reducing Our Environmental Impact. Our Clothing Is Made Using Sustainably Sourced Materials, Carefully Selected To Minimize Harm To The Planet. From Organic Fabrics To Innovative Recycled Materials, We Are Committed To A Lighter Footprint.',
  },
  {
    title: 'Community And Empowerment',
    description:
      'Our Brand Is Part Of A Community That Strives To Create A Positive Impact. Through Collaborations And Initiatives, We Aim To Inspire And Empower Individuals To Make Conscious Choices And Contribute To Positive Change.',
  },
];

const TOPIC_DETAILS = {
  processing:
    'We partner with OEKO-TEX® certified dye houses and closed-loop water recycling facilities to minimize chemical runoff and energy consumption across every production stage.',
  packaging:
    'Every Modimal order arrives in 100% recycled FSC-certified paper mailers, compostable garment bags, and seed-paper hangtags you can plant at home.',
  'product-care':
    'Cold machine washing, line drying in the shade, and gentle steaming extend the lifespan of natural fibers while saving up to 80% of laundry energy.',
  suppliers:
    'We work directly with family-owned mills and audited ateliers that guarantee living wages, safe working conditions, and full supply-chain traceability.',
};

const BREADCRUMB_LABELS = {
  mission: 'Mission',
  processing: 'Processing',
  packaging: 'Packaging',
  'product-care': 'Product Care',
  suppliers: 'Our Suppliers',
};

const HERO_FALLBACK =
  'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1600&q=80';

const FEATURE_FALLBACKS = {
  processing:
    'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=900&q=80',
  materials:
    'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=900&q=80',
  packaging:
    'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=900&q=80',
  care:
    'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=900&q=80',
};

const PEOPLE_TOP_ROW = [
  {
    src: '/images/sustainability-people-1.jpg',
    fallback:
      'https://images.unsplash.com/photo-1605289355680-75fb41239154?auto=format&fit=crop&w=700&q=80',
    alt: 'Artisan sewing garment',
  },
  {
    src: '/images/sustainability-people-2.jpg',
    fallback:
      'https://images.unsplash.com/photo-1584992236310-6edddc08acff?auto=format&fit=crop&w=700&q=80',
    alt: 'Natural spun yarn rolls',
  },
  {
    src: '/images/sustainability-people-3.jpg',
    fallback:
      'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=900&q=80',
    alt: 'Tailors collaborating in studio',
  },
];

const PEOPLE_BOTTOM_ROW = [
  {
    src: '/images/sustainability-people-4.jpg',
    fallback:
      'https://images.unsplash.com/photo-1537832816519-689ad163238b?auto=format&fit=crop&w=800&q=80',
    alt: 'Pattern designer sketching',
  },
  {
    src: '/images/sustainability-people-5.jpg',
    fallback:
      'https://images.unsplash.com/photo-1595341888016-a392ef81b7de?auto=format&fit=crop&w=600&q=80',
    alt: 'Organic cotton grower',
  },
  {
    src: '/images/sustainability-people-6.jpg',
    fallback:
      'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=600&q=80',
    alt: 'Fabric quality specialist',
  },
  {
    src: '/images/sustainability-people-7.jpg',
    fallback:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=700&q=80',
    alt: 'Supplier partner portrait',
  },
];

const SustainabilityPage = () => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [openTopic, setOpenTopic] = useState(null);

  const activeSectionKey = hash.replace('#', '');
  const currentCrumbLabel = BREADCRUMB_LABELS[activeSectionKey] || 'Mission';

  useEffect(() => {
    if (!hash) return;
    const id = hash.replace('#', '');

    if (id === 'materials') {
      navigate('/sustainability/materials', { replace: true });
      return;
    }

    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (TOPIC_DETAILS[id]) {
        setOpenTopic(id);
      }
    }
  }, [hash, navigate]);

  const handleFallback = (fallbackUrl) => (e) => {
    e.currentTarget.onerror = null;
    e.currentTarget.src = fallbackUrl;
  };

  const toggleTopic = (key) => {
    setOpenTopic((prev) => (prev === key ? null : key));
  };

  return (
    <div className="sp-page">
      <div className="sp-breadcrumb-wrap">
        <Breadcrumb
          items={[
            { label: 'Sustainability', to: '/sustainability' },
            { label: currentCrumbLabel },
          ]}
        />
      </div>

      <section className="sp-hero">
        <img
          src={getImageUrl('/images/sustainability-hero.jpg')}
          alt="Elegance In Simplicity, Earth's Harmony"
          onError={handleFallback(HERO_FALLBACK)}
        />
        <div className="sp-hero-overlay">
          <h1>Elegance In Simplicity, Earth&apos;s Harmony</h1>
        </div>
      </section>

      <div className="sp-container">
        <section id="mission" className="sp-mission">
          <h2 className="sp-main-title">Sustainability At Modimal</h2>
          <p className="sp-lead-text">
            At Modimal, Sustainability Is At The Heart Of Everything We Do. Our Brand Identity,
            Characterized By Its Simplicity And Elegance, Is A Reflection Of Our Commitment To A
            More Sustainable Future.
          </p>

          <h3 className="sp-section-heading">Our Mission, The Modimal Six:</h3>

          <div className="sp-pillars-grid">
            {MISSION_PILLARS.map((item) => (
              <article key={item.title} className="sp-pillar-card">
                <h4>{item.title}</h4>
                <p>{item.description}</p>
              </article>
            ))}
          </div>

          <p className="sp-summary-text">
            Guided By Our Core Missions, We Intertwine Sustainability Into Every Thread Of Our
            Brand, From Thoughtfully Sourced Materials And Innovative Manufacturing Processes To
            Nurturing Product Longevity And Embracing Eco-Friendly Packaging – All Harmonizing To
            Create A More Meaningful And Responsible Approach To Fashion.
          </p>
        </section>

        <section className="sp-staggered-grid">
          <div className="sp-staggered-col">
            <article id="processing" className="sp-feature-card is-compact">
              <div className="sp-feature-media">
                <img
                  src={getImageUrl('/images/sustainability-processing.jpg')}
                  alt="Processing"
                  onError={handleFallback(FEATURE_FALLBACKS.processing)}
                />
              </div>
              <button
                type="button"
                className="sp-olive-btn"
                onClick={() => toggleTopic('processing')}
              >
                Processing
              </button>
              {openTopic === 'processing' && (
                <p className="sp-topic-drawer">{TOPIC_DETAILS.processing}</p>
              )}
            </article>

            <article id="packaging" className="sp-feature-card is-tall">
              <div className="sp-feature-media">
                <img
                  src={getImageUrl('/images/sustainability-packaging.jpg')}
                  alt="Packaging"
                  onError={handleFallback(FEATURE_FALLBACKS.packaging)}
                />
              </div>
              <button
                type="button"
                className="sp-olive-btn"
                onClick={() => toggleTopic('packaging')}
              >
                Packaging
              </button>
              {openTopic === 'packaging' && (
                <p className="sp-topic-drawer">{TOPIC_DETAILS.packaging}</p>
              )}
            </article>
          </div>

          <div className="sp-staggered-col">
            <article id="materials" className="sp-feature-card is-tall">
              <div className="sp-feature-media">
                <img
                  src={getImageUrl('/images/sustainability-materials.jpg')}
                  alt="Materials"
                  onError={handleFallback(FEATURE_FALLBACKS.materials)}
                />
              </div>
              <Link to="/sustainability/materials" className="sp-olive-btn">
                Materials
              </Link>
            </article>

            <article id="product-care" className="sp-feature-card is-compact">
              <div className="sp-feature-media">
                <img
                  src={getImageUrl('/images/sustainability-care.jpg')}
                  alt="Product Care"
                  onError={handleFallback(FEATURE_FALLBACKS.care)}
                />
              </div>
              <button
                type="button"
                className="sp-olive-btn"
                onClick={() => toggleTopic('product-care')}
              >
                Product Care
              </button>
              {openTopic === 'product-care' && (
                <p className="sp-topic-drawer">{TOPIC_DETAILS['product-care']}</p>
              )}
            </article>
          </div>
        </section>

        <p className="sp-quote-text">
          &ldquo;With Every Step, Our Quest For Sustainability Is Surpassed By Our Trio Of
          Suppliers, United In Our Shared Dedication To Ethical Craftsmanship And A More Conscious
          Future.&rdquo;
        </p>

        <section id="suppliers" className="sp-people">
          <h3 className="sp-section-heading">People Beyond Us</h3>

          <div className="sp-collage-top">
            {PEOPLE_TOP_ROW.map((photo) => (
              <div key={photo.alt} className="sp-collage-cell">
                <img
                  src={getImageUrl(photo.src)}
                  alt={photo.alt}
                  onError={handleFallback(photo.fallback)}
                />
              </div>
            ))}
          </div>

          <div className="sp-collage-bottom">
            {PEOPLE_BOTTOM_ROW.map((photo) => (
              <div key={photo.alt} className="sp-collage-cell">
                <img
                  src={getImageUrl(photo.src)}
                  alt={photo.alt}
                  onError={handleFallback(photo.fallback)}
                />
              </div>
            ))}
          </div>

          <div className="sp-suppliers-cta">
            <button
              type="button"
              className="sp-olive-btn sp-suppliers-btn"
              onClick={() => toggleTopic('suppliers')}
            >
              Our Suppliers
            </button>
            {openTopic === 'suppliers' && (
              <p className="sp-topic-drawer sp-suppliers-drawer">{TOPIC_DETAILS.suppliers}</p>
            )}
          </div>

          <p className="sp-closing-text">
            With Modimal, You&apos;re Not Just Wearing Fashion – You&apos;re Making A Statement. A
            Statement That Elegance And Sustainability Can Coexist, Shaping A More Responsible And
            Beautiful Future For Us All.
          </p>
        </section>
      </div>
    </div>
  );
};

export default SustainabilityPage;