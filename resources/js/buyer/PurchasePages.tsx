import { ArrowLeft, ArrowRight, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LocalImage, Status } from '../storefront/components';
import { money, platforms, regions, useApi } from '../storefront/api';
import { usePageTitle } from '../usePageTitle';
import { BuyerOnly } from './AccountPages';
import { BuyerError, cartQuotePath, requestMessage, type Attempt, type Buyer, type OrderReceipt, type Payment, type QuoteItem } from './client';
import { cartMatchesStorage, readAttempt, saveAttempt, useAuth, useCart } from './state';

export function CartPage() {
  usePageTitle('Your cart');
  const cart = useCart();
  const { state, retry } = useApi<{ items: QuoteItem[] }>(cartQuotePath(cart.items));
  const offers = state.status === 'ready' ? new Map(state.data.items.map((offer) => [offer.offer_id, offer])) : null;
  const ready = Boolean(offers && cart.items.every((item) => {
    const offer = offers.get(item.offer_id);
    return offer?.in_stock && offer.price_cents === item.price_cents;
  }));
  const total = cart.items.reduce((cost, item) => cost + item.price_cents, 0);

  return (
    <main id="content" tabIndex={-1} className="wrap page buyer-page">
      <div className="page-heading"><h1>Your cart</h1></div>
      {cart.items.length === 0 ? <div className="buyer-panel login-prompt">
        <p>Your cart is empty.</p><Link className="button primary" to="/search">Explore the catalog <ArrowRight size={17} aria-hidden="true" /></Link>
      </div> : (
        <div className="buyer-layout">
          <div className="buyer-items">
            {state.status === 'error' && <Status retry={retry}>Current offer prices could not be checked.</Status>}
            {state.status === 'loading' && <p className="buyer-muted" role="status">Checking prices and stock…</p>}
            {cart.items.map((item) => {
              const offer = offers?.get(item.offer_id);
              const priceChanged = offer?.in_stock && offer.price_cents !== item.price_cents;
              return (
                <article className="buyer-panel cart-line" key={item.offer_id}>
                  <div className="cart-art"><LocalImage path={item.cover_path} /></div>
                  <div className="cart-line-info">
                    <h2><Link to={'/product/' + encodeURIComponent(item.product_slug) + '?offer=' + item.offer_id}>{item.title}</Link></h2>
                    <p>{[item.seller, item.platform && platforms[item.platform], item.region && regions[item.region]].filter(Boolean).join(' · ')}</p>
                    {offers && !offer?.in_stock && <p className="inline-error">{offer ? 'Sold out' : 'Offer unavailable'}</p>}
                    {priceChanged && <button className="reset-button price-update"
                      onClick={() => cart.acceptPrice(item.offer_id, offer.price_cents)}>Accept new price {money(offer.price_cents)}</button>}
                  </div>
                  <strong className="buy-price">{money(item.price_cents)}</strong>
                  <button type="button" className="icon-button" aria-label={'Remove ' + item.title + ' sold by ' + item.seller}
                    onClick={() => cart.remove([item.offer_id])}><Trash2 size={17} aria-hidden="true" /></button>
                </article>
              );
            })}
          </div>
          <aside className="buyer-panel cart-summary">
            <h2>Order summary</h2>
            <div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div>
            <p className="buyer-muted">Payment is simulated.</p>
            {ready ? <Link className="button primary" to="/checkout">Review checkout <ArrowRight size={17} aria-hidden="true" /></Link>
              : <button className="button primary" disabled>Review checkout</button>}
          </aside>
        </div>
      )}
    </main>
  );
}

const definitiveConflicts = ['price_changed', 'out_of_stock', 'offer_missing'];

