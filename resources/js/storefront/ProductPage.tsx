import { ArrowLeft, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useCart } from '../buyer/state';
import { LocalImage, OfferRow, Status, Tags } from './components';
import { money, useApi, type Product } from './api';

export function ProductPage() {
  const { slug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { state, retry } = useApi<Product>('/api/products/' + encodeURIComponent(slug));
  const cart = useCart();
  const [message, setMessage] = useState('');
  const back = <Link className="text-link back-link" to="/search"><ArrowLeft size={17} aria-hidden="true" /> Back to catalog</Link>;

  if (state.status === 'loading') return <main id="content" className="wrap page">{back}<Status>Loading this product…</Status></main>;
  if (state.status === 'error') return (
    <main id="content" className="wrap page">{back}
      {state.code === 404 ? <h1>Game not found</h1> : <Status retry={retry}>This product is temporarily unavailable.</Status>}
    </main>
  );

  const { product, offers, selection } = state.data;
  const requested = params.get('offer');
  const chosen = requested === null ? undefined : offers.find((offer) => String(offer.id) === requested && offer.in_stock);
  const selected = chosen ?? offers.find((offer) => offer.id === selection.offer_id);

  return (
    <main id="content" className="wrap page product-page">
      {back}
      <div className="product-detail">
        <div className="detail-art"><LocalImage path={product.cover_path} eager /></div>
        <div className="detail-copy">
          <Tags product={product} />
          <h1>{product.title}</h1>
          {product.description && <p>{product.description}</p>}
          {selected && <>
            <div className="selected-summary">
              <span>Selected offer · {selected.seller}</span><strong>{money(selected.price_cents)}</strong>
            </div>
            <div className="product-actions">
              <button type="button" className="button primary" onClick={() => {
                const result = cart.add({
                  offer_id: selected.id, product_slug: product.slug, title: product.title, platform: product.platform,
                  region: product.region, seller: selected.seller, price_cents: selected.price_cents, cover_path: product.cover_path,
                });
                setMessage(result === 'added' ? 'Added to your cart.' : result === 'present'
                  ? 'This offer is already in your cart.' : 'Your cart can hold up to 20 offers.');
              }}><ShoppingCart size={18} aria-hidden="true" /> Add to cart</button>
              {cart.items.some((item) => item.offer_id === selected.id) && <Link className="text-link" to="/cart">View cart</Link>}
            </div>
            {message && <small role="status" className="buyer-muted">{message}</small>}
          </>}
        </div>
      </div>
      <section className="offers-section" aria-label="Seller offers">
        <h2>Seller offers</h2>
        {requested !== null && !chosen && <p className="inline-error" role="status">
          The shared offer is unavailable.{selected && ' The lowest available offer is selected.'}
        </p>}
        {offers.length === 0 ? <Status>No sellers have listed this game yet.</Status> : (
          <>
            {!selected && <p className="stock-label">All offers are sold out.</p>}
            <fieldset className="offer-list">
              <legend className="sr-only">Choose an available offer</legend>
              {offers.map((offer) => <OfferRow key={offer.id} offer={offer} selected={selected?.id === offer.id}
                onSelect={() => {
                  setMessage('');
                  const next = new URLSearchParams(params);
                  next.set('offer', String(offer.id));
                  setParams(next);
                }} />)}
            </fieldset>
          </>
        )}
      </section>
    </main>
  );
}

export function NotFoundPage() {
  return (
    <main id="content" className="wrap page">
      <h1>Page not found</h1>
      <Link className="text-link back-link" to="/search"><ArrowLeft size={17} aria-hidden="true" /> Browse catalog</Link>
    </main>
  );
}
