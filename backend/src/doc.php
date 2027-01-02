<?php
declare(strict_types=1);

// Every roster and template passes through here before it is stored, whoever wrote it: a person or the AI.

const DESIGNS = ['vestry', 'classic', 'adire', 'harvest', 'board'];
const FONTS = ['serif', 'sans', 'slab'];
const COLORS = ['paper', 'title', 'label', 'text', 'role', 'border', 'headBg', 'headText', 'sunday', 'noteLabel', 'note', 'time'];

function clean_text(mixed $value, int $max, string $what): string
{
    if (is_int($value)) {
        $value = (string) $value;
    }
    if (!is_string($value) || !mb_check_encoding($value, 'UTF-8')) {
        throw new ApiError(422, "$what must be text.");
    }
    $value = trim((string) preg_replace('/[\p{Cc}\x{202A}-\x{202E}\x{2066}-\x{2069}]+/u', ' ', $value));
    if (mb_strlen($value) > $max) {
        throw new ApiError(422, "$what is too long.");
    }
    return $value;
}

function clean_list(mixed $value, int $max, string $what): array
{
    if (!is_array($value) || !array_is_list($value)) {
        throw new ApiError(422, "$what must be a list.");
    }
    if (count($value) > $max) {
        throw new ApiError(422, "$what has too many items.");
    }
    return $value;
}

/** Template lines may say which weeks of the month they are for. No weeks means every week. */
function clean_lines(mixed $lines, bool $template = false): array
{
    return array_map(static function ($line) use ($template) {
        if (!is_array($line)) {
            throw new ApiError(422, 'A role is not valid.');
        }
        $weeks = $template ? clean_list($line['weeks'] ?? [], 5, 'Weeks') : [];
        foreach ($weeks as $week) {
            if (!is_int($week) || $week < 1 || $week > 5) {
                throw new ApiError(422, 'Weeks must be from 1 to 5.');
            }
        }
        $weeks = array_values(array_unique($weeks));
        sort($weeks);
        return [
            'role' => clean_text($line['role'] ?? '', 24, 'Role'),
            'name' => clean_text($line['name'] ?? '', 80, 'Name'),
            'beside' => ($line['beside'] ?? false) === true,
        ] + ($weeks && count($weeks) < 5 ? ['weeks' => $weeks] : []);
    }, clean_list($lines, 20, 'Roles'));
}

function clean_style(mixed $style): array
{
    if (!is_array($style) || !in_array($style['design'] ?? null, DESIGNS, true) || !in_array($style['font'] ?? null, FONTS, true)) {
        throw new ApiError(422, 'The design or font is not valid.');
    }
    $colors = [];
    foreach (COLORS as $key) {
        $color = $style['colors'][$key] ?? null;
        if (!is_string($color) || !preg_match('/\A#[0-9a-f]{6}\z/i', $color)) {
            throw new ApiError(422, "The $key colour is not valid.");
        }
        $colors[$key] = strtolower($color);
    }
    $widths = clean_list($style['widths'] ?? null, 7, 'Column widths');
    foreach ($widths as $width) {
        if (!(is_int($width) || is_float($width)) || $width < 4 || $width > 60) {
            throw new ApiError(422, 'Column widths must be between 4 and 60.');
        }
    }
    if (count($widths) !== 7) {
        throw new ApiError(422, 'There must be 7 column widths.');
    }
    return ['design' => $style['design'], 'font' => $style['font'], 'colors' => $colors, 'widths' => $widths];
}

