<?php
declare(strict_types=1);

// One-way sync: pulls live ScholarHub records from Supabase REST API into local XAMPP MySQL.
// Usage: C:\xampp\php\php.exe xampp-api\sync_from_supabase.php

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Run this sync script from the terminal or sync-mysql.bat.\n");
}

function loadEnvMap(array $paths): array {
    $values = [];
    foreach ($paths as $path) {
        if (!is_file($path)) continue;
        foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            $trimmed = trim((string)preg_replace('/^\xEF\xBB\xBF/', '', $line));
            if ($trimmed === '' || str_starts_with($trimmed, '#') || !str_contains($trimmed, '=')) continue;
            [$key, $val] = explode('=', $trimmed, 2);
            $key = trim($key);
            $val = trim(trim($val), "\"'");
            if ($key !== '' && $val !== '') $values[$key] = $val;
        }
    }
    return $values;
}

function cfg(array $env, array $keys, string $default = ''): string {
    foreach ($keys as $key) {
        $fromProcess = getenv($key);
        if (is_string($fromProcess) && trim($fromProcess) !== '') return trim($fromProcess);
        if (!empty($env[$key])) return trim((string)$env[$key]);
    }
    return $default;
}

function toMysqlDateTime(?string $iso): ?string {
    if ($iso === null || trim($iso) === '') return null;
    try {
        $dt = new DateTimeImmutable($iso);
        return $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    } catch (Throwable) {
        return null;
    }
}

function toMysqlDate(?string $iso): ?string {
    if ($iso === null || trim($iso) === '') return null;
    if (preg_match('/^\d{4}-\d{2}-\d{2}/', trim($iso), $m)) return $m[0];
    try {
        return (new DateTimeImmutable($iso))->format('Y-m-d');
    } catch (Throwable) {
        return null;
    }
}

function fetchSupabaseTable(string $baseUrl, string $serviceKey, string $table, string $order = ''): array {
    if (!function_exists('curl_init')) {
        throw new RuntimeException('PHP cURL extension is required. Enable extension=curl in php.ini.');
    }
    $allRows = [];
    $offset = 0;
    $pageSize = 500;
    while (true) {
        $url = rtrim($baseUrl, '/') . '/rest/v1/' . rawurlencode($table) . '?select=*';
        if ($order !== '') $url .= '&order=' . rawurlencode($order);
        $url .= '&limit=' . $pageSize . '&offset=' . $offset;

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'apikey: ' . $serviceKey,
                'Authorization: Bearer ' . $serviceKey,
                'Accept: application/json'
            ],
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 30
        ]);
        $raw = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) throw new RuntimeException("Supabase request failed on '$table': $err");
        $decoded = is_string($raw) ? json_decode($raw, true) : null;
        if ($status < 200 || $status >= 300 || !is_array($decoded)) {
            $msg = is_array($decoded) && !empty($decoded['message']) ? $decoded['message'] : "HTTP $status";
            throw new RuntimeException("Supabase error on '$table': $msg");
        }
        $allRows = array_merge($allRows, $decoded);
        if (count($decoded) < $pageSize) break;
        $offset += $pageSize;
    }
    return $allRows;
}

