<?php

namespace Tests\Feature;

use App\Catalog\DemoStock;
use App\Models\User;
use Database\Seeders\DemoCatalogSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\DatabaseTestCase;

class BuyerTest extends DatabaseTestCase
{
    public function test_login_throttle_separates_forwarded_clients_in_the_test_ingress(): void
    {
        $credentials = ['email' => 'throttle@example.com', 'password' => 'invalid-test-password'];
        $first = ['X-Forwarded-For' => '192.0.2.10', 'X-Forwarded-Proto' => 'https'];
        $second = ['X-Forwarded-For' => '192.0.2.11', 'X-Forwarded-Proto' => 'https'];

        for ($count = 0; $count < 5; $count++) {
            $this->postJson('/api/login', $credentials, $first)->assertUnprocessable();
        }
        $this->postJson('/api/login', $credentials, $first)->assertTooManyRequests()->assertHeader('Retry-After');
        $this->postJson('/api/login', $credentials, $second)->assertUnprocessable();
    }

    public function test_named_restock_replays_without_changing_a_sold_key_and_owned_receipt(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        $buyer = $this->buyer('restock');
        $this->actingAs($buyer);
        $offer = $this->offer('orbit-wreckers', 2599);
        $eligible = DemoStock::initializedOffers();
        $this->assertCount(46, $eligible);
        $this->assertDatabaseCount('digital_keys', 492);
        $this->assertDatabaseHas('digital_keys', ['seed_ref' => 'neon-divide:afterglow:1']);
        $this->assertArrayNotHasKey('ember-archive:moonbase', $eligible);
        $this->assertArrayNotHasKey('neon-divide:pixel-harbor', $eligible);
        $this->assertSame(10, DB::table('digital_keys')->where('offer_id', $offer['offer_id'])->count());

        $this->artisan('demo:restock', ['batch' => 'invalid_batch'])->assertExitCode(2);
        $this->artisan('demo:restock', ['batch' => 'review-stock'])->expectsOutput('Demo stock batch review-stock added 460 keys.')
            ->assertSuccessful();
        $this->assertDatabaseCount('digital_keys', 952);
        DB::table('digital_keys')->where('offer_id', $offer['offer_id'])
            ->where('seed_ref', 'like', 'restock:catalog-polish-v1:%')->update(['revoked_at' => now()]);

        $receipt = $this->postJson('/api/checkout', [
            'request_id' => (string) Str::uuid(), 'simulation' => 'approve', 'items' => [$offer],
        ], ['X-Buyer-ID' => (string) $buyer->id])->assertCreated()->json('order');
        $key = DB::table('order_items')->where('order_id', $receipt['id'])->value('digital_key_id');
        $this->assertStringStartsWith('restock:review-stock:', DB::table('digital_keys')->where('id', $key)->value('seed_ref'));

        $this->artisan('demo:restock', ['batch' => 'review-stock'])->expectsOutput('Demo stock batch review-stock added 0 keys.')
            ->assertSuccessful();
        $this->seed(DemoCatalogSeeder::class);
        $this->assertDatabaseCount('digital_keys', 952);
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('order_items', 1);
        $this->assertDatabaseHas('order_items', ['order_id' => $receipt['id'], 'digital_key_id' => $key]);
        $this->getJson('/api/orders/'.$receipt['id'])->assertOk()->assertJsonPath('order', $receipt)
            ->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_buyer_registration_login_logout_and_protected_access(): void
    {
        $this->get('/api/orders', ['Accept' => 'text/html'])->assertUnauthorized()->assertJsonStructure(['message']);
        $this->getJson('/api/session')->assertOk()->assertJsonPath('user', null);
        $registration = [
            'name' => 'Buyer', 'email' => 'BUYER@example.com', 'password' => 'demo-password',
            'password_confirmation' => 'demo-password',
        ];
        $this->postJson('/api/register', $registration)->assertCreated()->assertJsonPath('user.email', 'buyer@example.com')
            ->assertJsonMissingPath('user.password')->assertJsonStructure(['csrf_token']);
        $user = User::firstOrFail();
        $this->assertTrue(Hash::check('demo-password', $user->password));
        $this->assertAuthenticatedAs($user);

        $this->postJson('/api/logout')->assertOk()->assertJsonPath('user', null);
        $this->assertGuest();
        $this->postJson('/api/register', $registration)->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/login', ['email' => $registration['email'], 'password' => 'bad-password'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/login', ['email' => $registration['email'], 'password' => $registration['password']])
            ->assertOk()->assertJsonPath('user.id', $user->id);
        $this->assertAuthenticatedAs($user);
    }

