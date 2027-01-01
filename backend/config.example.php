<?php
// Copy this file to config.php and fill it in. config.php is never committed.
return [
    // From https://console.groq.com/keys. Leave empty to run without AI editing.
    'groq_api_key' => '',
    // Groq retires models from time to time: https://console.groq.com/docs/models
    'groq_text_model' => 'openai/gpt-oss-120b',
    'groq_vision_model' => 'qwen/qwen3.8-27b',
    // AI requests each person can make per hour.
    'ai_per_hour' => 20,
];
