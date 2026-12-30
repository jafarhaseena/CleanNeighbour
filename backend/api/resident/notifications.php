<?php
/**
 * GET        /api/resident/notifications.php — Own notifications list
 * POST/PATCH /api/resident/notifications.php — Mark single or all own notifications as read
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
cn_bootstrap_api($method !== 'GET');
$user = cn_require_role('resident');
$pdo = cn_db();

if ($method === 'GET') {
    $stmt = $pdo->prepare(
        'SELECT notification_id, complaint_id, schedule_id, notification_type, title, message, is_read, created_at
         FROM notifications
         WHERE user_id = :uid
         ORDER BY created_at DESC'
    );
    $stmt->execute([':uid' => $user['user_id']]);
    $rows = $stmt->fetchAll();
    $unread = 0;
    foreach ($rows as $r) {
        if (!$r['is_read']) {
            $unread++;
        }
    }
    cn_json(['ok' => true, 'unread_count' => $unread, 'notifications' => $rows]);
}

cn_require_method(['POST', 'PATCH']);
$data = cn_read_json_body();
$action = (string) ($data['action'] ?? 'mark_read');

if ($action === 'mark_all') {
    $stmt = $pdo->prepare('UPDATE notifications SET is_read = TRUE WHERE user_id = :uid');
    $stmt->execute([':uid' => $user['user_id']]);
    cn_json(['ok' => true, 'message' => 'All notifications marked as read.']);
}

$nid = (int) ($data['notification_id'] ?? 0);
if ($nid <= 0) {
    cn_json(['ok' => false, 'error' => 'Invalid notification ID.'], 400);
}
$stmt = $pdo->prepare('UPDATE notifications SET is_read = TRUE WHERE notification_id = :nid AND user_id = :uid');
$stmt->execute([':nid' => $nid, ':uid' => $user['user_id']]);

cn_json(['ok' => true, 'message' => 'Notification marked as read.']);
