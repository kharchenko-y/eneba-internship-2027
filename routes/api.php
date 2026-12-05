<?php

use App\Http\Controllers\BuyerController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\HomepageController;
use App\Http\Controllers\StorefrontController;
use Illuminate\Support\Facades\Route;

Route::get('/catalog', CatalogController::class);
Route::get('/cart', [BuyerController::class, 'cart']);
Route::get('/version', [StorefrontController::class, 'version']);
Route::get('/products', [StorefrontController::class, 'search']);
Route::get('/products/{slug}', [StorefrontController::class, 'product']);
Route::get('/homepage', [HomepageController::class, 'layout']);
Route::get('/homepage/blocks/{block}/banner', [HomepageController::class, 'banner'])->name('homepage.banner');
Route::get('/homepage/blocks/{block}/featured', [HomepageController::class, 'featured'])->name('homepage.featured');
Route::get('/homepage/blocks/{block}/deals', [HomepageController::class, 'deals'])->name('homepage.deals');
Route::get('/homepage/blocks/{block}/platforms', [HomepageController::class, 'platforms'])->name('homepage.platforms');
Route::get('/homepage/blocks/{block}/under-10', [HomepageController::class, 'underTen'])->name('homepage.under-10');
Route::get('/homepage/blocks/{block}/best-sellers', [HomepageController::class, 'bestSellers'])->name('homepage.best-sellers');
