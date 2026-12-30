<?php
/**
 * GET /api/resident/schedules.php
 * Search & filter upcoming waste collection schedules.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/functions.php';

cn_bootstrap_api(false);
cn_require_method('GET');
cn_require_role('resident');
$pdo = cn_db();

$q    = trim((string) ($_GET['q'] ?? ''));
$area = trim((string) ($_GET['area'] ?? ''));
$type = trim((string) ($_GET['waste_type'] ?? ''));
$day  = trim((string) ($_GET['collection_day'] ?? ''));

$sql = 'SELECT schedule_id, area, waste_type, collection_day, collection_date, start_time, end_time, description
        FROM schedules
        WHERE collection_date >= CURRENT_DATE';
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
if ($day !== '' && in_array($day, CN_DAYS, true)) {
    $sql .= ' AND collection_day = :day';
    $params[':day'] = $day;
}

$sql .= ' ORDER BY collection_date ASC, start_time ASC';
$stmt = $pdo->prepare($sql);
$stmt->execute($params);

cn_json(['ok' => true, 'schedules' => $stmt->fetchAll()]);
