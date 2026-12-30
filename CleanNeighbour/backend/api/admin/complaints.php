<?php
/**
 * GET /api/admin/complaints.php
 * Lists all resident complaints with search & status filtering.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(false);
cn_require_method('GET');
cn_require_role('admin');
$pdo = cn_db();

$q      = trim((string) ($_GET['q'] ?? ''));
$status = trim((string) ($_GET['status'] ?? ''));

$sql = 'SELECT c.complaint_id, c.user_id, c.area, c.waste_type, c.expected_collection_date,
               c.subject, c.description, c.status, c.admin_comment, c.created_at, c.updated_at,
               u.full_name AS resident_name, u.email AS resident_email
        FROM complaints c
        INNER JOIN users u ON u.user_id = c.user_id
        WHERE 1=1';
$params = [];

if ($q !== '') {
    $sql .= ' AND (c.subject ILIKE :q OR c.description ILIKE :q OR c.area ILIKE :q OR u.full_name ILIKE :q OR u.email ILIKE :q)';
    $params[':q'] = '%' . $q . '%';
}
if ($status !== '' && in_array($status, CN_STATUSES, true)) {
    $sql .= ' AND c.status = :status';
    $params[':status'] = $status;
}
$sql .= ' ORDER BY c.created_at DESC';

$stmt = $pdo->prepare($sql);
$stmt->execute($params);

cn_json(['ok' => true, 'complaints' => $stmt->fetchAll()]);
