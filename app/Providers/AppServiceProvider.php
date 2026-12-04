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

        RateLimiter::for('buyer-login', function (Request $request): array {
            $source = $request->ip();
            $identity = $this->buyerIdentity($request);
            $limits = [Limit::perMinute(20)->by('login-source:'.$source)];

            // A changing client address must not reset attempts for the same identity.
            if ($identity !== '') {
                $limits[] = Limit::perMinute(5)->by('login-identity:'.hash('sha256', $identity));
            }

            return array_map(static fn (Limit $limit): Limit => $limit->response(
                static fn (Request $request, array $headers) => response()->json([
                    'message' => 'Too many sign-in attempts. Wait a minute and try again.',
                ], 429, $headers + ['Cache-Control' => 'no-store'])
            ), $limits);
        });

        RateLimiter::for('buyer-registration', function (Request $request): array {
            $source = $request->ip();

            return [
                Limit::perMinute(20)->by('registration-source:'.$source),
                Limit::perMinute(5)->by('registration-identity:'.hash('sha256', $this->buyerIdentity($request).'|'.$source)),
            ];
        });
    }

    private function buyerIdentity(Request $request): string
    {
        $email = $request->input('email');

        return is_string($email) ? mb_strtolower(trim($email)) : '';
    }
}
