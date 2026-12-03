import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './catalog.css';

type Product = {
  id: number;
  slug: string;
  title: string;
};

type Catalog =
  | { status: 'loading' }
  | { status: 'loaded'; products: Product[] }
  | { status: 'error' };

function CatalogPreview() {
  const [catalog, setCatalog] = useState<Catalog>({ status: 'loading' });

  useEffect(() => {
    const request = new AbortController();

    async function loadCatalog() {
      try {
        const response = await fetch('/api/catalog', {
          headers: { Accept: 'application/json' },
          signal: request.signal,
        });

        if (!response.ok) {
          throw new Error(`Catalog returned HTTP ${response.status}`);
        }

        const { products }: { products: Product[] } = await response.json();
        if (!request.signal.aborted) {
          setCatalog({ status: 'loaded', products });
        }
      } catch {
        if (!request.signal.aborted) {
          setCatalog({ status: 'error' });
        }
      }
    }

    void loadCatalog();

    return () => request.abort();
  }, []);

  return (
    <main>
      <header>
        <p className="brand">Night Arcade</p>
        <h1>Catalog preview</h1>
      </header>

      <div aria-live="polite">
        {catalog.status === 'loading' && <p>Loading the catalog…</p>}
        {catalog.status === 'error' && <p>The catalog is unavailable. Try refreshing the page.</p>}
        {catalog.status === 'loaded' && (
          catalog.products.length === 0 ? <p>The catalog is empty.</p> : (
            <ul className="products">
              {catalog.products.map((product) => (
                <li key={product.id}>
                  <h2>{product.title}</h2>
                  <p>Catalog ID {product.id}</p>
                </li>
              ))}
            </ul>
          )
        )}
      </div>

      <footer>Eneba internship demo · No real purchases</footer>
    </main>
  );
}

const root = document.getElementById('catalog-root');

if (root) {
  createRoot(root).render(
    <StrictMode>
      <CatalogPreview />
    </StrictMode>,
  );
}
