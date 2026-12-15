<?php
// POST {email, password} -> login, buat session
require_once __DIR__ . '/auth.php';
metodeHarus('POST');

$in       = inputJson();
$email    = strtolower(trim((string)($in['email'] ?? '')));
$password = (string)($in['password'] ?? '');

if ($email === '' || $password === '') {
    jsonOut(422, ['success' => false, 'message' => 'Email dan password wajib diisi.']);
}

try {
    $u = dbSatu($conn, 'SELECT id, nama, email, password, role FROM users WHERE email = ?', 's', [$email]);
} catch (RuntimeException $e) {
    error_log('ComputerFix login error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Gagal memeriksa akun.']);
}

if (!$u || !password_verify($password, $u['password'])) {
    jsonOut(401, ['success' => false, 'message' => 'Email atau password salah.']);
}

session_regenerate_id(true);
$_SESSION['user_id'] = (int)$u['id'];

jsonOut(200, [
    'success' => true,
    'message' => 'Login berhasil.',
    'user'    => dataUserPublik($u)
]);
