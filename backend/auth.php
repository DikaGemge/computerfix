<?php
// Dipakai semua endpoint: koneksi, session, dan pengecekan login / admin.
require_once __DIR__ . '/koneksi.php';
require_once __DIR__ . '/config.php';

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax'
    ]);
    session_start();
}

/* ---------- helper query (prepared statement) ---------- */

function dbJalankan(mysqli $conn, string $sql, string $tipe = '', array $param = []): mysqli_stmt
{
    $stmt = mysqli_prepare($conn, $sql);
    if (!$stmt) {
        throw new RuntimeException(mysqli_error($conn), mysqli_errno($conn));
    }
    if ($tipe !== '') {
        mysqli_stmt_bind_param($stmt, $tipe, ...$param);
    }
    if (!mysqli_stmt_execute($stmt)) {
        $kode  = mysqli_stmt_errno($stmt);
        $pesan = mysqli_stmt_error($stmt);
        mysqli_stmt_close($stmt);
        throw new RuntimeException($pesan, $kode);
    }
    return $stmt;
}

function dbSemua(mysqli $conn, string $sql, string $tipe = '', array $param = []): array
{
    $stmt = dbJalankan($conn, $sql, $tipe, $param);
    $res  = mysqli_stmt_get_result($stmt);
    $rows = $res ? mysqli_fetch_all($res, MYSQLI_ASSOC) : [];
    mysqli_stmt_close($stmt);
    return $rows;
}

function dbSatu(mysqli $conn, string $sql, string $tipe = '', array $param = []): ?array
{
    $rows = dbSemua($conn, $sql, $tipe, $param);
    return $rows[0] ?? null;
}

// INSERT / UPDATE / DELETE -> jumlah baris yang berubah
function dbUbah(mysqli $conn, string $sql, string $tipe = '', array $param = []): int
{
    $stmt = dbJalankan($conn, $sql, $tipe, $param);
    $n = mysqli_stmt_affected_rows($stmt);
    mysqli_stmt_close($stmt);
    return $n;
}

/* ---------- login & role ---------- */

// User yang sedang login. Data dibaca ulang dari database setiap request,
// jadi admin yang dicabut rolenya langsung kehilangan akses.
function userSekarang(mysqli $conn): ?array
{
    $id = (int)($_SESSION['user_id'] ?? 0);
    if ($id <= 0) {
        return null;
    }
    $u = dbSatu($conn, 'SELECT id, nama, email, role FROM users WHERE id = ?', 'i', [$id]);
    if (!$u) {
        unset($_SESSION['user_id']);
        return null;
    }
    $u['id'] = (int)$u['id'];
    return $u;
}

function wajibLogin(mysqli $conn): array
{
    $u = userSekarang($conn);
    if (!$u) {
        jsonOut(401, ['success' => false, 'message' => 'Silakan login terlebih dahulu.', 'perlu_login' => true]);
    }
    return $u;
}

function wajibAdmin(mysqli $conn): array
{
    $u = userSekarang($conn);
    if (!$u) {
        jsonOut(401, ['success' => false, 'message' => 'Silakan login terlebih dahulu.', 'perlu_login' => true]);
    }
    if ($u['role'] !== 'admin') {
        jsonOut(403, ['success' => false, 'message' => 'Halaman ini hanya untuk admin.']);
    }
    return $u;
}

function dataUserPublik(array $u): array
{
    return [
        'id'    => (int)$u['id'],
        'nama'  => $u['nama'],
        'email' => $u['email'],
        'role'  => $u['role']
    ];
}
