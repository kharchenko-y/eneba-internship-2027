<?php

namespace Database\Seeders;

use App\Catalog\DemoStock;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DemoCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $added = DB::transaction(function (): int {
            $this->seedProducts();
            $eligible = $this->seedOffers();
            $this->seedHomepage();
            return DemoStock::add(DemoStock::INITIAL_BATCH, $eligible);
        });
        $this->command?->info(sprintf('Demo stock batch %s added %d keys.', DemoStock::INITIAL_BATCH, $added));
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
            ['orbit-wreckers', 'Orbit Wreckers', 'steam', 'global', 98, 'Pilot a salvage tug through a collapsed orbital shipyard. Cut wrecks apart before their next pass through the debris field.'],
            ['amber-express', 'Amber Express', 'playstation', 'europe', 91, 'Run a desert railway where track repairs, spare coal and passenger promises compete for your time.'],
            ['cinder-bastion', 'Cinder Bastion', 'xbox', 'global', 88, 'Hold a fortress above a volcano in a turn-based campaign shaped by shifting rivers of lava.'],
            ['foxglove-trail', 'Foxglove Trail', 'gog', 'global', 85, 'Follow a fox through a forest of abandoned shrines and solve puzzles by listening to the creatures that live there.'],
            ['after-rain', 'After Rain', 'playstation', 'north-america', 83, 'Carry letters across the rooftops of a city coming to life again after a week of thunderstorms.'],
            ['blue-hour-sonata', 'Blue Hour Sonata', 'steam', 'europe', 80, 'Play a violinist piecing together a missing composition in a rhythm adventure set over one long evening.'],
            ['parallax-watch', 'Parallax Watch', 'xbox', 'north-america', 78, 'Decode improbable star charts on the night shift at a remote observatory.'],
            ['clockwork-apiary', 'Clockwork Apiary', 'gog', 'global', 77, 'Build mechanical bees and guide them through a garden of small automation puzzles.'],
            ['pelagic-echo', 'Pelagic Echo', 'steam', 'global', 76, 'Survey a submerged research station with a limited air supply and a radio carrying echoes of the last expedition.'],
            ['redwake', 'Redwake', 'playstation', 'global', 75, 'Navigate a cliff-lined coast with a paper chart, a small sailboat and a weather forecast that rarely holds.'],
            ['winter-post', 'Winter Post', 'gog', 'europe', 73, 'Deliver packages between mountain cabins and keep your sled moving through the first serious snow of winter.'],
            ['brasswood', 'Brasswood', 'xbox', 'europe', 72, 'Hunt for the mechanical animals of a copper forest, with a choice between repairing them and trading their parts.'],
            ['tidal-trade', 'Tidal Trade', 'steam', 'north-america', 70, 'Build ferry routes, settle dock fees and run a trading company in a city whose districts disappear at high tide.'],
            ['last-lantern-case', 'The Last Lantern Case', 'playstation', 'europe', 68, 'Interview witnesses at a midnight pier and reconstruct a disappearance from clues that change with the tide.'],
            ['spore-skies', 'Spore Skies', 'gog', 'north-america', 67, 'Bounce between floating mushroom islands and teach your spore glider new ways to catch the wind.'],
            ['scrap-shift', 'Scrap Shift', 'xbox', 'global', 66, 'Keep a junkyard robot on shift by swapping its parts as you sort wrecks, fulfil orders and race the clock.'],
            ['paper-summit', 'Paper Summit', 'steam', 'europe', 64, 'Fold a glider and thread mountain passes in short challenges built around wind and elevation.'],
            ['alien-bloom', 'Alien Bloom', 'gog', 'global', 62, 'Tend an extraterrestrial garden and crossbreed plants to unlock the paths through its glasshouse.'],
        ];

        $details = require __DIR__.'/../data/product-details-v1.php';
        foreach ($products as [$slug, $title, $platform, $region, $popularity, $description]) {
            $metadata = $details[$slug];
            $metadata['languages'] = json_encode($metadata['languages'], JSON_THROW_ON_ERROR);
            DB::table('products')->insertOrIgnore([
                'slug' => $slug,
                'title' => $title,
                'game_name' => $title,
                'platform' => $platform,
                'region' => $region,
                'description' => $description,
                'cover_path' => "/art/$slug.webp",
                'popularity' => $popularity,
            ] + $metadata);
        }
    }

    private function seedOffers(): array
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
            ['verdant-circuit', 'pixel-harbor', 999, null],
            ['frost-relay', 'moonbase', 2399, null],
            ['dusk-harbor', 'afterglow', 1299, null],
            ['orbit-wreckers', 'afterglow', 2599, 3499], ['orbit-wreckers', 'pixel-harbor', 2799, null],
            ['amber-express', 'moonbase', 1599, 2299], ['amber-express', 'afterglow', 1899, null],
            ['cinder-bastion', 'pixel-harbor', 3299, null], ['cinder-bastion', 'afterglow', 3599, null],
            ['foxglove-trail', 'afterglow', 599, 1099], ['foxglove-trail', 'moonbase', 749, null],
            ['after-rain', 'moonbase', 1299, null], ['after-rain', 'pixel-harbor', 1499, null],
            ['blue-hour-sonata', 'pixel-harbor', 1999, 2499], ['blue-hour-sonata', 'afterglow', 2199, null],
            ['parallax-watch', 'afterglow', 939, null], ['parallax-watch', 'moonbase', 1099, null],
            ['clockwork-apiary', 'moonbase', 449, 899], ['clockwork-apiary', 'pixel-harbor', 549, null],
            ['pelagic-echo', 'pixel-harbor', 2199, 2999], ['pelagic-echo', 'afterglow', 2399, null],
            ['redwake', 'afterglow', 2799, null], ['redwake', 'moonbase', 3099, null],
            ['winter-post', 'moonbase', 399, 799], ['winter-post', 'pixel-harbor', 499, null],
            ['brasswood', 'pixel-harbor', 3199, null], ['brasswood', 'afterglow', 3499, null],
            ['tidal-trade', 'afterglow', 1599, null], ['tidal-trade', 'moonbase', 1899, null],
            ['last-lantern-case', 'moonbase', 1299, 1999], ['last-lantern-case', 'pixel-harbor', 1599, null],
            ['spore-skies', 'pixel-harbor', 699, null], ['spore-skies', 'afterglow', 849, null],
            ['scrap-shift', 'afterglow', 1099, 1599], ['scrap-shift', 'moonbase', 1199, null],
            ['paper-summit', 'moonbase', 349, null], ['paper-summit', 'pixel-harbor', 449, null],
            ['alien-bloom', 'pixel-harbor', 799, 1199], ['alien-bloom', 'afterglow', 999, null],
        ];

        $eligible = [];
        foreach ($offers as $offer) {
            [$game, $seller, $price, $original] = $offer;
            $match = ['product_id' => $products[$game], 'seller_id' => $sellers[$seller]];
            DB::table('offers')->insertOrIgnore($match + [
                'price_cents' => $price,
                'original_price_cents' => $original,
            ]);

            $offerId = DB::table('offers')->where($match)->value('id');
            $count = $offer[4] ?? 0;
            for ($slot = 1; $slot <= $count; $slot++) {
                $reference = "$game:$seller:$slot";
                DB::table('digital_keys')->insertOrIgnore([
                    'offer_id' => $offerId,
                    'seed_ref' => $reference,
                    'code' => 'DEMO-'.strtoupper(substr(hash('sha256', $reference), 0, 20)),
                ]);
            }
            if ($game !== 'ember-archive' && "$game:$seller" !== 'neon-divide:pixel-harbor') {
                $eligible["$game:$seller"] = (int) $offerId;
            }
        }

        return $eligible;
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
