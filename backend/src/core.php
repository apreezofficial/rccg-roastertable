<?php
declare(strict_types=1);

final class ApiError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function config(string $key): mixed
{
    static $config = null;
    if ($config === null) {
        $root = dirname(__DIR__);
        $file = "$root/config.php";
        $config = (is_file($file) ? (array) (require $file) : []) + (array) (require "$root/config.example.php") + [
            'groq_url' => 'https://api.groq.com/openai/v1/chat/completions',
            'data_dir' => "$root/data",
        ];
        // Environment values win, so tests never touch real data.
        foreach (['data_dir', 'groq_api_key', 'groq_url', 'ai_per_hour'] as $name) {
            $value = getenv('ROSTER_' . strtoupper($name));
            if ($value !== false) {
                $config[$name] = $value;
            }
        }
    }
    return $config[$key] ?? null;
}

function data_dir(): string
{
    $dir = (string) config('data_dir');
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('Cannot create the data folder');
    }
    return $dir;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }
    $pdo = new PDO('sqlite:' . data_dir() . '/roster.sqlite', options: [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA busy_timeout = 5000');
    $pdo->exec('PRAGMA foreign_keys = ON');
    if ((int) $pdo->query('PRAGMA user_version')->fetchColumn() < 3) {
        migrate($pdo);
    }
    return $pdo;
}

function migrate(PDO $pdo): void
{
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $version = (int) $pdo->query('PRAGMA user_version')->fetchColumn();
        $seeds = json_decode((string) file_get_contents(dirname(__DIR__) . '/seed/templates.json'), true, flags: JSON_THROW_ON_ERROR);
        $add = static fn (array $values) => $pdo->prepare('INSERT INTO templates (name, doc, is_default, updated_at) VALUES (?, ?, ?, ?)')->execute($values);
        if ($version === 0) {
            $pdo->exec(<<<'SQL'
                CREATE TABLE users (
                    id INTEGER PRIMARY KEY, name TEXT NOT NULL, login TEXT NOT NULL UNIQUE,
                    password TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('super','admin')),
                    session_version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL
                );
                CREATE TABLE services (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
                CREATE TABLE user_services (
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
                    PRIMARY KEY (user_id, service_id)
                );
                CREATE TABLE templates (
                    id INTEGER PRIMARY KEY, name TEXT NOT NULL, doc TEXT NOT NULL,
                    is_default INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1,
                    updated_at INTEGER NOT NULL
                );
                CREATE TABLE rosters (
                    id INTEGER PRIMARY KEY, service_id INTEGER NOT NULL REFERENCES services(id),
                    year INTEGER NOT NULL, month INTEGER NOT NULL, doc TEXT NOT NULL,
                    version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL
                );
                CREATE INDEX rosters_service ON rosters(service_id, year, month);
                CREATE TABLE hits (bucket TEXT NOT NULL, at INTEGER NOT NULL);
                CREATE INDEX hits_bucket ON hits(bucket, at);
                SQL);
            foreach ($seeds as $i => $seed) {
                $add([$seed['name'], encode_doc(clean_doc('template', $seed['doc'])), $i === 0 ? 1 : 0, time()]);
            }
            $pdo->exec("INSERT INTO services (name) VALUES ('Main Church')");
        } elseif ($version === 1) {
            // New Sundays and roles. Templates someone has edited (version above 1) are left alone.
            $pdo->prepare("UPDATE templates SET name = 'Wednesday Calendar' WHERE name = ? AND version = 1")->execute([$seeds[0]['name']]);
            $pdo->exec('UPDATE templates SET is_default = 0');
            $add([$seeds[0]['name'], encode_doc(clean_doc('template', $seeds[0]['doc'])), 1, time()]);
            $renew = $pdo->prepare('UPDATE templates SET doc = ?, version = 2, updated_at = ? WHERE name = ? AND version = 1');
            foreach (array_slice($seeds, 1, 3) as $seed) {
                $renew->execute([encode_doc(clean_doc('template', $seed['doc'])), time(), $seed['name']]);
            }
        }
        if ($version === 2) {
            // The redesigned default, unless someone has edited theirs.
            $pdo->prepare('UPDATE templates SET doc = ?, updated_at = ? WHERE name = ? AND version = 1')
                ->execute([encode_doc(clean_doc('template', $seeds[0]['doc'])), time(), $seeds[0]['name']]);
            // CHT was spelled out wrongly in the note that came with version 2.
            foreach (['templates', 'rosters'] as $table) {
                $pdo->exec("UPDATE $table SET doc = replace(doc, 'CONGREGATIONAL HYMN & TITHE', 'CONGREGATIONAL HYMN & TITLE')");
            }
        }
        $pdo->exec('PRAGMA user_version = 3');
        $pdo->exec('COMMIT');
    } catch (Throwable $e) {
        $pdo->exec('ROLLBACK');
        throw $e;
    }
}

function rows(string $sql, array $args = []): array
{
    $q = db()->prepare($sql);
    $q->execute($args);
    return $q->fetchAll();
}

function row(string $sql, array $args = []): ?array
{
    return rows($sql, $args)[0] ?? null;
}

/** Runs a write and returns how many rows changed. */
function run(string $sql, array $args = []): int
{
    $q = db()->prepare($sql);
    $q->execute($args);
    return $q->rowCount();
}

function transaction(callable $work): mixed
{
    db()->exec('BEGIN IMMEDIATE');
    try {
        $result = $work();
        db()->exec('COMMIT');
        return $result;
    } catch (Throwable $e) {
        db()->exec('ROLLBACK');
        throw $e;
    }
}

function hit_count(string $bucket, int $seconds): int
{
    return (int) row('SELECT COUNT(*) n FROM hits WHERE bucket = ? AND at > ?', [$bucket, time() - $seconds])['n'];
}

function add_hit(string $bucket): void
{
    run('DELETE FROM hits WHERE at < ?', [time() - 86400]);
    run('INSERT INTO hits (bucket, at) VALUES (?, ?)', [$bucket, time()]);
}

/** Counts a use, or refuses it when the limit is reached. Atomic, so parallel requests cannot slip past. */
function take_hit(string $bucket, int $limit, int $seconds, string $message): void
{
    transaction(function () use ($bucket, $limit, $seconds, $message) {
        if (hit_count($bucket, $seconds) >= $limit) {
            throw new ApiError(429, $message);
        }
        add_hit($bucket);
    });
}

/** One-time code that proves whoever opens the setup page can read the server's files. */
function setup_code(): string
{
    $file = data_dir() . '/setup-code.txt';
    if (!is_file($file)) {
        $handle = @fopen($file, 'x');
        if ($handle) {
            chmod($file, 0600);
            fwrite($handle, strtoupper(bin2hex(random_bytes(6))) . "\n");
            fclose($handle);
        }
    }
    $code = trim((string) file_get_contents($file));
    if ($code === '') {
        throw new RuntimeException('The setup code file is empty. Delete it and try again.');
    }
    return $code;
}
