import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FiSearch,
  FiUser,
  FiHeart,
  FiShoppingBag,
  FiMenu,
  FiX,
  FiChevronDown,
  FiChevronUp,
} from 'react-icons/fi';
import api from '../../services/api';
import { getImageUrl } from '../../utils/imageUrl';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../Common/SafeImage';
import logoImg from '../../assets/Logo.png';
import './Header.css';

const checkImageExists = (path) =>
  new Promise((resolve) => {
    const url = getImageUrl(path);
    if (!url) return resolve(false);
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });

const CATEGORY_LINKS = [
  { label: 'Shop All', to: '/products' },
  { label: 'Tops & Blouses', to: '/products?category=tops-blouses' },
  { label: 'Tees', to: '/products?category=tees' },
  { label: 'Pants', to: '/products?category=pants' },
  { label: 'Jackets & Outwears', to: '/products?category=outerwear-jackets' },
  { label: 'Pullovers', to: '/products?category=pullovers' },
  { label: 'Dresses & Jumpsuits', to: '/products?category=dresses-jumpsuits' },
  { label: 'Shorts & Skirts', to: '/products?category=shorts-skirts' },
];

const SUSTAINABILITY_LINKS = [
  { label: 'Mission', to: '/sustainability#mission' },
  { label: 'Processing', to: '/sustainability#processing' },
  { label: 'Materials', to: '/sustainability#materials' },
  { label: 'Packaging', to: '/sustainability#packaging' },
  { label: 'Product Care', to: '/sustainability#product-care' },
  { label: 'Our Suppliers', to: '/sustainability#suppliers' },
];

const DEFAULT_FALLBACK_IMAGES = [
  '/images/beja-shirt-jacket-white-1.jpg',
  '/images/evora-dress-maison-print-1.jpg',
  '/images/rhea-skirt-royal-natural-1.jpg',
  '/images/sustainability-hero.jpg',
];

