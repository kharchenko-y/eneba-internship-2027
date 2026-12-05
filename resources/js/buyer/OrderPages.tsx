import { ArrowLeft, ArrowRight, Copy } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { money, useApi } from '../storefront/api';
import { Status } from '../storefront/components';
import { usePageTitle } from '../usePageTitle';
import { BuyerOnly } from './AccountPages';
import type { OrderHistoryEntry, OrderReceipt } from './client';

const dates = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

function History() {
  usePageTitle('Order history');
  const [parameters] = useSearchParams();
  const page = parameters.get('page') ?? '1';
  const { state, retry } = useApi<{ orders: OrderHistoryEntry[]; pagination: { page: number; last_page: number } }>(
    '/api/orders?' + new URLSearchParams({ page }),
  );

  return (
    <main id="content" tabIndex={-1} className="wrap page buyer-page">
      <div className="page-heading"><h1>Order history</h1></div>
      {state.status === 'loading' && <Status>Loading your orders…</Status>}
      {state.status === 'error' && <Status retry={retry}>Your orders could not be loaded.</Status>}
      {state.status === 'ready' && (state.data.orders.length === 0
        ? <div className="buyer-panel login-prompt">
          <p>You have no orders on this page.</p>
          <Link className="button primary" to="/search">Explore the catalog</Link>
        </div>
        : <ul className="buyer-items history-list">
          {state.data.orders.map((order) => <li key={order.id}>
            <Link className="buyer-panel history-link" to={'/orders/' + order.id}>
              <span>
                {order.titles.length > 0 && <strong className="history-title">
                  {order.titles[0]}{order.titles.length > 1 && ` + ${order.titles.length - 1} more`}
                </strong>}
                <small className="buyer-muted">Order #{order.id} · {dates.format(new Date(order.created_at))} · {order.item_count}&nbsp;{order.item_count === 1 ? 'game' : 'games'}</small>
              </span>
              <strong className="buy-price">{money(order.total_cents)}</strong><ArrowRight size={17} aria-hidden="true" />
            </Link>
          </li>)}
        </ul>)}
      {state.status === 'ready' && state.data.pagination.last_page > 1 && <nav className="pagination" aria-label="Order pages">
        {state.data.pagination.page > 1 && <Link to={'?page=' + (state.data.pagination.page - 1)}>Previous</Link>}
        <span>Page {state.data.pagination.page} of {state.data.pagination.last_page}</span>
        {state.data.pagination.page < Math.min(state.data.pagination.last_page, 200) && <Link to={'?page=' + (state.data.pagination.page + 1)}>Next</Link>}
      </nav>}
    </main>
  );
}

function KeyDelivery({ item }: { item: OrderReceipt['items'][number] }) {
  const [copy, setCopy] = useState('');

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(item.key);
      setCopy('Key copied.');
    } catch {
      setCopy('Select and copy the key shown above.');
    }
  }

  return (
    <article className="buyer-panel delivery-item">
      <h2>{item.title}</h2>
      <p className="buyer-muted">{item.seller} · {money(item.price_cents)}</p>
      <div className="delivery-key">
        <code>{item.key}</code>
        <button type="button" className="button secondary" onClick={() => void copyKey()}>
          <Copy size={16} aria-hidden="true" /> Copy key
        </button>
      </div>
      {copy && <small role="status">{copy}</small>}
    </article>
  );
}

function Receipt() {
  const { order = '' } = useParams();
  const { state, retry } = useApi<{ order: OrderReceipt }>('/api/orders/' + encodeURIComponent(order));
  const heading = state.status === 'ready' ? 'Order #' + state.data.order.id : 'Order details';
  usePageTitle(heading);

  return (
    <main id="content" tabIndex={-1} className="wrap page buyer-page">
      <Link to="/orders" className="text-link back-link"><ArrowLeft size={17} aria-hidden="true" /> Back to orders</Link>
      <div className="page-heading"><h1>{heading}</h1></div>
      {state.status === 'loading' && <Status>Loading the order…</Status>}
      {state.status === 'error' && (state.code === 404
        ? <Status>This order is unavailable.</Status>
        : <Status retry={retry}>The order could not be loaded.</Status>)}
      {state.status === 'ready' && <div className="buyer-layout">
        <section className="buyer-items" aria-label="Delivered keys">
          {state.data.order.items.map((item) => <KeyDelivery key={item.offer_id} item={item} />)}
        </section>
        <aside className="buyer-panel cart-summary">
          <h2>Simulated payment approved</h2>
          <p className="buyer-muted">{dates.format(new Date(state.data.order.created_at))}</p>
          <div className="summary-total"><span>Total</span><strong>{money(state.data.order.total_cents)}</strong></div>
          <p className="buyer-muted">These keys are for demonstration.</p>
        </aside>
      </div>}
    </main>
  );
}

export function OrderHistoryPage() {
  return <BuyerOnly heading="Order history">{(buyer) => <History key={buyer.id} />}</BuyerOnly>;
}

export function OrderReceiptPage() {
  return <BuyerOnly heading="Order details">{(buyer) => <Receipt key={buyer.id} />}</BuyerOnly>;
}
