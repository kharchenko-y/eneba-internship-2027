<?php

namespace Tests\Feature;

use Database\Seeders\DemoCatalogSeeder;
use Database\Seeders\DemoProductSeeder;
use Illuminate\Support\Facades\DB;
use Tests\DatabaseTestCase;

class StorefrontTest extends DatabaseTestCase
{
    public function test_stateless_shell_and_public_reads_with_json_errors_for_api_paths(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        config(['deployment.sha' => str_repeat('a', 40)]);

        foreach ([
            '/' => 'Indie game marketplace', '/search' => 'Game catalog', '/search?q=neon&platform=steam' => 'Search results',
            '/product/neon-divide?offer=2' => 'Neon Divide', '/login' => 'Sign in', '/register' => 'Create account',
            '/cart' => 'Your cart', '/checkout' => 'Checkout', '/orders' => 'Order history', '/orders/99' => 'Order details',
        ] as $path => $title) {
            $this->get($path)->assertOk()->assertSee('id="catalog-root"', false)
                ->assertSee('<title>'.$title.' – Night Arcade</title>', false)->assertHeaderMissing('Set-Cookie');
        }

        foreach (['/up', '/api/catalog', '/api/homepage', '/api/products', '/api/products/neon-divide',
            '/api/homepage/blocks/discover/banner', '/api/homepage/blocks/featured/featured', '/api/homepage/blocks/deals/deals',
            '/api/homepage/blocks/platforms/platforms', '/api/homepage/blocks/under-10/under-10',
            '/api/homepage/blocks/best-sellers/best-sellers'] as $path) {
            $this->get($path)->assertOk()->assertHeaderMissing('Set-Cookie');
        }

        $this->getJson('/api/version')->assertOk()->assertHeaderMissing('Set-Cookie')->assertJsonPath('sha', str_repeat('a', 40));
        $this->assertDatabaseCount('sessions', 0);

        foreach (['/api', '/api/unregistered', '/api/products/missing'] as $path) {
            $this->get($path, ['Accept' => 'text/html'])->assertNotFound()->assertJsonStructure(['message'])
                ->assertHeaderMissing('Set-Cookie');
        }
        foreach (['/missing', '/product/missing', '/build/assets/missing.js'] as $path) {
            $this->get($path, ['Accept' => 'text/html'])->assertNotFound()->assertSee('Page not found');
        }
    }

    public function test_product_preview_uses_the_canonical_origin_and_handles_missing_art(): void
    {
        $this->seed(DemoProductSeeder::class);
        $this->seed(DemoCatalogSeeder::class);
        config(['app.url' => 'https://marketplace.example/']);

        $response = $this->get('/product/neon-divide?offer=2', ['Host' => 'untrusted.example']);
        $response->assertOk()->assertHeaderMissing('Set-Cookie')
            ->assertSee('<meta name="description" content="Race the storm across a vertical city', false)
            ->assertSee('<meta property="og:title" content="Neon Divide – Night Arcade">', false)
            ->assertSee('<meta property="og:description" content="Race the storm across a vertical city', false)
            ->assertSee('<link rel="canonical" href="https://marketplace.example/product/neon-divide">', false)
            ->assertSee('<meta property="og:url" content="https://marketplace.example/product/neon-divide">', false)
            ->assertSee('<meta property="og:image" content="https://marketplace.example/art/neon-divide.webp">', false)
            ->assertDontSee('untrusted.example')
            ->assertDontSee('offer=2');

        $this->get('/product/signal-drift')->assertOk()->assertHeaderMissing('Set-Cookie')
            ->assertSee('<meta property="og:title" content="Signal Drift – Night Arcade">', false)
            ->assertDontSee('og:image');
        $this->get('/search')->assertOk()->assertDontSee('og:image');
    }

    public function test_homepage_order_and_presence_follow_database_edits_and_feeds_are_independent(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        $layout = $this->getJson('/api/homepage')->assertOk()->json('blocks');
        $this->assertSame(['banner', 'platforms', 'featured', 'deals', 'under-10', 'best-sellers'], array_column($layout, 'type'));

        DB::table('homepage_blocks')->where('slug', 'deals')->update(['position' => 1]);
        DB::table('homepage_blocks')->where('slug', 'discover')->update(['enabled' => false]);
        $this->getJson('/api/homepage')->assertOk()->assertJsonCount(5, 'blocks')
            ->assertJsonPath('blocks.0.source', '/api/homepage/blocks/deals/deals')
            ->assertJsonPath('blocks.1.source', '/api/homepage/blocks/platforms/platforms')
            ->assertJsonPath('blocks.2.source', '/api/homepage/blocks/featured/featured');
        $this->getJson('/api/homepage/blocks/discover/banner')->assertNotFound();
        $this->getJson('/api/homepage/blocks/deals/featured')->assertNotFound();
        $this->getJson('/api/homepage/blocks/deals/deals')->assertOk()->assertJsonPath('type', 'deals')
            ->assertJsonStructure(['products' => [['id', 'slug', 'price_cents', 'original_price_cents']]]);
        $this->getJson('/api/homepage/blocks/featured/featured')->assertOk()->assertJsonPath('type', 'featured');
    }

