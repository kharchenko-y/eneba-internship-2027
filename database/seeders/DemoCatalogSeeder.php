<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DemoCatalogSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $this->seedProducts();
            $this->seedOffers();
            $this->seedHomepage();
        });
    }

    private function seedProducts(): void
    {
        $products = [
            ['neon-divide', 'Neon Divide', 'steam', 'global', 100, 'Race the storm across a vertical city where every rooftop offers another way down. A fast-paced action adventure about a courier with one last delivery.'],
            ['hollow-atlas', 'Hollow Atlas', 'steam', 'europe', 94, 'Chart drifting ruins above a sea of clouds. An atmospheric exploration RPG where each map you draw changes the routes you can take.'],
            ['verdant-circuit', 'Verdant Circuit', 'gog', 'global', 87, 'Restore a quiet orbital greenhouse with a little help from an abandoned robot. Grow strange plants and uncover the station’s story at your own pace.'],
            ['frost-relay', 'Frost Relay', 'xbox', 'global', 79, 'Fly supply and rescue missions over a continent of ice. Manage a failing radio, shifting weather and the narrow margins of each mission.'],
            ['dusk-harbor', 'Dusk Harbor', 'playstation', 'north-america', 74, 'Follow the lighthouse into a harbor that forgets its own history. Talk to locals, trace a vanished crew and choose which secrets to take back to shore.'],
            ['ember-archive', 'Ember Archive', 'steam', 'europe', 69, 'Explore a burning library where discarded memories take on lives of their own. A tactical puzzle adventure built around light, timing and trade-offs.'],
        ];

        foreach ($products as [$slug, $title, $platform, $region, $popularity, $description]) {
            DB::table('products')->insertOrIgnore([
                'slug' => $slug,
                'title' => $title,
                'game_name' => $title,
                'platform' => $platform,
                'region' => $region,
                'description' => $description,
                'cover_path' => "/art/$slug.webp",
                'popularity' => $popularity,
            ]);
        }
    }

    private function seedOffers(): void
    {
        DB::table('sellers')->insertOrIgnore([
            ['slug' => 'afterglow', 'name' => 'Afterglow Games', 'rating_basis_points' => 9940],
            ['slug' => 'moonbase', 'name' => 'Moonbase Keys', 'rating_basis_points' => 9810],
            ['slug' => 'pixel-harbor', 'name' => 'Pixel Harbor', 'rating_basis_points' => 9870],
        ]);

        $products = DB::table('products')->pluck('id', 'slug');
        $sellers = DB::table('sellers')->pluck('id', 'slug');
        $offers = [
            ['neon-divide', 'afterglow', 1299, 1999, 6],
            ['neon-divide', 'moonbase', 1499, null, 4],
            ['neon-divide', 'pixel-harbor', 999, null, 0],
            ['hollow-atlas', 'pixel-harbor', 1799, 2499, 5],
            ['hollow-atlas', 'afterglow', 1899, null, 3],
            ['verdant-circuit', 'moonbase', 849, 1299, 7],
            ['frost-relay', 'afterglow', 2199, null, 3],
            ['dusk-harbor', 'pixel-harbor', 1099, 1599, 4],
            ['ember-archive', 'moonbase', 679, null, 0],
        ];

        foreach ($offers as [$game, $seller, $price, $original, $count]) {
            $match = ['product_id' => $products[$game], 'seller_id' => $sellers[$seller]];
            DB::table('offers')->insertOrIgnore($match + [
                'price_cents' => $price,
                'original_price_cents' => $original,
            ]);

            $offerId = DB::table('offers')->where($match)->value('id');
            for ($slot = 1; $slot <= $count; $slot++) {
                $reference = "$game:$seller:$slot";
                DB::table('digital_keys')->insertOrIgnore([
                    'offer_id' => $offerId,
                    'seed_ref' => $reference,
                    'code' => 'DEMO-'.strtoupper(substr(hash('sha256', $reference), 0, 20)),
                ]);
            }
        }
    }

    private function seedHomepage(): void
    {
        DB::table('homepage_blocks')->insertOrIgnore([
            ['slug' => 'discover', 'type' => 'banner', 'title' => 'Discover', 'position' => 10],
            ['slug' => 'featured', 'type' => 'featured', 'title' => 'Featured games', 'position' => 20],
            ['slug' => 'deals', 'type' => 'deals', 'title' => 'Current deals', 'position' => 30],
        ]);

        DB::table('homepage_banners')->insertOrIgnore([
            'homepage_block_id' => DB::table('homepage_blocks')->where('slug', 'discover')->value('id'),
            'headline' => 'Find your next obsession.',
            'description' => 'Explore indie games, compare seller offers and find a key for your platform and region.',
            'image_path' => '/art/hero.webp',
            'action_label' => 'Explore the catalog',
            'action_path' => '/search',
        ]);
    }
}
