<?php

namespace Tests\Feature;

use Database\Seeders\DemoCatalogSeeder;
use Illuminate\Support\Facades\DB;
use Tests\DatabaseTestCase;

class StorefrontSearchTest extends DatabaseTestCase
{
    public function test_every_demo_game_is_reachable_by_title_partial_slug_and_typo(): void
    {
        $this->seed(DemoCatalogSeeder::class);

        $titles = [
            'neon-divide' => ['Neon Divide', 'neon div', 'neon divde'],
            'hollow-atlas' => ['Hollow Atlas', 'hollow atl', 'hollow atlass'],
            'verdant-circuit' => ['Verdant Circuit', 'verdant circ', 'verdent circuit'],
            'frost-relay' => ['Frost Relay', 'frost rel', 'frost reay'],
            'dusk-harbor' => ['Dusk Harbor', 'dusk har', 'dusk harbour'],
            'ember-archive' => ['Ember Archive', 'ember arch', 'ember archve'],
            'orbit-wreckers' => ['Orbit Wreckers', 'orbit wrec', 'orbit wrekers'],
            'amber-express' => ['Amber Express', 'amber exp', 'amber exprss'],
            'cinder-bastion' => ['Cinder Bastion', 'cinder bas', 'cinder baston'],
            'foxglove-trail' => ['Foxglove Trail', 'foxglove tra', 'foxgove trail'],
            'after-rain' => ['After Rain', 'after rai', 'aftr rain'],
            'blue-hour-sonata' => ['Blue Hour Sonata', 'hour son', 'blue hour sonaa'],
            'parallax-watch' => ['Parallax Watch', 'parallax wat', 'paralax watch'],
            'clockwork-apiary' => ['Clockwork Apiary', 'clockwork api', 'clockwork apairy'],
            'pelagic-echo' => ['Pelagic Echo', 'pelagic ec', 'pelagc echo'],
            'redwake' => ['Redwake', 'redwak', 'redwke'],
            'winter-post' => ['Winter Post', 'winter po', 'winter psot'],
            'brasswood' => ['Brasswood', 'brassw', 'brasswod'],
            'tidal-trade' => ['Tidal Trade', 'tidal tra', 'tidal trdae'],
            'last-lantern-case' => ['The Last Lantern Case', 'last lant', 'last lantrn case'],
            'spore-skies' => ['Spore Skies', 'spore ski', 'spore skise'],
            'scrap-shift' => ['Scrap Shift', 'scrap shi', 'scrpa shift'],
            'paper-summit' => ['Paper Summit', 'paper summ', 'paper sumit'],
            'alien-bloom' => ['Alien Bloom', 'alien blo', 'alien bolom'],
        ];
        $products = DB::table('products')->whereNotNull('game_name')->pluck('platform', 'slug')->all();
        $this->assertEqualsCanonicalizing(array_keys($products), array_keys($titles));

        $cases = [];
        foreach ($titles as $slug => [$title, $partial, $typo]) {
            foreach (array_unique([
                $title, $partial, $typo, $slug, str_replace(' ', '', $title),
                "  \t".str_replace(' ', " \t ", mb_strtoupper($title))." \n",
                $title.' 2', $title.' '.$products[$slug], 'Find '.$title.' online',
            ]) as $query) {
                $cases[$query] = [$slug];
            }
        }

        $this->assertSearchMatrix($cases);
    }

    public function test_search_preserves_previous_fixes_ranking_and_no_match_behavior(): void
    {
        $this->seed(DemoCatalogSeeder::class);

        $this->assertSearchMatrix([
            'nein divde' => ['neon-divide'], 'neon divid' => ['neon-divide'], 'nein d' => ['neon-divide'],
            'holow atals' => ['hollow-atlas'], 'verdent circiut' => ['verdant-circuit'],
            'frsot reay' => ['frost-relay'], 'blur huor sonata' => ['blue-hour-sonata'],
            'nein' => ['neon-divide'], 'neno' => ['neon-divide'], 'divde' => ['neon-divide'],
            'atlass' => ['hollow-atlas'], 'harbour' => ['dusk-harbor'], 'verdent' => ['verdant-circuit'],
            'neon divide 2' => ['neon-divide'], 'frost relay xbox' => ['frost-relay'],
            'the neon divide' => ['neon-divide'], 'dusk harbor ps5' => ['dusk-harbor'],
            'PS5 dusk-harbour' => ['dusk-harbor'], 'frost relay xbox 2' => ['frost-relay'],
            'after the rain' => ['after-rain'], 'spore sky' => ['spore-skies'],
            "dusk's" => ['dusk-harbor'], 'dusk’s' => ['dusk-harbor'],
            'Neon—Divide' => ['neon-divide'], 'dusk, harbor!' => ['dusk-harbor'], 'dusk, harbor.' => ['dusk-harbor'],
            'hoursonata' => ['blue-hour-sonata'], 'red wake' => ['redwake'], 'brass wood' => ['brasswood'],
            'amber' => ['amber-express'], 'ember' => ['ember-archive'], 'tra' => ['foxglove-trail', 'tidal-trade'],
            'past' => [], 'witch' => [], 'nein snowfall' => [], 'frost toothpaste' => [], 'amber car' => [],
            'neon refrigerator' => [], 'dusk sky' => [],
            'xyzzq toothpaste' => [], 'steam' => [], 'ps5' => [], '42' => [], '%_' => [],
        ]);

        $this->assertSearchMatrix(['tra' => ['tidal-trade', 'foxglove-trail']], ['sort' => 'price-desc']);
        $this->assertSearchMatrix(['tra' => ['tidal-trade']], ['platform' => 'steam']);
        $this->assertSearchMatrix(['frost relay xbox' => []], ['platform' => 'steam']);
        $this->assertSearchMatrix(['tra' => ['tidal-trade']], ['page' => 2, 'per_page' => 1]);
        $this->getJson('/api/products?'.http_build_query(['q' => " \t \n"]))->assertOk()->assertJsonPath('pagination.total', 24);
    }

    public function test_search_ranks_normalized_exact_titles_before_prefixes_and_substrings(): void
    {
        foreach ([
            ['exact', "Star-Forged: Pilot's Run", 0],
            ['prefix', 'Star Forged Pilot’s Run Two', 50],
            ['substring', 'The Star Forged Pilots Run', 90],
            ['signal-crossing', 'Signal Crossing', 90],
            ['signal-crossing-2', 'Signal Crossing 2', 0],
        ] as [$slug, $title, $popularity]) {
            DB::table('products')->insert(['slug' => $slug, 'title' => $title, 'game_name' => $title, 'popularity' => $popularity]);
        }

        $this->assertSearchMatrix([
            'STAR FORGED PILOTS RUN' => ['exact', 'prefix', 'substring'],
            'star-forged' => ['exact', 'prefix', 'substring'],
            'starforged' => ['prefix', 'exact', 'substring'],
            'signal crossing' => ['signal-crossing', 'signal-crossing-2'],
            'signal crossing 2' => ['signal-crossing-2', 'signal-crossing'],
        ]);
    }

    private function assertSearchMatrix(array $cases, array $filters = []): void
    {
        $failures = [];
        foreach ($cases as $query => $expected) {
            $response = $this->getJson('/api/products?'.http_build_query(['q' => $query] + $filters));
            $response->assertOk();
            $actual = array_column($response->json('products'), 'slug');
            if ($actual !== $expected) {
                $failures[] = json_encode(['q' => $query, 'expected' => $expected, 'actual' => $actual], JSON_UNESCAPED_UNICODE);
            }
        }
        $this->assertSame([], $failures, implode("\n", $failures));
    }
}
