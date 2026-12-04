import { ArrowLeft, Globe2, KeyRound, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useCart } from '../buyer/state';
import { usePageTitle } from '../usePageTitle';
import { activationGuide, demoActivationNote, regionCompatibility } from './activationGuidance';
import { LocalImage, ProductCard, Status, Tags } from './components';
import { productCatalogReturn } from './browseReturn';
import { money, platforms, useApi, type Offer, type Product, type ProductMetadata } from './api';
import './product-detail.css';

const genres: Record<string, string> = {
  action: 'Action',
  adventure: 'Adventure',
  simulation: 'Simulation',
  strategy: 'Strategy',
  platformer: 'Platformer',
  puzzle: 'Puzzle',
  rpg: 'RPG',
  rhythm: 'Rhythm',
};

const releaseDate = new Intl.DateTimeFormat('en-IE', { dateStyle: 'long', timeZone: 'UTC' });
const languageNames = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'code' });

function formatRelease(value: string | null) {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) ? null : releaseDate.format(date);
}

function languageName(tag: string) {
  try {
    return languageNames.of(tag) ?? tag;
  } catch {
    return tag;
  }
}

type Cue = 'lowest' | 'rated';

// Cues only compare offers a buyer can actually choose. The API orders offers
// by price and then ID, so taking the first match keeps tie-breaks stable.
export function offerCues(offers: Offer[]) {
  const cues = new Map<number, Cue[]>();
  const eligible = offers.filter((offer) => offer.in_stock);
  if (eligible.length < 2) return cues;
  const lowest = eligible.reduce((best, offer) => offer.price_cents < best.price_cents ? offer : best);
  const rated = eligible.reduce((best, offer) => offer.rating_basis_points > best.rating_basis_points ? offer : best);
  cues.set(lowest.id, ['lowest']);
  cues.set(rated.id, [...(cues.get(rated.id) ?? []), 'rated']);
  return cues;
}

const cueLabels: Record<Cue, string> = { lowest: 'Lowest price', rated: 'Highest rated seller' };

function OfferChoice({ offer, selected, cues, onSelect }: {
  offer: Offer; selected: boolean; cues: Cue[]; onSelect: () => void;
}) {
  return (
    <label className={'offer-row' + (selected ? ' selected' : '') + (!offer.in_stock ? ' unavailable' : '')}>
      <input type="radio" name="offer" checked={selected} disabled={!offer.in_stock} onChange={onSelect} />
      <span className="offer-seller">
        <strong>{offer.seller}</strong>
        <small>{(offer.rating_basis_points / 100).toFixed(1)}% positive · {offer.in_stock ? 'In stock' : 'Sold out'}</small>
        {cues.length > 0 && <span className="offer-cues">
          {cues.map((cue) => <span key={cue} className={'offer-cue ' + cue}>{cueLabels[cue]}</span>)}
        </span>}
      </span>
      <span className="offer-price">
        <strong><span className="sr-only">Current price </span>{money(offer.price_cents)}</strong>
        {offer.original_price_cents !== null && offer.original_price_cents > offer.price_cents
          && <del><span className="sr-only">Original price </span>{money(offer.original_price_cents)}</del>}
      </span>
    </label>
  );
}

function ProductFacts({ product }: { product: ProductMetadata }) {
  const released = formatRelease(product.release_date);
  const languages = (product.languages ?? []).map(languageName);
  const facts: [string, string][] = [];
  if (product.genre) facts.push(['Genre', genres[product.genre] ?? product.genre]);
  if (product.developer) facts.push(['Developer', product.developer]);
  if (released) facts.push(['Release date', released]);
  if (languages.length) facts.push([languages.length === 1 ? 'Language' : `Languages (${languages.length})`, languages.join(', ')]);
  if (!facts.length) return null;

  return (
    <section className="pd-card" aria-labelledby="game-details">
      <h2 id="game-details">Game details</h2>
      <dl className="pd-facts">
        {facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}
      </dl>
    </section>
  );
}

