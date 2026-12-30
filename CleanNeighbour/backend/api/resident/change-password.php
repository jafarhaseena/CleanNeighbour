<?php
/**
 * POST /api/resident/change-password.php
 * Verifies current password before hashing & storing the new password.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(true);
cn_require_method('POST');
$user = cn_require_role('resident');
$pdo = cn_db();

$data = cn_read_json_body();
$current = (string) ($data['current_password'] ?? '');
$newPass = (string) ($data['new_password'] ?? '');
$confirm = (string) ($data['confirm_password'] ?? '');

if ($current === '' || strlen($newPass) < 6) {
    cn_json(['ok' => false, 'error' => 'Enter your current password and a new password (min. 6 characters).'], 422);
}
if ($confirm !== '' && $newPass !== $confirm) {
    cn_json(['ok' => false, 'error' => 'New password and confirm password do not match.'], 422);
}

$stmt = $pdo->prepare('SELECT password FROM users WHERE user_id = :uid LIMIT 1');
$stmt->execute([':uid' => $user['user_id']]);
$row = $stmt->fetch();

if (!$row || !password_verify($current, (string) $row['password'])) {
    cn_json(['ok' => false, 'error' => 'Current password is incorrect.'], 401);
}

$upd = $pdo->prepare('UPDATE users SET password = :hash WHERE user_id = :uid');
$upd->execute([':hash' => password_hash($newPass, PASSWORD_BCRYPT), ':uid' => $user['user_id']]);

cn_json(['ok' => true, 'message' => 'Password updated successfully.']);
