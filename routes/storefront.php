<?php

use App\Http\Controllers\StorefrontController;
use Illuminate\Support\Facades\Route;

Route::view('/', 'catalog');
Route::view('/search', 'catalog');
Route::get('/product/{slug}', [StorefrontController::class, 'productPage']);
