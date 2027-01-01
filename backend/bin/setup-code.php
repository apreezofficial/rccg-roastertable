<?php
// Shows the one-time code for creating the super admin.
if (PHP_SAPI !== 'cli') {
    exit;
}
require dirname(__DIR__) . '/src/core.php';
require dirname(__DIR__) . '/src/doc.php';
echo row("SELECT 1 FROM users WHERE role = 'super'")
    ? "The super admin already exists.\n"
    : 'Setup code: ' . setup_code() . "\n";
