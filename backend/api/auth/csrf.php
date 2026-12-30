<?php
/**
 * GET /api/auth/csrf.php
 * Issues/returns the per-session CSRF token and current signed-in user summary (no secrets).
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(false);
cn_require_method('GET');

cn_json([
    'ok'         => true,
    'csrf_token' => cn_get_csrf_token(),
    'user'       => cn_current_user(),
]);