    public function test_purchase_is_atomic_and_replays_owned_receipt_using_the_canonical_payload(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        $buyer = $this->buyer('first');
        $headers = ['X-Buyer-ID' => (string) $buyer->id];
        $this->actingAs($buyer);
        $item = $this->offer('neon-divide', 1299);
        $second = $this->offer('dusk-harbor', 1099);
        DB::table('digital_keys')->where('offer_id', $item['offer_id'])->where('id', '!=',
            DB::table('digital_keys')->where('offer_id', $item['offer_id'])->min('id'))->update(['revoked_at' => now()]);

        $attempt = ['request_id' => (string) Str::uuid(), 'simulation' => 'decline', 'items' => [$item, $second]];
        $this->postJson('/api/checkout', $attempt, $headers)->assertStatus(402)->assertJsonPath('reason', 'payment_declined');
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('order_items', 0);

        $attempt['simulation'] = 'approve';
        $attempt['request_id'] = (string) Str::uuid();
        $this->postJson('/api/checkout', $attempt, ['X-Buyer-ID' => (string) ($buyer->id + 1)])
            ->assertConflict()->assertJsonPath('reason', 'buyer_changed');
        $this->assertDatabaseCount('orders', 0);
        $approved = $this->postJson('/api/checkout', $attempt, $headers)->assertCreated()
            ->assertJsonPath('replayed', false)->assertJsonPath('order.total_cents', 2398)->assertJsonCount(2, 'order.items');
        $receipt = $approved->json('order');
        $id = $receipt['id'];
        $key = $receipt['items'][0]['key'];
        $this->assertStringStartsWith('DEMO-', $key);
        $attempt['items'] = array_reverse($attempt['items']);
        $this->postJson('/api/checkout', $attempt, $headers)->assertOk()->assertJsonPath('replayed', true)
            ->assertJsonPath('order', $receipt);
        $attempt['items'][0]['price_cents']++;
        $this->postJson('/api/checkout', $attempt, $headers)->assertConflict()->assertJsonPath('reason', 'request_conflict');
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('order_items', 2);

        $this->getJson('/api/orders')->assertOk()->assertJsonPath('orders.0.id', $id)->assertDontSee($key);
        $this->getJson("/api/orders/$id")->assertOk()->assertJsonPath('order', $receipt)
            ->assertHeader('Cache-Control', 'no-store, private');
        $this->getJson('/api/cart?offers[]='.$item['offer_id'])->assertOk()->assertJsonPath('items.0.in_stock', false)
            ->assertDontSee($key)->assertHeaderMissing('Set-Cookie');
        $this->getJson('/api/products/neon-divide')->assertOk()->assertDontSee($key)->assertJsonPath('offers.1.in_stock', false);

        $this->actingAs($this->buyer('other'))->getJson("/api/orders/$id")->assertNotFound()->assertDontSee($key);
        $this->getJson('/api/orders')->assertOk()->assertJsonCount(0, 'orders');
    }

    public function test_price_and_stock_conflicts_leave_the_full_cart_unallocated(): void
    {
        $this->seed(DemoCatalogSeeder::class);
        $buyer = $this->buyer('conflict');
        $this->actingAs($buyer);
        $headers = ['X-Buyer-ID' => (string) $buyer->id];
        $first = $this->offer('neon-divide', 1299);
        $last = $this->offer('hollow-atlas', 1799);
        $attempt = ['request_id' => (string) Str::uuid(), 'simulation' => 'approve', 'items' => [$first, $last]];

        DB::table('offers')->where('id', $last['offer_id'])->update(['price_cents' => 1899]);
        $this->postJson('/api/checkout', $attempt, $headers)->assertConflict()->assertJsonPath('reason', 'price_changed')
            ->assertJsonPath('offer_id', $last['offer_id'])->assertJsonPath('price_cents', 1899);
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('order_items', 0);

        DB::table('digital_keys')->where('offer_id', $last['offer_id'])->update(['revoked_at' => now()]);
        $attempt['items'][1]['price_cents'] = 1899;
        $attempt['request_id'] = (string) Str::uuid();
        $this->postJson('/api/checkout', $attempt, $headers)->assertConflict()->assertJsonPath('reason', 'out_of_stock')
            ->assertJsonPath('offer_id', $last['offer_id']);
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('order_items', 0);

        $attempt['items'] = [$first, $first];
        $this->postJson('/api/checkout', $attempt, $headers)->assertUnprocessable()->assertJsonValidationErrors('items.1.offer_id');
    }

    private function buyer(string $name): User
    {
        return User::create(['name' => $name, 'email' => $name.'@example.com', 'password' => Hash::make('demo-password')]);
    }

    private function offer(string $slug, int $cents): array
    {
        return ['offer_id' => DB::table('offers')->where('product_id', DB::table('products')->where('slug', $slug)->value('id'))
            ->where('price_cents', $cents)->value('id'), 'price_cents' => $cents];
    }
}
