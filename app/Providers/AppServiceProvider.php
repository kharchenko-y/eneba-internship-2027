<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Vite::useHotFile(storage_path('vite.hot'))
            ->createAssetPathsUsing(fn (string $path): string => '/'.ltrim($path, '/'));

        RateLimiter::for('buyer-access', function (Request $request): array {
            $email = $request->input('email');
            $identity = is_string($email) ? mb_strtolower(trim($email)) : '';
            $ip = $request->ip();

            return [
                Limit::perMinute(20)->by('buyer-ip:'.$ip),
                Limit::perMinute(5)->by('buyer-email:'.hash('sha256', $identity.'|'.$ip)),
            ];
        });
    }
}
