<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DemoProductSeeder extends Seeder
{
    public const SLUG = 'signal-drift';
    public const TITLE = 'Signal Drift';

    public function run(): void
    {
        DB::table('products')->insertOrIgnore([
            'slug' => self::SLUG,
            'title' => self::TITLE,
        ]);
    }
}
