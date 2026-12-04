<?php

namespace App\Console\Commands;

use App\Catalog\DemoStock;
use Illuminate\Console\Command;

class RestockDemo extends Command
{
    protected $signature = 'demo:restock {batch : A unique batch name for this intentional stock addition}';

    protected $description = 'Add a named batch of demo keys without updating existing inventory';

    public function handle(): int
    {
        $batch = $this->argument('batch');
        if (! DemoStock::validBatch($batch)) {
            $this->error('Use 1 to 40 lowercase letters, digits or hyphens, starting with a letter or digit.');
            return self::INVALID;
        }

        $offers = DemoStock::initializedOffers();
        if ($offers === []) {
            $this->error('Run the intentional demo catalog seed before adding stock.');
            return self::FAILURE;
        }

        $added = DemoStock::add($batch, $offers);
        $this->info("Demo stock batch $batch added $added keys.");
        return self::SUCCESS;
    }
}
