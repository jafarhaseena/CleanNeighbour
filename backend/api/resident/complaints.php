<?php
/**
 * GET  /api/resident/complaints.php — List logged-in resident's own complaints ONLY
 * POST /api/resident/complaints.php — Submit missed pickup complaint + notify resident & admins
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
    $q      = trim((string) ($_GET['q'] ?? ''));
    $status = trim((string) ($_GET['status'] ?? ''));

    $sql = 'SELECT complaint_id, area, waste_type, expected_collection_date, subject, description, status, admin_comment, created_at, updated_at
            FROM complaints
            WHERE user_id = :uid';
    $params = [':uid' => $user['user_id']];

    if ($q !== '') {
        $sql .= ' AND (subject ILIKE :q OR description ILIKE :q OR area ILIKE :q)';
        $params[':q'] = '%' . $q . '%';
    }
    if ($status !== '' && in_array($status, CN_STATUSES, true)) {
        $sql .= ' AND status = :status';
        $params[':status'] = $status;
    }
    $sql .= ' ORDER BY created_at DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $complaints = $stmt->fetchAll();

    $statsStmt = $pdo->prepare('SELECT status, COUNT(*)::int AS total FROM complaints WHERE user_id = :uid GROUP BY status');
    $statsStmt->execute([':uid' => $user['user_id']]);
    $counts = ['Pending' => 0, 'In Progress' => 0, 'Resolved' => 0];
    foreach ($statsStmt->fetchAll() as $r) {
        $counts[$r['status']] = (int) $r['total'];
    }

    cn_json([
        'ok' => true,
        'stats' => [
            'total'       => $counts['Pending'] + $counts['In Progress'] + $counts['Resolved'],
            'pending'     => $counts['Pending'],
            'in_progress' => $counts['In Progress'],
            'resolved'    => $counts['Resolved'],
        ],
        'complaints' => $complaints,
    ]);
}

cn_require_method('POST');
$data = cn_read_json_body();

$area         = trim((string) ($data['area'] ?? ''));
$wasteType    = trim((string) ($data['waste_type'] ?? ''));
$expectedDate = trim((string) ($data['expected_collection_date'] ?? ''));
$subject      = trim((string) ($data['subject'] ?? ''));
$description  = trim((string) ($data['description'] ?? ''));

$errors = [];
if (!in_array($area, CN_AREAS, true)) {
    $errors[] = 'Please select a valid collection area.';
}
if (!in_array($wasteType, CN_WASTE_TYPES, true)) {
    $errors[] = 'Please select a valid waste type.';
}
if ($expectedDate !== '' && !cn_valid_date($expectedDate)) {
    $errors[] = 'Expected collection date must be YYYY-MM-DD.';
}
if (mb_strlen($subject) < 4) {
    $errors[] = 'Complaint subject must be at least 4 characters.';
}
if (mb_strlen($description) < 12) {
    $errors[] = 'Description must be at least 12 characters.';
}

if ($errors) {
    cn_json(['ok' => false, 'error' => implode(' ', $errors), 'errors' => $errors], 422);
}

$pdo->beginTransaction();
try {
    $ins = $pdo->prepare(
        "INSERT INTO complaints (user_id, area, waste_type, expected_collection_date, subject, description, status)
         VALUES (:uid, :area, :waste_type, :expected_date, :subject, :description, 'Pending')
         RETURNING complaint_id, area, waste_type, expected_collection_date, subject, description, status, created_at"
    );
    $ins->execute([
        ':uid'           => $user['user_id'],
        ':area'          => $area,
        ':waste_type'    => $wasteType,
        ':expected_date' => $expectedDate !== '' ? $expectedDate : null,
        ':subject'       => $subject,
        ':description'   => $description,
    ]);
    $created = $ins->fetch();
    $cid = (int) $created['complaint_id'];

    // Initial timeline history row
    $upd = $pdo->prepare(
        "INSERT INTO complaint_updates (complaint_id, admin_id, old_status, new_status, admin_comment)
         VALUES (:cid, NULL, NULL, 'Pending', 'Complaint submitted by resident.')"
    );
    $upd->execute([':cid' => $cid]);

    // 1. Confirmation notification to resident
    $notif = $pdo->prepare(
        "INSERT INTO notifications (user_id, complaint_id, notification_type, title, message, dedupe_key)
         VALUES (:uid, :cid, :type, :title, :message, :dedupe_key)
         ON CONFLICT (dedupe_key) DO NOTHING"
    );
    $notif->execute([
        ':uid'        => $user['user_id'],
        ':cid'        => $cid,
        ':type'       => 'complaint_submitted',
        ':title'      => 'Complaint #' . $cid . ' Submitted',
        ':message'    => sprintf('Your missed %s report for %s has been received and is Pending review.', $wasteType, $area),
        ':dedupe_key' => 'cmp_submit_res_' . $cid,
    ]);

    // 2. Alert all active Administrators
    $admins = $pdo->query("SELECT user_id FROM users WHERE role = 'admin' AND account_status = 'Active'")->fetchAll();
    foreach ($admins as $adm) {
        $notif->execute([
            ':uid'        => (int) $adm['user_id'],
            ':cid'        => $cid,
            ':type'       => 'new_complaint',
            ':title'      => 'New Missed Pickup Complaint #' . $cid,
            ':message'    => sprintf('%s reported a missed %s pickup in %s: %s', $user['full_name'], $wasteType, $area, $subject),
            ':dedupe_key' => sprintf('cmp_new_adm_%d_%d', (int) $adm['user_id'], $cid),
        ]);
    }

    $pdo->commit();
    cn_json([
        'ok'        => true,
        'message'   => 'Complaint #' . $cid . ' submitted successfully.',
        'complaint' => $created,
    ], 201);
} catch (Throwable $e) {
    $pdo->rollBack();
    error_log('[Submit Complaint Error] ' . $e->getMessage());
    cn_json(['ok' => false, 'error' => 'Could not submit complaint. Please try again.'], 500);
}
