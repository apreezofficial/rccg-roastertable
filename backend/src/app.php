<?php
declare(strict_types=1);

require __DIR__ . '/core.php';
require __DIR__ . '/doc.php';
require __DIR__ . '/ai.php';

function start_session(): void
{
    $dir = data_dir() . '/sessions';
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    $https = ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    session_save_path($dir);
    session_name($https ? '__Host-roster' : 'roster');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
    session_start(['use_strict_mode' => true, 'gc_maxlifetime' => 604800, 'gc_probability' => 1, 'gc_divisor' => 100]);
    $_SESSION['csrf'] ??= bin2hex(random_bytes(24));
}

function sign_in(array $user): void
{
    session_regenerate_id(true);
    $_SESSION = ['uid' => $user['id'], 'version' => $user['session_version'], 'csrf' => bin2hex(random_bytes(24))];
}

function current_user(): ?array
{
    $user = isset($_SESSION['uid']) ? row('SELECT * FROM users WHERE id = ?', [$_SESSION['uid']]) : null;
    return $user && $user['session_version'] === $_SESSION['version'] ? $user : null;
}

function need_user(): array
{
    return current_user() ?? throw new ApiError(401, 'Sign in to continue.');
}

function need_super(): array
{
    $user = need_user();
    return $user['role'] === 'super' ? $user : throw new ApiError(403, 'Only the super admin can do this.');
}

function need_service(array $user, mixed $serviceId): int
{
    $allowed = is_int($serviceId) && ($user['role'] === 'super'
        ? row('SELECT 1 FROM services WHERE id = ?', [$serviceId])
        : row('SELECT 1 FROM user_services WHERE user_id = ? AND service_id = ?', [$user['id'], $serviceId]));
    return $allowed ? $serviceId : throw new ApiError(403, 'You do not look after that service.');
}

function need_roster(array $user, int $id): array
{
    $roster = row('SELECT * FROM rosters WHERE id = ?', [$id]) ?? throw new ApiError(404, 'That roster is gone.');
    need_service($user, $roster['service_id']);
    return $roster;
}

function need_template(int $id): array
{
    return row('SELECT * FROM templates WHERE id = ?', [$id]) ?? throw new ApiError(404, 'That template is gone.');
}

function need_password(mixed $password): string
{
    // bcrypt ignores everything after 72 bytes.
    if (!is_string($password) || mb_strlen($password) < 10 || strlen($password) > 72) {
        throw new ApiError(422, 'Use a password of 10 to 72 characters.');
    }
    return password_hash($password, PASSWORD_BCRYPT);
}

function need_name(mixed $value, string $what = 'Name'): string
{
    $name = clean_text($value, 80, $what);
    return $name !== '' ? $name : throw new ApiError(422, "$what is needed.");
}

function need_login(mixed $value): string
{
    $login = mb_strtolower(clean_text($value, 120, 'Username'));
    return preg_match('/\A[a-z0-9._@+-]{3,}\z/', $login) ? $login : throw new ApiError(422, 'Use at least 3 letters or numbers for the username, with no spaces.');
}

function services_for(array $user): array
{
    return $user['role'] === 'super'
        ? rows('SELECT id, name FROM services ORDER BY id')
        : rows('SELECT s.id, s.name FROM services s JOIN user_services u ON u.service_id = s.id WHERE u.user_id = ? ORDER BY s.id', [$user['id']]);
}

function me(): array
{
    $user = current_user();
    return [
        'csrf' => $_SESSION['csrf'],
        'needsSetup' => !$user && !row("SELECT 1 FROM users WHERE role = 'super'"),
        'ai' => $user && config('groq_api_key') !== '',
        'user' => $user ? ['id' => $user['id'], 'name' => $user['name'], 'login' => $user['login'], 'role' => $user['role']] : null,
        'services' => $user ? services_for($user) : [],
    ];
}

function template_out(array $t): array
{
    return ['id' => $t['id'], 'name' => $t['name'], 'isDefault' => (bool) $t['is_default'], 'version' => $t['version'], 'doc' => doc_out(decode_doc($t['doc']))];
}

function roster_out(array $r): array
{
    return ['id' => $r['id'], 'serviceId' => $r['service_id'], 'version' => $r['version'], 'updatedBy' => $r['updated_by'], 'updatedAt' => $r['updated_at'], 'doc' => doc_out(decode_doc($r['doc']))];
}

