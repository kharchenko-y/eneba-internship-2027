<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');

        Schema::table('products', function (Blueprint $table): void {
            $table->string('game_name')->nullable();
            $table->string('platform', 32)->nullable();
            $table->string('region', 32)->nullable();
            $table->text('description')->nullable();
            $table->string('cover_path')->nullable();
            $table->integer('popularity')->default(0);
        });

        Schema::table('products', function (Blueprint $table): void {
            $table->text('search_name')->storedAs('lower(coalesce(game_name, title))');
        });

        DB::statement('CREATE INDEX products_search_name_trgm ON products USING gin (search_name gin_trgm_ops)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX products_search_name_trgm');
        Schema::table('products', function (Blueprint $table): void {
            $table->dropColumn(['search_name', 'game_name', 'platform', 'region', 'description', 'cover_path', 'popularity']);
        });
    }
};
