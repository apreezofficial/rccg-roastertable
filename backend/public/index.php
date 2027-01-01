<?php
declare(strict_types=1);

// On hosting the app files sit beside the web folder (roster-app); in the repo they are one level up.
$hosted = dirname(__DIR__, 2) . '/roster-app/src/app.php';
require is_file($hosted) ? $hosted : dirname(__DIR__) . '/src/app.php';
serve();
