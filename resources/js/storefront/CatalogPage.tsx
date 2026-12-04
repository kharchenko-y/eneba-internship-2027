import { ArrowDownUp, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ProductCard, Status } from './components';
import { catalogFocusSlug } from './browseReturn';
import { catalogFilterKeys, catalogSorts, genres, money, platforms, regions, stockLabels, useApi, type Catalog } from './api';

function updateFilters(params: URLSearchParams, changes: Record<string, string>) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  next.delete('page');
  return next;
}

function priceInput(value: string | null) {
  return value !== null && /^\d+$/.test(value) ? String(Number(value) / 100) : '';
}

function filterLabels(params: URLSearchParams) {
  const platform = params.get('platform');
  const region = params.get('region');
  const genre = params.get('genre');
  const stock = params.get('stock');
  const minimum = priceInput(params.get('min_price'));
  const maximum = priceInput(params.get('max_price'));
  const selectedLabel = (labels: Record<string, string>, value: string | null) =>
    value && Object.hasOwn(labels, value) ? labels[value] : null;
  return {
    platform: selectedLabel(platforms, platform),
    region: selectedLabel(regions, region),
    genre: selectedLabel(genres, genre),
    stock: selectedLabel(stockLabels, stock),
    min_price: minimum !== '' && 'From ' + money(Number(minimum) * 100),
    max_price: maximum !== '' && 'Up to ' + money(Number(maximum) * 100),
  };
}

