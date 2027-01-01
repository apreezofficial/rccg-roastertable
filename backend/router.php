<?php
// Local server only: php -S 127.0.0.1:8080 -t out backend/router.php
if (preg_match('#\A/api(/|\z)#', (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH))) {
    require __DIR__ . '/public/index.php';
    return true;
}
return false;
