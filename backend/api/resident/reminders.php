<?php
/**
 * GET /api/resident/reminders.php
 * Syncs and returns upcoming 24-hour and 7-day collection reminders (no past schedules).
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(false);
cn_require_method('GET');
$user = cn_require_role('resident');
$pdo = cn_db();

cn_generate_collection_reminders($pdo, $user['user_id']);

$stmt = $pdo->prepare(
    'SELECT schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time, description,
            (collection_date - CURRENT_DATE)::int AS days_remaining
     FROM schedules
     WHERE collection_date >= CURRENT_DATE AND collection_date <= (CURRENT_DATE + INTERVAL \'7 days\')::date
     ORDER BY (CASE WHEN area = :area THEN 0 ELSE 1 END), collection_date ASC, start_time ASC'
);
$stmt->execute([':area' => $user['area']]);
$rows = $stmt->fetchAll();

foreach ($rows as &$r) {
    $r['reminder_window'] = ((int) $r['days_remaining'] <= 1) ? '24-Hour Reminder' : '7-Day Reminder';
}

cn_json(['ok' => true, 'reminders' => $rows]);
