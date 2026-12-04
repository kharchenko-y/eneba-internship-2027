<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->string('genre', 32)->nullable();
            $table->text('developer')->nullable();
            $table->date('release_date')->nullable();
            $table->jsonb('languages')->nullable();
        });
        DB::statement("ALTER TABLE products ADD CONSTRAINT products_languages_array CHECK (jsonb_typeof(languages) = 'array')");

        DB::table('homepage_blocks')->insertOrIgnore([
            ['slug' => 'platforms', 'type' => 'platforms', 'title' => 'Shop by platform', 'position' => 15],
            ['slug' => 'under-10', 'type' => 'under-10', 'title' => 'Games under €10', 'position' => 35],
            ['slug' => 'best-sellers', 'type' => 'best-sellers', 'title' => 'Best sellers', 'position' => 40],
        ]);
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->dropColumn(['genre', 'developer', 'release_date', 'languages']);
        });
    }
};
