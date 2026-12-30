<?php
/**
 * CleanNeighbour — Supabase PostgreSQL Database Connection (PDO_PGSQL)
 * Reads credentials strictly from environment variables (never hardcoded).
 * Enforces SSL (sslmode=require), prepared statements, and safe error handling.
 */

declare(strict_types=1);

require_once __DIR__ . '/env.php';

function cn_db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    if (!extension_loaded('pdo_pgsql')) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'ok' => false,
            'error' => 'Server PHP extension pdo_pgsql is not enabled. Enable extension=pdo_pgsql and extension=pgsql in php.ini.'
        ]);
        exit;
    }

    $host    = (string) (getenv('SUPABASE_DB_HOST') ?: '');
    $port    = (string) (getenv('SUPABASE_DB_PORT') ?: '5432');
    $dbName  = (string) (getenv('SUPABASE_DB_NAME') ?: 'postgres');
    $user    = (string) (getenv('SUPABASE_DB_USER') ?: '');
    $pass    = (string) (getenv('SUPABASE_DB_PASSWORD') ?: '');
    $sslMode = (string) (getenv('SUPABASE_DB_SSLMODE') ?: 'require');

    if ($host === '' || $user === '' || $pass === '') {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'ok' => false,
            'error' => 'Database environment variables are not configured on the PHP server.'
        ]);
        exit;
    }

    // Validate sslmode against PostgreSQL allowed values
    $allowedSsl = ['require', 'verify-ca', 'verify-full', 'prefer'];
    if (!in_array($sslMode, $allowedSsl, true)) {
        $sslMode = 'require';
    }

    $dsn = sprintf(
        'pgsql:host=%s;port=%s;dbname=%s;sslmode=%s',
        $host,
        $port,
        $dbName,
        $sslMode
    );

    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        return $pdo;
    } catch (PDOException $e) {
        // Log real error on the server only — never leak credentials or stack traces to browser
        error_log('[CleanNeighbour DB Error] ' . $e->getMessage());
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'ok' => false,
            'error' => 'Unable to connect to the database. Please try again later.'
        ]);
        exit;
    }
}
