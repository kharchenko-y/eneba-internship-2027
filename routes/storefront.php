<?php

use App\Http\Controllers\StorefrontController;
use Illuminate\Support\Facades\Route;

Route::view('/', 'catalog');
Route::view('/search', 'catalog');
Route::view('/login', 'catalog')->name('login');
Route::view('/register', 'catalog');
Route::view('/cart', 'catalog');
Route::view('/checkout', 'catalog');
Route::view('/orders', 'catalog');
Route::view('/orders/{order}', 'catalog')->where('order', '[1-9][0-9]{0,15}');
Route::get('/product/{slug}', [StorefrontController::class, 'productPage']);
