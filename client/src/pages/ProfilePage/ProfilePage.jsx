import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import SafeImage from '../../components/Common/SafeImage';
import './ProfilePage.css';

const ProfilePage = () => {
  const {
    user,
    authLoading,
    updateUser,
    logout,
    wishlist = [],
    toggleWishlist,
  } = useStore();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('account');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setCity(user.city || '');
    }
  }, [user]);

  if (authLoading) {
    return (
      <div className="profile-page">
        <div className="profile-loading">Loading account...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const handleSaveProfile = (e) => {
    e.preventDefault();
    updateUser({
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
    });
    setSavedMsg('Profile updated successfully.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleLogout = () => {
    logout();
    navigate('/auth', { replace: true });
  };

  const initials = (user.name || user.email || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  return (
    <div className="profile-page">
      <nav className="profile-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>My Account</span>
      </nav>

      <div className="profile-top-bar">
        <div className="profile-identity">
          <div className="profile-avatar">{initials}</div>
          <div>
            <h1>{user.name || 'My Account'}</h1>
            <p>{user.email}</p>
          </div>
        </div>

        <button
          type="button"
          className="profile-logout-btn"
          onClick={handleLogout}
        >
          Log Out
        </button>
      </div>

      <div className="profile-tabs">
        <button
          type="button"
          className={`profile-tab-btn ${activeTab === 'account' ? 'active' : ''}`}
          onClick={() => setActiveTab('account')}
        >
          Account Details
        </button>
        <button
          type="button"
          className={`profile-tab-btn ${activeTab === 'wishlist' ? 'active' : ''}`}
          onClick={() => setActiveTab('wishlist')}
        >
          Saved Items ({wishlist.length})
        </button>
      </div>

      {activeTab === 'account' ? (
        <div className="profile-grid">
          <div className="profile-card">
            <h2>Personal Information</h2>
            <div className="profile-info-row">
              <span>Full Name</span>
              <strong>{user.name || '-'}</strong>
            </div>
            <div className="profile-info-row">
              <span>Email Address</span>
              <strong>{user.email || '-'}</strong>
            </div>
            <div className="profile-info-row">
              <span>Phone</span>
              <strong>{user.phone || 'Not added'}</strong>
            </div>
            <div className="profile-info-row">
              <span>City</span>
              <strong>{user.city || 'Not added'}</strong>
            </div>
          </div>

          <form className="profile-card profile-form" onSubmit={handleSaveProfile}>
            <h2>Edit Profile</h2>

            <label className="profile-field">
              <span>Full Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                required
              />
            </label>

            <label className="profile-field">
              <span>Phone Number</span>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+994 ..."
              />
            </label>

            <label className="profile-field">
              <span>City</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
              />
            </label>

            {savedMsg && <p className="profile-success-msg">{savedMsg}</p>}

            <button type="submit" className="profile-save-btn">
              Save Changes
            </button>
          </form>
        </div>
      ) : (
        <div className="profile-wishlist-section">
          {wishlist.length === 0 ? (
            <div className="profile-empty-state">
              <p>You have no saved items yet.</p>
              <Link to="/modiweek" className="profile-explore-link">
                Explore Modiweek Looks
              </Link>
            </div>
          ) : (
            <div className="profile-wishlist-grid">
              {wishlist.map((item) => (
                <article className="profile-wish-card" key={item._id}>
                  <Link to={`/products/${item._id}`} className="profile-wish-img">
                    <SafeImage path={item.images?.[0]} alt={item.name} />
                  </Link>
                  <div className="profile-wish-body">
                    <Link to={`/products/${item._id}`} className="profile-wish-title">
                      {item.name}
                    </Link>
                    <span className="profile-wish-price">
                      ${Number(item.price || 0).toFixed(0)}
                    </span>
                    <button
                      type="button"
                      className="profile-remove-btn"
                      onClick={() => toggleWishlist(item)}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ProfilePage;