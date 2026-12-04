<?php

use App\Http\Controllers\BuyerController;
use App\Http\Controllers\SessionController;
use Illuminate\Support\Facades\Route;

Route::prefix('api')->group(function (): void {
    Route::get('/session', [SessionController::class, 'show']);
    Route::post('/register', [SessionController::class, 'register'])->middleware('throttle:buyer-registration');
    Route::post('/login', [SessionController::class, 'login'])->middleware('throttle:buyer-login');
    Route::middleware('auth:web')->group(function (): void {
        Route::post('/logout', [SessionController::class, 'logout']);
        Route::post('/checkout', [BuyerController::class, 'checkout']);
        Route::get('/orders', [BuyerController::class, 'orders']);
        Route::get('/orders/{order}', [BuyerController::class, 'order'])->where('order', '[1-9][0-9]{0,15}');
    });
});
