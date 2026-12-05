<?php

/*
 * Product details fixture, version 1.
 *
 * Fictional catalogue metadata for the 24 Night Arcade demo games, keyed by
 * their existing product slugs. Studios, dates and language lists are
 * invented for the demo and do not describe real companies or releases.
 *
 * Immutable once released: correct or extend data in a new versioned file
 * (product-details-v2.php) instead of editing this one, so that migrations
 * and fresh seeds that read v1 stay deterministic.
 *
 * genre:        one of action, adventure, simulation, strategy, platformer,
 *               puzzle, rpg, rhythm
 * developer:    fictional studio name
 * release_date: YYYY-MM-DD
 * languages:    BCP 47 tags, English first
 */

return [
    'neon-divide' => [
        'genre' => 'action',
        'developer' => 'Rooftop Relay Studio',
        'release_date' => '2024-03-14',
        'languages' => ['en', 'de', 'fr', 'es', 'pt-BR', 'ja'],
    ],
    'hollow-atlas' => [
        'genre' => 'rpg',
        'developer' => 'Cloudline Cartographers',
        'release_date' => '2023-10-05',
        'languages' => ['en', 'de', 'fr', 'it', 'pl'],
    ],
    'verdant-circuit' => [
        'genre' => 'simulation',
        'developer' => 'Small Moss Games',
        'release_date' => '2022-06-21',
        'languages' => ['en', 'fr', 'es', 'nl'],
    ],
    'frost-relay' => [
        'genre' => 'simulation',
        'developer' => 'Northlight Aviation Works',
        'release_date' => '2025-01-28',
        'languages' => ['en', 'de', 'fr', 'sv', 'nb', 'fi'],
    ],
    'dusk-harbor' => [
        'genre' => 'adventure',
        'developer' => 'Lamplit Pier Collective',
        'release_date' => '2024-09-19',
        'languages' => ['en', 'fr', 'es', 'pt-BR'],
    ],
    'ember-archive' => [
        'genre' => 'puzzle',
        'developer' => 'Cinderpage Interactive',
        'release_date' => '2023-02-09',
        'languages' => ['en', 'de', 'pl', 'cs'],
    ],
    'orbit-wreckers' => [
        'genre' => 'action',
        'developer' => 'Salvage Tug Games',
        'release_date' => '2025-05-07',
        'languages' => ['en', 'de', 'fr', 'es', 'it', 'ja', 'ko', 'zh-Hans'],
    ],
    'amber-express' => [
        'genre' => 'strategy',
        'developer' => 'Dune Gauge Software',
        'release_date' => '2024-11-12',
        'languages' => ['en', 'de', 'fr', 'es', 'it'],
    ],
    'cinder-bastion' => [
        'genre' => 'strategy',
        'developer' => 'Basalt Hall',
        'release_date' => '2025-08-26',
        'languages' => ['en', 'de', 'fr', 'es', 'pt-BR', 'ru'],
    ],
    'foxglove-trail' => [
        'genre' => 'adventure',
        'developer' => 'Shrine Lantern Studio',
        'release_date' => '2022-04-15',
        'languages' => ['en', 'fr', 'ja'],
    ],
    'after-rain' => [
        'genre' => 'platformer',
        'developer' => 'Gutter Spout Games',
        'release_date' => '2023-07-11',
        'languages' => ['en', 'es', 'pt-BR'],
    ],
    'blue-hour-sonata' => [
        'genre' => 'rhythm',
        'developer' => 'Rosin & Reed',
        'release_date' => '2024-02-22',
        'languages' => ['en', 'de', 'fr', 'it', 'ja'],
    ],
    'parallax-watch' => [
        'genre' => 'puzzle',
        'developer' => 'Night Shift Optics',
        'release_date' => '2023-12-01',
        'languages' => ['en', 'es'],
    ],
    'clockwork-apiary' => [
        'genre' => 'puzzle',
        'developer' => 'Hexgear Workshop',
        'release_date' => '2021-09-30',
        'languages' => ['en', 'de', 'fr', 'nl'],
    ],
    'pelagic-echo' => [
        'genre' => 'adventure',
        'developer' => 'Fathom Line Studio',
        'release_date' => '2025-03-18',
        'languages' => ['en', 'de', 'fr', 'es', 'ja', 'ko'],
    ],
    'redwake' => [
        'genre' => 'simulation',
        'developer' => 'Headland Sail Co.',
        'release_date' => '2024-06-04',
        'languages' => ['en', 'fr', 'es', 'pt-BR', 'it'],
    ],
    'winter-post' => [
        'genre' => 'simulation',
        'developer' => 'Snowline Parcel Games',
        'release_date' => '2022-12-08',
        'languages' => ['en', 'de', 'nb', 'sv'],
    ],
    'brasswood' => [
        'genre' => 'rpg',
        'developer' => 'Copper Thicket',
        'release_date' => '2025-10-02',
        'languages' => ['en', 'de', 'fr', 'pl'],
    ],
    'tidal-trade' => [
        'genre' => 'strategy',
        'developer' => 'Low Water Ledger',
        'release_date' => '2023-05-23',
        'languages' => ['en', 'es', 'fr'],
    ],
    'last-lantern-case' => [
        'genre' => 'adventure',
        'developer' => 'Pier Nine Mysteries',
        'release_date' => '2024-10-29',
        'languages' => ['en', 'de', 'fr', 'it', 'es'],
    ],
    'spore-skies' => [
        'genre' => 'platformer',
        'developer' => 'Mycelium Kite Games',
        'release_date' => '2023-03-30',
        'languages' => ['en', 'es', 'fr', 'ja'],
    ],
    'scrap-shift' => [
        'genre' => 'action',
        'developer' => 'Junkyard Bolt Studio',
        'release_date' => '2025-06-17',
        'languages' => ['en', 'de', 'fr', 'es', 'pt-BR', 'pl'],
    ],
    'paper-summit' => [
        'genre' => 'action',
        'developer' => 'Fold & Glide',
        'release_date' => '2022-08-16',
        'languages' => ['en', 'de', 'it'],
    ],
    'alien-bloom' => [
        'genre' => 'puzzle',
        'developer' => 'Glasshouse Seedworks',
        'release_date' => '2024-04-25',
        'languages' => ['en', 'fr', 'es', 'de'],
    ],
];
