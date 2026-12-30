<?php
/**
 * GET /api/resident/complaint-details.php?id=123
 * Strictly verifies the complaint belongs to the signed-in resident.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(false);
cn_require_method('GET');
$user = cn_require_role('resident');
$pdo = cn_db();

$cid = (int) ($_GET['id'] ?? 0);
if ($cid <= 0) {
    cn_json(['ok' => false, 'error' => 'Valid complaint ID is required.'], 400);
}

$stmt = $pdo->prepare(
    'SELECT complaint_id, area, waste_type, expected_collection_date, subject, description, status, admin_comment, created_at, updated_at
     FROM complaints
     WHERE complaint_id = :cid AND user_id = :uid
     LIMIT 1'
);
$stmt->execute([':cid' => $cid, ':uid' => $user['user_id']]);
$complaint = $stmt->fetch();

if (!$complaint) {
    cn_json(['ok' => false, 'error' => 'Complaint not found or access denied.'], 404);
}

$histStmt = $pdo->prepare(
    'SELECT update_id, old_status, new_status, admin_comment, created_at
     FROM complaint_updates
     WHERE complaint_id = :cid
     ORDER BY created_at ASC'
);
$histStmt->execute([':cid' => $cid]);

cn_json([
    'ok'        => true,
    'complaint' => $complaint,
    'history'   => $histStmt->fetchAll(),
]);
