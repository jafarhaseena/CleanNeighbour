<?php
/**
 * POST /api/auth/register.php
 * Public Resident registration ONLY — never allows creating admin accounts.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(true);
cn_require_method('POST');

$data = cn_read_json_body();
$fullName = trim((string) ($data['full_name'] ?? ''));
$email    = strtolower(trim((string) ($data['email'] ?? '')));
$area     = trim((string) ($data['area'] ?? 'Pampaimadu'));
$password = (string) ($data['password'] ?? '');
$confirm  = (string) ($data['confirm_password'] ?? '');

$errors = [];
if (mb_strlen($fullName) < 3) {
    $errors[] = 'Full name must be at least 3 characters.';
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors[] = 'Please provide a valid email address.';
}
if (!in_array($area, CN_AREAS, true)) {
    $errors[] = 'Please select a valid collection area.';
}
if (strlen($password) < 6) {
    $errors[] = 'Password must be at least 6 characters.';
}
if ($confirm !== '' && $password !== $confirm) {
    $errors[] = 'Passwords do not match.';
}

if ($errors) {
    cn_json(['ok' => false, 'error' => implode(' ', $errors), 'errors' => $errors], 422);
}

$pdo = cn_db();

// Prevent duplicate email registrations
$chk = $pdo->prepare('SELECT user_id FROM users WHERE LOWER(email) = :email LIMIT 1');
$chk->execute([':email' => $email]);
if ($chk->fetch()) {
    cn_json(['ok' => false, 'error' => 'An account with that email address already exists.'], 409);
}

$hash = password_hash($password, PASSWORD_BCRYPT);

$pdo->beginTransaction();
try {
    $ins = $pdo->prepare(
        "INSERT INTO users (full_name, email, password, role, area, account_status)
         VALUES (:full_name, :email, :password, 'resident', :area, 'Active')
         RETURNING user_id, full_name, email, role, area, created_at"
    );
    $ins->execute([
        ':full_name' => $fullName,
        ':email'     => $email,
        ':password'  => $hash,
        ':area'      => $area,
    ]);
    $newUser = $ins->fetch();

    // Notify administrators of new resident registration
    $admins = $pdo->query("SELECT user_id FROM users WHERE role = 'admin' AND account_status = 'Active'")->fetchAll();
    if ($admins) {
        $notifStmt = $pdo->prepare(
            "INSERT INTO notifications (user_id, notification_type, title, message, dedupe_key)
             VALUES (:uid, 'resident_activity', :title, :message, :dedupe_key)
             ON CONFLICT (dedupe_key) DO NOTHING"
        );
        foreach ($admins as $adm) {
            $notifStmt->execute([
                ':uid'        => (int) $adm['user_id'],
                ':title'      => 'New Resident Registered: ' . $fullName,
                ':message'    => sprintf('%s (%s) created a resident account for %s.', $fullName, $email, $area),
                ':dedupe_key' => sprintf('reg_%d_%d', (int) $adm['user_id'], (int) $newUser['user_id']),
            ]);
        }
    }

    $pdo->commit();
    cn_json([
        'ok'      => true,
        'message' => 'Registration successful. Please sign in.',
        'user'    => $newUser,
    ], 201);
} catch (Throwable $e) {
    $pdo->rollBack();
    error_log('[Register Error] ' . $e->getMessage());
    cn_json(['ok' => false, 'error' => 'Registration failed. Please try again.'], 500);
}
