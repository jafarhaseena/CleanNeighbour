<?php
/**
 * GET /api/resident/dashboard.php
 * Returns resident KPIs, next collection, upcoming schedules, recent complaints & notifications.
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

$cmpCountsStmt = $pdo->prepare(
    'SELECT status, COUNT(*)::int AS total FROM complaints WHERE user_id = :uid GROUP BY status'
);
$cmpCountsStmt->execute([':uid' => $user['user_id']]);
$counts = ['Pending' => 0, 'In Progress' => 0, 'Resolved' => 0];
$totalComplaints = 0;
foreach ($cmpCountsStmt->fetchAll() as $row) {
    $counts[$row['status']] = (int) $row['total'];
    $totalComplaints += (int) $row['total'];
}

$upcomingCount = (int) $pdo->query('SELECT COUNT(*) FROM schedules WHERE collection_date >= CURRENT_DATE')->fetchColumn();

$schedStmt = $pdo->prepare(
    'SELECT schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time, description
     FROM schedules
     WHERE collection_date >= CURRENT_DATE
     ORDER BY (CASE WHEN area = :area THEN 0 ELSE 1 END), collection_date ASC, start_time ASC
     LIMIT 5'
);
$schedStmt->execute([':area' => $user['area']]);
$schedules = $schedStmt->fetchAll();

$cmpStmt = $pdo->prepare(
    'SELECT complaint_id, area, waste_type, subject, description, status, created_at
     FROM complaints
     WHERE user_id = :uid
     ORDER BY created_at DESC
     LIMIT 5'
);
$cmpStmt->execute([':uid' => $user['user_id']]);

$notifStmt = $pdo->prepare(
    'SELECT notification_id, notification_type, title, message, is_read, created_at
     FROM notifications
     WHERE user_id = :uid
     ORDER BY created_at DESC
     LIMIT 5'
);
$notifStmt->execute([':uid' => $user['user_id']]);

$unreadStmt = $pdo->prepare('SELECT COUNT(*)::int FROM notifications WHERE user_id = :uid AND is_read = FALSE');
$unreadStmt->execute([':uid' => $user['user_id']]);

cn_json([
    'ok' => true,
    'user' => $user,
    'stats' => [
        'total_complaints'    => $totalComplaints,
        'pending_complaints'  => $counts['Pending'],
        'progress_complaints' => $counts['In Progress'],
        'resolved_complaints' => $counts['Resolved'],
        'upcoming_collections'=> $upcomingCount,
        'unread_notifications'=> (int) $unreadStmt->fetchColumn(),
    ],
    'next_collection'      => $schedules[0] ?? null,
    'upcoming_schedules'   => $schedules,
    'recent_complaints'    => $cmpStmt->fetchAll(),
    'recent_notifications' => $notifStmt->fetchAll(),
]);
