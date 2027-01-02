<?php
declare(strict_types=1);
// php backend/tests/run.php : runs the real API against a throwaway database and a stand-in Groq server.

$root = dirname(__DIR__);
$data = sys_get_temp_dir() . '/roster-test-' . bin2hex(random_bytes(4));
mkdir($data, 0700);
[$api, $groq] = [free_port(), free_port()];
$env = ['ROSTER_DATA_DIR' => $data, 'ROSTER_GROQ_API_KEY' => 'test', 'ROSTER_GROQ_URL' => "http://127.0.0.1:$groq/", 'ROSTER_AI_PER_HOUR' => '12'] + getenv();
$servers = [
    proc_open([PHP_BINARY, '-S', "127.0.0.1:$api", "$root/router.php"], [1 => ['file', "$data/log", 'a'], 2 => ['file', "$data/log", 'a']], $p1, null, $env),
    proc_open([PHP_BINARY, '-S', "127.0.0.1:$groq", "$root/tests/fake-groq.php"], [1 => ['file', "$data/log", 'a'], 2 => ['file', "$data/log", 'a']], $p2),
];
register_shutdown_function(function () use ($servers, $data) {
    array_map(proc_terminate(...), $servers);
    exec('rm -rf ' . escapeshellarg($data));
});
for ($i = 0; $i < 50 && (!@fsockopen('127.0.0.1', $api) || !@fsockopen('127.0.0.1', $groq)); $i++) {
    usleep(100000);
}

function free_port(): int
{
    $s = stream_socket_server('tcp://127.0.0.1:0');
    return (int) substr(strrchr(stream_socket_get_name($s, false), ':'), 1);
}

final class Client
{
    public string $csrf = '';
    private CurlHandle $curl;

    public function __construct(private int $port)
    {
        $this->curl = curl_init();
        curl_setopt($this->curl, CURLOPT_COOKIEFILE, '');
        $this->call('GET', 'me');
    }

    public function call(string $method, string $path, array $body = [], bool $csrf = true): array
    {
        curl_setopt_array($this->curl, [
            CURLOPT_URL => "http://127.0.0.1:$this->port/api/$path",
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POSTFIELDS => $method === 'GET' ? null : json_encode($body),
            CURLOPT_HTTPHEADER => $csrf ? ["X-CSRF: $this->csrf"] : [],
        ]);
        $out = json_decode((string) curl_exec($this->curl), true);
        $this->csrf = $out['csrf'] ?? $this->csrf;
        return [curl_getinfo($this->curl, CURLINFO_RESPONSE_CODE), $out];
    }
}

$failed = 0;
function check(string $what, bool $ok, mixed $seen = null): void
{
    global $failed;
    $failed += $ok ? 0 : 1;
    echo ($ok ? '  ok  ' : ' FAIL ') . $what . ($ok ? '' : ' ' . json_encode($seen)) . "\n";
}
function status(string $what, int $want, array $result): array
{
    check("$what ($want)", $result[0] === $want, $result);
    return $result[1] ?? [];
}

$pw = bin2hex(random_bytes(8));
$super = new Client($api);
check('setup is needed on a new install', $super->call('GET', 'me')[1]['needsSetup'] === true);
exec('ROSTER_DATA_DIR=' . escapeshellarg($data) . ' ' . escapeshellarg(PHP_BINARY) . " $root/bin/setup-code.php", $printed);
$code = substr($printed[0], 12);
$admin = ['name' => 'Super', 'login' => 'Super', 'password' => $pw];
status('setup without CSRF token', 419, $super->call('POST', 'setup', $admin + ['code' => $code], false));
status('setup with a wrong code', 403, $super->call('POST', 'setup', $admin + ['code' => 'nope']));
status('setup with a short password', 422, $super->call('POST', 'setup', ['password' => 'short', 'code' => $code] + $admin));
status('setup', 200, $super->call('POST', 'setup', $admin + ['code' => $code]));
status('setup cannot run twice', 403, (new Client($api))->call('POST', 'setup', $admin + ['code' => $code]));

