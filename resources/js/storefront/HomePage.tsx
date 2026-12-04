import { ArrowRight } from 'lucide-react';
import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { LocalImage, ProductCard, Status } from './components';
import { useApi, type Banner, type Block, type Listing } from './api';

function BannerSection({ block }: { block: Block }) {
  const { state, retry } = useApi<{ type: 'banner'; banner: Banner }>(block.source);
  if (state.status === 'loading') return <Status>Loading the feature…</Status>;
  if (state.status === 'error') return <Status retry={retry}>The feature is temporarily unavailable.</Status>;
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

function ProductSection({ block }: { block: Block }) {
  const { state, retry } = useApi<{ type: 'featured' | 'deals'; products: Listing[] }>(block.source);
  return (
    <section className="home-section" aria-label={block.title}>
      <div className="section-heading">
        <h2>{block.title}</h2>
        {block.type === 'featured' && <Link className="text-link" to="/search">
          Browse catalog <ArrowRight size={16} aria-hidden="true" />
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

const sections: Record<Block['type'], ComponentType<{ block: Block }>> = {
  banner: BannerSection,
  featured: ProductSection,
  deals: ProductSection,
};

export function HomePage() {
  usePageTitle('Indie game marketplace');
  const { state, retry } = useApi<{ blocks: Block[] }>('/api/homepage');

  if (state.status === 'loading') return <main id="content" tabIndex={-1} className="wrap page"><Status>Loading the homepage…</Status></main>;
  if (state.status === 'error') return (
    <main id="content" tabIndex={-1} className="wrap page">
      <h1>Discover games</h1>
      <Status retry={retry}>The homepage is temporarily unavailable.</Status>
      <Link className="button primary" to="/search">Browse catalog <ArrowRight size={18} aria-hidden="true" /></Link>
    </main>
  );

  return (
    <main id="content" tabIndex={-1} className="wrap home page">
      {!state.data.blocks.some((block) => block.type === 'banner') && <h1>Discover games</h1>}
      {state.data.blocks.map((block) => {
        const Section = sections[block.type];
        return Section && <Section key={block.slug} block={block} />;
      })}
      {state.data.blocks.length === 0 && <Link className="button primary" to="/search">Browse catalog</Link>}
    </main>
  );
}
import { usePageTitle } from '../usePageTitle';
