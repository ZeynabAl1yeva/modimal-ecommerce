import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiHeart } from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import api from '../../services/api';
import { getImageUrl } from '../../utils/imageUrl';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../../components/Common/SafeImage';
import SafeVideo from '../../components/Common/SafeVideo';
import './ModiweekPage.css';

const DAYS_ORDER = [
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
];

const FALLBACK_IMAGES = [
  '/images/beja-shirt-jacket-white-1.jpg',
  '/images/evora-dress-maison-print-1.jpg',
  '/images/rhea-skirt-royal-natural-1.jpg',
  '/images/beja-shirt-jacket-white.jpg',
];

const checkImageExists = (path) =>
  new Promise((resolve) => {
    const url = getImageUrl(path);
    if (!url) return resolve(false);
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });

const ModiweekPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDay = DAYS_ORDER.includes(searchParams.get('day'))
    ? searchParams.get('day')
    : 'Saturday';

  const [selectedDay, setSelectedDay] = useState(initialDay);
  const [dayLooks, setDayLooks] = useState({});
  const [mobileSlide, setMobileSlide] = useState(0);
  const [loading, setLoading] = useState(true);

  const { wishlist = [], toggleWishlist } = useStore();

  useEffect(() => {
    const paramDay = searchParams.get('day');
    if (paramDay && DAYS_ORDER.includes(paramDay)) {
      setSelectedDay(paramDay);
    }
  }, [searchParams]);

  useEffect(() => {
    let isMounted = true;

    const loadModiweekData = async () => {
      setLoading(true);
      try {
        const res = await api.get('/products', {
          params: { collection: 'modiweek', limit: 30 },
        });

        const rawModi = res.data?.data || [];

        const validated = await Promise.all(
          rawModi.map(async (prod) => {
            const validImgs = [];
            for (const imgPath of prod.images || []) {
              if (await checkImageExists(imgPath)) {
                validImgs.push(imgPath);
              }
            }
            return validImgs.length > 0 ? { ...prod, images: validImgs } : null;
          })
        );

        const modiweekProducts = validated.filter(Boolean);
        const mapped = {};

        DAYS_ORDER.forEach((day, idx) => {
          const matched = modiweekProducts.filter(
            (p) =>
              p.modiweekDay?.toLowerCase() === day.toLowerCase() ||
              p.day?.toLowerCase() === day.toLowerCase()
          );

          const p1 =
            matched[0] ||
            modiweekProducts[(idx * 2) % (modiweekProducts.length || 1)] ||
            null;

          let p2 =
            matched[1] ||
            modiweekProducts[(idx * 2 + 1) % (modiweekProducts.length || 1)] ||
            null;

          if (p1 && p2 && p1._id === p2._id && modiweekProducts.length > 1) {
            p2 = modiweekProducts.find((item) => item._id !== p1._id) || p2;
          }

          const heroImage =
            p1?.images?.[0] ||
            FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length];

          const heroVideo = p1?.videos?.[0] || null;

          const items = [p1, p2].filter(Boolean);

          mapped[day] = {
            day,
            heroImage,
            heroVideo,
            items,
          };
        });

        if (isMounted) {
          setDayLooks(mapped);
        }
      } catch {
        const fallbackMap = {};
        DAYS_ORDER.forEach((day, idx) => {
          fallbackMap[day] = {
            day,
            heroImage: FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length],
            heroVideo: null,
            items: [],
          };
        });
        if (isMounted) {
          setDayLooks(fallbackMap);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadModiweekData();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSelectDay = (day) => {
    setSelectedDay(day);
    setMobileSlide(0);
    setSearchParams({ day });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isInWishlist = (productId) => {
    if (!productId) return false;
    return wishlist.some((item) => (item?._id || item?.productId || item) === productId);
  };

  const activeLook = dayLooks[selectedDay] || {
    day: selectedDay,
    heroImage: FALLBACK_IMAGES[0],
    heroVideo: null,
    items: [],
  };

  const carouselDays = [
    ...DAYS_ORDER.filter((d) => d !== selectedDay),
    selectedDay,
  ];

  const totalMobilePages = Math.ceil(carouselDays.length / 2);
  const mobileVisibleDays = carouselDays.slice(mobileSlide * 2, mobileSlide * 2 + 2);

  return (
    <div className="modiweek-page">
      <nav className="modiweek-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>Modiweek</span>
      </nav>

      <h1 className="modiweek-day-title">{selectedDay}</h1>

      {loading ? (
        <div className="modiweek-loading">Loading Modiweek look...</div>
      ) : (
        <>
          <section className="modiweek-featured-grid">
            <div className="modiweek-hero-card">
              {activeLook.heroVideo ? (
                <SafeVideo
                  path={activeLook.heroVideo}
                  controls
                  autoPlay
                  muted
                  loop
                  className="modiweek-hero-video"
                  ariaLabel={`${selectedDay} look video`}
                />
              ) : (
                <SafeImage path={activeLook.heroImage} alt={selectedDay} />
              )}
            </div>

            <div className="modiweek-shop-look">
              <div className="shop-look-header">
                <h2>Shop The Look</h2>
                <p>{activeLook.items.length} Items</p>
              </div>

              <div className="shop-look-items-grid">
                {activeLook.items.map((item, idx) => {
                  const liked = isInWishlist(item._id);
                  const subtitle =
                    item.category?.name ||
                    (typeof item.category === 'string' ? item.category : '') ||
                    'Modiweek Edit';
                  const colors =
                    Array.isArray(item.colors) && item.colors.length > 0
                      ? item.colors
                      : ['#0C0C0C', '#748C70'];

                  return (
                    <article className="look-product-card" key={`${item._id}-${idx}`}>
                      <div className="look-product-img-wrap">
                        {(item.isNew || idx === 1) && (
                          <span className="look-new-badge">New</span>
                        )}

                        <button
                          type="button"
                          className="look-wish-btn"
                          onClick={() => toggleWishlist(item)}
                          aria-label="Add to wishlist"
                        >
                          {liked ? <FaHeart className="liked" /> : <FiHeart />}
                        </button>

                        <Link to={`/products/${item._id}`}>
                          <SafeImage path={item.images?.[0]} alt={item.name} />
                        </Link>
                      </div>

                      <div className="look-product-meta">
                        <Link to={`/products/${item._id}`} className="look-product-name">
                          {item.name}
                        </Link>

                        <div className="look-product-sub-row">
                          <span>{subtitle}</span>
                          <strong>${Number(item.price).toFixed(0)}</strong>
                        </div>

                        <div className="look-product-swatches">
                          {colors.slice(0, 3).map((c, cIdx) => (
                            <span
                              key={cIdx}
                              className="look-swatch-dot"
                              style={{
                                backgroundColor: c.startsWith('#') ? c : '#0C0C0C',
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="modiweek-days-section">
            <div className="modiweek-days-strip desktop-days-strip">
              {carouselDays.map((day) => {
                const dayData = dayLooks[day] || {};
                const repProduct = dayData.items?.[0];
                const liked = repProduct ? isInWishlist(repProduct._id) : false;

                return (
                  <div
                    key={day}
                    className={`modiweek-day-card ${day === selectedDay ? 'is-current' : ''}`}
                    onClick={() => handleSelectDay(day)}
                  >
                    <div className="modiweek-day-img-wrap">
                      <SafeImage path={dayData.heroImage} alt={day} />
                      <button
                        type="button"
                        className="look-wish-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (repProduct) toggleWishlist(repProduct);
                        }}
                        aria-label={`Save ${day} look`}
                      >
                        {liked ? <FaHeart className="liked" /> : <FiHeart />}
                      </button>
                    </div>
                    <h3>{day}</h3>
                  </div>
                );
              })}
            </div>

            <div className="mobile-days-wrapper">
              <div className="mobile-days-grid">
                {mobileVisibleDays.map((day) => {
                  const dayData = dayLooks[day] || {};
                  const repProduct = dayData.items?.[0];
                  const liked = repProduct ? isInWishlist(repProduct._id) : false;

                  return (
                    <div
                      key={day}
                      className="modiweek-day-card"
                      onClick={() => handleSelectDay(day)}
                    >
                      <div className="modiweek-day-img-wrap">
                        <SafeImage path={dayData.heroImage} alt={day} />
                        <button
                          type="button"
                          className="look-wish-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (repProduct) toggleWishlist(repProduct);
                          }}
                          aria-label={`Save ${day} look`}
                        >
                          {liked ? <FaHeart className="liked" /> : <FiHeart />}
                        </button>
                      </div>
                      <h3>{day}</h3>
                    </div>
                  );
                })}
              </div>

              <div className="mobile-days-dots">
                {Array.from({ length: totalMobilePages }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`day-dot ${mobileSlide === idx ? 'active' : ''}`}
                    onClick={() => setMobileSlide(idx)}
                    aria-label={`Page ${idx + 1}`}
                  />
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default ModiweekPage;