    public function test_search_ranks_literal_matches_and_handles_partial_typo_and_literal_wildcards(): void
    {
        foreach ([
            ['witcher-exact', 'Witcher', 0],
            ['witcher-prefix', 'Witcher Tales', 0],
            ['witcher-substring', 'The Witcher Adventure', 900],
            ['stardew', 'Stardew Valley', 0],
            ['elden', 'Elden Ring', 0],
            ['literal', '100%_Rating', 0],
            ['alternative', '100XARating', 900],
        ] as [$slug, $name, $popularity]) {
            DB::table('products')->insert([
                'slug' => $slug, 'title' => $name.' Steam Global', 'game_name' => $name, 'popularity' => $popularity,
            ]);
        }

        $this->getJson('/api/products?q=witcher')->assertOk()
            ->assertJsonPath('products.0.slug', 'witcher-exact')
            ->assertJsonPath('products.1.slug', 'witcher-prefix')
            ->assertJsonPath('products.2.slug', 'witcher-substring');
        $this->getJson('/api/products?q=witchr')->assertOk()->assertJsonFragment(['slug' => 'witcher-exact']);
        $this->getJson('/api/products?q=stardw+valey')->assertOk()->assertJsonPath('products.0.slug', 'stardew');
        $this->getJson('/api/products?q=elden')->assertOk()->assertJsonPath('products.0.slug', 'elden');
        $this->getJson('/api/products?q=zzzz')->assertOk()->assertJsonCount(0, 'products');
        $this->getJson('/api/products?q=steam')->assertOk()->assertJsonCount(0, 'products');
        $this->getJson('/api/products?q='.urlencode('%_'))->assertOk()
            ->assertJsonCount(1, 'products')->assertJsonPath('products.0.slug', 'literal');

        $this->seed(DemoCatalogSeeder::class);
        foreach (['verdent' => 'verdant-circuit', 'nein' => 'neon-divide', 'neno' => 'neon-divide',
            'nein+divde' => 'neon-divide', 'neon+divid' => 'neon-divide'] as $misspelling => $slug) {
            $this->getJson('/api/products?q='.$misspelling)->assertOk()->assertJsonPath('products.0.slug', $slug);
        }
        $this->getJson('/api/products?q=nein+divde')->assertOk()->assertJsonCount(1, 'products');
        $this->getJson('/api/products?q=nein+snowfall')->assertOk()->assertJsonCount(0, 'products');
    }

    public function test_catalog_filters_prices_sorts_paginates_and_validates(): void
    {
        $this->seed(DemoCatalogSeeder::class);

        $this->getJson('/api/products')->assertOk()->assertJsonPath('pagination.total', 24);
        $this->getJson('/api/products?platform=steam&region=europe&min_price=1700&max_price=1900')->assertOk()
            ->assertJsonCount(1, 'products')->assertJsonPath('products.0.slug', 'hollow-atlas');
        $this->getJson('/api/products?sort=price-asc&per_page=2&page=1')->assertOk()
            ->assertJsonPath('products.0.slug', 'paper-summit')
            ->assertJsonPath('products.1.slug', 'winter-post')
            ->assertJsonPath('pagination.page', 1)->assertJsonPath('pagination.per_page', 2);
        $this->getJson('/api/products?sort=price-asc&per_page=2&page=2')->assertOk()
            ->assertJsonPath('products.0.slug', 'clockwork-apiary')->assertJsonPath('pagination.page', 2);
        $this->getJson('/api/products?sort=price-desc')->assertOk()->assertJsonPath('products.0.slug', 'cinder-bastion');
        $this->getJson('/api/products?sort=price-desc&page=2')->assertOk()
            ->assertJsonPath('products.11.slug', 'ember-archive')->assertJsonPath('products.11.price_cents', null);

        $this->get('/api/products?sort=other&region=other&platform=other&per_page=999&page=-1&min_price=500&max_price=3',
            ['Accept' => 'text/html'])->assertUnprocessable()
            ->assertJsonValidationErrors(['sort', 'region', 'platform', 'per_page', 'page', 'max_price']);
    }

    public function test_search_recovers_title_phrases_and_rejects_unrelated_or_loose_matches(): void
    {
        $this->seed(DemoCatalogSeeder::class);

        foreach ([
            'neon divide 2' => 'neon-divide',
            'frost relay xbox' => 'frost-relay',
            'the neon divide' => 'neon-divide',
            'dusk harbor ps5' => 'dusk-harbor',
            'nein divde' => 'neon-divide',
            'red wake' => 'redwake',
            'amber' => 'amber-express',
            'ember' => 'ember-archive',
        ] as $query => $slug) {
            $this->getJson('/api/products?q='.urlencode($query))->assertOk()->assertJsonCount(1, 'products')
                ->assertJsonPath('products.0.slug', $slug);
        }

        foreach (['nein snowfall', 'xyzzq toothpaste', 'frost toothpaste', 'past', 'witch'] as $query) {
            $this->getJson('/api/products?q='.urlencode($query))->assertOk()->assertJsonCount(0, 'products');
        }
    }

