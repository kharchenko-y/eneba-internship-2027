<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS fuzzystrmatch');
    }

    public function down(): void
    {
        // The extension may also be used by other database consumers.
    }
};
