<?php
// POST {nama, email, password} -> buat akun baru (role selalu 'user') lalu langsung login
require_once __DIR__ . '/auth.php';
metodeHarus('POST');

$in       = inputJson();
$nama     = trim((string)($in['nama'] ?? ''));
$email    = strtolower(trim((string)($in['email'] ?? '')));
$password = (string)($in['password'] ?? '');

if ($nama === '' || mb_strlen($nama) > 100) {
    jsonOut(422, ['success' => false, 'message' => 'Nama wajib diisi, maksimal 100 karakter.']);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) {
    jsonOut(422, ['success' => false, 'message' => 'Format email tidak valid.']);
}
if (strlen($password) < 6 || strlen($password) > 72) {
    jsonOut(422, ['success' => false, 'message' => 'Password minimal 6 karakter.']);
}

try {
    $hash = password_hash($password, PASSWORD_DEFAULT);
    dbUbah(
        $conn,
        "INSERT INTO users (nama, email, password, role) VALUES (?, ?, ?, 'user')",
        'sss',
        [$nama, $email, $hash]
    );
    $id = (int)mysqli_insert_id($conn);
} catch (RuntimeException $e) {
    if ($e->getCode() === 1062) {
        jsonOut(409, ['success' => false, 'message' => 'Email ini sudah terdaftar. Silakan login.']);
    }
    error_log('ComputerFix register error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Gagal membuat akun.']);
}

session_regenerate_id(true);
$_SESSION['user_id'] = $id;

jsonOut(200, [
    'success' => true,
    'message' => 'Akun berhasil dibuat.',
    'user'    => ['id' => $id, 'nama' => $nama, 'email' => $email, 'role' => 'user']
]);
