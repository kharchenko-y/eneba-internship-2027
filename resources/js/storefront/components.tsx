import { ArrowRight, Gamepad2, ImageOff, LogOut, ReceiptText, ShoppingCart, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { requestMessage } from '../buyer/client';
import { useAuth, useCart } from '../buyer/state';
import { catalogFilterKeys, money, platforms, regions, type CatalogReturn, type Listing, type Offer } from './api';
import { SearchSuggestions } from './SearchSuggestions';

function searchQuery(params: URLSearchParams, query: string) {
  const next = new URLSearchParams(params);
  if (query) next.set('q', query);
  else next.delete('q');
  next.delete('page');
  return next;
}

export function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const auth = useAuth();
  const cart = useCart();
  const [signingOut, setSigningOut] = useState(false);
  const [sessionMessage, setSessionMessage] = useState('');
  const [params, setParams] = useSearchParams();
  const catalog = pathname === '/search';
  const committed = catalog ? params.get('q') ?? '' : '';
  const [draft, setDraft] = useState(committed);

  useEffect(() => setDraft((current) => current.trim() === committed ? current : committed), [pathname, committed]);
  useEffect(() => {
    const query = draft.trim();
    if (!catalog || query === committed) return;

    const debounce = window.setTimeout(
      () => setParams(searchQuery(params, query), { replace: true }), 280,
    );
    return () => window.clearTimeout(debounce);
  }, [catalog, committed, draft, params, setParams]);

  function search(global = false) {
    const next = searchQuery(catalog && !global ? params : new URLSearchParams(), draft.trim());
    if (catalog && !global) {
      if (next.toString() !== params.toString()) setParams(next);
    } else {
      navigate({ pathname: '/search', search: next.toString() });
    }
  }

  async function signOut() {
    setSigningOut(true);
    setSessionMessage('');
    try {
      await auth.authenticate('logout');
      if (/^\/(?:checkout|orders)(?:\/|$)/.test(pathname)) navigate('/', { replace: true });
    } catch (error) {
      setSessionMessage(requestMessage(error));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="site-header">
      <a className="skip-link" href="#content">Skip to content</a>
      <div className="header-inner wrap">
        <Link className="wordmark" to="/" aria-label="Night Arcade home">
          <span className="brand-mark" aria-hidden="true"><Gamepad2 size={21} strokeWidth={2.2} /></span>
          <span>Night<span className="brand-accent"> Arcade</span></span>
        </Link>
        <SearchSuggestions query={draft} onQuery={setDraft} onSubmit={() => search()} onGlobalSearch={() => search(true)}
          filtered={catalog && catalogFilterKeys.some((key) => params.has(key))}
          onSelect={(product) => navigate('/product/' + encodeURIComponent(product.slug))} />
        <nav className="buyer-actions" aria-label="Buyer navigation">
          <Link to="/cart" className="action-link" aria-label={`Cart, ${cart.items.length} ${cart.items.length === 1 ? 'offer' : 'offers'}`}>
            <ShoppingCart size={18} aria-hidden="true" /><span className="cart-count">{cart.items.length}</span>
          </Link>
          {auth.session?.user ? <>
            <Link to="/orders" className="action-link" aria-label="Orders"><ReceiptText size={18} aria-hidden="true" /><span className="action-label">Orders</span></Link>
            <button type="button" className="action-link" aria-label="Sign out" disabled={signingOut} onClick={() => void signOut()}>
              <LogOut size={18} aria-hidden="true" />
            </button>
          </> : <Link to="/login" className="action-link" aria-label="Sign in">
            <UserRound size={18} aria-hidden="true" /><span className="action-label">Sign in</span>
          </Link>}
        </nav>
        {sessionMessage && <p className="inline-error header-message" role="alert">{sessionMessage}</p>}
      </div>
      <nav className="platform-nav wrap" aria-label="Shop by platform">
        <Link to="/search" aria-current={catalog && !params.get('platform') ? 'page' : undefined}>All games</Link>
        {Object.entries(platforms).map(([id, name]) =>
          <Link key={id} to={'/search?platform=' + id}
            aria-current={catalog && params.get('platform') === id ? 'page' : undefined}>{name}</Link>)}
      </nav>
    </header>
  );
}

const smallerCovers: Partial<Record<string, string>> = {
  '/art/dusk-harbor.webp': '/art/dusk-harbor-360-df0957438db3.webp',
  '/art/ember-archive.webp': '/art/ember-archive-360-425f759e7a04.webp',
  '/art/frost-relay.webp': '/art/frost-relay-360-0f11910b0ce2.webp',
  '/art/hollow-atlas.webp': '/art/hollow-atlas-360-36aac12ea9cb.webp',
  '/art/neon-divide.webp': '/art/neon-divide-360-5ac5c3f5b503.webp',
  '/art/verdant-circuit.webp': '/art/verdant-circuit-360-a42c11d0ec9f.webp',
};

export function LocalImage({ path, eager = false, sizes }: { path: string | null; eager?: boolean; sizes?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!path?.startsWith('/art/') || failed === path) {
    return <span className="art-placeholder" aria-hidden="true"><ImageOff size={28} /></span>;
  }

  const smaller = sizes && smallerCovers[path];
  return <img src={path} srcSet={smaller ? `${smaller} 360w, ${path} 720w` : undefined}
    sizes={smaller ? sizes : undefined} alt="" decoding="async" loading={eager ? 'eager' : 'lazy'}
    onError={() => setFailed(path)} />;
}

export function Tags({ product }: { product: Listing }) {
  return (
    <div className="tags">
      {product.platform && <span>{platforms[product.platform] ?? product.platform}</span>}
      {product.region && <span>{regions[product.region] ?? product.region}</span>}
    </div>
  );
}

export function ProductCard({ product, catalogReturn }: { product: Listing; catalogReturn?: CatalogReturn }) {
  const price = product.price_cents;
  const original = product.original_price_cents;
  const discount = price !== null && original !== null && original > price ? Math.round((original - price) / original * 100) : 0;
  const availability = product.in_stock_offer_count;

  return (
    <article className="product-card" id={catalogReturn && 'game-' + catalogReturn.anchor}>
      <Link to={'/product/' + encodeURIComponent(product.slug)} state={catalogReturn && { catalogReturn }} className="card-link">
        <div className="card-art">
          <LocalImage path={product.cover_path} sizes="(max-width: 650px) calc(50vw - 1.33rem), (max-width: 870px) calc(33vw - 1.74rem), 290px" />
          {discount > 0 && <span className="card-discount" aria-label={`${discount}% off`}>−{discount}%</span>}
        </div>
        <div className="card-content">
          <h3>{product.title}</h3>
          <Tags product={product} />
          <div className="card-price">
            {price === null
              ? <span className="stock-label">{product.has_offers ? 'Sold out' : 'No offers yet'}</span>
              : <>
                <strong><span>From </span>{money(price)}</strong>
                {discount > 0 && original !== null && <del><span className="sr-only">Original price </span>{money(original)}</del>}
              </>}
          </div>
          <div className="card-offers">
            {availability > 0 && <span>{availability} {availability === 1 ? 'offer' : 'offers'}</span>}
            <span>{product.has_offers ? 'View offers' : 'View game'} <ArrowRight size={14} aria-hidden="true" /></span>
          </div>
        </div>
      </Link>
    </article>
  );
}

function Price({ current, original }: { current: number; original: number | null }) {
  return <>
    <strong><span className="sr-only">Current price </span>{money(current)}</strong>
    {original !== null && <del><span className="sr-only">Original price </span>{money(original)}</del>}
  </>;
}

export function OfferRow({ offer, selected, onSelect }: {
  offer: Offer;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <label className={'offer-row' + (selected ? ' selected' : '') + (!offer.in_stock ? ' unavailable' : '')}>
      <input type="radio" name="offer" checked={selected} disabled={!offer.in_stock} onChange={onSelect} />
      <span className="offer-seller">
        <strong>{offer.seller}</strong>
        <small>{(offer.rating_basis_points / 100).toFixed(1)}% positive · {offer.in_stock ? 'In stock' : 'Sold out'}</small>
      </span>
      <span className="offer-price">
        <Price current={offer.price_cents} original={offer.original_price_cents} />
      </span>
    </label>
  );
}

export function Status({ children, retry, actionLabel = 'Try again' }: {
  children: string; retry?: () => void; actionLabel?: string;
}) {
  return (
    <div className="status" role="status">
      <p>{children}</p>
      {retry && <button className="button secondary" onClick={retry}>{actionLabel}</button>}
    </div>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <strong>Night Arcade</strong>
        <span>Internship demo. Fictional offers and keys.</span>
      </div>
    </footer>
  );
}