function Filters({ params, onChange }: { params: URLSearchParams; onChange: (params: URLSearchParams) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');
  const toggle = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const count = Object.values(filterLabels(params)).filter(Boolean).length;
  const reset = () => {
    setError('');
    restoreFocus();
    onChange(updateFilters(params, Object.fromEntries(catalogFilterKeys.map((key) => [key, '']))));
  };

  function restoreFocus() {
    const target = toggle.current?.getClientRects().length ? toggle.current : heading.current;
    target?.focus({ preventScroll: true });
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const min = String(data.get('min_price') ?? '');
    const max = String(data.get('max_price') ?? '');
    if (min !== '' && max !== '' && Number(min) > Number(max)) {
      setError('Maximum price must be at least the minimum.');
      return;
    }

    setError('');
    restoreFocus();
    onChange(updateFilters(params, {
      platform: String(data.get('platform') ?? ''),
      region: String(data.get('region') ?? ''),
      genre: String(data.get('genre') ?? ''),
      stock: String(data.get('stock') ?? ''),
      min_price: min === '' ? '' : String(Math.round(Number(min) * 100)),
      max_price: max === '' ? '' : String(Math.round(Number(max) * 100)),
    }));
    setExpanded(false);
  }

  return (
    <aside className="filter-panel">
      <h2 className="desktop-filter-title" ref={heading} tabIndex={-1}><SlidersHorizontal size={17} aria-hidden="true" /> Filters</h2>
      <button type="button" ref={toggle} className="filter-toggle" aria-expanded={expanded} aria-controls="catalog-filters"
        onClick={() => setExpanded(!expanded)}><SlidersHorizontal size={18} aria-hidden="true" /> {count ? `Filters (${count})` : 'Filters'}
        <ChevronRight className={expanded ? 'expanded' : ''} size={16} aria-hidden="true" />
      </button>
      <form className={expanded ? 'filter-fields open' : 'filter-fields'} id="catalog-filters"
        key={catalogFilterKeys.map((key) => params.get(key) ?? '').join('|')} onSubmit={apply}>
        <label><span id="platform-label">Platform</span>
          <select name="platform" aria-labelledby="platform-label" defaultValue={params.get('platform') ?? ''}>
            <option value="">All platforms</option>
            {Object.entries(platforms).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label><span id="region-label">Activation region</span>
          <select name="region" aria-labelledby="region-label" defaultValue={params.get('region') ?? ''}>
            <option value="">All regions</option>
            {Object.entries(regions).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label><span>Genre</span>
          <select name="genre" defaultValue={params.get('genre') ?? ''}>
            <option value="">All genres</option>
            {Object.entries(genres).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label><span>Availability</span>
          <select name="stock" defaultValue={params.get('stock') ?? ''}>
            <option value="">Any availability</option>
            {Object.entries(stockLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>Price in EUR</legend>
          <div className="price-fields">
            <label>Min<input name="min_price" type="number" min="0" max="10000" step="0.01"
              placeholder="0.00" defaultValue={priceInput(params.get('min_price'))} /></label>
            <label>Max<input name="max_price" type="number" min="0" max="10000" step="0.01"
              placeholder="Any" defaultValue={priceInput(params.get('max_price'))} /></label>
          </div>
        </fieldset>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <button className="button primary" type="submit">Apply filters</button>
        <button className="reset-button" type="button" onClick={reset}>Clear filters</button>
      </form>
    </aside>
  );
}

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { state, retry } = useApi<Catalog>('/api/products?' + params.toString());
  const query = params.get('q');
  usePageTitle(query ? 'Search results' : 'Game catalog');
  const sort = params.get('sort') ?? 'relevance';
  const resetSettings = () => setParams(new URLSearchParams(query ? { q: query.trim().slice(0, 100) } : {}));
  const active = Object.entries(filterLabels(params)).filter(([, label]) => Boolean(label));
  const toolbar = useRef<HTMLDivElement>(null);
  const lastRestored = useRef<string>(null);
  const anchor = catalogFocusSlug(location.state);

  useEffect(() => {
    if (!anchor || state.status !== 'ready' || lastRestored.current === location.key) return;
    lastRestored.current = location.key;
    const link = document.getElementById('game-' + anchor)?.querySelector<HTMLAnchorElement>('.card-link');
    link?.focus({ preventScroll: true });
    link?.scrollIntoView({ block: 'nearest' });
  }, [anchor, location.key, state.status]);

  function removeFilters(keys: string[]) {
    toolbar.current?.focus({ preventScroll: true });
    setParams(updateFilters(params, Object.fromEntries(keys.map((key) => [key, '']))));
  }

  function pageUrl(page: number) {
    const next = new URLSearchParams(params);
    next.set('page', String(page));
    return { pathname: '/search', search: next.toString() };
  }

  return (
    <main id="content" tabIndex={-1} className="wrap page catalog-page">
      <div className="page-heading">
        <h1>{query ? 'Search results' : 'Game catalog'}</h1>
        {query && <p>Games matching “{query}”</p>}
      </div>
      <div className="catalog-layout">
        <Filters params={params} onChange={setParams} />
        <section className="catalog-results" aria-labelledby="catalog-results-heading">
          <h2 className="sr-only" id="catalog-results-heading">Matching games</h2>
          <div className="results-toolbar" tabIndex={-1} ref={toolbar}>
            <span aria-live="polite">{state.status === 'ready'
              ? state.data.pagination.total + (state.data.pagination.total === 1 ? ' game' : ' games')
              : 'Games'}</span>
            <label className="sort-control"><ArrowDownUp size={16} aria-hidden="true" />
              <span className="sr-only" id="sort-label">Sort games</span>
              <select aria-labelledby="sort-label" value={!query && sort === 'relevance' ? 'featured' : sort}
                onChange={(event) => setParams(updateFilters(params, { sort: event.target.value }))}>
                {Object.entries(catalogSorts).filter(([value]) => query || value !== 'relevance')
                  .map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
          </div>
          {active.length > 0 && <div className="applied-filters" role="group" aria-label="Applied filters">
            {active.map(([key, label]) => <button type="button" key={key} className="filter-chip"
              onClick={() => removeFilters([key])} aria-label={'Remove filter: ' + label}>
              {label}<X size={14} aria-hidden="true" />
            </button>)}
            <button type="button" className="reset-button" onClick={() => removeFilters(active.map(([key]) => key))}>
              Reset filters
            </button>
          </div>}
          {state.status === 'loading' && <Status>Loading games…</Status>}
          {state.status === 'error' && (state.code === 422
            ? <Status retry={resetSettings} actionLabel="Reset settings">Some search settings are invalid. Reset the settings to continue.</Status>
            : <Status retry={retry}>The catalog is temporarily unavailable.</Status>)}
          {state.status === 'ready' && (state.data.products.length > 0
            ? <div className="product-grid results-grid">{state.data.products.map((product) => <ProductCard key={product.id} product={product}
              catalogReturn={{ search: params.size > 0 ? '?' + params.toString() : '', anchor: product.slug }} />)}</div>
            : <Status retry={active.length > 0 ? () => removeFilters(active.map(([key]) => key)) : undefined}
              actionLabel="Clear filters">{active.length > 0 ? 'No games match these filters.' : 'No games match this search. Try another name.'}</Status>)}
          {state.status === 'ready' && state.data.pagination.last_page > 1 && <nav className="pagination" aria-label="Results pages">
            {state.data.pagination.page > 1 && <Link to={pageUrl(state.data.pagination.page - 1)}>Previous</Link>}
            <span>Page {state.data.pagination.page} of {state.data.pagination.last_page}</span>
            {state.data.pagination.page < Math.min(state.data.pagination.last_page, 200) && <Link to={pageUrl(state.data.pagination.page + 1)}>Next</Link>}
          </nav>}
        </section>
      </div>
    </main>
  );
}
import { usePageTitle } from '../usePageTitle';
