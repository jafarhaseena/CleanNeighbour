<?php
/**
 * GET        /api/admin/profile.php
 * PUT/PATCH  /api/admin/profile.php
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
    $stmt = $pdo->prepare('SELECT user_id, full_name, email, role, area, phone, created_at FROM users WHERE user_id = :uid LIMIT 1');
    $stmt->execute([':uid' => $admin['user_id']]);
    cn_json(['ok' => true, 'profile' => $stmt->fetch()]);
}

cn_require_method(['PUT', 'PATCH', 'POST']);
$data = cn_read_json_body();
$fullName = trim((string) ($data['full_name'] ?? ''));
$phone    = trim((string) ($data['phone'] ?? ''));

if (mb_strlen($fullName) < 3) {
    cn_json(['ok' => false, 'error' => 'Full name must be at least 3 characters.'], 422);
}

$upd = $pdo->prepare(
    'UPDATE users SET full_name = :name, phone = :phone
     WHERE user_id = :uid
     RETURNING user_id, full_name, email, role, area, phone, created_at'
);
$upd->execute([':name' => $fullName, ':phone' => $phone !== '' ? $phone : null, ':uid' => $admin['user_id']]);
$updated = $upd->fetch();
$_SESSION['user_name'] = (string) $updated['full_name'];

cn_json(['ok' => true, 'message' => 'Administrator profile updated.', 'profile' => $updated]);
