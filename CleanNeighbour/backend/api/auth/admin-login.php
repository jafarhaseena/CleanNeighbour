<?php
/**
 * POST /api/auth/admin-login.php
 * Administrator authentication (strictly role = 'admin').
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
    cn_json(['ok' => false, 'error' => 'Please enter a valid administrator email and password.'], 422);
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
    cn_json(['ok' => false, 'error' => 'Incorrect administrator email or password.'], 401);
}
if ($user['role'] !== 'admin') {
    cn_json(['ok' => false, 'error' => 'Access denied. Administrator privileges are required.'], 403);
}
if ($user['account_status'] !== 'Active') {
    cn_json(['ok' => false, 'error' => 'Administrator account is inactive.'], 403);
}

cn_login_user_session($user);

cn_json([
    'ok'         => true,
    'message'    => 'Administrator signed in successfully.',
    'csrf_token' => cn_get_csrf_token(),
    'user'       => [
        'user_id'   => (int) $user['user_id'],
        'full_name' => $user['full_name'],
        'email'     => $user['email'],
        'role'      => $user['role'],
        'area'      => $user['area'],
    ],
]);
