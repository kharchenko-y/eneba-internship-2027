<?php

namespace App\Catalog;

use Illuminate\Database\Query\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class StorefrontCatalog
{
    public const PLATFORMS = ['steam', 'gog', 'xbox', 'playstation'];
    public const REGIONS = ['global', 'europe', 'north-america'];
    public const SORTS = ['relevance', 'featured', 'price-asc', 'price-desc', 'title'];

    public function search(array $filters): LengthAwarePaginator
    {
        $query = $this->listings()->whereNotNull('products.game_name');
        $sort = $filters['sort'] ?? 'relevance';
        $term = mb_strtolower(trim($filters['q'] ?? ''));

        if ($term !== '') {
            $this->applySearch($query, $term, $sort === 'relevance');
        }

        foreach (['platform', 'region'] as $field) {
            if (isset($filters[$field])) {
                $query->where("products.$field", $filters[$field]);
            }
        }

        if (isset($filters['min_price'])) {
            $query->where('best.price_cents', '>=', $filters['min_price']);
        }
        if (isset($filters['max_price'])) {
            $query->where('best.price_cents', '<=', $filters['max_price']);
        }

        match ($sort) {
            'price-asc' => $query->orderByRaw('best.price_cents ASC NULLS LAST'),
            'price-desc' => $query->orderByRaw('best.price_cents DESC NULLS LAST'),
            'title' => $query->orderByRaw('lower(products.title) ASC'),
            default => $query->orderByDesc('products.popularity'),
        };

        return $query->orderBy('products.id')
            ->paginate($filters['per_page'] ?? 12, page: $filters['page'] ?? 1);
    }

    public function featured(): Collection
    {
        return $this->listings()->whereNotNull('products.game_name')
            ->whereNotNull('best.price_cents')
            ->orderByDesc('products.popularity')->orderBy('products.id')->limit(4)->get();
    }

    public function deals(): Collection
    {
        return $this->listings()->whereNotNull('products.game_name')
            ->whereColumn('best.original_price_cents', '>', 'best.price_cents')
            ->orderByRaw('(best.original_price_cents - best.price_cents)::numeric / best.original_price_cents DESC')
            ->orderBy('products.id')->limit(4)->get();
    }

    public function product(string $slug): ?object
    {
        return $this->listings()->addSelect('products.description')->where('products.slug', $slug)->first();
    }

    public function offers(int $product): Collection
    {
        return DB::table('offers')
            ->join('sellers', 'sellers.id', '=', 'offers.seller_id')
            ->where('offers.product_id', $product)
            ->select([
                'offers.id', 'offers.price_cents', 'offers.original_price_cents',
                'sellers.name as seller', 'sellers.rating_basis_points',
            ])
            ->selectRaw('exists ('.Inventory::availableForOfferColumn()->toSql().') as in_stock')
            ->orderBy('offers.price_cents')->orderBy('offers.id')->get();
    }

    private function listings(): Builder
    {
        $best = DB::table('offers')
            ->select('offers.price_cents', 'offers.original_price_cents')
            ->whereColumn('offers.product_id', 'products.id')
            ->whereExists(Inventory::availableForOfferColumn())
            ->orderBy('offers.price_cents')->orderBy('offers.id')->limit(1);

        return DB::table('products')->leftJoinLateral($best, 'best')
            ->select([
                'products.id', 'products.slug', 'products.title', 'products.platform',
                'products.region', 'products.cover_path',
                'best.price_cents', 'best.original_price_cents',
            ])
            ->selectRaw('exists (select 1 from offers where offers.product_id = products.id) as has_offers');
    }

    private function applySearch(Builder $query, string $term, bool $rank): void
    {
        $literal = strtr($term, ['!' => '!!', '%' => '!%', '_' => '!_']);
        $prefix = $literal.'%';
        $substring = '%'.$literal.'%';
        $tokens = preg_split('/\s+/u', $term);
        $multiWord = count($tokens) > 1;
        $checkSimilarity = $multiWord && mb_strlen($term) >= 3
            && preg_match('/[\p{L}\p{N}]/u', $term) && ! strpbrk($term, '%_!');
        $checkSpelling = preg_match('/\A[\p{L}\p{N}]{4,32}\z/u', $term);
        $checkPhrase = $multiWord && count($tokens) <= 5 && count(array_unique($tokens)) === count($tokens)
            && preg_match('/\A[\p{L}\p{N}]{2,32}(?:\s+[\p{L}\p{N}]{2,32})+\z/u', $term);

        $query->where(function (Builder $matches) use ($substring, $term, $checkSimilarity, $checkSpelling, $checkPhrase, $tokens): void {
            $matches->whereRaw("products.search_name LIKE ? ESCAPE '!'", [$substring]);
            if ($checkSimilarity) {
                $matches->orWhereRaw('word_similarity(?, products.search_name) >= 0.53', [$term]);
            }
            if ($checkSpelling) {
                $this->matchWord($matches, $term, 'or', requirePrefix: true);
            }
            if ($checkPhrase) {
                $matches->orWhere(function (Builder $phrase) use ($tokens): void {
                    foreach ($tokens as $token) {
                        $this->matchWord($phrase, $token, 'and');
                    }
                });
            }
        });

        if ($rank) {
            $query->orderByRaw(
                "CASE WHEN products.search_name = ? THEN 0
                WHEN products.search_name LIKE ? ESCAPE '!' THEN 1
                WHEN products.search_name LIKE ? ESCAPE '!' THEN 2 ELSE 3 END",
                [$term, $prefix, $substring]
            );
            if ($checkSimilarity || $checkSpelling) {
                $query->orderByRaw('word_similarity(?, products.search_name) DESC', [$term]);
            }
        }
    }

    private function matchWord(Builder $query, string $token, string $boolean, bool $requirePrefix = false): void
    {
        $condition = 'word LIKE ?';
        $bindings = [$token.'%'];
        if (mb_strlen($token) >= 4) {
            $edit = 'levenshtein_less_equal(word, ?, 1) <= 1';
            if ($requirePrefix) {
                $edit = 'left(word, 2) = ? AND '.$edit;
                $bindings[] = mb_substr($token, 0, 2);
            }
            $condition .= " OR ($edit) OR word = ANY(string_to_array(?, '|'))";
            $bindings[] = $token;
            $bindings[] = $this->adjacentTranspositions($token);
        }

        $query->whereRaw(
            "EXISTS (SELECT 1 FROM regexp_split_to_table(products.search_name, '[^[:alnum:]]+') AS tokens(word) WHERE $condition)",
            $bindings,
            $boolean,
        );
    }

    private function adjacentTranspositions(string $term): string
    {
        $characters = mb_str_split($term);
        $variants = [];
        for ($index = 1; $index < count($characters); $index++) {
            $variant = $characters;
            [$variant[$index - 1], $variant[$index]] = [$characters[$index], $characters[$index - 1]];
            $variants[] = implode('', $variant);
        }

        return implode('|', $variants);
    }
}
