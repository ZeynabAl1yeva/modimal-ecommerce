import { useEffect, useState } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import Header from './components/Header/Header';
import Footer from './components/Footer/Footer';
import CartDrawer from './components/CartDrawer/CartDrawer';
import HomePage from './pages/HomePage/HomePage';
import ProductsPage from './pages/ProductsPage/ProductsPage';
import ProductDetailPage from './pages/ProductDetailPage/ProductDetailPage';
import ModiweekPage from './pages/ModiweekPage/ModiweekPage';
import BundlesPage from './pages/BundlesPage/BundlesPage';
import SustainabilityPage from './pages/SustainabilityPage/SustainabilityPage';
import MaterialsPage from './pages/MaterialsPage/MaterialsPage';
import ContactPage from './pages/ContactPage/ContactPage';
import FaqPage from './pages/FaqPage/FaqPage';
import WishlistPage from './pages/WishlistPage/WishlistPage';
import AuthPage from './pages/AuthPage/AuthPage';
import ProfilePage from './pages/ProfilePage/ProfilePage';
import CartPage from './pages/CartPage/CartPage';
import CheckoutPage from './pages/CheckoutPage/CheckoutPage';
import {
  PaymentSuccessPage,
  PaymentFailedPage,
} from './pages/PaymentStatusPage/PaymentStatusPage';
import './App.css';

const App = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { pathname, state } = location;
  const isCheckoutPage = pathname === '/checkout';
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    if (state?.welcomeMessage) {
      setToastMessage(state.welcomeMessage);
      navigate(pathname, { replace: true, state: {} });
    }
  }, [state, pathname, navigate]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  return (
    <>
      {!isCheckoutPage && <Header />}
      <CartDrawer />

      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '24px',
            zIndex: 1100,
            backgroundColor: '#5a6d57',
            color: '#ffffff',
            padding: '14px 22px',
            fontSize: '14px',
            boxShadow: '0 10px 28px rgba(0,0,0,0.16)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage('')}
            style={{
              background: 'none',
              border: 'none',
              color: '#ffffff',
              fontSize: '16px',
              cursor: 'pointer',
            }}
          >
            ×
          </button>
        </div>
      )}

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/products/:id" element={<ProductDetailPage />} />
        <Route path="/modiweek" element={<ModiweekPage />} />
        <Route path="/bundles" element={<BundlesPage />} />
        <Route path="/bundles/:id" element={<BundlesPage />} />
        <Route path="/sustainability" element={<SustainabilityPage />} />
        <Route path="/sustainability/materials" element={<MaterialsPage />} />
        <Route path="/materials" element={<MaterialsPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/contact-us" element={<ContactPage />} />
        <Route path="/faqs" element={<FaqPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/account" element={<ProfilePage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/payment-success" element={<PaymentSuccessPage />} />
        <Route path="/payment-failed" element={<PaymentFailedPage />} />
      </Routes>

      {!isCheckoutPage && <Footer />}
    </>
  );
};

export default App;