function ConfirmPurchase({ buyer }: { buyer: Buyer }) {
  usePageTitle('Checkout');
  const cart = useCart();
  const auth = useAuth();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(() => readAttempt(buyer.id));
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const { state: quote, retry: refreshQuote } = useApi<{ items: QuoteItem[] }>(cartQuotePath(cart.items));
  const confirmed = quote.status === 'ready' && cart.items.length > 0 && cart.items.every((item) =>
    quote.data.items.some((offer) => offer.offer_id === item.offer_id && offer.in_stock && offer.price_cents === item.price_cents));
  const total = (attempt?.items ?? cart.items).reduce((cost, item) => cost + item.price_cents, 0);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === 'night-arcade:attempt:' + buyer.id) setAttempt(readAttempt(buyer.id));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [buyer.id]);

  async function confirm(simulation?: Payment) {
    const existing = readAttempt(buyer.id);
    if (!existing && !cartMatchesStorage(cart.items)) {
      setMessage('Your saved cart could not be confirmed. Review your cart before trying again.');
      return;
    }
    const payload = existing ?? (simulation && confirmed ? {
      request_id: crypto.randomUUID(),
      simulation,
      items: [...cart.items].sort((a, b) => a.offer_id - b.offer_id)
        .map(({ offer_id, price_cents }) => ({ offer_id, price_cents })),
    } : null);

    if (!payload) return;
    if (!saveAttempt(buyer.id, payload)) {
      setMessage('Enable browser storage before confirming payment so a retry can reuse the same request.');
      return;
    }
    setAttempt(payload);

    try {
      const { order } = await auth.mutate<{ order: OrderReceipt }>('/api/checkout', payload);
      if (!Number.isSafeInteger(order?.id)) throw Error('A purchase receipt was not returned.');
      cart.remove(payload.items.map((item) => item.offer_id));
      saveAttempt(buyer.id, null);
      setAttempt(null);
      navigate('/orders/' + order.id, { replace: true });
    } catch (error) {
      const definitive = error instanceof BuyerError && (
        (error.status === 402 && error.body.reason === 'payment_declined')
        || error.status === 422
        || (error.status === 409 && definitiveConflicts.includes(error.body.reason ?? ''))
      );
      if (definitive) {
        saveAttempt(buyer.id, null);
        setAttempt(null);
        setMessage(requestMessage(error));
        refreshQuote();
        return;
      }

      if (error instanceof BuyerError && error.body.reason === 'buyer_changed') {
        setMessage('Your session changed. Sign in as the original buyer to recover this attempt.');
        await auth.refresh().catch(() => undefined);
        return;
      }

      setMessage(error instanceof BuyerError && error.status === 409
        ? 'This attempt could not be matched. Check your order history before retrying.'
        : 'Payment confirmation is pending. Retry this same attempt to recover the result.');
    }
  }

  async function submit(simulation?: Payment) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setMessage('');
    try {
      if (navigator.locks) {
        await navigator.locks.request('night-arcade:checkout:' + buyer.id, { ifAvailable: true }, async (lock) => {
          if (lock) await confirm(simulation);
          else setMessage('Checkout is active in another tab. Wait for that attempt to finish.');
        });
      } else {
        await confirm(simulation);
      }
    } catch {
      setMessage('Checkout could not start. Please try again.');
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return (
    <main id="content" tabIndex={-1} className="wrap page buyer-page">
      <Link to="/cart" className="text-link back-link"><ArrowLeft size={17} aria-hidden="true" /> Back to cart</Link>
      <div className="page-heading"><h1>Checkout</h1><p>This is a demo. No payment details or real money are used.</p></div>
      <div className="buyer-layout checkout-layout">
        <aside className="buyer-panel cart-summary" aria-labelledby="checkout-summary">
          <h2 id="checkout-summary">Order summary</h2>
          <ul className="summary-lines">
            {(attempt?.items ?? cart.items).map((item) => {
              const line = cart.items.find((entry) => entry.offer_id === item.offer_id);
              return <li key={item.offer_id}>
                <div>
                  <strong>{line?.title ?? 'Offer ' + item.offer_id}</strong>
                  {line && <small className="buyer-muted">{[
                    line.seller, line.platform && platforms[line.platform], line.region && regions[line.region],
                  ].filter(Boolean).join(' · ')}</small>}
                </div>
                <span>{money(item.price_cents)}</span>
              </li>;
            })}
          </ul>
          <div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div>
        </aside>
        <section className="buyer-panel payment-panel">
          <h2>{attempt ? 'Pending confirmation' : 'Simulated payment'}</h2>
          {message && <p role="alert" className="inline-error">{message}</p>}
          {attempt ? <>
            <p className="buyer-muted">Retrying keeps the original payment choice and offer prices.</p>
            <button type="button" className="button primary" disabled={sending} onClick={() => void submit()}>
              {sending ? 'Checking payment…' : 'Retry confirmation'}
            </button>
          </> : <>
            {quote.status === 'loading' && <p className="buyer-muted" role="status">Checking prices and stock…</p>}
            {quote.status === 'error' && <Status retry={refreshQuote}>Current offers could not be checked.</Status>}
            {quote.status === 'ready' && !confirmed && <p className="buyer-muted">Review your cart before confirming payment.</p>}
            <div className="payment-actions">
              <button type="button" className="button primary" disabled={!confirmed || sending} onClick={() => void submit('approve')}>
                {sending ? 'Checking payment…' : 'Approve demo payment'}
              </button>
              <button type="button" className="button secondary" disabled={!confirmed || sending} onClick={() => void submit('decline')}>
                Decline demo payment
              </button>
            </div>
          </>}
        </section>
      </div>
    </main>
  );
}

export function CheckoutPage() {
  return <BuyerOnly heading="Checkout">{(buyer) => <ConfirmPurchase key={buyer.id} buyer={buyer} />}</BuyerOnly>;
}
