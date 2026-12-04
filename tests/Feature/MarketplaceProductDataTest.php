<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoCatalogSeeder;
use Database\Seeders\DemoProductSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\DatabaseTestCase;

class MarketplaceProductDataTest extends DatabaseTestCase
{
    public function test_fresh_demo_seed_exposes_valid_metadata_for_exactly_the_24_storefront_slugs(): void
    {
        $this->seed(DemoProductSeeder::class);
        $this->seed(DemoCatalogSeeder::class);
        $fixture = require database_path('data/product-details-v1.php');
        $slugs = DB::table('products')->whereNotNull('game_name')->pluck('slug')->all();
        $this->assertCount(24, $fixture);
        $this->assertEqualsCanonicalizing(array_keys($fixture), $slugs);

        foreach ($fixture as $slug => $details) {
            $this->assertContains($details['genre'], ['action', 'adventure', 'simulation', 'strategy', 'platformer', 'puzzle', 'rpg', 'rhythm']);
            $this->assertNotSame('', trim($details['developer']));
            $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $details['release_date']);
            $this->assertSame($details['release_date'], $date === false ? null : $date->format('Y-m-d'));
            $this->assertNotEmpty($details['languages']);
            $this->assertSame($details['languages'], array_values(array_unique($details['languages'])));
            foreach ($details['languages'] as $language) {
                $this->assertMatchesRegularExpression('/^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-[0-9]{3})?$/D', $language);
            }
            $response = $this->getJson('/api/products/'.$slug)->assertOk();
            foreach ($details as $field => $value) {
                $response->assertJsonPath('product.'.$field, $value);
            }
        }