function team_out(): array
{
    $links = rows('SELECT * FROM user_services');
    return [
        'services' => rows('SELECT s.id, s.name, (SELECT COUNT(*) FROM rosters r WHERE r.service_id = s.id) rosters FROM services s ORDER BY s.id'),
        'users' => array_map(static fn ($u) => $u + [
            'services' => array_column(array_filter($links, static fn ($l) => $l['user_id'] === $u['id']), 'service_id'),
        ], rows('SELECT id, name, login, role FROM users ORDER BY role DESC, name')),
    ];
}

function set_user_services(int $userId, mixed $ids): void
{
    run('DELETE FROM user_services WHERE user_id = ?', [$userId]);
    foreach (array_unique(clean_list($ids, 200, 'Services'), SORT_REGULAR) as $id) {
        if (!is_int($id) || !row('SELECT 1 FROM services WHERE id = ?', [$id])) {
            throw new ApiError(422, 'That service does not exist.');
        }
        run('INSERT INTO user_services VALUES (?, ?)', [$userId, $id]);
    }
}

function unique_or(string $message, callable $work): mixed
{
    try {
        return $work();
    } catch (PDOException $e) {
        throw str_contains($e->getMessage(), 'UNIQUE') ? new ApiError(409, $message) : $e;
    }
}

const STALE = 'Someone else saved this while you were editing. Open it again to see their version.';

