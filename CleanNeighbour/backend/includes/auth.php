<?php
/**
 * PHP Session Management & Role-Based Access Control (RBAC)
 * Supports both local HTTP XAMPP (Lax) and cross-domain HTTPS Vercel+PHP (SameSite=None; Secure).
 */

declare(strict_types=1);

require_once __DIR__ . '/cors.php';
require_once __DIR__ . '/csrf.php';

function cn_start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $isHttps = (
        (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
        (strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https')
    );

    $envSecure = strtolower((string) (getenv('SESSION_SECURE') ?: ''));
    $secure = $envSecure === 'true' ? true : ($envSecure === 'false' ? false : $isHttps);

    $sameSite = (string) (getenv('SESSION_SAMESITE') ?: ($secure ? 'None' : 'Lax'));
    if (!in_array($sameSite, ['Lax', 'Strict', 'None'], true)) {
        $sameSite = 'Lax';
    }
    // Browsers require Secure when SameSite=None
    if ($sameSite === 'None' && !$secure) {
        $sameSite = 'Lax';
    }

    $cookieDomain = trim((string) (getenv('SESSION_COOKIE_DOMAIN') ?: ''));
    $params = [
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => $secure,
        'httponly' => true,
        'samesite' => $sameSite,
    ];
    if ($cookieDomain !== '') {
        $params['domain'] = $cookieDomain;
    }

    session_name('CN_SESSID');
    session_set_cookie_params($params);
    session_start();
}

function cn_bootstrap_api(bool $requireCsrf = true): void
{
    cn_handle_cors();
    cn_start_session();
    if ($requireCsrf) {
        cn_verify_origin_if_present();
        cn_verify_csrf_request();
    }
}

function cn_current_user(): ?array
{
    if (empty($_SESSION['user_id']) || empty($_SESSION['user_role'])) {
        return null;
    }
    return [
        'user_id'   => (int) $_SESSION['user_id'],
        'full_name' => (string) ($_SESSION['user_name'] ?? ''),
        'email'     => (string) ($_SESSION['user_email'] ?? ''),
        'role'      => (string) $_SESSION['user_role'],
        'area'      => (string) ($_SESSION['user_area'] ?? 'Pampaimadu'),
    ];
}

function cn_require_auth(): array
{
    $user = cn_current_user();
    if ($user === null) {
        http_response_code(401);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Authentication required. Please sign in.']);
        exit;
    }
    return $user;
}

function cn_require_role(string $role): array
{
    $user = cn_require_auth();
    if ($user['role'] !== $role) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Forbidden: You do not have permission to access this resource.']);
        exit;
    }
    return $user;
}

function cn_login_user_session(array $userRow): void
{
    session_regenerate_id(true);
    $_SESSION['user_id']    = (int) $userRow['user_id'];
    $_SESSION['user_name']  = (string) $userRow['full_name'];
    $_SESSION['user_email'] = (string) $userRow['email'];
    $_SESSION['user_role']  = (string) $userRow['role'];
    $_SESSION['user_area']  = (string) ($userRow['area'] ?? 'Pampaimadu');
    // Rotate CSRF token on login
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}
