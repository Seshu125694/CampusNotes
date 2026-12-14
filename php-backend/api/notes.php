<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';

$stmt = $pdo->query("
    SELECT n.id, n.title, n.file_type, n.download_count, s.code AS subject_code, d.code AS department_code
    FROM notes n
    JOIN subjects s ON s.id = n.subject_id
    JOIN departments d ON d.id = n.department_id
    WHERE n.status = 'approved'
    ORDER BY n.created_at DESC
");

echo json_encode(['notes' => $stmt->fetchAll()]);