const Header = () => {
  const [validPoolImages, setValidPoolImages] = useState([]);
  // 'collection' | 'new-in' | 'plus-size' | 'sustainability' | null
  const [activeMega, setActiveMega] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileAccordion, setMobileAccordion] = useState('new-in');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const { user, cart, wishlist, setIsCartOpen } = useStore();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const isHomePage = pathname === '/';
  const currentCollection = new URLSearchParams(search).get('collection');

  const isNewInActive = pathname === '/products' && currentCollection === 'new-in';
  const isPlusSizeActive = pathname === '/products' && currentCollection === 'plus-size';
  const isModiweekActive = pathname === '/modiweek';
  const isSustainabilityActive = pathname === '/sustainability';
  const isCollectionActive =
    (pathname === '/products' && !isNewInActive && !isPlusSizeActive) ||
    pathname.startsWith('/products/') ||
    pathname.startsWith('/bundles');

  useEffect(() => {
    const loadMenuImages = async () => {
      try {
        const res = await api.get('/products', { params: { page: 1, limit: 12 } });
        const candidates = [];
        for (const prod of res.data.data || []) {
          if (prod.images?.[0]) candidates.push(prod.images[0]);
        }
        for (const fallback of DEFAULT_FALLBACK_IMAGES) {
          if (!candidates.includes(fallback)) candidates.push(fallback);
        }

        const checked = await Promise.all(
          candidates.slice(0, 10).map(async (path) => ((await checkImageExists(path)) ? path : null))
        );
        setValidPoolImages(checked.filter(Boolean));
      } catch {
        setValidPoolImages(DEFAULT_FALLBACK_IMAGES);
      }
    };

    loadMenuImages();
  }, []);

  const getImg = (idx) => validPoolImages[idx % (validPoolImages.length || 1)] || DEFAULT_FALLBACK_IMAGES[0];

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
    setSearchOpen(false);
    setMobileOpen(false);
    setSearchQuery('');
  };

  const closeMega = () => setActiveMega(null);

  const toggleMobileSection = (key) => {
    setMobileAccordion((prev) => (prev === key ? '' : key));
  };

  return (
    <header className="header" onMouseLeave={closeMega}>
      {isHomePage && (
        <div className="announcement-bar">Enjoy Free Shipping On All Orders</div>
      )}

      <div className="navbar">
        <div className="navbar-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <FiMenu />
          </button>
          <button
            type="button"
            className="mobile-search-trigger"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label="Search"
          >
            <FiSearch />
          </button>
          <Link to="/" className="logo">
            <img src={logoImg} alt="Modimal" />
          </Link>
        </div>

        <nav className="nav-links">
          <div className="nav-item-wrap" onMouseEnter={() => setActiveMega('collection')}>
            <Link
              to="/products"
              className={isCollectionActive || activeMega === 'collection' ? 'active' : ''}
              onClick={closeMega}
            >
              Collection
            </Link>
          </div>

          <div className="nav-item-wrap" onMouseEnter={() => setActiveMega('new-in')}>
            <Link
              to="/products?collection=new-in"
              className={isNewInActive || activeMega === 'new-in' ? 'active' : ''}
              onClick={closeMega}
            >
              New In
            </Link>
          </div>

          <div className="nav-item-wrap" onMouseEnter={closeMega}>
            <Link
              to="/modiweek"
              className={isModiweekActive ? 'active' : ''}
              onClick={closeMega}
            >
              Modiweek
            </Link>
          </div>

          <div className="nav-item-wrap" onMouseEnter={() => setActiveMega('plus-size')}>
            <Link
              to="/products?collection=plus-size"
              className={isPlusSizeActive || activeMega === 'plus-size' ? 'active' : ''}
              onClick={closeMega}
            >
              Plus Size
            </Link>
          </div>

          <div className="nav-item-wrap" onMouseEnter={() => setActiveMega('sustainability')}>
            <Link
              to="/sustainability"
              className={isSustainabilityActive || activeMega === 'sustainability' ? 'active' : ''}
              onClick={closeMega}
            >
              Sustainability
            </Link>
          </div>
        </nav>

        <div className="nav-icons">
          <button
            type="button"
            className="desktop-search-btn"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label="Search"
          >
            <FiSearch />
          </button>
          <Link
            to={user ? '/account' : '/auth'}
            className={`desktop-user-btn ${pathname === '/auth' || pathname === '/account' ? 'active' : ''}`}
            title={user ? user.name : 'Account'}
          >
            <FiUser />
          </Link>
          <Link
            to="/wishlist"
            className={`icon-badge-wrap ${pathname === '/wishlist' ? 'active' : ''}`}
            aria-label="Wishlist"
          >
            <FiHeart />
            {wishlist.length > 0 && <span className="icon-badge">{wishlist.length}</span>}
          </Link>
          <button
            type="button"
            className="icon-badge-wrap"
            onClick={() => setIsCartOpen(true)}
            aria-label="Cart"
          >
            <FiShoppingBag />
            {totalCartCount > 0 && <span className="icon-badge">{totalCartCount}</span>}
          </button>
        </div>
      </div>

      {searchOpen && (
        <form className="header-search-bar" onSubmit={handleSearch}>
          <input
            type="text"
            placeholder="Search products..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          <button type="submit">Search</button>
        </form>
      )}

      {/* DESKTOP MEGA MENUS */}
      {activeMega && (
        <>
          <div className="mega-backdrop" onClick={closeMega} />
          <div className="mega-menu" onMouseLeave={closeMega}>
            {/* 1. COLLECTION MEGA MENU */}
            {activeMega === 'collection' && (
              <div className="mega-container">
                <div className="mega-cols three-cols">
                  <div className="mega-col">
                    <h4>Category</h4>
                    <ul>
                      <li><Link to="/products" onClick={closeMega}>Shop All</Link></li>
                      <li><Link to="/products?category=tops-blouses" onClick={closeMega}>Blouses &amp; Top</Link></li>
                      <li><Link to="/products?category=pants" onClick={closeMega}>Pants</Link></li>
                      <li><Link to="/products?category=dresses-jumpsuits" onClick={closeMega}>Dresses &amp; Jumpsuits</Link></li>
                      <li><Link to="/products?category=outerwear-jackets" onClick={closeMega}>Outwear &amp; Jackets</Link></li>
                      <li><Link to="/products?category=pullovers" onClick={closeMega}>Pullovers</Link></li>
                      <li><Link to="/products?category=tees" onClick={closeMega}>Tees</Link></li>
                      <li><Link to="/products?category=shorts-skirts" onClick={closeMega}>Shorts &amp; Skirts</Link></li>
                    </ul>
                  </div>

                  <div className="mega-col">
                    <h4>Featured</h4>
                    <ul>
                      <li><Link to="/products?collection=new-in" onClick={closeMega}>New In</Link></li>
                      <li><Link to="/modiweek" onClick={closeMega}>Modiweek</Link></li>
                      <li><Link to="/products?collection=plus-size" onClick={closeMega}>Plus Size</Link></li>
                      <li><Link to="/products?collection=best-seller" onClick={closeMega}>Best Seller</Link></li>
                    </ul>
                  </div>

                  <div className="mega-col">
                    <h4>More</h4>
                    <ul>
                      <li><Link to="/bundles" onClick={closeMega}>Bundles</Link></li>
                      <li><Link to="/products?collection=occasion-wear" onClick={closeMega}>Occasion Wear</Link></li>
                      <li><Link to="/products?collection=matching-set" onClick={closeMega}>Matching Set</Link></li>
                      <li><Link to="/products?collection=suiting" onClick={closeMega}>Suiting</Link></li>
                    </ul>
                  </div>
                </div>

                <div className="mega-images two-cards">
                  <Link to="/products?category=tops-blouses" className="mega-card" onClick={closeMega}>
                    <SafeImage path={getImg(0)} alt="Blouses" />
                    <span>Blouses</span>
                  </Link>
                  <Link to="/products?collection=plus-size" className="mega-card" onClick={closeMega}>
                    <SafeImage path={getImg(1)} alt="Plus Size" />
                    <span>Plus Size</span>
                  </Link>
                </div>
              </div>
            )}

            {/* 2. NEW IN MEGA MENU */}
            {activeMega === 'new-in' && (
              <div className="mega-container">
                <div className="mega-cols two-cols">
                  <div className="mega-col">
                    <h4>Category</h4>
                    <ul>
                      {CATEGORY_LINKS.map((item) => (
                        <li key={item.label}>
                          <Link to={item.to} onClick={closeMega}>{item.label}</Link>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mega-col">
                    <h4>Trending</h4>
                    <ul>
                      <li><Link to="/products?collection=plus-size" onClick={closeMega}>Plus Size</Link></li>
                      <li><Link to="/products?collection=new-in" onClick={closeMega}>Fall Collection</Link></li>
                      <li><Link to="/modiweek" onClick={closeMega}>Modiweek</Link></li>
                    </ul>
                  </div>
                </div>

                <div className="mega-images three-cards">
                  <Link to="/products?collection=new-in" className="mega-card" onClick={closeMega}>
                    <SafeImage path={getImg(2)} alt="Fall Collection" />
                    <span>Fall Collection</span>
                  </Link>
                  <Link to="/products?category=tops-blouses" className="mega-card" onClick={closeMega}>
                    <SafeImage path={getImg(0)} alt="Blouses" />
                    <span>Blouses</span>
                  </Link>
                  <Link to="/products?category=dresses-jumpsuits" className="mega-card" onClick={closeMega}>
                    <SafeImage path={getImg(1)} alt="Dresses" />
                    <span>Dresses</span>
                  </Link>
                </div>
              </div>
            )}

            {/* 3. PLUS SIZE MEGA MENU */}
            {activeMega === 'plus-size' && (
              <div className="mega-container">
                <div className="mega-cols one-col">
                  <div className="mega-col">
                    <h4>Category</h4>
                    <ul>
                      <li><Link to="/products?collection=plus-size" onClick={closeMega}>Shop All</Link></li>
                      <li><Link to="/products?collection=plus-size&category=tops-blouses" onClick={closeMega}>Top &amp; Blouses</Link></li>
                      <li><Link to="/products?collection=plus-size&category=tees" onClick={closeMega}>Tees</Link></li>
                      <li><Link to="/products?collection=plus-size&category=pants" onClick={closeMega}>Pants</Link></li>
                      <li><Link to="/products?collection=plus-size&category=outerwear-jackets" onClick={closeMega}>Jackets &amp; Outwears</Link></li>
                      <li><Link to="/products?collection=plus-size&category=pullovers" onClick={closeMega}>Pullovers</Link></li>
                      <li><Link to="/products?collection=plus-size&category=dresses-jumpsuits" onClick={closeMega}>Dresses &amp; Jumpsuits</Link></li>
                      <li><Link to="/products?collection=plus-size&category=shorts-skirts" onClick={closeMega}>Shorts &amp; Skirts</Link></li>
                    </ul>
                  </div>
                </div>

                <div className="mega-images three-cards">
                  <Link to="/products?collection=plus-size&category=pants" className="mega-card" onClick={closeMega}>
                    <SafeImage path={getImg(3)} alt="Pants" />
                    <span>Pants</span>
                  </Link>
                  <Link to="/products?collection=plus-size&category=dresses-jumpsuits" className="mega-card" onClick={closeMega}>
                    <SafeImage path={getImg(1)} alt="Dresses" />
                    <span>Dresses</span>
                  </Link>
                  <Link to="/products?collection=plus-size&category=tops-blouses" className="mega-card" onClick={closeMega}>
                    <SafeImage path={getImg(0)} alt="Blouses" />
                    <span>Blouses</span>
                  </Link>
                </div>
              </div>
            )}

            {/* 4. SUSTAINABILITY MEGA MENU */}
            {activeMega === 'sustainability' && (
              <div className="mega-container">
                <div className="mega-cols one-col">
                  <div className="mega-col">
                    <h4>Sustainability</h4>
                    <ul>
                      {SUSTAINABILITY_LINKS.map((item) => (
                        <li key={item.label}>
                          <Link to={item.to} onClick={closeMega}>{item.label}</Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mega-images sustain-cards">
                  <Link to="/sustainability" className="mega-card square-card" onClick={closeMega}>
                    <SafeImage path={getImg(1)} alt="Sustainability Mission" />
                  </Link>
                  <Link to="/sustainability" className="mega-card square-card" onClick={closeMega}>
                    <SafeImage path={getImg(4)} alt="Sustainable Fabrics" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* MOBILE HAMBURGER DRAWER */}
      {mobileOpen && (
        <div className="mobile-drawer-overlay" onClick={() => setMobileOpen(false)}>
          <div className="mobile-drawer" onClick={(e) => e.stopPropagation()}>
            {isHomePage && (
              <div className="mobile-drawer-announcement">Enjoy Free Shipping On All Orders</div>
            )}

            <div className="mobile-drawer-topbar">
              <div className="mobile-topbar-left">
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                >
                  <FiX />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setSearchOpen(true);
                  }}
                  aria-label="Search"
                >
                  <FiSearch />
                </button>
              </div>

              <Link to="/" className="mobile-drawer-logo" onClick={() => setMobileOpen(false)}>
                <img src={logoImg} alt="Modimal" />
              </Link>

              <div className="mobile-topbar-right">
                <Link to="/wishlist" onClick={() => setMobileOpen(false)} aria-label="Wishlist">
                  <FiHeart />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setIsCartOpen(true);
                  }}
                  aria-label="Cart"
                >
                  <FiShoppingBag />
                </button>
              </div>
            </div>

            <div className="mobile-accordion-list">
              {/* Collection */}
              <div className="mobile-acc-item">
                <button
                  type="button"
                  className="mobile-acc-trigger"
                  onClick={() => toggleMobileSection('collection')}
                >
                  <span>Collection</span>
                  {mobileAccordion === 'collection' ? <FiChevronUp /> : <FiChevronDown />}
                </button>
                {mobileAccordion === 'collection' && (
                  <ul className="mobile-acc-sublist">
                    {CATEGORY_LINKS.map((item) => (
                      <li key={item.label}>
                        <Link to={item.to} onClick={() => setMobileOpen(false)}>
                          {item.label}
                        </Link>
                      </li>
                    ))}
                    <li>
                      <Link to="/bundles" onClick={() => setMobileOpen(false)}>
                        Bundles
                      </Link>
                    </li>
                  </ul>
                )}
              </div>

              {/* New In */}
              <div className="mobile-acc-item">
                <button
                  type="button"
                  className="mobile-acc-trigger"
                  onClick={() => toggleMobileSection('new-in')}
                >
                  <span>New In</span>
                  {mobileAccordion === 'new-in' ? <FiChevronUp /> : <FiChevronDown />}
                </button>
                {mobileAccordion === 'new-in' && (
                  <ul className="mobile-acc-sublist">
                    {CATEGORY_LINKS.map((item) => (
                      <li key={item.label}>
                        <Link to={item.to} onClick={() => setMobileOpen(false)}>
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Modiweek */}
              <div className="mobile-acc-item">
                <button
                  type="button"
                  className="mobile-acc-trigger"
                  onClick={() => toggleMobileSection('modiweek')}
                >
                  <span>Modiweek</span>
                  {mobileAccordion === 'modiweek' ? <FiChevronUp /> : <FiChevronDown />}
                </button>
                {mobileAccordion === 'modiweek' && (
                  <ul className="mobile-acc-sublist">
                    <li>
                      <Link to="/modiweek" onClick={() => setMobileOpen(false)}>
                        Shop Modiweek
                      </Link>
                    </li>
                  </ul>
                )}
              </div>

              {/* Plus Size */}
              <div className="mobile-acc-item">
                <button
                  type="button"
                  className="mobile-acc-trigger"
                  onClick={() => toggleMobileSection('plus-size')}
                >
                  <span>Plus Size</span>
                  {mobileAccordion === 'plus-size' ? <FiChevronUp /> : <FiChevronDown />}
                </button>
                {mobileAccordion === 'plus-size' && (
                  <ul className="mobile-acc-sublist">
                    {CATEGORY_LINKS.map((item) => (
                      <li key={item.label}>
                        <Link
                          to={`${item.to}${item.to.includes('?') ? '&' : '?'}collection=plus-size`}
                          onClick={() => setMobileOpen(false)}
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Sustainability */}
              <div className="mobile-acc-item">
                <button
                  type="button"
                  className="mobile-acc-trigger"
                  onClick={() => toggleMobileSection('sustainability')}
                >
                  <span>Sustainability</span>
                  {mobileAccordion === 'sustainability' ? <FiChevronUp /> : <FiChevronDown />}
                </button>
                {mobileAccordion === 'sustainability' && (
                  <ul className="mobile-acc-sublist">
                    {SUSTAINABILITY_LINKS.map((item) => (
                      <li key={item.label}>
                        <Link to={item.to} onClick={() => setMobileOpen(false)}>
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="mobile-drawer-auth-bar">
              {user ? (
                <Link
                  to="/account"
                  className="mobile-auth-outline-btn full"
                  onClick={() => setMobileOpen(false)}
                >
                  <FiUser /> {user.name}
                </Link>
              ) : (
                <>
                  <Link
                    to="/auth"
                    className="mobile-auth-outline-btn"
                    onClick={() => setMobileOpen(false)}
                  >
                    <FiUser /> Log In
                  </Link>
                  <Link
                    to="/auth"
                    className="mobile-auth-outline-btn"
                    onClick={() => setMobileOpen(false)}
                  >
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;