<?php
/**
 * GET        /api/admin/complaint-details.php?id=123
 * PUT/PATCH  /api/admin/complaint-details.php — Update status, log complaint_updates, notify resident
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
cn_bootstrap_api($method !== 'GET');
$admin = cn_require_role('admin');
$pdo = cn_db();

if ($method === 'GET') {
    $cid = (int) ($_GET['id'] ?? 0);
    if ($cid <= 0) {
        cn_json(['ok' => false, 'error' => 'Valid complaint ID is required.'], 400);
    }

    $stmt = $pdo->prepare(
        'SELECT c.*, u.full_name AS resident_name, u.email AS resident_email
         FROM complaints c
         INNER JOIN users u ON u.user_id = c.user_id
         WHERE c.complaint_id = :cid
         LIMIT 1'
    );
    $stmt->execute([':cid' => $cid]);
    $complaint = $stmt->fetch();
    if (!$complaint) {
        cn_json(['ok' => false, 'error' => 'Complaint not found.'], 404);
    }

    $histStmt = $pdo->prepare(
        'SELECT cu.update_id, cu.old_status, cu.new_status, cu.admin_comment, cu.created_at,
                u.full_name AS admin_name
         FROM complaint_updates cu
         LEFT JOIN users u ON u.user_id = cu.admin_id
         WHERE cu.complaint_id = :cid
         ORDER BY cu.created_at ASC'
    );
    $histStmt->execute([':cid' => $cid]);

    cn_json(['ok' => true, 'complaint' => $complaint, 'history' => $histStmt->fetchAll()]);
}

cn_require_method(['PUT', 'PATCH', 'POST']);
$data = cn_read_json_body();
$cid       = (int) ($data['complaint_id'] ?? 0);
$newStatus = trim((string) ($data['status'] ?? ''));
$comment   = trim((string) ($data['admin_comment'] ?? ''));

if ($cid <= 0 || !in_array($newStatus, CN_STATUSES, true)) {
    cn_json(['ok' => false, 'error' => 'Valid complaint_id and status (Pending, In Progress, Resolved) are required.'], 422);
}

$fetch = $pdo->prepare('SELECT complaint_id, user_id, area, waste_type, status FROM complaints WHERE complaint_id = :cid LIMIT 1');
$fetch->execute([':cid' => $cid]);
$existing = $fetch->fetch();
if (!$existing) {
    cn_json(['ok' => false, 'error' => 'Complaint not found.'], 404);
}

$pdo->beginTransaction();
try {
    $upd = $pdo->prepare(
        'UPDATE complaints
         SET status = :status, admin_comment = :comment
         WHERE complaint_id = :cid'
    );
    $upd->execute([
        ':status'  => $newStatus,
        ':comment' => $comment !== '' ? $comment : null,
        ':cid'     => $cid,
    ]);

    // Record status history audit log in complaint_updates
    $hist = $pdo->prepare(
        'INSERT INTO complaint_updates (complaint_id, admin_id, old_status, new_status, admin_comment)
         VALUES (:cid, :aid, :old_status, :new_status, :comment)'
    );
    $hist->execute([
        ':cid'        => $cid,
        ':aid'        => $admin['user_id'],
        ':old_status' => $existing['status'],
        ':new_status' => $newStatus,
        ':comment'    => $comment !== '' ? $comment : ('Status updated to ' . $newStatus . '.'),
    ]);

    // Notify resident of the status change
    $msg = sprintf(
        'Your missed %s complaint #%d for %s has been updated to %s.',
        $existing['waste_type'],
        $cid,
        $existing['area'],
        $newStatus
    );
    if ($comment !== '') {
        $msg .= ' Note: ' . $comment;
    }

    $notif = $pdo->prepare(
        "INSERT INTO notifications (user_id, complaint_id, notification_type, title, message, dedupe_key)
         VALUES (:uid, :cid, 'status_update', :title, :message, :dedupe_key)"
    );
    $notif->execute([
        ':uid'        => (int) $existing['user_id'],
        ':cid'        => $cid,
        ':title'      => 'Complaint #' . $cid . ' Updated to ' . $newStatus,
        ':message'    => $msg,
        ':dedupe_key' => sprintf('cmp_upd_%d_%s', $cid, bin2hex(random_bytes(6))),
    ]);

    $pdo->commit();
    cn_json([
        'ok'      => true,
        'message' => sprintf('Complaint #%d updated to %s and resident notified.', $cid, $newStatus),
    ]);
} catch (Throwable $e) {
    $pdo->rollBack();
    error_log('[Admin Complaint Update Error] ' . $e->getMessage());
    cn_json(['ok' => false, 'error' => 'Failed to update complaint status.'], 500);
}
