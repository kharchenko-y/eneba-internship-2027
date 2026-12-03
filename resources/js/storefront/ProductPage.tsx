import { ArrowLeft } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { LocalImage, OfferRow, Status, Tags } from './components';
import { money, useApi, type Product } from './api';

export function ProductPage() {
  const { slug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { state, retry } = useApi<Product>('/api/products/' + encodeURIComponent(slug));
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
          {selected && <div className="selected-summary">
            <span>Selected offer · {selected.seller}</span><strong>{money(selected.price_cents)}</strong>
          </div>}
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
                onSelect={() => setParams((current) => {
                  const next = new URLSearchParams(current);
                  next.set('offer', String(offer.id));
                  return next;
                })} />)}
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
