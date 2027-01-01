<?php
// Stands in for Groq. The instruction picks which answer comes back.
$body = json_decode(file_get_contents('php://input'), true);
$content = $body['messages'][1]['content'];
$text = is_array($content) ? $content[0]['text'] : $content;
$request = trim(substr($text, strrpos($text, "Request:\n") + 9));
$reply = static fn (array $changes, string $summary = 'Done') => json_encode(['summary' => $summary, 'changes' => $changes]);
$answer = match (true) {
    is_array($content) => $reply(['title' => 'FROM PICTURE ' . $body['model']]),
    $request === 'name' => $reply(['cells' => ['1' => ['lines' => [['role' => 'OH', 'name' => 'Test Person']]]]]),
    $request === 'html' => $reply(['title' => '<img src=x onerror=alert(1)>']),
    $request === 'badcolor' => $reply(['style' => ['colors' => ['paper' => 'red;}body{display:none']]]),
    $request === 'badday' => $reply(['cells' => ['31' => ['title' => 'NO SUCH DAY', 'lines' => []]]]),
    $request === 'sneaky' => $reply(['year' => 1999, 'serviceId' => 9, 'cells' => []]),
    $request === 'week' => $reply(['week' => ['3' => ['titles' => ['BIBLE STUDY']]]]),
    $request === 'style' => $reply(['style' => ['design' => 'adire', 'colors' => ['paper' => '#FFEECC']]]),
    $request === 'down' => null,
    default => 'Sure! Here is your roster',
};
if ($answer === null) {
    http_response_code(503);
    exit;
}
header('Content-Type: application/json');
echo json_encode(['choices' => [['message' => ['content' => $answer]]]]);
