import { useEffect, useState } from 'react';

export type Listing = {
  id: number;
  slug: string;
  title: string;
  platform: string | null;
  region: string | null;
  cover_path: string | null;
  price_cents: number | null;
  original_price_cents: number | null;
  has_offers: boolean;
  in_stock_offer_count: number;
};

export type Offer = {
  id: number;
  price_cents: number;
  original_price_cents: number | null;
  seller: string;
  rating_basis_points: number;
  in_stock: boolean;
};

export type Catalog = {
  products: Listing[];
  pagination: { page: number; per_page: number; total: number; last_page: number };
};

export type ProductMetadata = {
  genre: string | null;
  developer: string | null;
  release_date: string | null;
  languages: string[];
};

export type Product = {
  product: Listing & ProductMetadata & { description: string | null };
  offers: Offer[];
  selection: { offer_id: number | null; requested_offer_unavailable: boolean };
  related: Listing[];
};

export type HomepageShelfType = 'featured' | 'deals' | 'under-10' | 'best-sellers';
export type HomepageBlockType = 'banner' | 'platforms' | HomepageShelfType;

export type Block<Type extends HomepageBlockType = 'banner' | 'featured' | 'deals'> = {
  slug: string;
  type: Type;
  title: string;
  source: string;
};

export type HomepageLayout = { blocks: Block<HomepageBlockType>[] };

export type Banner = {
  headline: string;
  description: string;
  image_path: string;
  action_label: string;
  action_path: string;
};

export type HomepageBlockData =
  | { type: 'banner'; banner: Banner }
  | { type: 'platforms'; platforms: { platform: string; product_count: number }[] }
  | { type: HomepageShelfType; products: Listing[] };

export type CatalogReturn = { search: string; anchor: string };

type State<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; code?: number };

export function useApi<T>(path: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ path: string; attempt: number; state: State<T> }>();

  useEffect(() => {
    const request = new AbortController();
    function finish(state: State<T>) {
      if (!request.signal.aborted) {
        setResult({ path, attempt, state });
      }
    }

    async function load() {
      try {
        const response = await fetch(path, {
          headers: { Accept: 'application/json' },
          signal: request.signal,
        });
        if (!response.ok) {
          finish({ status: 'error', code: response.status });
          return;
        }
        finish({ status: 'ready', data: await response.json() as T });
      } catch {
        finish({ status: 'error' });
      }
    }

    void load();
    return () => request.abort();
  }, [path, attempt]);

  const state: State<T> = result?.path === path && result.attempt === attempt
    ? result.state
    : { status: 'loading' };
  return { state, retry: () => setAttempt((value) => value + 1) };
}

export const platforms: Record<string, string> = {
  steam: 'Steam',
  gog: 'GOG',
  xbox: 'Xbox',
  playstation: 'PlayStation',
};

export const regions: Record<string, string> = {
  global: 'Global',
  europe: 'Europe',
  'north-america': 'North America',
};

export const genres: Record<string, string> = {
  action: 'Action', adventure: 'Adventure', simulation: 'Simulation', strategy: 'Strategy',
  platformer: 'Platformer', puzzle: 'Puzzle', rpg: 'RPG', rhythm: 'Rhythm',
};

export const stockLabels: Record<string, string> = { 'in-stock': 'In stock', 'sold-out': 'Sold out' };

export const catalogFilterKeys = ['platform', 'region', 'genre', 'stock', 'min_price', 'max_price'] as const;

export const catalogSorts = {
  relevance: 'Best match', featured: 'Most popular',
  'price-asc': 'Price: low to high', 'price-desc': 'Price: high to low', title: 'Title A–Z',
};

const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
export const money = (cents: number) => euros.format(cents / 100);
