<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoCatalogSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\DatabaseTestCase;

class MarketplaceProductDataTest extends DatabaseTestCase
{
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
        $this->seed(DemoCatalogSeeder::class);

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
