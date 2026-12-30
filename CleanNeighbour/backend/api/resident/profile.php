<?php
/**
 * GET        /api/resident/profile.php — Fetch signed-in resident profile
 * PUT/PATCH  /api/resident/profile.php — Update name, phone, area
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
        'SELECT user_id, full_name, email, role, area, phone, account_status, created_at
         FROM users WHERE user_id = :uid LIMIT 1'
    );
    $stmt->execute([':uid' => $user['user_id']]);
    cn_json(['ok' => true, 'profile' => $stmt->fetch()]);
}

cn_require_method(['PUT', 'PATCH', 'POST']);
$data = cn_read_json_body();
$fullName = trim((string) ($data['full_name'] ?? ''));
$phone    = trim((string) ($data['phone'] ?? ''));
$area     = trim((string) ($data['area'] ?? ''));

if (mb_strlen($fullName) < 3) {
    cn_json(['ok' => false, 'error' => 'Full name must be at least 3 characters.'], 422);
}
if (!in_array($area, CN_AREAS, true)) {
    cn_json(['ok' => false, 'error' => 'Please select a valid collection area.'], 422);
}

$upd = $pdo->prepare(
    'UPDATE users SET full_name = :name, phone = :phone, area = :area
     WHERE user_id = :uid
     RETURNING user_id, full_name, email, role, area, phone, account_status, created_at'
);
$upd->execute([
    ':name'  => $fullName,
    ':phone' => $phone !== '' ? $phone : null,
    ':area'  => $area,
    ':uid'   => $user['user_id'],
]);
$updated = $upd->fetch();
$_SESSION['user_name'] = (string) $updated['full_name'];
$_SESSION['user_area'] = (string) $updated['area'];

cn_json(['ok' => true, 'message' => 'Profile updated successfully.', 'profile' => $updated]);