function ensureSyncColumn(PDO $pdo, string $table, string $column, string $definition): void {
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?');
    $stmt->execute([$table, $column]);
    if ((int)$stmt->fetchColumn() === 0) {
        $pdo->exec("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
    }
}

$rootDir = dirname(__DIR__);
$env = loadEnvMap([$rootDir . '/.env', $rootDir . '/.env.local']);
$supabaseUrl = cfg($env, ['SUPABASE_URL', 'VITE_SUPABASE_URL']);
$serviceKey = cfg($env, ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY']);

if ($supabaseUrl === '' || str_contains($supabaseUrl, 'your-project')) {
    fwrite(STDERR, "ERROR: Set VITE_SUPABASE_URL in .env before running sync.\n");
    exit(1);
}
if ($serviceKey === '' || str_contains($serviceKey, 'your-')) {
    fwrite(STDERR, "ERROR: Missing SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) in local .env / .env.local.\n");
    fwrite(STDERR, "Copy your Supabase Secret key from Supabase Dashboard -> Project Settings -> API Keys,\n");
    fwrite(STDERR, "and add this line ONLY to local .env (never commit it):\n");
    fwrite(STDERR, "  SUPABASE_SERVICE_ROLE_KEY=sb_secret_...\n");
    exit(1);
}

$dbHost = cfg($env, ['SCHOLAR_DB_HOST'], '127.0.0.1');
$dbPort = cfg($env, ['SCHOLAR_DB_PORT'], '3306');
$dbName = cfg($env, ['SCHOLAR_DB_NAME'], 'scholarship_hub');
$dbUser = cfg($env, ['SCHOLAR_DB_USER'], 'root');
$dbPass = cfg($env, ['SCHOLAR_DB_PASSWORD'], '');

try {
    $pdo = new PDO("mysql:host=$dbHost;port=$dbPort;dbname=$dbName;charset=utf8mb4", $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);
} catch (Throwable $e) {
    fwrite(STDERR, "ERROR: Could not connect to local MySQL ($dbHost:$dbPort/$dbName). Start MySQL in XAMPP first.\n");
    fwrite(STDERR, $e->getMessage() . "\n");
    exit(1);
}

echo "Connecting to Supabase: $supabaseUrl\n";
echo "Target local MySQL: $dbHost:$dbPort/$dbName\n\n";

ensureSyncColumn($pdo, 'users', 'supabase_id', 'VARCHAR(64) NULL UNIQUE');
ensureSyncColumn($pdo, 'users', 'import_category', 'VARCHAR(20) NULL');
ensureSyncColumn($pdo, 'users', 'imported_at', 'DATETIME NULL');
ensureSyncColumn($pdo, 'scholarships', 'supabase_id', 'BIGINT UNSIGNED NULL UNIQUE');
ensureSyncColumn($pdo, 'announcements', 'supabase_id', 'BIGINT UNSIGNED NULL UNIQUE');
ensureSyncColumn($pdo, 'help_requests', 'supabase_id', 'BIGINT UNSIGNED NULL UNIQUE');
ensureSyncColumn($pdo, 'user_notifications', 'supabase_id', 'VARCHAR(64) NULL UNIQUE');
ensureSyncColumn($pdo, 'pending_scholar_imports', 'supabase_id', 'BIGINT UNSIGNED NULL UNIQUE');

$pdo->exec("CREATE TABLE IF NOT EXISTS `academic_terms` (
    `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
    `term_key` varchar(120) NOT NULL,
    `academic_year` varchar(32) NOT NULL,
    `semester` varchar(40) NOT NULL,
    `fresh_start` tinyint(1) NOT NULL DEFAULT 1,
    `created_by` bigint(20) unsigned DEFAULT NULL,
    `created_at` timestamp NULL DEFAULT NULL,
    `updated_at` timestamp NULL DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `academic_terms_term_key_unique` (`term_key`),
    KEY `academic_terms_year_sem_idx` (`academic_year`,`semester`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
$pdo->exec("CREATE TABLE IF NOT EXISTS `new_scholar_records` (
    `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
    `academic_year` varchar(32) NOT NULL,
    `semester` varchar(40) NOT NULL DEFAULT 'First Semester',
    `email` varchar(255) NOT NULL,
    `name` varchar(255) NOT NULL,
    `first_name` varchar(255) DEFAULT NULL,
    `middle_name` varchar(255) DEFAULT NULL,
    `last_name` varchar(255) DEFAULT NULL,
    `phone` varchar(40) DEFAULT NULL,
    `sex` varchar(30) DEFAULT NULL,
    `purok` varchar(255) DEFAULT NULL,
    `barangay` varchar(255) DEFAULT NULL,
    `municipality` varchar(255) DEFAULT NULL,
    `school` varchar(255) DEFAULT NULL,
    `course` varchar(255) DEFAULT NULL,
    `year_level` varchar(255) DEFAULT NULL,
    `imported_by` bigint(20) unsigned DEFAULT NULL,
    `imported_at` datetime NOT NULL DEFAULT current_timestamp(),
    `created_at` timestamp NULL DEFAULT NULL,
    `updated_at` timestamp NULL DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `new_scholar_records_year_email_unique` (`academic_year`,`email`),
    KEY `new_scholar_records_year_idx` (`academic_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

try {
    $schools = fetchSupabaseTable($supabaseUrl, $serviceKey, 'schools', 'id.asc');
    $profiles = fetchSupabaseTable($supabaseUrl, $serviceKey, 'profiles', 'created_at.asc');
    $scholarships = fetchSupabaseTable($supabaseUrl, $serviceKey, 'scholarships', 'id.asc');
    $applications = fetchSupabaseTable($supabaseUrl, $serviceKey, 'applications', 'id.asc');
    $renewalDocs = fetchSupabaseTable($supabaseUrl, $serviceKey, 'renewal_documents', 'id.asc');
    $schedules = fetchSupabaseTable($supabaseUrl, $serviceKey, 'renewal_schedules', 'id.asc');
    $announcements = fetchSupabaseTable($supabaseUrl, $serviceKey, 'announcements', 'id.asc');
    $reactions = fetchSupabaseTable($supabaseUrl, $serviceKey, 'announcement_reactions', 'created_at.asc');
    $helpRequests = fetchSupabaseTable($supabaseUrl, $serviceKey, 'help_requests', 'id.asc');
    $termRecords = fetchSupabaseTable($supabaseUrl, $serviceKey, 'scholar_term_records', 'id.asc');
    $notifications = fetchSupabaseTable($supabaseUrl, $serviceKey, 'notifications', 'created_at.asc');
    $pendingImports = fetchSupabaseTable($supabaseUrl, $serviceKey, 'pending_scholar_imports', 'id.asc');
    try { $academicTerms = fetchSupabaseTable($supabaseUrl, $serviceKey, 'academic_terms', 'created_at.asc'); } catch (Throwable) { $academicTerms = []; }
    try { $newScholarRecords = fetchSupabaseTable($supabaseUrl, $serviceKey, 'new_scholar_records', 'id.asc'); } catch (Throwable) { $newScholarRecords = []; }
} catch (Throwable $e) {
    fwrite(STDERR, "ERROR fetching Supabase data: " . $e->getMessage() . "\n");
    exit(1);
}

$counts = [
    'schools' => 0, 'users' => 0, 'scholarships' => 0, 'applications' => 0,
    'renewal_documents' => 0, 'renewal_schedules' => 0, 'announcements' => 0,
    'announcement_reactions' => 0, 'help_requests' => 0, 'scholar_term_records' => 0,
    'user_notifications' => 0, 'pending_scholar_imports' => 0,
    'academic_terms' => 0, 'new_scholar_records' => 0
];

$pdo->beginTransaction();
try {
    // 1. Schools
    $schoolMap = [];
    $insSchool = $pdo->prepare('INSERT INTO schools (name, created_at, updated_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE updated_at = VALUES(updated_at)');
    foreach ($schools as $row) {
        $name = trim((string)($row['name'] ?? ''));
        if ($name === '') continue;
        $created = toMysqlDateTime($row['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $insSchool->execute([$name, $created, $created]);
        $counts['schools']++;
    }
    foreach ($pdo->query('SELECT id, name FROM schools')->fetchAll() as $s) {
        $schoolMap[$s['name']] = (int)$s['id'];
    }
    $resolveSchool = static function (?string $name) use (&$schoolMap, $pdo): ?int {
        $clean = trim((string)$name);
        if ($clean === '') return null;
        if (isset($schoolMap[$clean])) return $schoolMap[$clean];
        $stmt = $pdo->prepare('INSERT INTO schools (name, created_at, updated_at) VALUES (?, UTC_TIMESTAMP(), UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE updated_at = UTC_TIMESTAMP()');
        $stmt->execute([$clean]);
        $q = $pdo->prepare('SELECT id FROM schools WHERE name = ?');
        $q->execute([$clean]);
        $id = (int)$q->fetchColumn();
        if ($id) $schoolMap[$clean] = $id;
        return $id ?: null;
    };

    // 2. Profiles -> users
    $userMap = [];
    $findUserBySupa = $pdo->prepare('SELECT id FROM users WHERE supabase_id = ? LIMIT 1');
    $findUserByEmail = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1');
    $updUser = $pdo->prepare(
        'UPDATE users SET supabase_id=?, name=?, email=?, role=?, first_name=?, middle_name=?, last_name=?, phone=?, sex=?, birth_date=?, purok=?, barangay=?, municipality=?, school_id=?, year_level=?, course=?, graduated_at=?, import_category=?, imported_at=?, scholar_type=?, photo=?, bio=?, requirements_status=?, scholar_status=?, added_by_admin=?, updated_at=? WHERE id=?'
    );
    $insUser = $pdo->prepare(
        'INSERT INTO users (supabase_id, name, email, password, role, first_name, middle_name, last_name, phone, sex, birth_date, purok, barangay, municipality, school_id, year_level, course, graduated_at, import_category, imported_at, scholar_type, photo, bio, requirements_status, scholar_status, added_by_admin, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    foreach ($profiles as $p) {
        $supaId = (string)($p['id'] ?? '');
        $email = strtolower(trim((string)($p['email'] ?? '')));
        if ($supaId === '' || $email === '') continue;

        $findUserBySupa->execute([$supaId]);
        $localId = (int)$findUserBySupa->fetchColumn();
        if (!$localId) {
            $findUserByEmail->execute([$email]);
            $localId = (int)$findUserByEmail->fetchColumn();
        }

        $schoolId = $resolveSchool($p['school'] ?? null);
        $scholarType = (($p['scholarship_status'] ?? 'Non-Scholar') === 'Scholar') ? ($p['scholar_type'] ?? null) : null;
        $createdAt = toMysqlDateTime($p['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updatedAt = toMysqlDateTime($p['updated_at'] ?? null) ?: $createdAt;

        if ($localId) {
            $updUser->execute([
                $supaId,
                (string)($p['name'] ?? $email),
                $email,
                $p['role'] ?? 'user',
                $p['first_name'] ?? null,
                $p['middle_name'] ?? null,
                $p['last_name'] ?? null,
                $p['phone'] ?? null,
                $p['sex'] ?? null,
                toMysqlDate($p['birth_date'] ?? null),
                $p['purok'] ?? null,
                $p['barangay'] ?? null,
                $p['municipality'] ?? null,
                $schoolId,
                $p['year_level'] ?? null,
                $p['course'] ?? null,
                toMysqlDate($p['graduated_at'] ?? null),
                $p['import_category'] ?? null,
                toMysqlDateTime($p['imported_at'] ?? null),
                $scholarType,
                $p['photo'] ?? null,
                $p['bio'] ?? null,
                $p['requirements_status'] ?? 'Complete',
                $p['scholar_status'] ?? 'Active',
                !empty($p['added_by_admin']) ? 1 : 0,
                $updatedAt,
                $localId
            ]);
        } else {
            $insUser->execute([
                $supaId,
                (string)($p['name'] ?? $email),
                $email,
                password_hash(bin2hex(random_bytes(24)), PASSWORD_DEFAULT),
                $p['role'] ?? 'user',
                $p['first_name'] ?? null,
                $p['middle_name'] ?? null,
                $p['last_name'] ?? null,
                $p['phone'] ?? null,
                $p['sex'] ?? null,
                toMysqlDate($p['birth_date'] ?? null),
                $p['purok'] ?? null,
                $p['barangay'] ?? null,
                $p['municipality'] ?? null,
                $schoolId,
                $p['year_level'] ?? null,
                $p['course'] ?? null,
                toMysqlDate($p['graduated_at'] ?? null),
                $p['import_category'] ?? null,
                toMysqlDateTime($p['imported_at'] ?? null),
                $scholarType,
                $p['photo'] ?? null,
                $p['bio'] ?? null,
                $p['requirements_status'] ?? 'Complete',
                $p['scholar_status'] ?? 'Active',
                !empty($p['added_by_admin']) ? 1 : 0,
                $createdAt,
                $updatedAt
            ]);
            $localId = (int)$pdo->lastInsertId();
        }
        $userMap[$supaId] = $localId;
        $counts['users']++;
    }

    // 3. Scholarships
    $scholarshipMap = [];
    $findScholarship = $pdo->prepare('SELECT id FROM scholarships WHERE supabase_id = ? LIMIT 1');
    $insScholarship = $pdo->prepare('INSERT INTO scholarships (supabase_id, title, category, description, amount, deadline, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $updScholarship = $pdo->prepare('UPDATE scholarships SET title=?, category=?, description=?, amount=?, deadline=?, status=?, created_by=?, updated_at=? WHERE id=?');
    foreach ($scholarships as $s) {
        $supaId = (int)($s['id'] ?? 0);
        if (!$supaId) continue;
        $findScholarship->execute([$supaId]);
        $localId = (int)$findScholarship->fetchColumn();
        $createdBy = isset($s['created_by'], $userMap[(string)$s['created_by']]) ? $userMap[(string)$s['created_by']] : null;
        $created = toMysqlDateTime($s['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updated = toMysqlDateTime($s['updated_at'] ?? null) ?: $created;
        $deadline = toMysqlDateTime($s['deadline'] ?? null);
        if ($localId) {
            $updScholarship->execute([$s['title'] ?? '', $s['category'] ?? null, $s['description'] ?? null, $s['amount'] ?? null, $deadline, $s['status'] ?? 'Open', $createdBy, $updated, $localId]);
        } else {
            $insScholarship->execute([$supaId, $s['title'] ?? '', $s['category'] ?? null, $s['description'] ?? null, $s['amount'] ?? null, $deadline, $s['status'] ?? 'Open', $createdBy, $created, $updated]);
            $localId = (int)$pdo->lastInsertId();
        }
        $scholarshipMap[$supaId] = $localId;
        $counts['scholarships']++;
    }

    // 4. Applications
    $upsertApp = $pdo->prepare(
        'INSERT INTO applications (student_id, scholarship_id, status, submitted_at, reviewed_by, reviewed_at, reviewer_notes, gwa, household_income, statement, file_path, file_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE status=VALUES(status), submitted_at=VALUES(submitted_at), reviewed_by=VALUES(reviewed_by), reviewed_at=VALUES(reviewed_at), reviewer_notes=VALUES(reviewer_notes), gwa=VALUES(gwa), household_income=VALUES(household_income), statement=VALUES(statement), file_path=VALUES(file_path), file_name=VALUES(file_name), updated_at=VALUES(updated_at)'
    );
    foreach ($applications as $a) {
        $studentId = $userMap[(string)($a['student_id'] ?? '')] ?? 0;
        $scholarshipId = $scholarshipMap[(int)($a['scholarship_id'] ?? 0)] ?? 0;
        if (!$studentId || !$scholarshipId) continue;
        $reviewedBy = isset($a['reviewed_by'], $userMap[(string)$a['reviewed_by']]) ? $userMap[(string)$a['reviewed_by']] : null;
        $created = toMysqlDateTime($a['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updated = toMysqlDateTime($a['updated_at'] ?? null) ?: $created;
        $upsertApp->execute([
            $studentId, $scholarshipId, $a['status'] ?? 'Submitted', toMysqlDateTime($a['submitted_at'] ?? null),
            $reviewedBy, toMysqlDateTime($a['reviewed_at'] ?? null), $a['reviewer_notes'] ?? null,
            $a['gwa'] ?? null, $a['household_income'] ?? null, $a['statement'] ?? null,
            $a['file_path'] ?? null, $a['file_name'] ?? null, $created, $updated
        ]);
        $counts['applications']++;
    }

    // 5. Renewal documents
    $upsertDoc = $pdo->prepare(
        'INSERT INTO renewal_documents (student_id, document_type, academic_year, semester, file_path, file_name, file_size, status, reviewer_id, reviewer_notes, submitted_at, reviewed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE file_path=VALUES(file_path), file_name=VALUES(file_name), file_size=VALUES(file_size), status=VALUES(status), reviewer_id=VALUES(reviewer_id), reviewer_notes=VALUES(reviewer_notes), submitted_at=VALUES(submitted_at), reviewed_at=VALUES(reviewed_at), updated_at=VALUES(updated_at)'
    );
    foreach ($renewalDocs as $d) {
        $studentId = $userMap[(string)($d['student_id'] ?? '')] ?? 0;
        if (!$studentId) continue;
        $reviewerId = isset($d['reviewer_id'], $userMap[(string)$d['reviewer_id']]) ? $userMap[(string)$d['reviewer_id']] : null;
        $submitted = toMysqlDateTime($d['submitted_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $created = toMysqlDateTime($d['created_at'] ?? null) ?: $submitted;
        $updated = toMysqlDateTime($d['updated_at'] ?? null) ?: $created;
        $upsertDoc->execute([
            $studentId, $d['document_type'] ?? '', $d['academic_year'] ?? '2026-2027', $d['semester'] ?? '1st Semester',
            $d['file_url'] ?? '', $d['file_name'] ?? 'document', $d['file_size'] ?? null,
            $d['status'] ?? 'Pending', $reviewerId, $d['reviewer_notes'] ?? null,
            $submitted, toMysqlDateTime($d['reviewed_at'] ?? null), $created, $updated
        ]);
        $counts['renewal_documents']++;
    }

    // 6. Renewal schedules
    $upsertSched = $pdo->prepare(
        'INSERT INTO renewal_schedules (school_id, deadline_at, schedule_at, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE deadline_at=VALUES(deadline_at), schedule_at=VALUES(schedule_at), updated_by=VALUES(updated_by), updated_at=VALUES(updated_at)'
    );
    foreach ($schedules as $rs) {
        $schoolId = $resolveSchool($rs['school_name'] ?? null);
        if (!$schoolId) continue;
        $updatedBy = isset($rs['updated_by'], $userMap[(string)$rs['updated_by']]) ? $userMap[(string)$rs['updated_by']] : null;
        $created = toMysqlDateTime($rs['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updated = toMysqlDateTime($rs['updated_at'] ?? null) ?: $created;
        $upsertSched->execute([$schoolId, toMysqlDateTime($rs['deadline_at'] ?? null), toMysqlDateTime($rs['schedule_at'] ?? null), $updatedBy, $created, $updated]);
        $counts['renewal_schedules']++;
    }

    // 7. Announcements & reactions
    $annMap = [];
    $findAnn = $pdo->prepare('SELECT id FROM announcements WHERE supabase_id = ? LIMIT 1');
    $insAnn = $pdo->prepare('INSERT INTO announcements (supabase_id, author_id, message, category, target_school_id, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    $updAnn = $pdo->prepare('UPDATE announcements SET author_id=?, message=?, category=?, target_school_id=?, pinned=?, updated_at=? WHERE id=?');
    foreach ($announcements as $an) {
        $supaId = (int)($an['id'] ?? 0);
        if (!$supaId) continue;
        $findAnn->execute([$supaId]);
        $localId = (int)$findAnn->fetchColumn();
        $authorId = isset($an['author_id'], $userMap[(string)$an['author_id']]) ? $userMap[(string)$an['author_id']] : null;
        $schoolId = $resolveSchool($an['target_school'] ?? null);
        $created = toMysqlDateTime($an['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updated = toMysqlDateTime($an['updated_at'] ?? null) ?: $created;
        if ($localId) {
            $updAnn->execute([$authorId, $an['message'] ?? '', $an['category'] ?? 'General Advisory', $schoolId, !empty($an['pinned']) ? 1 : 0, $updated, $localId]);
        } else {
            $insAnn->execute([$supaId, $authorId, $an['message'] ?? '', $an['category'] ?? 'General Advisory', $schoolId, !empty($an['pinned']) ? 1 : 0, $created, $updated]);
            $localId = (int)$pdo->lastInsertId();
        }
        $annMap[$supaId] = $localId;
        $counts['announcements']++;
    }

    $upsertReaction = $pdo->prepare('INSERT INTO announcement_reactions (announcement_id, user_id, reaction, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE reaction=VALUES(reaction), updated_at=VALUES(updated_at)');
    foreach ($reactions as $rx) {
        $annId = $annMap[(int)($rx['announcement_id'] ?? 0)] ?? 0;
        $userId = $userMap[(string)($rx['user_id'] ?? '')] ?? 0;
        if (!$annId || !$userId) continue;
        $created = toMysqlDateTime($rx['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $upsertReaction->execute([$annId, $userId, $rx['reaction'] ?? 'like', $created, $created]);
        $counts['announcement_reactions']++;
    }

    // 8. Help requests
    $findHelp = $pdo->prepare('SELECT id FROM help_requests WHERE supabase_id = ? LIMIT 1');
    $insHelp = $pdo->prepare('INSERT INTO help_requests (supabase_id, student_id, subject, category, source, message, status, admin_reply, replied_by, replied_at, resolved_by, resolved_at, thread, internal_notes, archived_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $updHelp = $pdo->prepare('UPDATE help_requests SET student_id=?, subject=?, category=?, source=?, message=?, status=?, admin_reply=?, replied_by=?, replied_at=?, resolved_by=?, resolved_at=?, thread=?, internal_notes=?, archived_at=?, updated_at=? WHERE id=?');
    foreach ($helpRequests as $hr) {
        $supaId = (int)($hr['id'] ?? 0);
        $studentId = $userMap[(string)($hr['student_id'] ?? '')] ?? 0;
        if (!$supaId || !$studentId) continue;
        $findHelp->execute([$supaId]);
        $localId = (int)$findHelp->fetchColumn();
        $repliedBy = isset($hr['replied_by'], $userMap[(string)$hr['replied_by']]) ? $userMap[(string)$hr['replied_by']] : null;
        $resolvedBy = isset($hr['resolved_by'], $userMap[(string)$hr['resolved_by']]) ? $userMap[(string)$hr['resolved_by']] : null;
        $threadJson = is_string($hr['thread'] ?? null) ? $hr['thread'] : json_encode($hr['thread'] ?? [], JSON_UNESCAPED_UNICODE);
        $created = toMysqlDateTime($hr['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updated = toMysqlDateTime($hr['updated_at'] ?? null) ?: $created;
        if ($localId) {
            $updHelp->execute([$studentId, $hr['subject'] ?? '', $hr['category'] ?? 'General Concern', $hr['source'] ?? 'help-center', $hr['message'] ?? '', $hr['status'] ?? 'Pending', $hr['admin_reply'] ?? null, $repliedBy, toMysqlDateTime($hr['replied_at'] ?? null), $resolvedBy, toMysqlDateTime($hr['resolved_at'] ?? null), $threadJson, $hr['internal_notes'] ?? null, toMysqlDateTime($hr['archived_at'] ?? null), $updated, $localId]);
        } else {
            $insHelp->execute([$supaId, $studentId, $hr['subject'] ?? '', $hr['category'] ?? 'General Concern', $hr['source'] ?? 'help-center', $hr['message'] ?? '', $hr['status'] ?? 'Pending', $hr['admin_reply'] ?? null, $repliedBy, toMysqlDateTime($hr['replied_at'] ?? null), $resolvedBy, toMysqlDateTime($hr['resolved_at'] ?? null), $threadJson, $hr['internal_notes'] ?? null, toMysqlDateTime($hr['archived_at'] ?? null), $created, $updated]);
        }
        $counts['help_requests']++;
    }

    // 9. Scholar term records
    $upsertTerm = $pdo->prepare(
        'INSERT INTO scholar_term_records (student_id, academic_year, semester, school_id, year_level, course, scholar_type, is_new_this_term, scholar_status, requirements_status, graduated_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE school_id=VALUES(school_id), year_level=VALUES(year_level), course=VALUES(course), scholar_type=VALUES(scholar_type), is_new_this_term=VALUES(is_new_this_term), scholar_status=VALUES(scholar_status), requirements_status=VALUES(requirements_status), graduated_at=VALUES(graduated_at), updated_at=VALUES(updated_at)'
    );
    foreach ($termRecords as $tr) {
        $studentId = $userMap[(string)($tr['student_id'] ?? '')] ?? 0;
        if (!$studentId) continue;
        $schoolId = $resolveSchool($tr['school'] ?? null);
        $created = toMysqlDateTime($tr['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updated = toMysqlDateTime($tr['updated_at'] ?? null) ?: $created;
        $upsertTerm->execute([
            $studentId, $tr['academic_year'] ?? '', $tr['semester'] ?? '', $schoolId,
            $tr['year_level'] ?? null, $tr['course'] ?? null, $tr['scholar_type'] ?? 'New scholar',
            !empty($tr['is_new_this_term']) ? 1 : 0, $tr['scholar_status'] ?? 'Active',
            $tr['requirements_status'] ?? 'Complete', toMysqlDate($tr['graduated_at'] ?? null),
            $created, $updated
        ]);
        $counts['scholar_term_records']++;
    }

    // 10. Notifications -> user_notifications
    $findNotif = $pdo->prepare('SELECT id FROM user_notifications WHERE supabase_id = ? LIMIT 1');
    $insNotif = $pdo->prepare('INSERT INTO user_notifications (supabase_id, recipient_id, type, title, message, target_school_id, priority, read_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $updNotif = $pdo->prepare('UPDATE user_notifications SET read_at=?, updated_at=? WHERE id=?');
    foreach ($notifications as $n) {
        $supaId = (string)($n['id'] ?? '');
        $recipientId = $userMap[(string)($n['recipient_id'] ?? '')] ?? 0;
        if ($supaId === '' || !$recipientId) continue;
        $findNotif->execute([$supaId]);
        $localId = (int)$findNotif->fetchColumn();
        $readAt = toMysqlDateTime($n['read_at'] ?? null);
        $created = toMysqlDateTime($n['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        if ($localId) {
            $updNotif->execute([$readAt, gmdate('Y-m-d H:i:s'), $localId]);
        } else {
            $schoolId = $resolveSchool($n['target_school'] ?? null);
            $insNotif->execute([$supaId, $recipientId, $n['type'] ?? 'system', $n['title'] ?? '', $n['message'] ?? '', $schoolId, $n['priority'] ?? 'normal', $readAt, $created, $created]);
        }
        $counts['user_notifications']++;
    }

    // 11. Pending scholar imports
    $findImp = $pdo->prepare('SELECT id FROM pending_scholar_imports WHERE supabase_id = ? LIMIT 1');
    $insImp = $pdo->prepare('INSERT INTO pending_scholar_imports (supabase_id, created_by, name, email, first_name, middle_name, last_name, phone, sex, purok, barangay, municipality, school_id, course, year_level, status, reviewed_by, reviewed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $updImp = $pdo->prepare('UPDATE pending_scholar_imports SET status=?, reviewed_by=?, reviewed_at=?, updated_at=? WHERE id=?');
    foreach ($pendingImports as $imp) {
        $supaId = (int)($imp['id'] ?? 0);
        $createdBy = isset($imp['created_by'], $userMap[(string)$imp['created_by']]) ? $userMap[(string)$imp['created_by']] : 0;
        if (!$supaId || !$createdBy) continue;
        $findImp->execute([$supaId]);
        $localId = (int)$findImp->fetchColumn();
        $reviewedBy = isset($imp['reviewed_by'], $userMap[(string)$imp['reviewed_by']]) ? $userMap[(string)$imp['reviewed_by']] : null;
        $created = toMysqlDateTime($imp['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updated = toMysqlDateTime($imp['updated_at'] ?? null) ?: $created;
        if ($localId) {
            $updImp->execute([$imp['status'] ?? 'Pending', $reviewedBy, toMysqlDateTime($imp['reviewed_at'] ?? null), $updated, $localId]);
        } else {
            $insImp->execute([$supaId, $createdBy, $imp['name'] ?? '', $imp['email'] ?? '', $imp['first_name'] ?? null, $imp['middle_name'] ?? null, $imp['last_name'] ?? null, $imp['phone'] ?? null, $imp['sex'] ?? null, $imp['purok'] ?? null, $imp['barangay'] ?? null, $imp['municipality'] ?? null, $resolveSchool($imp['school'] ?? null), $imp['course'] ?? null, $imp['year_level'] ?? null, $imp['status'] ?? 'Pending', $reviewedBy, toMysqlDateTime($imp['reviewed_at'] ?? null), $created, $updated]);
        }
        $counts['pending_scholar_imports']++;
    }

    // 12. Academic terms metadata
    $upsertAcademicTerm = $pdo->prepare(
        'INSERT INTO academic_terms (term_key, academic_year, semester, fresh_start, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE fresh_start=VALUES(fresh_start), updated_at=VALUES(updated_at)'
    );
    foreach ($academicTerms as $at) {
        $tKey = trim((string)($at['term_key'] ?? ''));
        $aYear = trim((string)($at['academic_year'] ?? ''));
        $sem = trim((string)($at['semester'] ?? ''));
        if ($tKey === '' || $aYear === '' || $sem === '') continue;
        $createdBy = isset($at['created_by'], $userMap[(string)$at['created_by']]) ? $userMap[(string)$at['created_by']] : null;
        $created = toMysqlDateTime($at['created_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $updated = toMysqlDateTime($at['updated_at'] ?? null) ?: $created;
        $upsertAcademicTerm->execute([$tKey, $aYear, $sem, !empty($at['fresh_start']) ? 1 : 0, $createdBy, $created, $updated]);
        $counts['academic_terms']++;
    }

    // 13. First-Semester New Scholars permanent archive
    $upsertNewRecord = $pdo->prepare(
        'INSERT INTO new_scholar_records (academic_year, semester, email, name, first_name, middle_name, last_name, phone, sex, purok, barangay, municipality, school, course, year_level, imported_by, imported_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name=VALUES(name), first_name=VALUES(first_name), middle_name=VALUES(middle_name), last_name=VALUES(last_name), phone=VALUES(phone), sex=VALUES(sex), purok=VALUES(purok), barangay=VALUES(barangay), municipality=VALUES(municipality), school=VALUES(school), course=VALUES(course), year_level=VALUES(year_level), updated_at=VALUES(updated_at)'
    );
    foreach ($newScholarRecords as $ns) {
        $aYear = trim((string)($ns['academic_year'] ?? ''));
        $nsEmail = strtolower(trim((string)($ns['email'] ?? '')));
        if ($aYear === '' || $nsEmail === '') continue;
        $importedBy = isset($ns['imported_by'], $userMap[(string)$ns['imported_by']]) ? $userMap[(string)$ns['imported_by']] : null;
        $importedAt = toMysqlDateTime($ns['imported_at'] ?? null) ?: gmdate('Y-m-d H:i:s');
        $created = toMysqlDateTime($ns['created_at'] ?? null) ?: $importedAt;
        $updated = toMysqlDateTime($ns['updated_at'] ?? null) ?: $created;
        $upsertNewRecord->execute([
            $aYear, $ns['semester'] ?? 'First Semester', $nsEmail, $ns['name'] ?? $nsEmail,
            $ns['first_name'] ?? null, $ns['middle_name'] ?? null, $ns['last_name'] ?? null,
            $ns['phone'] ?? null, $ns['sex'] ?? null, $ns['purok'] ?? null,
            $ns['barangay'] ?? null, $ns['municipality'] ?? null, $ns['school'] ?? null,
            $ns['course'] ?? null, $ns['year_level'] ?? null, $importedBy, $importedAt, $created, $updated
        ]);
        $counts['new_scholar_records']++;
    }

    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, "ERROR saving synced rows into MySQL: " . $e->getMessage() . "\n");
    exit(1);
}

echo "Sync complete! Summary:\n";
foreach ($counts as $table => $count) {
    echo sprintf("  %-26s %d\n", $table . ':', $count);
}
