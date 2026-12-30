<?php
/**
 * Scheduled Job: Generate 24-Hour & 7-Day Collection Reminders in Supabase PostgreSQL
 *
 * Run via CLI cron (recommended):
 *   0 6 * * * php /var/www/html/backend/cron/generate-reminders.php
 *
 * Or via HTTPS cron service with header:
 *   X-Cron-Secret: <YOUR_CRON_SECRET>
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/includes/functions.php';

$isCli = (PHP_SAPI === 'cli');

if (!$isCli) {
    $expected = (string) (getenv('CRON_SECRET') ?: '');
    $provided = (string) ($_SERVER['HTTP_X_CRON_SECRET'] ?? '');
    if ($expected === '' || $provided === '' || !hash_equals($expected, $provided)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Unauthorized cron trigger.']);
        exit;
    }
}

$pdo = cn_db();
$created = cn_generate_collection_reminders($pdo);

if ($isCli) {
    echo sprintf("[%s] Reminders generated: %d\n", date('c'), $created);
    exit(0);
}

cn_json([
    'ok'                  => true,
    'reminders_generated' => $created,
    'executed_at'         => date('c'),
]);
