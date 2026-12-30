<?php
/**
 * POST /api/auth/login.php
 * Resident authentication using password_verify() and PHP session regeneration.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(true);
cn_require_method('POST');

$data = cn_read_json_body();
$email    = strtolower(trim((string) ($data['email'] ?? '')));
$password = (string) ($data['password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
    cn_json(['ok' => false, 'error' => 'Please enter a valid email address and password.'], 422);
}

$pdo = cn_db();
$stmt = $pdo->prepare(
    'SELECT user_id, full_name, email, password, role, area, account_status
     FROM users
     WHERE LOWER(email) = :email
     LIMIT 1'
);
$stmt->execute([':email' => $email]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, (string) $user['password'])) {
    cn_json(['ok' => false, 'error' => 'Incorrect email address or password.'], 401);
}
if ($user['role'] !== 'resident') {
    cn_json(['ok' => false, 'error' => 'Please use the Administrator Login page for this account.'], 403);
}
if ($user['account_status'] !== 'Active') {
    cn_json(['ok' => false, 'error' => 'Your account is currently inactive. Please contact the administrator.'], 403);
}

cn_login_user_session($user);

// Sync upcoming 24h & 7d reminders for this resident (duplicate-safe)
cn_generate_collection_reminders($pdo, (int) $user['user_id']);

cn_json([
    'ok'         => true,
    'message'    => 'Signed in successfully.',
    'csrf_token' => cn_get_csrf_token(),
    'user'       => [
        'user_id' => (int) $user['user_id'],
        'full_name' => $user['full_name'],
        'email'   => $user['email'],
        'role'    => $user['role'],
        'area'    => $user['area'],
    ],
]);
