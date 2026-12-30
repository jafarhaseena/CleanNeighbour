<?php
/**
 * Admin Collection Schedules CRUD
 * GET    /api/admin/schedules.php
 * POST   /api/admin/schedules.php (Add schedule with strict rules)
 * PUT    /api/admin/schedules.php (Edit schedule with strict rules)
 * DELETE /api/admin/schedules.php?id=123 (Delete schedule)
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
cn_bootstrap_api($method !== 'GET');
$admin = cn_require_role('admin');
$pdo = cn_db();

if ($method === 'GET') {
    $q    = trim((string) ($_GET['q'] ?? ''));
    $area = trim((string) ($_GET['area'] ?? ''));
    $type = trim((string) ($_GET['waste_type'] ?? ''));

    $sql = 'SELECT schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time, description, created_by, created_at, updated_at
            FROM schedules WHERE 1=1';
    $params = [];
    if ($q !== '') {
        $sql .= ' AND (area ILIKE :q OR waste_type ILIKE :q OR COALESCE(description, \'\') ILIKE :q)';
        $params[':q'] = '%' . $q . '%';
    }
    if ($area !== '' && in_array($area, CN_AREAS, true)) {
        $sql .= ' AND area = :area';
        $params[':area'] = $area;
    }
    if ($type !== '' && in_array($type, CN_WASTE_TYPES, true)) {
        $sql .= ' AND waste_type = :type';
        $params[':type'] = $type;
    }
    $sql .= ' ORDER BY collection_date ASC, start_time ASC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    cn_json(['ok' => true, 'schedules' => $stmt->fetchAll()]);
}

if ($method === 'DELETE') {
    $data = cn_read_json_body();
    $sid = (int) ($_GET['id'] ?? $data['schedule_id'] ?? 0);
    if ($sid <= 0) {
        cn_json(['ok' => false, 'error' => 'Valid schedule_id is required.'], 400);
    }
    $del = $pdo->prepare('DELETE FROM schedules WHERE schedule_id = :sid');
    $del->execute([':sid' => $sid]);
    if ($del->rowCount() === 0) {
        cn_json(['ok' => false, 'error' => 'Schedule not found.'], 404);
    }
    cn_json(['ok' => true, 'message' => 'Schedule deleted successfully.']);
}

cn_require_method(['POST', 'PUT', 'PATCH']);
$data = cn_read_json_body();

$scheduleId = (int) ($data['schedule_id'] ?? 0);
$area       = trim((string) ($data['area'] ?? ''));
$wasteType  = trim((string) ($data['waste_type'] ?? ''));
$day        = trim((string) ($data['collection_day'] ?? ''));
$date       = trim((string) ($data['collection_date'] ?? ''));
$startTime  = trim((string) ($data['start_time'] ?? ''));
$endTime    = trim((string) ($data['end_time'] ?? ''));
$desc       = trim((string) ($data['description'] ?? ''));

$errors = [];
if (!in_array($area, CN_AREAS, true)) {
    $errors[] = 'Please select a valid collection area.';
}
if (!in_array($wasteType, CN_WASTE_TYPES, true)) {
    $errors[] = 'Please select a valid waste type.';
}
if (!in_array($day, CN_DAYS, true)) {
    $errors[] = 'Please select a valid collection day.';
}
if (!cn_valid_date($date)) {
    $errors[] = 'Please enter a valid collection date (YYYY-MM-DD).';
} else {
    $actualDay = date('l', strtotime($date));
    if ($day !== '' && $actualDay !== $day) {
        $errors[] = sprintf('Day mismatch: %s falls on a %s, not %s.', $date, $actualDay, $day);
    }
}
if (!cn_valid_time($startTime) || !cn_valid_time($endTime)) {
    $errors[] = 'Please enter valid start and end times (HH:MM).';
} else {
    $sNorm = substr($startTime, 0, 5);
    $eNorm = substr($endTime, 0, 5);
    if ($eNorm <= $sNorm) {
        $errors[] = 'End time must be later than start time.';
    }
}

if ($errors) {
    cn_json(['ok' => false, 'error' => implode(' ', $errors), 'errors' => $errors], 422);
}

$sTime = substr($startTime, 0, 5) . ':00';
$eTime = substr($endTime, 0, 5) . ':00';

// Duplicate check (area + waste_type + collection_date)
if ($method === 'POST') {
    $dup = $pdo->prepare('SELECT schedule_id FROM schedules WHERE area = :area AND waste_type = :type AND collection_date = :date LIMIT 1');
    $dup->execute([':area' => $area, ':type' => $wasteType, ':date' => $date]);
} else {
    if ($scheduleId <= 0) {
        cn_json(['ok' => false, 'error' => 'Valid schedule_id is required to update.'], 400);
    }
    $dup = $pdo->prepare('SELECT schedule_id FROM schedules WHERE area = :area AND waste_type = :type AND collection_date = :date AND schedule_id <> :sid LIMIT 1');
    $dup->execute([':area' => $area, ':type' => $wasteType, ':date' => $date, ':sid' => $scheduleId]);
}
if ($dup->fetch()) {
    cn_json(['ok' => false, 'error' => 'Duplicate schedule blocked: A route already exists for this area, waste type, and date.'], 409);
}

if ($method === 'POST') {
    $ins = $pdo->prepare(
        'INSERT INTO schedules (area, waste_type, collection_day, collection_date, start_time, end_time, description, created_by)
         VALUES (:area, :type, :day, :date, :start, :end, :desc, :by)
         RETURNING schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time, description'
    );
    $ins->execute([
        ':area'  => $area,
        ':type'  => $wasteType,
        ':day'   => $day,
        ':date'  => $date,
        ':start' => $sTime,
        ':end'   => $eTime,
        ':desc'  => $desc !== '' ? $desc : null,
        ':by'    => $admin['user_id'],
    ]);
    $created = $ins->fetch();
    // Auto-generate upcoming reminders for active residents in this area
    cn_generate_collection_reminders($pdo);
    cn_json(['ok' => true, 'message' => 'Schedule created successfully.', 'schedule' => $created], 201);
}

$upd = $pdo->prepare(
    'UPDATE schedules
     SET area = :area, waste_type = :type, collection_day = :day, collection_date = :date,
         start_time = :start, end_time = :end, description = :desc
     WHERE schedule_id = :sid
     RETURNING schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time, description'
);
$upd->execute([
    ':area'  => $area,
    ':type'  => $wasteType,
    ':day'   => $day,
    ':date'  => $date,
    ':start' => $sTime,
    ':end'   => $eTime,
    ':desc'  => $desc !== '' ? $desc : null,
    ':sid'   => $scheduleId,
]);
$updated = $upd->fetch();
if (!$updated) {
    cn_json(['ok' => false, 'error' => 'Schedule not found.'], 404);
}
cn_json(['ok' => true, 'message' => 'Schedule updated successfully.', 'schedule' => $updated]);
