<?php

namespace App\Providers;

use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Vite::useHotFile(storage_path('vite.hot'))
            ->createAssetPathsUsing(fn (string $path): string => '/'.ltrim($path, '/'));
    }
}
