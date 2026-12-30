<?php
/**
 * Strict CORS & Preflight Handler (Never uses wildcard '*' with credentials)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/env.php';

function cn_allowed_origins(): array
{
    $raw = (string) (getenv('ALLOWED_ORIGINS') ?: 'http://localhost:3000,http://localhost');
    $parts = array_filter(array_map('trim', explode(',', $raw)));
    return array_map(static fn(string $o): string => rtrim($o, '/'), $parts);
}

function cn_handle_cors(): void
{
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? rtrim(trim((string) $_SERVER['HTTP_ORIGIN']), '/') : '';
    $allowed = cn_allowed_origins();

    header('Vary: Origin');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');

    if ($origin !== '') {
        if (in_array($origin, $allowed, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Allow-Credentials: true');
            header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token, X-Requested-With, X-Cron-Secret');
            header('Access-Control-Max-Age: 86400');
        } elseif ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
            http_response_code(403);
            exit;
        }
    }

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function cn_verify_origin_if_present(): void
{
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? rtrim(trim((string) $_SERVER['HTTP_ORIGIN']), '/') : '';
    if ($origin === '') {
        return; // Same-origin or non-browser CLI/curl call
    }
    if (!in_array($origin, cn_allowed_origins(), true)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Request origin is not permitted.']);
        exit;
    }
}
