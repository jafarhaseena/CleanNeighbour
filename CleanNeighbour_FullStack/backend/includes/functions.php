<?php
/**
 * Shared JSON, Validation, Escaping, and Reminder Helpers
 */

declare(strict_types=1);

const CN_AREAS = [
    'Pampaimadu',
    'Kovilkulam',
    'Town Centre',
    'Vairavapuliyankulam',
    'Thonikkal',
    'Kandapuram',
];

const CN_WASTE_TYPES = [
    'Organic Waste',
    'Recyclable Waste',
    'General Waste',
    'Non-recyclable Waste',
];

const CN_DAYS = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
];

const CN_STATUSES = [
    'Pending',
    'In Progress',
    'Resolved',
];

function cn_json(array $payload, int $statusCode = 200): never
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function cn_require_method(array|string $allowedMethods): string
{
    $current = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $list = array_map('strtoupper', (array) $allowedMethods);
    if (!in_array($current, $list, true)) {
        cn_json(['ok' => false, 'error' => 'Method not allowed.'], 405);
    }
    return $current;
}

function cn_read_json_body(): array
{
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        $cached = $_POST ?: [];
        return $cached;
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        cn_json(['ok' => false, 'error' => 'Invalid JSON request body.'], 400);
    }
    $cached = $decoded;
    return $cached;
}

function cn_escape(?string $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function cn_valid_date(string $date): bool
{
    $d = DateTime::createFromFormat('Y-m-d', $date);
    return $d !== false && $d->format('Y-m-d') === $date;
}

function cn_valid_time(string $time): bool
{
    return (bool) preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/', $time);
}

/**
 * Generates duplicate-safe 24-hour and 7-day collection reminders in Supabase PostgreSQL.
 * Skips past schedules strictly using collection_date >= CURRENT_DATE.
 */
function cn_generate_collection_reminders(PDO $pdo, ?int $onlyUserId = null): int
{
    $today = new DateTimeImmutable('today');
    $tomorrow = $today->modify('+1 day')->format('Y-m-d');
    $inSevenDays = $today->modify('+7 days')->format('Y-m-d');
    $todayStr = $today->format('Y-m-d');

    $schedStmt = $pdo->prepare(
        'SELECT schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time
         FROM schedules
         WHERE collection_date >= :today AND collection_date <= :max_date
         ORDER BY collection_date ASC, start_time ASC'
    );
    $schedStmt->execute([
        ':today'    => $todayStr,
        ':max_date' => $inSevenDays,
    ]);
    $schedules = $schedStmt->fetchAll();
    if (!$schedules) {
        return 0;
    }

    if ($onlyUserId !== null) {
        $userStmt = $pdo->prepare("SELECT user_id, area FROM users WHERE user_id = :uid AND role = 'resident' AND account_status = 'Active'");
        $userStmt->execute([':uid' => $onlyUserId]);
    } else {
        $userStmt = $pdo->query("SELECT user_id, area FROM users WHERE role = 'resident' AND account_status = 'Active'");
    }
    $residents = $userStmt->fetchAll();
    if (!$residents) {
        return 0;
    }

    $insert = $pdo->prepare(
        'INSERT INTO notifications (user_id, schedule_id, notification_type, title, message, dedupe_key)
         VALUES (:user_id, :schedule_id, :type, :title, :message, :dedupe_key)
         ON CONFLICT (dedupe_key) DO NOTHING'
    );

    $createdCount = 0;
    foreach ($schedules as $s) {
        $is24h = ($s['collection_date'] === $todayStr || $s['collection_date'] === $tomorrow);
        $notifType = $is24h ? 'reminder_24h' : 'reminder_7d';
        $windowLabel = $is24h ? '24-Hour Reminder' : '7-Day Reminder';
        $title = sprintf('%s: %s Pickup (%s)', $windowLabel, $s['waste_type'], $s['area']);
        $message = sprintf(
            '%s collection for %s is scheduled on %s (%s) from %s to %s.',
            $s['waste_type'],
            $s['area'],
            $s['collection_day'],
            $s['collection_date'],
            substr((string) $s['start_time'], 0, 5),
            substr((string) $s['end_time'], 0, 5)
        );

        foreach ($residents as $r) {
            // Prioritize resident's own area if set
            if (!empty($r['area']) && $r['area'] !== $s['area']) {
                continue;
            }
            $dedupeKey = sprintf('%s_%d_%d', $notifType, (int) $r['user_id'], (int) $s['schedule_id']);
            $insert->execute([
                ':user_id'     => (int) $r['user_id'],
                ':schedule_id' => (int) $s['schedule_id'],
                ':type'        => $notifType,
                ':title'       => $title,
                ':message'     => $message,
                ':dedupe_key'  => $dedupeKey,
            ]);
            if ($insert->rowCount() > 0) {
                $createdCount++;
            }
        }
    }

    return $createdCount;
}
