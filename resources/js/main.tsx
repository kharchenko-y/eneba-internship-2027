import { StrictMode, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/space-grotesk/wght.css';
import { Footer, Header } from './storefront/components';
import { CatalogPage } from './storefront/CatalogPage';
import { HomePage } from './storefront/HomePage';
import { NotFoundPage, ProductPage } from './storefront/ProductPage';
import { AccountPage } from './buyer/AccountPages';
import { CartPage, CheckoutPage } from './buyer/PurchasePages';
import { OrderHistoryPage, OrderReceiptPage } from './buyer/OrderPages';
import { AuthProvider, CartProvider } from './buyer/state';
import './catalog.css';

function App() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    window.scrollTo(0, 0);
    document.getElementById('content')?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <AuthProvider><CartProvider>
      <Header />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<CatalogPage />} />
        <Route path="/product/:slug" element={<ProductPage />} />
        <Route path="/login" element={<AccountPage mode="login" />} />
        <Route path="/register" element={<AccountPage mode="register" />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/orders" element={<OrderHistoryPage />} />
        <Route path="/orders/:order" element={<OrderReceiptPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Footer />
    </CartProvider></AuthProvider>
  );
}

const root = document.getElementById('catalog-root');
if (root) {
  createRoot(root).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
}
