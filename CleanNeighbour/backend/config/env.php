<?php
/**
 * Lightweight .env file loader (Zero external dependencies required)
 * Loads key=value pairs from backend/.env into getenv() / $_ENV without overwriting real server env vars.
 */

declare(strict_types=1);

function cn_load_env(string $envPath): void
{
    if (!is_readable($envPath)) {
        return;
    }

    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $pos = strpos($trimmed, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($trimmed, 0, $pos));
        $val = trim(substr($trimmed, $pos + 1));

        // Strip matching quotes if present
        if (
            strlen($val) >= 2 &&
            (($val[0] === '"' && $val[strlen($val) - 1] === '"') ||
             ($val[0] === "'" && $val[strlen($val) - 1] === "'"))
        ) {
            $val = substr($val, 1, -1);
        }

        if ($key !== '' && getenv($key) === false) {
            putenv($key . '=' . $val);
            $_ENV[$key] = $val;
        }
    }
}

cn_load_env(dirname(__DIR__) . '/.env');
