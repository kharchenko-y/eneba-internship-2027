<?php

use App\Http\Controllers\StorefrontController;
use Illuminate\Support\Facades\Route;

Route::view('/', 'catalog', ['pageTitle' => 'Indie game marketplace']);
Route::get('/search', static fn () => view('catalog', [
    'pageTitle' => request()->filled('q') ? 'Search results' : 'Game catalog',
]));
Route::view('/login', 'catalog', ['pageTitle' => 'Sign in'])->name('login');
Route::view('/register', 'catalog', ['pageTitle' => 'Create account']);
Route::view('/cart', 'catalog', ['pageTitle' => 'Your cart']);
Route::view('/checkout', 'catalog', ['pageTitle' => 'Checkout']);
Route::view('/orders', 'catalog', ['pageTitle' => 'Order history']);
Route::view('/orders/{order}', 'catalog', ['pageTitle' => 'Order details'])->where('order', '[1-9][0-9]{0,15}');
Route::get('/product/{slug}', [StorefrontController::class, 'productPage']);
