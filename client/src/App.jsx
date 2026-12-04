import { Routes, Route } from 'react-router-dom';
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
import './App.css';

const App = () => {
  return (
    <>
      <Header />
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
        <Route path="/account" element={<AuthPage />} />
      </Routes>

      <Footer />
    </>
  );
};

export default App;