function handle(string $method, string $path, array $in): array
{
    [$name, $id, $action] = array_pad(explode('/', $path, 3), 3, '');
    $id = ctype_digit($id) && strlen($id) < 10 ? (int) $id : $id;
    $route = $method . ' ' . $name . (is_int($id) ? '/#' : ($id !== '' ? "/$id" : '')) . ($action !== '' ? "/$action" : '');

    switch ($route) {
        case 'GET me':
            return me();

        case 'POST setup':
            take_hit('setup:' . $_SERVER['REMOTE_ADDR'], 10, 900, 'Too many tries. Wait 15 minutes.');
            if (!hash_equals(setup_code(), strtoupper(trim((string) (is_string($in['code'] ?? null) ? $in['code'] : ''))))) {
                throw new ApiError(403, 'That setup code is not right.');
            }
            $values = [need_name($in['name'] ?? null), need_login($in['login'] ?? null), need_password($in['password'] ?? null), time()];
            transaction(function () use ($values) {
                if (row("SELECT 1 FROM users WHERE role = 'super'")) {
                    throw new ApiError(409, 'Setup is already done. Sign in instead.');
                }
                run("INSERT INTO users (name, login, password, role, created_at) VALUES (?, ?, ?, 'super', ?)", $values);
            });
            @unlink(data_dir() . '/setup-code.txt');
            sign_in(row("SELECT * FROM users WHERE role = 'super'"));
            return me();

        case 'POST login':
            $login = mb_strtolower(is_string($in['login'] ?? null) ? trim($in['login']) : '');
            $ip = (string) $_SERVER['REMOTE_ADDR'];
            $mine = 'login:' . hash('sha256', "$ip|$login");
            // Counted before the password is checked, so parallel guesses are counted too.
            take_hit("login:$ip", 40, 900, 'Too many tries. Wait 15 minutes.');
            take_hit($mine, 6, 900, 'Too many tries. Wait 15 minutes.');
            $user = row('SELECT * FROM users WHERE login = ?', [$login]);
            // Always check a hash so timing does not show which usernames exist.
            $hash = $user['password'] ?? '$2y$12$RlzHC8Uj3C0cwYh9owXiuuKZh0XWrSLJBDFOkm0StIiqobjtO21i2';
            if (!password_verify(is_string($in['password'] ?? null) ? $in['password'] : '', $hash) || !$user) {
                throw new ApiError(401, 'Wrong username or password.');
            }
            run('DELETE FROM hits WHERE bucket = ?', [$mine]);
            sign_in($user);
            return me();

        case 'POST logout':
            $_SESSION = [];
            session_regenerate_id(true);
            $_SESSION['csrf'] = bin2hex(random_bytes(24));
            return me();

        case 'POST password':
            $user = need_user();
            take_hit('password:' . $user['id'], 6, 900, 'Too many tries. Wait 15 minutes.');
            if (!password_verify(is_string($in['current'] ?? null) ? $in['current'] : '', $user['password'])) {
                throw new ApiError(403, 'Your current password is not right.');
            }
            run('UPDATE users SET password = ?, session_version = session_version + 1 WHERE id = ?', [need_password($in['password'] ?? null), $user['id']]);
            sign_in(row('SELECT * FROM users WHERE id = ?', [$user['id']]));
            return me();

        case 'GET rosters':
            $ids = array_column(services_for(need_user()), 'id');
            $marks = implode(',', array_fill(0, count($ids), '?'));
            return ['rosters' => array_map(roster_out(...), $ids ? rows("SELECT * FROM rosters WHERE service_id IN ($marks) ORDER BY year DESC, month DESC, id DESC", $ids) : [])];

        case 'POST rosters':
            $user = need_user();
            $service = need_service($user, $in['serviceId'] ?? null);
            $doc = clean_doc('roster', $in['doc'] ?? null);
            run('INSERT INTO rosters (service_id, year, month, doc, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)', [$service, $doc['year'], $doc['month'], encode_doc($doc), $user['name'], time()]);
            return roster_out(need_roster($user, (int) db()->lastInsertId()));

        case 'GET rosters/#':
            $user = need_user();
            $roster = need_roster($user, $id);
            $people = [];
            foreach (rows('SELECT doc FROM rosters WHERE service_id = ? ORDER BY id DESC LIMIT 24', [$roster['service_id']]) as $other) {
                foreach (decode_doc($other['doc'])['cells'] as $cell) {
                    foreach ($cell['lines'] as $line) {
                        $people[$line['name']] = true;
                    }
                }
            }
            unset($people['']);
            $people = array_map(strval(...), array_keys($people));
            sort($people, SORT_NATURAL | SORT_FLAG_CASE);
            return roster_out($roster) + ['people' => $people];

        case 'PUT rosters/#':
            $user = need_user();
            need_roster($user, $id);
            $doc = clean_doc('roster', $in['doc'] ?? null);
            if (!run('UPDATE rosters SET year = ?, month = ?, doc = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?', [$doc['year'], $doc['month'], encode_doc($doc), $user['name'], time(), $id, $in['version'] ?? 0])) {
                throw new ApiError(409, STALE);
            }
            return roster_out(need_roster($user, $id));

        case 'DELETE rosters/#':
            need_roster(need_user(), $id);
            run('DELETE FROM rosters WHERE id = ?', [$id]);
            return [];

        case 'GET templates':
            need_user();
            return ['templates' => array_map(template_out(...), rows('SELECT * FROM templates ORDER BY is_default DESC, id'))];

        case 'POST templates':
            need_super();
            run('INSERT INTO templates (name, doc, updated_at) VALUES (?, ?, ?)', [need_name($in['name'] ?? null), encode_doc(clean_doc('template', $in['doc'] ?? null)), time()]);
            return template_out(need_template((int) db()->lastInsertId()));

        case 'GET templates/#':
            need_super();
            return template_out(need_template($id));

        case 'PUT templates/#':
            need_super();
            need_template($id);
            if (!run('UPDATE templates SET name = ?, doc = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', [need_name($in['name'] ?? null), encode_doc(clean_doc('template', $in['doc'] ?? null)), time(), $id, $in['version'] ?? 0])) {
                throw new ApiError(409, STALE);
            }
            return template_out(need_template($id));

        case 'POST templates/#/default':
            need_super();
            need_template($id);
            run('UPDATE templates SET is_default = (id = ?)', [$id]);
            return [];

        case 'DELETE templates/#':
            need_super();
            if (need_template($id)['is_default']) {
                throw new ApiError(409, 'Make another template the default first.');
            }
            run('DELETE FROM templates WHERE id = ?', [$id]);
            return [];

        case 'GET team':
            need_super();
            return team_out();

        case 'POST services':
            need_super();
            unique_or('There is already a service with that name.', fn () => run('INSERT INTO services (name) VALUES (?)', [need_name($in['name'] ?? null)]));
            return team_out();

        case 'PUT services/#':
            need_super();
            unique_or('There is already a service with that name.', fn () => run('UPDATE services SET name = ? WHERE id = ?', [need_name($in['name'] ?? null), $id]));
            return team_out();

        case 'DELETE services/#':
            need_super();
            transaction(function () use ($id) {
                if (row('SELECT 1 FROM rosters WHERE service_id = ?', [$id])) {
                    throw new ApiError(409, 'Delete this service\'s rosters first.');
                }
                run('DELETE FROM services WHERE id = ?', [$id]);
            });
            return team_out();

        case 'POST users':
            need_super();
            $values = [need_name($in['name'] ?? null), need_login($in['login'] ?? null), need_password($in['password'] ?? null), time()];
            unique_or('That username is taken.', fn () => transaction(function () use ($values, $in) {
                run("INSERT INTO users (name, login, password, role, created_at) VALUES (?, ?, ?, 'admin', ?)", $values);
                set_user_services((int) db()->lastInsertId(), $in['services'] ?? null);
            }));
            return team_out();

        case 'PUT users/#':
        case 'DELETE users/#':
            need_super();
            $target = row('SELECT * FROM users WHERE id = ?', [$id]) ?? throw new ApiError(404, 'That person is gone.');
            if ($target['role'] === 'super') {
                throw new ApiError(403, 'The super admin cannot be changed here.');
            }
            if ($method === 'DELETE') {
                run('DELETE FROM users WHERE id = ?', [$id]);
                return team_out();
            }
            $name = need_name($in['name'] ?? null);
            $hash = ($in['password'] ?? '') !== '' ? need_password($in['password']) : null;
            transaction(function () use ($id, $name, $hash, $in) {
                run('UPDATE users SET name = ? WHERE id = ?', [$name, $id]);
                if ($hash) {
                    run('UPDATE users SET password = ?, session_version = session_version + 1 WHERE id = ?', [$hash, $id]);
                }
                set_user_services($id, $in['services'] ?? null);
            });
            return team_out();

        case 'POST ai':
            $user = need_user();
            $kind = $in['kind'] ?? null;
            $target = is_int($in['id'] ?? null) ? $in['id'] : 0;
            if ($kind === 'template') {
                need_super();
                need_template($target);
            } elseif ($kind === 'roster') {
                need_roster($user, $target);
            } else {
                throw new ApiError(422, 'Choose a roster or template.');
            }
            if (config('groq_api_key') === '') {
                throw new ApiError(503, 'AI editing is off. Add a Groq key in config.php to turn it on.');
            }
            $doc = clean_doc($kind, $in['doc'] ?? null);
            $instruction = clean_text($in['instruction'] ?? '', 2000, 'Instruction');
            $image = isset($in['image']) ? checked_image($in['image']) : null;
            if ($instruction === '' && !$image) {
                throw new ApiError(422, 'Type what to change or add a picture.');
            }
            take_hit('ai:' . $user['id'], (int) config('ai_per_hour'), 3600, 'You have used all your AI edits for this hour.');
            session_write_close();
            $result = ask_groq($kind, $doc, $instruction, $image);
            return ['summary' => $result['summary'], 'changed' => $result['doc'] != $doc, 'doc' => doc_out($result['doc'])];
    }
    throw new ApiError(404, 'Not found.');
}

