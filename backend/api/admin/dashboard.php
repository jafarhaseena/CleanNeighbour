<?php
/**
 * GET /api/admin/dashboard.php
 * Returns 6 KPIs, status chart counts, recent complaints, upcoming schedules & admin alerts.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(false);
cn_require_method('GET');
$admin = cn_require_role('admin');
$pdo = cn_db();

$totalResidents = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'resident'")->fetchColumn();
$totalSchedules = (int) $pdo->query('SELECT COUNT(*) FROM schedules')->fetchColumn();

$counts = ['Pending' => 0, 'In Progress' => 0, 'Resolved' => 0];
$totalComplaints = 0;
foreach ($pdo->query('SELECT status, COUNT(*)::int AS total FROM complaints GROUP BY status')->fetchAll() as $row) {
    $counts[$row['status']] = (int) $row['total'];
    $totalComplaints += (int) $row['total'];
}

$recentComplaints = $pdo->query(
    'SELECT c.complaint_id, c.area, c.waste_type, c.subject, c.status, c.created_at, u.full_name AS resident_name
     FROM complaints c
     INNER JOIN users u ON u.user_id = c.user_id
     ORDER BY c.created_at DESC
     LIMIT 6'
)->fetchAll();

$upcomingSchedules = $pdo->query(
    'SELECT schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time
     FROM schedules
     WHERE collection_date >= CURRENT_DATE
     ORDER BY collection_date ASC, start_time ASC
     LIMIT 6'
)->fetchAll();

$notifStmt = $pdo->prepare(
    'SELECT notification_id, complaint_id, notification_type, title, message, is_read, created_at
     FROM notifications
     WHERE user_id = :uid
     ORDER BY created_at DESC
     LIMIT 5'
);
$notifStmt->execute([':uid' => $admin['user_id']]);

$unreadStmt = $pdo->prepare('SELECT COUNT(*)::int FROM notifications WHERE user_id = :uid AND is_read = FALSE');
$unreadStmt->execute([':uid' => $admin['user_id']]);

cn_json([
    'ok' => true,
    'stats' => [
        'total_residents'      => $totalResidents,
        'total_schedules'      => $totalSchedules,
        'total_complaints'     => $totalComplaints,
        'pending_complaints'   => $counts['Pending'],
        'progress_complaints'  => $counts['In Progress'],
        'resolved_complaints'  => $counts['Resolved'],
        'unread_notifications' => (int) $unreadStmt->fetchColumn(),
    ],
    'recent_complaints'    => $recentComplaints,
    'upcoming_schedules'   => $upcomingSchedules,
    'recent_notifications' => $notifStmt->fetchAll(),
]);
