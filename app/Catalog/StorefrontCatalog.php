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

    public const GENRES = ['action', 'adventure', 'simulation', 'strategy', 'platformer', 'puzzle', 'rpg', 'rhythm'];

    public const STOCK_FILTERS = ['in-stock', 'sold-out'];
    public const SORTS = ['relevance', 'featured', 'price-asc', 'price-desc', 'title'];

    public function search(array $filters): LengthAwarePaginator
    {
        $query = $this->listings()->whereNotNull('products.game_name');
        $sort = $filters['sort'] ?? 'relevance';
        $term = mb_strtolower(trim($filters['q'] ?? ''));

        if ($term !== '') {
            $this->applySearch($query, $term, $sort === 'relevance');
        }

        foreach (['platform', 'region', 'genre'] as $field) {
            if (isset($filters[$field])) {
                $query->where("products.$field", $filters[$field]);
            }
        }

        if (($filters['stock'] ?? null) === 'in-stock') {
            $query->whereNotNull('best.price_cents');
        } elseif (($filters['stock'] ?? null) === 'sold-out') {
            $query->whereNull('best.price_cents')->whereExists(
                DB::table('offers')->selectRaw('1')->whereColumn('offers.product_id', 'products.id')
            );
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

    public function platformCounts(): Collection
    {
        return $this->listings()->whereNotNull('products.game_name')
            ->whereIn('products.platform', self::PLATFORMS)->whereNotNull('best.price_cents')
            ->select('products.platform')->selectRaw('count(*)::integer as product_count')
            ->groupBy('products.platform')->orderBy('products.platform')->get();
    }

    public function underTen(): Collection
    {
        return $this->listings()->whereNotNull('products.game_name')->where('best.price_cents', '<', 1000)
            ->orderBy('best.price_cents')->orderByDesc('products.popularity')->orderBy('products.id')->limit(4)->get();
    }

    public function bestSellers(): Collection
    {
        $sales = DB::table('order_items')->join('offers', 'offers.id', '=', 'order_items.offer_id')
            ->select('offers.product_id')->selectRaw('count(*) as sold')->groupBy('offers.product_id');

        $products = $this->listings()->joinSub($sales, 'sales', 'sales.product_id', '=', 'products.id')
            ->whereNotNull('products.game_name')->whereNotNull('best.price_cents')
            ->orderByDesc('sales.sold')->orderByDesc('products.popularity')->orderBy('products.id')->limit(4)->get();

        return $products->count() < 2 ? collect() : $products;
    }

    public function product(string $slug): ?object
    {
        return $this->listings()->addSelect([
            'products.description', 'products.genre', 'products.developer', 'products.release_date', 'products.languages',
        ])->where('products.slug', $slug)->first();
    }

    public function related(object $product): Collection
    {
        return $this->listings()->whereNotNull('products.game_name')->where('products.id', '<>', $product->id)
            ->whereNotNull('best.price_cents')
            ->orderByRaw('(case when products.platform = ? then 1 else 0 end + case when products.genre = ? then 1 else 0 end) desc',
                [$product->platform, $product->genre])
            ->orderByDesc('products.popularity')->orderBy('products.id')->limit(4)->get();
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
            ->selectRaw('count(*) over () as offer_count')
            ->whereColumn('offers.product_id', 'products.id')
            ->whereExists(Inventory::availableForOfferColumn())
            ->orderBy('offers.price_cents')->orderBy('offers.id')->limit(1);

        return DB::table('products')->leftJoinLateral($best, 'best')
            ->select([
                'products.id', 'products.slug', 'products.title', 'products.platform',
                'products.region', 'products.cover_path',
                'best.price_cents', 'best.original_price_cents',
            ])
            ->selectRaw('exists (select 1 from offers where offers.product_id = products.id) as has_offers')
            ->selectRaw('coalesce(best.offer_count, 0)::integer as in_stock_offer_count');
    }

    private function applySearch(Builder $query, string $term, bool $rank): void
    {
        $literal = strtr($term, ['!' => '!!', '%' => '!%', '_' => '!_']);
        // Keep user-entered wildcard characters literal. Other punctuation acts as a word separator.
        $normalized = strpbrk($term, '%_') === false ? trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', $term)) : '';
        $platforms = implode('|', [...self::PLATFORMS, 'ps[45]', 'pc']);
        $withoutQualifiers = preg_replace('/\A(?:(?:'.$platforms.') )+|(?: (?:'.$platforms.'|key|edition|[0-9]+))+\z/u', '', $normalized);
        $tokens = array_values(array_filter(explode(' ', $withoutQualifiers),
            static fn (string $word): bool => $word !== '' && ! in_array($word, ['a', 'an', 'the', 'of', 's'], true)));
        $significant = implode(' ', $tokens);
        $checkSpelling = preg_match('/\A[\p{L}\p{N}]{4,32}\z/u', $significant);
        $checkPhrase = count($tokens) > 1 && count($tokens) <= 5 && count(array_unique($tokens)) === count($tokens)
            && preg_match('/\A[\p{L}\p{N}]{2,32}(?: [\p{L}\p{N}]{2,32})* [\p{L}\p{N}]{1,32}\z/u', $significant);

        $title = "btrim(regexp_replace(products.search_name, '[^[:alnum:]]+', ' ', 'g'))";
        $joinedTitle = "replace($title, ' ', '')";
        $joinedQuery = str_replace(' ', '', $normalized);
        $checkJoinedPartial = mb_strlen($joinedQuery) >= 6;
        $tiers = [['products.search_name = ?', [$term]]];
        if ($normalized !== '') {
            $tiers[] = ["$title = ? OR $joinedTitle = ?", [$normalized, $joinedQuery]];
        }
        $tiers[] = ["products.search_name LIKE ? ESCAPE '!'", [$literal.'%']];
        if ($normalized !== '') {
            $tiers[] = ["$title LIKE ?", [$normalized.'%']];
        }
        // Require a substantial fragment before matching across a removed word boundary.
        if ($checkJoinedPartial) {
            $tiers[] = ["$joinedTitle LIKE ?", [$joinedQuery.'%']];
        }
        $tiers[] = ["products.search_name LIKE ? ESCAPE '!'", ['%'.$literal.'%']];
        if ($normalized !== '') {
            $tiers[] = ["$title LIKE ?", ['%'.$normalized.'%']];
        }
        if ($checkJoinedPartial) {
            $tiers[] = ["$joinedTitle LIKE ?", ['%'.$joinedQuery.'%']];
        }
        if ($normalized !== '') {
            // Extra words are safe when the query still contains a complete title at word boundaries.
            $tiers[] = ["char_length($title) >= 4 AND strpos(?, ' ' || $title || ' ') > 0", [' '.$normalized.' ']];
        }
        if ($significant !== '' && $significant !== $normalized) {
            $tiers[] = ["$title LIKE ? OR $joinedTitle = ?", ['%'.$significant.'%', str_replace(' ', '', $significant)]];
        }

        $branches = [];
        $bindings = [];
        foreach ($tiers as $position => [$condition, $values]) {
            $branches[] = "WHEN $condition THEN $position";
            array_push($bindings, ...$values);
        }
        $matchRank = 'CASE '.implode(' ', $branches).' END';

        $query->where(function (Builder $matches) use ($matchRank, $bindings, $significant, $checkSpelling, $checkPhrase, $tokens): void {
            $matches->whereRaw("($matchRank) IS NOT NULL", $bindings);
            if ($checkSpelling) {
                $this->matchWord($matches, $significant, 'or');
            }
            if ($checkPhrase) {
                $matches->orWhere(function (Builder $phrase) use ($tokens): void {
                    foreach ($tokens as $token) {
                        $this->matchWord($phrase, $token, 'and', phrase: true);
                    }
                });
            }
        });

        if ($rank) {
            $query->orderByRaw("$matchRank NULLS LAST", $bindings);
            if ($checkSpelling || $checkPhrase) {
                $query->orderByRaw('word_similarity(?, products.search_name) DESC', [$significant]);
            }
        }
    }

    private function matchWord(Builder $query, string $token, string $boolean, bool $phrase = false): void
    {
        $condition = 'word LIKE ?';
        $bindings = [$token.'%'];
        $length = mb_strlen($token);
        if ($length >= 4) {
            $edit = 'levenshtein_less_equal(word, ?, 1) <= 1';
            if (! $phrase) {
                $edit = 'left(word, 2) = ? AND '.$edit;
                $bindings[] = mb_substr($token, 0, 2);
            }
            $condition .= " OR ($edit) OR word = ANY(string_to_array(?, '|'))";
            $bindings[] = $token;
            $bindings[] = $this->adjacentTranspositions($token);
        }
        if ($phrase && $length === 3) {
            // Short forms such as "sky" can match "skies" when the rest of the phrase also matches.
            $condition .= ' OR (left(word, 2) = ? AND word_similarity(?, word) >= 0.5)';
            $bindings[] = mb_substr($token, 0, 2);
            $bindings[] = $token;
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
