<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('products')->where([
            'id' => 1,
            'slug' => 'signal-drift',
            'title' => 'Signal Drift Persistence Check',
        ])->update(['title' => 'Signal Drift']);
    }

    public function down(): void
    {
        // Keep the corrected title and any later edits when rolling back code.
    }
};
