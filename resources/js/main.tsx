import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/space-grotesk/wght.css';
import { Footer, Header } from './storefront/components';
import { CatalogPage } from './storefront/CatalogPage';
import { HomePage } from './storefront/HomePage';
import { NotFoundPage, ProductPage } from './storefront/ProductPage';
import './catalog.css';

function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<CatalogPage />} />
        <Route path="/product/:slug" element={<ProductPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Footer />
    </>
  );
}

const root = document.getElementById('catalog-root');
if (root) {
  createRoot(root).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
}