function clean_doc(string $kind, mixed $doc): array
{
    if (!is_array($doc)) {
        throw new ApiError(422, 'The document is not valid.');
    }
    $clean = [
        'title' => clean_text($doc['title'] ?? null, 160, 'Title'),
        'header' => array_map(static function ($item) {
            if (!is_array($item)) {
                throw new ApiError(422, 'A heading is not valid.');
            }
            return [
                'label' => clean_text($item['label'] ?? '', 40, 'Heading label'),
                'value' => clean_text($item['value'] ?? '', 200, 'Heading'),
                'tint' => ($item['tint'] ?? false) === true,
            ];
        }, clean_list($doc['header'] ?? null, 8, 'Headings')),
        'noteLabel' => clean_text($doc['noteLabel'] ?? '', 40, 'Note label'),
        'note' => clean_text($doc['note'] ?? '', 1500, 'Note'),
        'style' => clean_style($doc['style'] ?? null),
    ];

    if ($kind === 'template') {
        $week = clean_list($doc['week'] ?? null, 7, 'Week');
        if (count($week) !== 7) {
            throw new ApiError(422, 'A template needs all 7 days.');
        }
        $clean['week'] = array_map(static fn ($day) => [
            'titles' => array_map(static fn ($t) => clean_text($t, 80, 'Programme'), clean_list($day['titles'] ?? null, 5, 'Programmes')),
            'lines' => clean_lines($day['lines'] ?? null, true),
        ], $week);
        return $clean;
    }

    $year = $doc['year'] ?? null;
    $month = $doc['month'] ?? null;
    if (!is_int($year) || !is_int($month) || $year < 2000 || $year > 2100 || !checkdate(max(0, $month), 1, $year)) {
        throw new ApiError(422, 'Pick a valid month.');
    }
    if (!is_array($doc['cells'] ?? null)) {
        throw new ApiError(422, 'The days are not valid.');
    }
    $clean['year'] = $year;
    $clean['month'] = $month;
    $clean['cells'] = [];
    foreach ($doc['cells'] as $day => $cell) {
        if (!is_int($day) || !checkdate($month, $day, $year)) {
            throw new ApiError(422, "Day $day is not in this month.");
        }
        if (!is_array($cell)) {
            throw new ApiError(422, "Day $day is not valid.");
        }
        $title = clean_text($cell['title'] ?? '', 80, 'Programme');
        $lines = clean_lines($cell['lines'] ?? []);
        if ($title !== '' || $lines) {
            $clean['cells'][$day] = ['title' => $title, 'lines' => $lines];
        }
    }
    ksort($clean['cells']);
    return $clean;
}

/** JSON needs cells to stay an object even when it is empty. */
function doc_out(array $doc): array
{
    if (isset($doc['cells'])) {
        $doc['cells'] = (object) $doc['cells'];
    }
    return $doc;
}

function encode_doc(array $doc): string
{
    return json_encode(doc_out($doc), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
}

function decode_doc(string $json): array
{
    return json_decode($json, true, flags: JSON_THROW_ON_ERROR);
}

/** Applies only the parts the AI is allowed to change, then checks the result like any other document. */
function merge_changes(string $kind, array $doc, array $changes): array
{
    foreach (['title', 'noteLabel', 'note', 'header'] as $key) {
        if (isset($changes[$key])) {
            $doc[$key] = $changes[$key];
        }
    }
    if (is_array($changes['style'] ?? null)) {
        foreach (['design', 'font', 'widths'] as $key) {
            if (isset($changes['style'][$key])) {
                $doc['style'][$key] = $changes['style'][$key];
            }
        }
        if (is_array($changes['style']['colors'] ?? null)) {
            $doc['style']['colors'] = array_merge($doc['style']['colors'], $changes['style']['colors']);
        }
    }
    if ($kind === 'roster' && is_array($changes['cells'] ?? null)) {
        foreach ($changes['cells'] as $day => $cell) {
            if ($cell === null) {
                unset($doc['cells'][$day]);
            } elseif (is_array($cell)) {
                $doc['cells'][$day] = $cell + ($doc['cells'][$day] ?? []);
            } else {
                throw new ApiError(422, "Day $day is not valid.");
            }
        }
    }
    if ($kind === 'template' && is_array($changes['week'] ?? null)) {
        foreach ($changes['week'] as $weekday => $day) {
            if (!is_int($weekday) || $weekday < 0 || $weekday > 6 || !is_array($day)) {
                throw new ApiError(422, 'A weekday is not valid.');
            }
            $doc['week'][$weekday] = array_intersect_key($day, ['titles' => 1, 'lines' => 1]) + $doc['week'][$weekday];
        }
    }
    return clean_doc($kind, $doc);
}