$templates = status('templates', 200, $super->call('GET', 'templates'))['templates'];
check('five templates, first is default', count($templates) === 5 && $templates[0]['isDefault']);
$base = $templates[0]['doc'];
check('Thanksgiving-only roles are kept', array_column($base['week'][0]['lines'], 'weeks', 'role') === ['T' => [1], 'TH' => [1]]);
$odd = $base;
$odd['week'][0]['lines'][0]['weeks'] = [6];
status('a role in a 6th week', 422, $super->call('POST', 'templates', ['name' => 'Odd', 'doc' => $odd]));
$doc = ['year' => 2027, 'month' => 2, 'cells' => ['7' => ['title' => 'THANKSGIVING', 'lines' => [['role' => 'OH', 'name' => 'Ada']]]]] + array_diff_key($base, ['week' => 1]);

$youth = status('add a service', 200, $super->call('POST', 'services', ['name' => 'Youth']))['services'][1]['id'];
status('same service name again', 409, $super->call('POST', 'services', ['name' => 'Youth']));
$team = status('add a service admin', 200, $super->call('POST', 'users', ['name' => 'Yemi', 'login' => 'yemi', 'password' => $pw, 'services' => [$youth]]));
$yemi = array_values(array_filter($team['users'], fn ($u) => $u['login'] === 'yemi'))[0]['id'];
check('password hashes are never sent', !str_contains(json_encode($team), '$2y$'));
status('same username again', 409, $super->call('POST', 'users', ['name' => 'Y', 'login' => 'YEMI', 'password' => $pw, 'services' => []]));
$main = status('super saves a main church roster', 200, $super->call('POST', 'rosters', ['serviceId' => 1, 'doc' => $doc]));

$admin = new Client($api);
status('rosters need sign-in', 401, $admin->call('GET', 'rosters'));
status('wrong password', 401, $admin->call('POST', 'login', ['login' => 'yemi', 'password' => 'wrong']));
status('sign in', 200, $admin->call('POST', 'login', ['login' => 'Yemi', 'password' => $pw]));
check('admin sees only their service', array_column($admin->call('GET', 'me')[1]['services'], 'id') === [$youth]);
check('admin sees no main church roster', $admin->call('GET', 'rosters')[1]['rosters'] === []);
status('admin opens another service', 403, $admin->call('GET', "rosters/{$main['id']}"));
status('admin edits another service', 403, $admin->call('PUT', "rosters/{$main['id']}", ['version' => 1, 'doc' => $doc]));
status('admin deletes another service', 403, $admin->call('DELETE', "rosters/{$main['id']}"));
status('admin creates in another service', 403, $admin->call('POST', 'rosters', ['serviceId' => 1, 'doc' => $doc]));
status('admin uses AI on another service', 403, $admin->call('POST', 'ai', ['kind' => 'roster', 'id' => $main['id'], 'doc' => $doc, 'instruction' => 'name']));
foreach ([['GET', 'team'], ['POST', 'users'], ['PUT', "users/$yemi"], ['DELETE', "users/$yemi"], ['POST', 'services'], ['PUT', 'services/1'], ['DELETE', 'services/1'], ['POST', 'templates'], ['GET', 'templates/1'], ['PUT', 'templates/1'], ['POST', 'templates/2/default'], ['DELETE', 'templates/2']] as [$m, $p]) {
    status("admin $m $p", 403, $admin->call($m, $p));
}
status('admin uses AI on a template', 403, $admin->call('POST', 'ai', ['kind' => 'template', 'id' => 1, 'doc' => $base, 'instruction' => 'week']));

$mine = status('admin creates their own', 200, $admin->call('POST', 'rosters', ['serviceId' => $youth, 'doc' => $doc]));
check('saved document comes back unchanged', $mine['doc']['cells']['7']['lines'][0]['name'] === 'Ada' && $mine['doc']['note'] === $base['note'] && $mine['doc']['style'] == $base['style']);
$edit = $doc;
$edit['cells']['14'] = ['title' => "<script>alert('x')</script>", 'lines' => []];
$saved = status('admin saves', 200, $admin->call('PUT', "rosters/{$mine['id']}", ['version' => 1, 'doc' => $edit]));
check('markup is stored as plain text', $saved['doc']['cells']['14']['title'] === "<script>alert('x')</script>");
status('an old copy cannot overwrite', 409, $admin->call('PUT', "rosters/{$mine['id']}", ['version' => 1, 'doc' => $doc]));
check('names are suggested later', $admin->call('GET', "rosters/{$mine['id']}")[1]['people'] === ['Ada']);
$empty = status('empty roster', 200, $admin->call('POST', 'rosters', ['serviceId' => $youth, 'doc' => ['cells' => []] + $doc]));
status('29 February in a normal year', 422, $admin->call('POST', 'rosters', ['serviceId' => $youth, 'doc' => ['cells' => ['29' => ['title' => 'X']]] + $doc]));
status('29 February in a leap year', 200, $admin->call('POST', 'rosters', ['serviceId' => $youth, 'doc' => ['year' => 2028, 'cells' => ['29' => ['title' => 'X']]] + $doc]));
status('month 13', 422, $admin->call('POST', 'rosters', ['serviceId' => $youth, 'doc' => ['month' => 13] + $doc]));
$bad = $doc;
$bad['style']['colors']['paper'] = 'red;background:url(//x)';
status('CSS in a colour', 422, $admin->call('POST', 'rosters', ['serviceId' => $youth, 'doc' => $bad]));