function Compatibility({ platform, region }: { platform: string | null; region: string | null }) {
  const guide = activationGuide(platform);
  const area = regionCompatibility(region);
  if (!guide && !area) return null;

  return (
    <section className="pd-card" aria-labelledby="compatibility">
      <h2 id="compatibility">Compatibility and activation</h2>
      <dl className="pd-facts">
        {platform && <div><dt>Platform</dt><dd>{platforms[platform] ?? platform}{guide && `, needs ${guide.account}`}</dd></div>}
        {area && <div><dt>Activation region</dt><dd><strong>{area.label}.</strong> {area.explanation}</dd></div>}
      </dl>
      {guide && <>
        <h3>How to activate on {guide.store}</h3>
        <ol className="pd-steps">{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      </>}
      <p className="pd-note">{demoActivationNote}</p>
    </section>
  );
}

export function ProductPage() {
  const { slug = '' } = useParams();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { state, retry } = useApi<Product>('/api/products/' + encodeURIComponent(slug));
  usePageTitle(state.status === 'ready' ? state.data.product.title
    : state.status === 'error' && state.code === 404 ? 'Game not found' : 'Game details');
  const cart = useCart();
  const [message, setMessage] = useState('');
  const returnTo = productCatalogReturn(location.state, slug);
  const back = <Link className="text-link back-link" to={{ pathname: '/search', search: returnTo?.search ?? '' }}
    state={returnTo ? { catalogFocus: returnTo.anchor } : undefined}>
    <ArrowLeft size={17} aria-hidden="true" /> Back to catalog
  </Link>;

  if (state.status === 'loading') return <main id="content" tabIndex={-1} className="wrap page">{back}<Status>Loading this product…</Status></main>;
  if (state.status === 'error') return (
    <main id="content" tabIndex={-1} className="wrap page">{back}
      {state.code === 404 ? <h1>Game not found</h1> : <Status retry={retry}>This product is temporarily unavailable.</Status>}
    </main>
  );

  const { product, offers, selection } = state.data;
  const related = state.data.related ?? [];
  const requested = params.get('offer');
  const chosen = requested === null ? undefined : offers.find((offer) => String(offer.id) === requested && offer.in_stock);
  const selected = chosen ?? offers.find((offer) => offer.id === selection.offer_id);
  const cues = offerCues(offers);
  const area = regionCompatibility(product.region);
  const guide = activationGuide(product.platform);
  const byline = [product.genre && (genres[product.genre] ?? product.genre), product.developer].filter(Boolean).join(' · ');

  return (
    <main id="content" tabIndex={-1} className="wrap page product-page">
      {back}
      <div className="product-detail pd-header">
        <div className="detail-art"><LocalImage path={product.cover_path} eager /></div>
        <div className="detail-copy">
          <h1>{product.title}</h1>
          {byline && <p className="pd-byline">{byline}</p>}
          <Tags product={product} />
        </div>
      </div>
      <div className="purchase-layout">
        <section className="offers-section" aria-labelledby="seller-offers">
        <h2 id="seller-offers">Seller offers</h2>
        {requested !== null && !chosen && <p className="inline-error" role="status">
          The shared offer is unavailable.{selected && ' The lowest available offer is selected.'}
        </p>}
        {offers.length === 0 ? <Status>No sellers have listed this game yet.</Status> : (
          <>
            {!selected && <p className="stock-label">All offers are sold out.</p>}
            <fieldset className="offer-list">
              <legend className="sr-only">Choose an available offer</legend>
              {offers.map((offer) => <OfferChoice key={offer.id} offer={offer} selected={selected?.id === offer.id}
                cues={cues.get(offer.id) ?? []}
                onSelect={() => {
                  setMessage('');
                  const next = new URLSearchParams(params);
                  next.set('offer', String(offer.id));
                  setParams(next, { replace: true, state: location.state });
                }} />)}
            </fieldset>
          </>
        )}
        </section>
        {selected && <aside className="purchase-panel" aria-label="Selected offer">
          <div className="selected-summary" aria-live="polite">
            <div><small>Selected offer</small><span>{selected.seller}</span></div>
            <strong><span className="sr-only">Current price </span>{money(selected.price_cents)}</strong>
          </div>
          {(guide || area) && <p className="pd-fit">
            {guide ? <KeyRound size={16} aria-hidden="true" /> : <Globe2 size={16} aria-hidden="true" />}
            <span>{[guide && guide.store + ' key', area?.label].filter(Boolean).join(' · ')}</span>
          </p>}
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
          <small role="status" className="buyer-muted">{message}</small>
        </aside>}
      </div>
      <div className="pd-info">
        <Compatibility platform={product.platform} region={product.region} />
        <ProductFacts product={product} />
        {product.description && <section className="pd-card product-about" aria-labelledby="about-game">
          <h2 id="about-game">About the game</h2>
          <p>{product.description}</p>
        </section>}
      </div>
      {related.length > 0 && <section className="pd-related" aria-labelledby="related-games">
        <h2 id="related-games">Related games</h2>
        <div className="product-grid">{related.slice(0, 4).map((item) => <ProductCard key={item.id} product={item} />)}</div>
      </section>}
    </main>
  );
}

export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <main id="content" tabIndex={-1} className="wrap page">
      <h1>Page not found</h1>
      <Link className="text-link back-link" to="/search"><ArrowLeft size={17} aria-hidden="true" /> Browse catalog</Link>
    </main>
  );
}
