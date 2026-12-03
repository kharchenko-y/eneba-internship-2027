<?php

namespace Tests\Feature;

use Database\Seeders\DemoProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class CatalogTest extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        if (! str_ends_with(DB::connection()->getDatabaseName(), '_test')) {
            throw new RuntimeException('Use a disposable PostgreSQL database ending in _test.');
        }
    }

    public function test_catalog_returns_the_postgresql_row(): void
    {
        $this->assertSame('pgsql', DB::connection()->getPdo()->getAttribute(\PDO::ATTR_DRIVER_NAME));

        $id = DB::table('products')->insertGetId([
            'slug' => 'feature-test-product',
            'title' => 'Inserted by the feature test',
        ]);

        $this->getJson('/api/catalog')
            ->assertOk()
            ->assertExactJson(['products' => [[
                'id' => $id,
                'slug' => 'feature-test-product',
                'title' => 'Inserted by the feature test',
            ]]]);
    }

    public function test_demo_seed_preserves_an_edited_row_when_repeated(): void
    {
        $this->seed(DemoProductSeeder::class);
        $product = DB::table('products')->where('slug', DemoProductSeeder::SLUG);
        $id = $product->value('id');
        $this->assertNotNull($id);
        $this->assertSame(1, $product->update(['title' => 'Edited in PostgreSQL']));

        $this->seed(DemoProductSeeder::class);
        $this->seed(DemoProductSeeder::class);

        $this->assertDatabaseCount('products', 1);
        $this->getJson('/api/catalog')
            ->assertOk()
            ->assertExactJson(['products' => [[
                'id' => $id,
                'slug' => DemoProductSeeder::SLUG,
                'title' => 'Edited in PostgreSQL',
            ]]]);
    }

    public function test_page_serves_the_react_mount_and_built_assets(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertSee('id="catalog-root"', false)
            ->assertSee('src="/build/assets/', false)
            ->assertSee('href="/build/assets/', false);
    }
}
