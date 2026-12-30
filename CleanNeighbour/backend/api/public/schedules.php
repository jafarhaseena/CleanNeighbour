<?php
/**
 * GET /api/public/schedules.php
 * Returns non-sensitive upcoming waste collection schedules for the public Collection Info page.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(false);
cn_require_method('GET');

$pdo = cn_db();
$stmt = $pdo->query(
    'SELECT schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time, description
     FROM schedules
     WHERE collection_date >= CURRENT_DATE
     ORDER BY collection_date ASC, start_time ASC
     LIMIT 20'
);

cn_json(['ok' => true, 'schedules' => $stmt->fetchAll()]);
