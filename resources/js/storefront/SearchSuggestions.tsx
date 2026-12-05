import { ArrowRight, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { money, type Catalog, type Listing } from './api';
import { LocalImage } from './components';

type SuggestionResult = { term: string; products: Listing[] } | { term: string; error: true };

export function SearchSuggestions({ query, filtered, onQuery, onSubmit, onGlobalSearch, onSelect }: {
  query: string;
  filtered: boolean;
  onQuery: (value: string) => void;
  onSubmit: () => void;
  onGlobalSearch: () => void;
  onSelect: (product: Listing) => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<SuggestionResult>();
  const term = query.trim();
  const visible = open && term.length >= 2;
  const current = result?.term === term ? result : undefined;
  const products = visible && current && 'products' in current ? current.products : [];

  useEffect(() => {
    if (!visible) return;

    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const parameters = new URLSearchParams({ q: term, per_page: '5' });
        const response = await fetch('/api/products?' + parameters.toString(), {
          headers: { Accept: 'application/json' }, signal: request.signal,
        });
        if (!response.ok) throw new Error('Suggestions unavailable');
        const data = await response.json() as Catalog;
        if (!request.signal.aborted) setResult({ term, products: data.products });
      } catch {
        if (!request.signal.aborted) setResult({ term, error: true });
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [term, visible]);

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function choose(product: Listing) {
    close();
    onSelect(product);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    close();
    onSubmit();
  }

  function navigateOptions(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      setOpen(true);
      if (products.length === 0) return;
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? Math.min(active + 1, products.length - 1)
        : (active < 0 ? products.length - 1 : Math.max(active - 1, 0));
      setActive(next);
      document.getElementById(`game-suggestion-${products[next].id}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && products[active]) {
      event.preventDefault();
      choose(products[active]);
    }
  }

  return (
    <form className="header-search" role="search" onSubmit={submit} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <label className="sr-only" htmlFor="game-search">Search games</label>
      <input id="game-search" type="search" role="combobox" aria-autocomplete="list" aria-expanded={products.length > 0}
        aria-controls={products.length > 0 ? 'game-suggestions' : undefined}
        aria-activedescendant={products[active] ? `game-suggestion-${products[active].id}` : undefined}
        value={query} maxLength={100} autoComplete="off" placeholder="Search games"
        onFocus={() => setOpen(true)} onKeyDown={navigateOptions} onChange={(event) => {
          setOpen(true);
          setActive(-1);
          onQuery(event.target.value);
        }} />
      <button type="submit" className="search-submit" aria-label="Submit search"><Search size={18} aria-hidden="true" /></button>
      {visible && <div className="search-suggestions">
        {filtered && <p className="suggestion-message">Suggestions search all games.</p>}
        {!current && <p className="suggestion-message" role="status">Finding games…</p>}
        {current && 'error' in current && <p className="suggestion-message" role="status">Suggestions are temporarily unavailable.</p>}
        {current && 'products' in current && products.length === 0 && <p className="suggestion-message" role="status">No matching games.</p>}
        {products.length > 0 && <ul id="game-suggestions" className="suggestion-list" role="listbox" aria-label="Suggested games">
          {products.map((product, index) => <li key={product.id} id={`game-suggestion-${product.id}`} role="option"
            aria-selected={active === index} onMouseDown={(event) => event.preventDefault()}
            onMouseMove={() => setActive(index)} onClick={() => choose(product)}>
            <span className="suggestion-cover"><LocalImage path={product.cover_path} sizes="42px" /></span>
            <span>{product.title}</span>
            <small>{product.price_cents === null ? (product.has_offers ? 'Sold out' : 'No offers') : `From ${money(product.price_cents)}`}</small>
          </li>)}
        </ul>}
        <button type="button" className="all-search-results" onClick={() => { close(); onGlobalSearch(); }}>
          See all results <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>}
    </form>
  );
}
