<?php

declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if ($path === '/api/roster') {
    require __DIR__ . '/api/roster.php';
    return true;
}

return false;
