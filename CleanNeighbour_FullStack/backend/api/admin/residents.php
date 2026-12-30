<?php
/**
 * GET /api/admin/residents.php
 * Lists registered residents with complaint counts and search filtering.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(false);
cn_require_method('GET');
cn_require_role('admin');
$pdo = cn_db();

$q = trim((string) ($_GET['q'] ?? ''));

$sql = "SELECT u.user_id, u.full_name, u.email, u.area, u.phone, u.account_status, u.created_at,
               COUNT(c.complaint_id)::int AS complaint_count
        FROM users u
        LEFT JOIN complaints c ON c.user_id = u.user_id
        WHERE u.role = 'resident'";
$params = [];

if ($q !== '') {
    $sql .= ' AND (u.full_name ILIKE :q OR u.email ILIKE :q OR COALESCE(u.area, \'\') ILIKE :q)';
    $params[':q'] = '%' . $q . '%';
}

$sql .= ' GROUP BY u.user_id ORDER BY u.created_at DESC';
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$residents = $stmt->fetchAll();

cn_json([
    'ok'        => true,
    'total'     => count($residents),
    'residents' => $residents,
]);
