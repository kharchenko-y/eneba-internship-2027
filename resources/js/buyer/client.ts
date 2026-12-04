export type Buyer = { id: number; name: string; email: string };
export type Session = { user: Buyer | null; csrf_token: string };
export type CartItem = {
  offer_id: number;
  product_slug: string;
  title: string;
  platform: string | null;
  region: string | null;
  seller: string;
  price_cents: number;
  cover_path: string | null;
};
export type QuoteItem = CartItem & { in_stock: boolean };
export type Payment = 'approve' | 'decline';
export type Attempt = {
  request_id: string;
  simulation: Payment;
  items: { offer_id: number; price_cents: number }[];
};
export type Order = { id: number; total_cents: number; item_count: number; created_at: string };
export type OrderHistoryEntry = Order & { titles: string[] };
export type OrderReceipt = Order & {
  items: (Omit<CartItem, 'cover_path'> & { key: string })[];
};

type ErrorBody = { message?: string; reason?: string; errors?: Record<string, string[]> };

export class BuyerError extends Error {
  constructor(readonly status: number, readonly body: ErrorBody = {}) {
    super(body.message ?? 'The request could not be completed.');
  }
}

export async function buyerRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (init?.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, { ...init, headers, credentials: 'same-origin' });
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new BuyerError(response.ok ? 502 : response.status);
  }
  const data = await response.json();
  if (!response.ok) throw new BuyerError(response.status, data as ErrorBody);
  return data as T;
}

export function cartQuotePath(items: CartItem[]) {
  const parameters = new URLSearchParams();
  items.forEach((item) => parameters.append('offers[]', String(item.offer_id)));
  return '/api/cart?' + parameters.toString();
}

export function internalReturn(path: string | null) {
  return path !== null && /^\/(?:cart|checkout|orders(?:\/[1-9]\d{0,15})?)$/.test(path) ? path : '/';
}

export function requestMessage(error: unknown) {
  if (error instanceof BuyerError && error.status < 500) return error.message;
  return 'The service is temporarily unavailable. Please try again.';
}