        $this->getJson('/api/products/signal-drift')->assertOk()->assertJsonPath('product.genre', null)
            ->assertJsonPath('product.developer', null)->assertJsonPath('product.release_date', null)->assertJsonPath('product.languages', []);
    }

    public function test_genre_and_stock_filters_combine_with_the_existing_catalog_scope(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        $sold = '/api/products?genre=puzzle&stock=sold-out&platform=steam&region=europe';
        $this->getJson($sold)->assertOk()->assertJsonCount(1, 'products')->assertJsonPath('products.0.slug', 'ember-archive');
        $this->getJson($sold.'&max_price=1000')->assertOk()->assertJsonCount(0, 'products');
        $this->getJson('/api/products?genre=puzzle&stock=in-stock&q=ember')->assertOk()->assertJsonCount(0, 'products');
        $this->getJson('/api/products?genre=puzzle&stock=in-stock&platform=gog&sort=price-asc')->assertOk()
            ->assertJsonCount(2, 'products')->assertJsonPath('products.0.slug', 'clockwork-apiary')
            ->assertJsonPath('products.1.slug', 'alien-bloom');
        $this->getJson('/api/products?genre=unknown&stock=unavailable')->assertUnprocessable()
            ->assertJsonValidationErrors(['genre', 'stock']);
    }

    public function test_listings_count_available_offers_and_use_the_cheapest_live_prices(): void
    {
        $this->seed(DemoCatalogSeeder::class);

        $this->getJson('/api/products?q=Neon+Divide')->assertOk()
            ->assertJsonPath('products.0.in_stock_offer_count', 2)
            ->assertJsonPath('products.0.price_cents', 1299)->assertJsonPath('products.0.original_price_cents', 1999);

        DB::table('digital_keys')->where('offer_id', $this->offer('neon-divide', 1299))->update(['revoked_at' => now()]);
        $this->getJson('/api/products/neon-divide')->assertOk()
            ->assertJsonPath('product.in_stock_offer_count', 1)->assertJsonPath('product.price_cents', 1499)
            ->assertJsonPath('product.original_price_cents', null);

        DB::table('digital_keys')->where('offer_id', $this->offer('neon-divide', 1499))->update(['revoked_at' => now()]);
        $this->getJson('/api/products/neon-divide')->assertOk()->assertJsonPath('product.in_stock_offer_count', 0)
            ->assertJsonPath('product.price_cents', null)->assertJsonPath('product.has_offers', true);
    }

    public function test_product_metadata_and_related_listings_have_stable_shapes_and_ranking(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        DB::table('products')->where('slug', 'neon-divide')->update([
            'genre' => 'action', 'developer' => 'Local fixture studio', 'release_date' => '2025-01-02',
            'languages' => json_encode(['en', 'pt-BR'], JSON_THROW_ON_ERROR),
        ]);
        DB::table('products')->whereIn('slug', ['hollow-atlas', 'amber-express', 'ember-archive'])->update(['genre' => 'action']);
        DB::table('products')->whereNotIn('slug', ['neon-divide', 'hollow-atlas', 'amber-express', 'ember-archive'])->update(['genre' => null]);

        $product = $this->getJson('/api/products/neon-divide')->assertOk()->assertHeaderMissing('Set-Cookie')
            ->assertJsonPath('product.genre', 'action')->assertJsonPath('product.developer', 'Local fixture studio')
            ->assertJsonPath('product.release_date', '2025-01-02')->assertJsonPath('product.languages', ['en', 'pt-BR']);
        $this->assertSame(['hollow-atlas', 'orbit-wreckers', 'amber-express', 'blue-hour-sonata'], array_column($product->json('related'), 'slug'));
        $this->assertNotContains(0, array_column($product->json('related'), 'in_stock_offer_count'));
    }

    public function test_homepage_budget_and_sales_shelves_respect_stock_and_actual_purchases(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        $this->getJson('/api/homepage/blocks/platforms/platforms')->assertOk()->assertJsonPath('platforms', [
            ['platform' => 'gog', 'product_count' => 6], ['platform' => 'playstation', 'product_count' => 5],
            ['platform' => 'steam', 'product_count' => 7], ['platform' => 'xbox', 'product_count' => 5],
        ]);
        $budget = $this->getJson('/api/homepage/blocks/under-10/under-10')->assertOk()->assertJsonCount(4, 'products')->json('products');
        $this->assertSame(['paper-summit', 'winter-post', 'clockwork-apiary', 'foxglove-trail'], array_column($budget, 'slug'));

        $sales = '/api/homepage/blocks/best-sellers/best-sellers';
        $this->getJson($sales)->assertOk()->assertJsonCount(0, 'products');
        $buyer = User::create(['name' => 'Buyer', 'email' => 'shelves@example.com', 'password' => Hash::make('valid-test-password')]);
        $this->actingAs($buyer);
        foreach (['winter-post' => 399, 'neon-divide' => 1299, 'orbit-wreckers' => 2599] as $slug => $price) {
            $this->postJson('/api/checkout', [
                'request_id' => (string) Str::uuid(), 'simulation' => 'approve',
                'items' => [['offer_id' => $this->offer($slug, $price), 'price_cents' => $price]],
            ], ['X-Buyer-ID' => (string) $buyer->id])->assertCreated();
            if ($slug === 'winter-post') {
                $this->getJson($sales)->assertOk()->assertJsonCount(0, 'products');
            }
        }
        $this->assertSame(['neon-divide', 'orbit-wreckers', 'winter-post'], array_column($this->getJson($sales)->assertOk()->json('products'), 'slug'));

        $this->postJson('/api/checkout', [
            'request_id' => (string) Str::uuid(), 'simulation' => 'approve',
            'items' => [['offer_id' => $this->offer('winter-post', 399), 'price_cents' => 399]],
        ], ['X-Buyer-ID' => (string) $buyer->id])->assertCreated();
        $this->assertSame(['winter-post', 'neon-divide', 'orbit-wreckers'], array_column($this->getJson($sales)->assertOk()->json('products'), 'slug'));
    }

    public function test_marketplace_upgrade_preserves_buyer_records_and_existing_homepage_settings(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        $buyer = User::create(['name' => 'Buyer', 'email' => 'upgrade@example.com', 'password' => Hash::make('valid-test-password')]);
        $this->actingAs($buyer);
        $order = $this->postJson('/api/checkout', [
            'request_id' => (string) Str::uuid(), 'simulation' => 'approve',
            'items' => [['offer_id' => $this->offer('neon-divide', 1299), 'price_cents' => 1299]],
        ], ['X-Buyer-ID' => (string) $buyer->id])->assertCreated()->json('order');

        $migration = require database_path('migrations/2026_12_04_000010_enrich_marketplace.php');
        $migration->down();
        DB::table('homepage_blocks')->whereIn('slug', ['under-10', 'best-sellers'])->delete();
        DB::table('homepage_blocks')->where('slug', 'platforms')->update(['enabled' => false, 'title' => 'Edited platforms']);
        $ids = DB::table('products')->orderBy('id')->pluck('id', 'slug')->all();
        $snapshots = [];
        foreach (['offers', 'users', 'orders', 'order_items', 'digital_keys'] as $table) {
            $snapshots[$table] = DB::table($table)->orderBy('id')->get()->all();
        }

        $migration->up();
        $this->getJson('/api/products/neon-divide')->assertOk()->assertJsonPath('product.genre', 'action')
            ->assertJsonPath('product.languages', ['en', 'de', 'fr', 'es', 'pt-BR', 'ja']);
        $this->assertSame(24, DB::table('products')->whereNotNull('genre')->whereNotNull('developer')
            ->whereNotNull('release_date')->whereNotNull('languages')->count());
        DB::table('products')->where('slug', 'neon-divide')->update(['developer' => 'Edited studio']);
        $this->seed(DemoCatalogSeeder::class);
        $this->getJson('/api/products/neon-divide')->assertOk()->assertJsonPath('product.developer', 'Edited studio');

        $this->assertSame($ids, DB::table('products')->orderBy('id')->pluck('id', 'slug')->all());
        foreach ($snapshots as $table => $snapshot) {
            $this->assertEquals($snapshot, DB::table($table)->orderBy('id')->get()->all(), $table);
        }
        $this->getJson('/api/orders/'.$order['id'])->assertOk()->assertJsonPath('order', $order);
        $this->assertDatabaseHas('homepage_blocks', ['slug' => 'platforms', 'enabled' => false, 'title' => 'Edited platforms']);
        $this->getJson('/api/homepage/blocks/under-10/under-10')->assertOk();
        $this->getJson('/api/homepage/blocks/best-sellers/best-sellers')->assertOk()->assertJsonCount(0, 'products');
    }

    private function offer(string $slug, int $price): int
    {
        return DB::table('offers')->join('products', 'products.id', '=', 'offers.product_id')
            ->where('products.slug', $slug)->where('offers.price_cents', $price)->value('offers.id');
    }
}
