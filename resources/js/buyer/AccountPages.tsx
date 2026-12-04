import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Status } from '../storefront/components';
import { money } from '../storefront/api';
import { usePageTitle } from '../usePageTitle';
import { BuyerError, internalReturn, requestMessage, type Buyer } from './client';
import { useAuth, useCart } from './state';

function accountMessage(error: unknown, register: boolean) {
  // Laravel's throttle answers 429; keep the advice clear without exposing limits.
  if (error instanceof BuyerError && error.status === 429) {
    return register
      ? 'Too many account requests from this browser. Wait a minute, then try again.'
      : 'Too many sign-in attempts. Wait a minute, then try again.';
  }
  return requestMessage(error);
}

export function AccountPage({ mode }: { mode: 'login' | 'register' }) {
  const [parameters] = useSearchParams();
  const next = internalReturn(parameters.get('next'));
  const navigate = useNavigate();
  const auth = useAuth();
  const cart = useCart();
  const checkoutReturn = next === '/checkout' && cart.items.length > 0;
  const cartTotal = cart.items.reduce((cost, item) => cost + item.price_cents, 0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const register = mode === 'register';
  usePageTitle(register ? 'Create account' : 'Sign in');

  if (auth.session?.user) return <Navigate to={next} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    setErrors({});
    const data = Object.fromEntries(new FormData(event.currentTarget));

    try {
      await auth.authenticate(mode, data);
      navigate(next, { replace: true });
    } catch (error) {
      if (error instanceof BuyerError && error.body.errors) setErrors(error.body.errors);
      else setMessage(accountMessage(error, register));
    } finally {
      setBusy(false);
    }
  }

  function field(name: string, label: string, type: string, autoComplete: string, maxLength: number) {
    const error = errors[name]?.[0];
    return (
      <label className="buyer-field">{label}
        <input name={name} type={type} autoComplete={autoComplete} required maxLength={maxLength}
          aria-invalid={Boolean(error)} aria-describedby={error ? name + '-error' : undefined} />
        {error && <small id={name + '-error'} className="inline-error" role="alert">{error}</small>}
      </label>
    );
  }

  return (
    <main id="content" tabIndex={-1} className="wrap page account-page">
      <section className="buyer-panel account-panel">
        <h1>{register ? 'Create account' : 'Sign in'}</h1>
        <p>{register ? 'Create an account to receive demo keys and see your orders.' : 'Access your orders and demo keys.'}</p>
        {checkoutReturn && <p className="account-context" role="note">
          <strong>Your cart is saved: {cart.items.length === 1 ? '1 offer' : cart.items.length + ' offers'}, {money(cartTotal)}.</strong>
          <span>You return to checkout next, where prices and stock are checked again before payment.</span>
        </p>}
        {auth.unavailable && <Status retry={() => void auth.refresh().catch(() => undefined)}>Your session could not be reached.</Status>}
        <form className="account-form" onSubmit={submit}>
          {register && field('name', 'Name', 'text', 'name', 80)}
          {field('email', 'Email', 'email', 'email', 254)}
          {field('password', 'Password', 'password', register ? 'new-password' : 'current-password', 72)}
          {register && field('password_confirmation', 'Confirm password', 'password', 'new-password', 72)}
          {message && <p className="inline-error" role="alert">{message}</p>}
          <button type="submit" className="button primary" disabled={busy || auth.loading || auth.unavailable}>
            {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
        <div className="account-switch">
          <span>{register ? 'Already have an account?' : 'New to Night Arcade?'}</span>
          <Link className="text-link" to={(register ? '/login' : '/register') + '?next=' + encodeURIComponent(next)}>
            {register ? 'Sign in' : 'Create account'}
          </Link>
        </div>
      </section>
    </main>
  );
}

export function BuyerOnly({ heading, children }: { heading: string; children: (buyer: Buyer) => ReactNode }) {
  const auth = useAuth();
  usePageTitle(auth.session?.user ? null : heading);
  const { pathname } = useLocation();

  if (auth.session?.user) return children(auth.session.user);

  return (
    <main id="content" tabIndex={-1} className="wrap page buyer-page">
      <div className="page-heading"><h1>{heading}</h1></div>
      {auth.loading ? <Status>Checking your account…</Status> : auth.unavailable
        ? <Status retry={() => void auth.refresh().catch(() => undefined)}>Your session could not be reached.</Status>
        : <div className="buyer-panel login-prompt">
          <p>Sign in to continue to {heading.toLowerCase()}.</p>
          <Link className="button primary" to={'/login?next=' + encodeURIComponent(internalReturn(pathname))}>Sign in</Link>
        </div>}
    </main>
  );
}
