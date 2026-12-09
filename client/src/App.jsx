import { Routes, Route, useLocation } from 'react-router-dom';
import Header from './components/Header/Header';
import Footer from './components/Footer/Footer';
import CartDrawer from './components/CartDrawer/CartDrawer';
import HomePage from './pages/HomePage/HomePage';
import ProductsPage from './pages/ProductsPage/ProductsPage';
import ProductDetailPage from './pages/ProductDetailPage/ProductDetailPage';
import ModiweekPage from './pages/ModiweekPage/ModiweekPage';
import BundlesPage from './pages/BundlesPage/BundlesPage';
import SustainabilityPage from './pages/SustainabilityPage/SustainabilityPage';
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
  const { pathname } = useLocation();
  const isCheckoutPage = pathname === '/checkout';

  return (
    <>
      {!isCheckoutPage && <Header />}
      <CartDrawer />

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/products/:id" element={<ProductDetailPage />} />
        <Route path="/modiweek" element={<ModiweekPage />} />
        <Route path="/bundles" element={<BundlesPage />} />
        <Route path="/bundles/:id" element={<BundlesPage />} />
        <Route path="/sustainability" element={<SustainabilityPage />} />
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