    public function test_offer_selection_defaults_to_cheapest_available_and_never_exposes_keys(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        $this->seed(DemoProductSeeder::class);

        $response = $this->getJson('/api/products/neon-divide')->assertOk()
            ->assertJsonPath('product.price_cents', 1299)
            ->assertJsonPath('offers.0.in_stock', false)
            ->assertJsonPath('offers.1.in_stock', true)
            ->assertJsonMissingPath('offers.1.code')->assertJsonMissingPath('offers.1.keys');
        $cheapest = $response->json('offers.1.id');
        $alternative = $response->json('offers.2.id');
        $soldOut = $response->json('offers.0.id');
        $response->assertJsonPath('selection.offer_id', $cheapest);

        $this->getJson("/api/products/neon-divide?offer=$alternative")->assertOk()
            ->assertJsonPath('selection.offer_id', $alternative)
            ->assertJsonPath('selection.requested_offer_unavailable', false);
        $this->getJson("/api/products/neon-divide?offer=$soldOut")->assertOk()
            ->assertJsonPath('selection.offer_id', $cheapest)
            ->assertJsonPath('selection.requested_offer_unavailable', true);
        $this->get('/api/products/neon-divide?offer=invalid', ['Accept' => 'text/html'])
            ->assertUnprocessable()->assertJsonValidationErrors('offer');
        $this->getJson('/api/products/ember-archive')->assertOk()->assertJsonPath('selection.offer_id', null)
            ->assertJsonPath('product.has_offers', true)->assertJsonPath('product.price_cents', null);
        $this->getJson('/api/products/signal-drift')->assertOk()->assertJsonPath('product.title', 'Signal Drift')
            ->assertJsonPath('product.has_offers', false)
            ->assertJsonCount(0, 'offers');
    }

    public function test_legacy_title_correction_targets_only_the_original_row_and_is_safe_to_repeat(): void
    {
        $products = DB::table('products');
        $fixture = 'Signal Drift Persistence Check';
        $products->insert(['id' => 1, 'slug' => 'signal-drift', 'title' => $fixture]);
        $products->insert(['id' => 99, 'slug' => 'another-game', 'title' => $fixture]);
        $before = (array) DB::table('products')->find(1);
        $migration = require database_path('migrations/2026_12_04_000009_restore_signal_drift_title.php');

        $migration->up();
        $migration->up();
        $this->assertSame(array_replace($before, ['title' => 'Signal Drift', 'search_name' => 'signal drift']),
            (array) DB::table('products')->find(1));
        $this->assertDatabaseHas('products', ['id' => 99, 'title' => $fixture]);
        $this->getJson('/api/catalog')->assertOk()->assertJsonFragment(['id' => 1, 'slug' => 'signal-drift', 'title' => 'Signal Drift']);
        $this->getJson('/api/products/signal-drift')->assertOk()->assertJsonPath('product.title', 'Signal Drift');

        $products->where('id', 1)->update(['title' => 'An editorial title']);
        $migration->up();
        $migration->down();
        $this->assertDatabaseHas('products', ['id' => 1, 'title' => 'An editorial title']);
    }

    public function test_seeding_preserves_a_legacy_edit_and_does_not_restore_retired_inventory(): void
    {
        $this->seed(DemoProductSeeder::class);
        DB::table('products')->where('slug', DemoProductSeeder::SLUG)->update(['title' => 'Edited legacy title']);
        $this->seed(DemoCatalogSeeder::class);

        $product = DB::table('products')->where('slug', 'neon-divide');
        $homepageBlock = DB::table('homepage_blocks')->where('slug', 'deals');
        $offer = DB::table('offers')->where('product_id', $product->value('id'))->where('price_cents', 1299);
        $keys = DB::table('digital_keys')->where('offer_id', $offer->value('id'));
        $keyCount = $keys->count();
        $keys->update(['revoked_at' => now()]);
        $offer->update(['price_cents' => 1399]);
        $homepageBlock->update(['enabled' => false]);
        $this->seed(DemoCatalogSeeder::class);

        $this->assertSame($keyCount, $keys->count());
        $this->assertSame(0, $keys->whereNull('revoked_at')->count());
        $this->assertFalse($homepageBlock->value('enabled'));
        $this->assertDatabaseHas('offers', ['product_id' => $product->value('id'), 'price_cents' => 1399]);
        $this->getJson('/api/products/neon-divide')->assertOk()->assertJsonPath('product.price_cents', 1499);
        $this->getJson('/api/catalog')->assertOk()->assertJsonFragment(['slug' => DemoProductSeeder::SLUG, 'title' => 'Edited legacy title']);
        $this->getJson('/api/products')->assertOk()->assertJsonMissing(['slug' => DemoProductSeeder::SLUG]);
    }
}