/** The part of the address after the folder this API lives in, such as /api or /api/roster. */
function api_path(): string
{
    $path = (string) parse_url((string) $_SERVER['REQUEST_URI'], PHP_URL_PATH);
    $script = (string) $_SERVER['SCRIPT_NAME'];
    $folder = PHP_SAPI !== 'cli-server' && str_ends_with($script, '/index.php') ? dirname($script) : '/api';
    return str_starts_with("$path/", "$folder/") ? substr($path, strlen($folder)) : $path;
}

function serve(): void
{
    ini_set('display_errors', '0');
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    try {
        start_session();
        $method = (string) $_SERVER['REQUEST_METHOD'];
        $path = trim(api_path(), '/');
        $in = [];
        if ($method !== 'GET') {
            if (!hash_equals($_SESSION['csrf'], (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) {
                throw new ApiError(419, 'Your session ended. Refresh the page.');
            }
            $raw = (string) file_get_contents('php://input', length: 7 * 1024 * 1024);
            $in = $raw === '' ? [] : json_decode($raw, true, 32);
            if (!is_array($in)) {
                throw new ApiError(400, 'That request could not be read.');
            }
        }
        $out = handle($method, $path, $in);
        echo json_encode($out ?: new stdClass(), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    } catch (ApiError $e) {
        http_response_code($e->status);
        echo json_encode(['error' => $e->getMessage()]);
    } catch (Throwable $e) {
        error_log((string) $e);
        http_response_code(500);
        echo '{"error":"Something went wrong on the server."}';
    }
}
