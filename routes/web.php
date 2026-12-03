<?php

use App\Http\Controllers\CatalogController;
use Illuminate\Support\Facades\Route;

Route::view('/', 'catalog');
Route::get('/api/catalog', CatalogController::class);
