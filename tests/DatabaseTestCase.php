<?php

namespace Tests;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase;
use Illuminate\Support\Facades\DB;
use RuntimeException;

abstract class DatabaseTestCase extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        if (! str_ends_with(DB::connection()->getDatabaseName(), '_test')) {
            throw new RuntimeException('Use a disposable PostgreSQL database ending in _test.');
        }
    }
}
