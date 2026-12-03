<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('homepage_blocks', function (Blueprint $table): void {
            $table->id();
            $table->string('slug')->unique();
            $table->string('type', 24);
            $table->string('title');
            $table->integer('position');
            $table->boolean('enabled')->default(true);
            $table->index(['enabled', 'position', 'id']);
        });

        Schema::create('homepage_banners', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('homepage_block_id')->unique()->constrained();
            $table->string('headline');
            $table->text('description');
            $table->string('image_path');
            $table->string('action_label');
            $table->string('action_path');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('homepage_banners');
        Schema::dropIfExists('homepage_blocks');
    }
};
