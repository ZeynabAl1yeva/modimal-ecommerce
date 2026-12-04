import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiSearch, FiUser, FiHeart, FiShoppingBag, FiMenu, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../Common/SafeImage';
import logoImg from '../../assets/Logo.png';
import './Header.css';

const Header = () => {
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const { user, cart, wishlist, setIsCartOpen } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    const loadNavData = async () => {
      try {
        const [catRes, colRes] = await Promise.all([
          api.get('/categories'),
          api.get('/collections'),
        ]);
        const cats = catRes.data.data || [];
        setCollections(colRes.data.data || []);

        const enrichedTopCats = await Promise.all(
          cats.map(async (cat, index) => {
            if (cat.image || index >= 2) return cat;
            try {
              const prodRes = await api.get('/products', {
                params: { category: cat.slug, limit: 1 },
              });
              return { ...cat, image: prodRes.data.data?.[0]?.images?.[0] || '' };
            } catch {
              return cat;
            }
          })
        );
        setCategories(enrichedTopCats);
      } catch {
        // ignore nav fetch error
      }
    };

    loadNavData();
  }, []);

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
    setSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <header className="header" onMouseLeave={() => setMegaOpen(false)}>
      <div className="announcement-bar">Enjoy Free Shipping On All Orders</div>

      <div className="navbar">
        <div className="navbar-left">
          <button type="button" className="mobile-menu-btn" onClick={() => setMobileOpen(true)}>
            <FiMenu />
          </button>
          <Link to="/" className="logo">
            <img src={logoImg} alt="Modimal" />
          </Link>
        </div>

        <nav className="nav-links">
          <div className="nav-dropdown" onMouseEnter={() => setMegaOpen(true)}>
            <Link to="/products">Collection</Link>
          </div>
          <Link to="/products?collection=new-in">New In</Link>
          <Link to="/modiweek">Modiweek</Link>
          <Link to="/products?collection=plus-size">Plus Size</Link>
          <Link to="/sustainability">Sustainability</Link>
        </nav>

        <div className="nav-icons">
          <button type="button" onClick={() => setSearchOpen((prev) => !prev)}>
            <FiSearch />
          </button>
          <Link to={user ? '/account' : '/auth'} title={user ? user.name : 'Account'}>
            <FiUser />
          </Link>
          <Link to="/wishlist" className="icon-badge-wrap">
            <FiHeart />
            {wishlist.length > 0 && <span className="icon-badge">{wishlist.length}</span>}
          </Link>
          <button type="button" className="icon-badge-wrap" onClick={() => setIsCartOpen(true)}>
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

      {megaOpen && (
        <div className="mega-menu" onMouseLeave={() => setMegaOpen(false)}>
          <div className="mega-container">
            <div className="mega-cols">
              <div className="mega-col">
                <h4>Category</h4>
                <ul>
                  <li>
                    <Link to="/products" onClick={() => setMegaOpen(false)}>Shop All</Link>
                  </li>
                  {categories.map((cat) => (
                    <li key={cat._id}>
                      <Link to={`/products?category=${cat.slug}`} onClick={() => setMegaOpen(false)}>
                        {cat.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mega-col">
                <h4>Featured</h4>
                <ul>
                  {collections.map((col) => (
                    <li key={col._id}>
                      <Link to={`/products?collection=${col.slug}`} onClick={() => setMegaOpen(false)}>
                        {col.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mega-col">
                <h4>More</h4>
                <ul>
                  <li>
                    <Link to="/bundles" onClick={() => setMegaOpen(false)}>Bundles</Link>
                  </li>
                  <li>
                    <Link to="/modiweek" onClick={() => setMegaOpen(false)}>Modiweek</Link>
                  </li>
                  <li>
                    <Link to="/sustainability" onClick={() => setMegaOpen(false)}>Sustainability</Link>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mega-images">
              {categories.slice(0, 2).map((cat) => (
                <Link
                  key={cat._id}
                  to={`/products?category=${cat.slug}`}
                  className="mega-card"
                  onClick={() => setMegaOpen(false)}
                >
                  <SafeImage path={cat.image} alt={cat.name} />
                  <span>{cat.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {mobileOpen && (
        <div className="mobile-drawer-overlay" onClick={() => setMobileOpen(false)}>
          <div className="mobile-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-drawer-head">
              <img src={logoImg} alt="Modimal" />
              <button type="button" onClick={() => setMobileOpen(false)}>
                <FiX />
              </button>
            </div>
            <ul className="mobile-nav-list">
              <li><Link to="/products" onClick={() => setMobileOpen(false)}>Shop All</Link></li>
              {categories.map((cat) => (
                <li key={cat._id}>
                  <Link to={`/products?category=${cat.slug}`} onClick={() => setMobileOpen(false)}>
                    {cat.name}
                  </Link>
                </li>
              ))}
              <li><Link to="/modiweek" onClick={() => setMobileOpen(false)}>Modiweek</Link></li>
              <li><Link to="/bundles" onClick={() => setMobileOpen(false)}>Bundles</Link></li>
              <li><Link to="/sustainability" onClick={() => setMobileOpen(false)}>Sustainability</Link></li>
            </ul>
            <div className="mobile-drawer-footer">
              <Link to={user ? '/account' : '/auth'} onClick={() => setMobileOpen(false)}>
                {user ? `Hi, ${user.name}` : 'Log In / Create Account'}
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;