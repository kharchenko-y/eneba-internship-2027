<?php

return [
    'driver' => env('SESSION_DRIVER', 'database'),
    'secure' => env('SESSION_SECURE_COOKIE', env('APP_ENV') === 'production'),
    'http_only' => true,
    'same_site' => 'lax',
];
