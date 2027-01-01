<?php
// php backend/bin/install.php <web folder>
// Links a web folder to this copy of the app. The code, database and Groq key stay here, outside the web folder.
if (PHP_SAPI !== 'cli') {
    exit;
}
$stop = static function (string $why): never {
    fwrite(STDERR, "$why\n");
    exit(1);
};
if (PHP_VERSION_ID < 80200) {
    $stop('This needs PHP 8.2 or newer. You have ' . PHP_VERSION . '.');
}
foreach (['pdo_sqlite', 'curl', 'mbstring'] as $extension) {
    extension_loaded($extension) || $stop("Turn on the $extension PHP extension in cPanel, then run this again.");
}
$root = dirname(__DIR__);
$web = realpath($argv[1] ?? '');
if (!$web || !is_dir($web)) {
    $stop('Give the web folder, for example: php backend/bin/install.php ~/example.com/api/roster');
}
if (str_starts_with("$root/", "$web/")) {
    $stop('Keep this app outside the web folder.');
}
$mark = '// Church Roster loader';
if (is_file("$web/index.php") && !str_contains((string) file_get_contents("$web/index.php"), $mark)) {
    $stop("$web already has a different index.php, so nothing was changed.");
}
$loader = "<?php\n$mark. Made by install.php.\nrequire " . var_export("$root/src/app.php", true) . ";\nserve();\n";
$rules = "Options -Indexes\nDirectoryIndex index.php\nRewriteEngine On\nRewriteRule ^index\\.php$ - [L]\nRewriteRule ^ index.php [L]\n";
if (file_put_contents("$web/index.php", $loader) === false || file_put_contents("$web/.htaccess", $rules) === false) {
    $stop("Could not write to $web.");
}
if (!is_file("$root/config.php")) {
    copy("$root/config.example.php", "$root/config.php");
    chmod("$root/config.php", 0600);
}
echo "Installed in $web\nGroq key goes in $root/config.php\n";
require __DIR__ . '/setup-code.php';
