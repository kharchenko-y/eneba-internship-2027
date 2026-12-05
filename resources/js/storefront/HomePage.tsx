import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LocalImage, ProductCard, Status } from './components';
import { platforms, useApi, type Block, type HomepageBlockData, type HomepageBlockType, type HomepageLayout, type HomepageShelfType } from './api';
import { usePageTitle } from '../usePageTitle';

function BannerSection({ block }: { block: Block<HomepageBlockType> }) {
  const { state, retry } = useApi<Extract<HomepageBlockData, { type: 'banner' }>>(block.source);
  if (state.status === 'loading') return <HomeFallback message="Loading the feature…" />;
  if (state.status === 'error') return <HomeFallback message="The feature is temporarily unavailable." retry={retry} />;
  const { banner } = state.data;
  const destination = /^\/search(?:\?|$)|^\/product\/[a-z0-9-]+$/.test(banner.action_path) ? banner.action_path : '/search';

  return (
    <section className="hero" aria-label={block.title}>
      <div className="hero-art"><LocalImage path={banner.image_path} eager /></div>
      <div className="hero-copy">
        <h1>{banner.headline}</h1>
        <p>{banner.description}</p>
        <Link className="button primary" to={destination}>{banner.action_label}<ArrowRight size={18} aria-hidden="true" /></Link>
      </div>
    </section>
  );
}

function HomeFallback({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <section className="home-fallback">
      <h1>Discover games</h1>
      <Status retry={retry}>{message}</Status>
      <Link className="button primary" to="/search">Browse catalog <ArrowRight size={18} aria-hidden="true" /></Link>
    </section>
  );
}

function PlatformSection({ block }: { block: Block<HomepageBlockType> }) {
  const { state, retry } = useApi<Extract<HomepageBlockData, { type: 'platforms' }>>(block.source);
  return (
    <section className="home-section home-platforms" aria-labelledby="platform-section-heading">
      <div className="section-heading"><h2 id="platform-section-heading">{block.title}</h2></div>
      {state.status === 'loading' && <Status>Loading platforms…</Status>}
      {state.status === 'error' && <Status retry={retry}>Platforms are temporarily unavailable.</Status>}
      {state.status === 'ready' && (state.data.platforms.length ? <div className="platform-shelf">
        {state.data.platforms.map(({ platform, product_count }) => <Link key={platform} to={'/search?platform=' + encodeURIComponent(platform)}>
          <strong>{platforms[platform] ?? platform}</strong><span>{product_count} {product_count === 1 ? 'game' : 'games'}</span>
        </Link>)}
      </div> : <Status>No platforms have games in stock.</Status>)}
    </section>
  );
}

function ProductSection({ block }: { block: Block<HomepageBlockType> }) {
  const { state, retry } = useApi<Extract<HomepageBlockData, { type: HomepageShelfType }>>(block.source);
  if (block.type === 'best-sellers' && state.status === 'ready' && state.data.products.length === 0) return null;

  return (
    <section className="home-section" aria-label={block.title}>
      <div className="section-heading">
        <h2>{block.title}</h2>
        {block.type === 'featured' && <Link className="text-link" to="/search">
          Browse catalog <ArrowRight size={16} aria-hidden="true" />
        </Link>}
        {block.type === 'under-10' && <Link className="text-link" to="/search?max_price=999">
          View all under €10 <ArrowRight size={16} aria-hidden="true" />
        </Link>}
      </div>
      {state.status === 'loading' && <Status>Loading games…</Status>}
      {state.status === 'error' && <Status retry={retry}>This section is temporarily unavailable.</Status>}
      {state.status === 'ready' && (state.data.products.length > 0
        ? <div className="product-grid">{state.data.products.map((product) => <ProductCard key={product.id} product={product} />)}</div>
        : <Status>No games in this section yet.</Status>)}
    </section>
  );
}

export function HomePage() {
  usePageTitle('Indie game marketplace');
  const { state, retry } = useApi<HomepageLayout>('/api/homepage');

  if (state.status !== 'ready') return (
    <main id="content" tabIndex={-1} className="wrap home page">
      <HomeFallback message={state.status === 'loading' ? 'Loading the homepage…' : 'The homepage is temporarily unavailable.'}
        retry={state.status === 'error' ? retry : undefined} />
    </main>
  );

  return (
    <main id="content" tabIndex={-1} className="wrap home page">
      {!state.data.blocks.some((block) => block.type === 'banner') && <h1>Discover games</h1>}
      {state.data.blocks.map((block) => {
        const Section = block.type === 'banner' ? BannerSection : block.type === 'platforms' ? PlatformSection : ProductSection;
        return <Section key={block.slug} block={block} />;
      })}
      {state.data.blocks.length === 0 && <Link className="button primary" to="/search">Browse catalog</Link>}
    </main>
  );
}
