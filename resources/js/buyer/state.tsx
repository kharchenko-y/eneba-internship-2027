import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { BuyerError, buyerRequest, type Attempt, type CartItem, type Session } from './client';

const accountHint = 'night-arcade:buyer';
const cartKey = 'night-arcade:cart';
const attemptKey = (buyer: number) => 'night-arcade:attempt:' + buyer;
const limit = 20;

function readStorage(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

type AuthState = {
  session: Session | null;
  loading: boolean;
  unavailable: boolean;
  refresh: () => Promise<Session>;
  authenticate: (path: 'login' | 'register' | 'logout', payload?: object) => Promise<Session>;
  mutate: <T>(path: string, payload: object) => Promise<T>;
};

const Auth = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [session, setSession] = useState<Session | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const requiresSession = /^\/(?:login|register|checkout|orders)(?:\/|$)/.test(pathname);
  const shouldLoad = requiresSession || readStorage(accountHint) === '1';
  const pending = useRef<Promise<Session> | null>(null);

  const useSession = useCallback((result: Session) => {
    setSession(result);
    setUnavailable(false);
    writeStorage(accountHint, result.user ? '1' : null);
    return result;
  }, []);

  const refresh = useCallback(() => {
    if (pending.current) return pending.current;
    const request = buyerRequest<Session>('/api/session').then(useSession).catch((error: unknown) => {
      setUnavailable(true);
      throw error;
    }).finally(() => { pending.current = null; });
    pending.current = request;
    return request;
  }, [useSession]);

  useEffect(() => {
    if (shouldLoad && session === null) void refresh().catch(() => undefined);
  }, [shouldLoad, session, refresh]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === accountHint) void refresh().catch(() => undefined);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [refresh]);

  async function mutate<T>(path: string, payload: object): Promise<T> {
    const current = session ?? await refresh();
    const send = (csrf: string) => buyerRequest<T>(path, {
      method: 'POST',
      headers: { 'X-CSRF-TOKEN': csrf, 'X-Buyer-ID': String(current.user?.id ?? '') },
      body: JSON.stringify(payload),
    });

    try {
      return await send(current.csrf_token);
    } catch (error) {
      if (!(error instanceof BuyerError) || ![401, 419].includes(error.status)) throw error;
      const fresh = await refresh();
      if (error.status === 401) throw error;
      if (fresh.user?.id !== current.user?.id) {
        throw new BuyerError(401, { message: 'Your session changed. Sign in again to continue.' });
      }
      return send(fresh.csrf_token);
    }
  }

  async function authenticate(path: 'login' | 'register' | 'logout', payload: object = {}) {
    return useSession(await mutate<Session>('/api/' + path, payload));
  }

  return <Auth.Provider value={{
    session, loading: shouldLoad && session === null && !unavailable, unavailable, refresh, authenticate, mutate,
  }}>{children}</Auth.Provider>;
}

export function useAuth() {
  const auth = useContext(Auth);
  if (!auth) throw Error('Buyer session provider is missing.');
  return auth;
}

function readCart() {
  try {
    const data: unknown = JSON.parse(readStorage(cartKey) ?? '[]');
    if (Array.isArray(data)) {
      const valid = data.filter((item): item is CartItem => Number.isSafeInteger(item?.offer_id)
        && item.offer_id > 0 && Number.isSafeInteger(item.price_cents) && item.price_cents >= 0
        && typeof item.title === 'string' && typeof item.product_slug === 'string' && typeof item.seller === 'string');
      return [...new Map(valid.map((item) => [item.offer_id, item])).values()].slice(0, limit);
    }
  } catch {
    // A corrupted local cart can be rebuilt from the catalog.
  }
  return [];
}

type CartState = {
  items: CartItem[];
  add: (item: CartItem) => 'added' | 'present' | 'full';
  remove: (ids: number[]) => void;
  acceptPrice: (id: number, cents: number) => void;
};
const Cart = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState(readCart);
  const recent = useRef(items);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === cartKey) {
        recent.current = readCart();
        setItems(recent.current);
      }
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function save(next: CartItem[]) {
    recent.current = next;
    writeStorage(cartKey, JSON.stringify(next));
    setItems(next);
  }

  const cart: CartState = {
    items,
    add(item) {
      if (recent.current.some((entry) => entry.offer_id === item.offer_id)) return 'present';
      if (recent.current.length >= limit) return 'full';
      save([...recent.current, item]);
      return 'added';
    },
    remove(ids) { save(recent.current.filter((item) => !ids.includes(item.offer_id))); },
    acceptPrice(id, cents) {
      save(recent.current.map((item) => item.offer_id === id ? { ...item, price_cents: cents } : item));
    },
  };
  return <Cart.Provider value={cart}>{children}</Cart.Provider>;
}

export function useCart() {
  const cart = useContext(Cart);
  if (!cart) throw Error('Buyer cart provider is missing.');
  return cart;
}

export function readAttempt(buyer: number): Attempt | null {
  try {
    const saved: Attempt | null = JSON.parse(readStorage(attemptKey(buyer)) ?? 'null');
    if (saved && typeof saved.request_id === 'string' && ['approve', 'decline'].includes(saved.simulation)
      && Array.isArray(saved.items) && saved.items.length > 0) return saved;
  } catch {
    // A malformed local value cannot identify a request to resubmit.
  }
  return null;
}

export function saveAttempt(buyer: number, attempt: Attempt | null) {
  return writeStorage(attemptKey(buyer), attempt === null ? null : JSON.stringify(attempt));
}

export function cartMatchesStorage(items: CartItem[]) {
  const stored = readCart();
  return stored.length === items.length && items.every((item) =>
    stored.some((entry) => entry.offer_id === item.offer_id && entry.price_cents === item.price_cents));
}
