<?php

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo '{"error":"Method not allowed"}';
    exit;
}

try {
    $file = dirname(__DIR__) . '/data/roster.json';
    $contents = is_readable($file) ? file_get_contents($file) : false;
    if ($contents === false) {
        throw new RuntimeException('Cannot read roster data');
    }

    $roster = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
    if (!is_string($roster['timezone'] ?? null)
        || !is_array($roster['services'] ?? null) || !array_is_list($roster['services'])) {
        throw new RuntimeException('Invalid roster data');
    }

    $zone = new DateTimeZone($roster['timezone']);
    $services = [];
    foreach ($roster['services'] as $service) {
        if (!is_string($service['startsAt'] ?? null)
            || !is_string($service['title'] ?? null) || trim($service['title']) === ''
            || !is_array($service['assignments'] ?? null) || !array_is_list($service['assignments'])) {
            throw new RuntimeException('Invalid service');
        }

        $startsAt = DateTimeImmutable::createFromFormat('!Y-m-d H:i', $service['startsAt'], $zone);
        if ($startsAt === false || $startsAt->format('Y-m-d H:i') !== $service['startsAt']) {
            throw new RuntimeException('Invalid service date or time');
        }

        $assignments = [];
        foreach ($service['assignments'] as $assignment) {
            foreach (['team', 'role', 'name'] as $field) {
                if (!is_string($assignment[$field] ?? null) || trim($assignment[$field]) === '') {
                    throw new RuntimeException('Invalid assignment');
                }
            }
            $assignments[] = [
                'team' => $assignment['team'],
                'role' => $assignment['role'],
                'name' => $assignment['name'],
            ];
        }

        $services[] = [
            'title' => $service['title'],
            'startsAt' => $startsAt->format(DATE_ATOM),
            'assignments' => $assignments,
        ];
    }

    usort($services, static fn (array $a, array $b): int => strtotime($a['startsAt']) <=> strtotime($b['startsAt']));
    echo json_encode([
        'serverTime' => (int) round(microtime(true) * 1000),
        'timezone' => $zone->getName(),
        'services' => $services,
    ], JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    error_log('Roster data could not be loaded. ' . $error->getMessage());
    http_response_code(500);
    echo '{"error":"The roster is temporarily unavailable"}';
}