$ai = fn (string $say, array $more = []) => $admin->call('POST', 'ai', $more + ['kind' => 'roster', 'id' => $mine['id'], 'doc' => $doc, 'instruction' => $say]);
$r = status('AI adds a name', 200, $ai('name'));
check('AI keeps other days', $r['doc']['cells']['1']['lines'][0]['name'] === 'Test Person' && isset($r['doc']['cells']['7']) && $r['changed']);
check('AI result is not saved by itself', !isset($admin->call('GET', "rosters/{$mine['id']}")[1]['doc']['cells']['1']));
status('AI HTML stays plain text', 200, $ai('html'));
$r = status('AI style', 200, $ai('style'));
check('AI colours merge', $r['doc']['style']['colors']['paper'] === '#ffeecc' && $r['doc']['style']['colors']['role'] === $base['style']['colors']['role']);
status('AI bad colour', 502, $ai('badcolor'));
status('AI day outside the month', 502, $ai('badday'));
$r = status('AI cannot touch other fields', 200, $ai('sneaky'));
check('year is kept and nothing changed', $r['doc']['year'] === 2027 && !isset($r['doc']['serviceId']) && !$r['changed']);
status('AI answers with chat', 502, $ai('chat'));
status('AI is down', 502, $ai('down'));
status('picture that is really text', 422, $ai('', ['image' => 'data:image/png;base64,' . base64_encode('<?php echo 1;')]));
status('SVG picture', 422, $ai('', ['image' => 'data:image/svg+xml;base64,' . base64_encode('<svg/>')]));
$png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
$r = status('real picture', 200, $ai('', ['image' => $png]));
check('pictures go to the vision model', str_contains($r['doc']['title'], 'qwen'));
$r = status('AI edits a template', 200, $super->call('POST', 'ai', ['kind' => 'template', 'id' => 1, 'doc' => $base, 'instruction' => 'week']));
check('template roles are kept', $r['doc']['week'][2]['titles'] === ['BIBLE STUDY'] && count($r['doc']['week'][2]['lines']) === 1);
for ($i = 0; $i < 12 && ($last = $ai('name'))[0] === 200; $i++);
status('AI hourly limit', 429, $last);

status('default template cannot be deleted', 409, $super->call('DELETE', 'templates/1'));
status('change default', 200, $super->call('POST', 'templates/2/default'));
$list = $super->call('GET', 'templates')[1]['templates'];
check('exactly one default', array_sum(array_column($list, 'isDefault')) === 1 && $list[0]['id'] === 2);
status('service with rosters cannot be deleted', 409, $super->call('DELETE', "services/$youth"));
status('super admin cannot be deleted', 403, $super->call('DELETE', 'users/1'));
status('move admin off the service', 200, $super->call('PUT', "users/$yemi", ['name' => 'Yemi', 'services' => []]));
status('access ends at once', 403, $admin->call('GET', "rosters/{$mine['id']}"));
status('reset password', 200, $super->call('PUT', "users/$yemi", ['name' => 'Yemi', 'password' => "$pw-new", 'services' => [$youth]]));
status('old session ends after a reset', 401, $admin->call('GET', 'rosters'));
$guess = new Client($api);
for ($i = 0; $i < 6; $i++) {
    $guess->call('POST', 'login', ['login' => 'yemi', 'password' => "guess$i"]);
}
status('sign-in is limited', 429, $guess->call('POST', 'login', ['login' => 'yemi', 'password' => "$pw-new"]));

$errors = preg_grep('/PHP (Fatal|Warning|Notice|Deprecated)|Stack trace/', file("$data/log"));
check('no PHP warnings', !$errors, array_values($errors));
echo $failed ? "\n$failed failed\n" : "\nAll passed\n";
exit($failed ? 1 : 0);
