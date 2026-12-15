<?php
// GET ?role=semua|admin|user&q=kata -> daftar semua pengguna
// POST {id, role: admin|user}       -> jadikan admin / cabut admin
//
// Pengaman: hanya admin; tidak bisa mengubah akun sendiri; minimal satu admin tersisa;
// semua perubahan dicatat di tabel role_log.
require_once __DIR__ . '/auth.php';

$admin = wajibAdmin($conn);

class RoleDitolak extends Exception
{
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $role = (string)($_GET['role'] ?? 'semua');
    $q    = trim((string)($_GET['q'] ?? ''));

    $where = [];
    $tipe  = '';
    $param = [];

    if (in_array($role, ['admin', 'user'], true)) {
        $where[] = 'u.role = ?';
        $tipe   .= 's';
        $param[] = $role;
    }
    if ($q !== '') {
        $where[] = '(u.nama LIKE ? OR u.email LIKE ?)';
        $tipe   .= 'ss';
        $like    = '%' . $q . '%';
        array_push($param, $like, $like);
    }

    try {
        $rows = dbSemua(
            $conn,
            "SELECT u.id, u.nama, u.email, u.role, u.created_at,
                    (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS jumlah_booking
             FROM users u
             " . ($where ? 'WHERE ' . implode(' AND ', $where) : '') . "
             ORDER BY u.created_at DESC, u.id DESC",
            $tipe,
            $param
        );
        foreach ($rows as &$r) {
            $r['id']             = (int)$r['id'];
            $r['jumlah_booking'] = (int)$r['jumlah_booking'];
            $r['akun_sendiri']   = $r['id'] === $admin['id'];
        }
        unset($r);
        jsonOut(200, ['success' => true, 'pengguna' => $rows]);
    } catch (RuntimeException $e) {
        error_log('ComputerFix admin_pengguna list error: ' . $e->getMessage());
        jsonOut(500, ['success' => false, 'message' => 'Daftar pengguna gagal dimuat.']);
    }
}

metodeHarus('POST');

$in   = inputJson();
$id   = filter_var($in['id'] ?? null, FILTER_VALIDATE_INT);
$role = (string)($in['role'] ?? '');

if ($id === false || $id < 1 || !in_array($role, ['admin', 'user'], true)) {
    jsonOut(422, ['success' => false, 'message' => 'Permintaan tidak valid.']);
}

try {
    mysqli_begin_transaction($conn);

    if ($id === $admin['id']) {
        throw new RoleDitolak('Kamu tidak bisa mengubah role akunmu sendiri.');
    }

    $target = dbSatu($conn, 'SELECT id, nama, role FROM users WHERE id = ? FOR UPDATE', 'i', [$id]);
    if (!$target) {
        throw new RoleDitolak('Pengguna tidak ditemukan.');
    }
    if ($target['role'] === $role) {
        throw new RoleDitolak('Role pengguna ini sudah ' . $role . '.');
    }

    // minimal satu admin harus tersisa
    if ($role === 'user') {
        $jumlahAdmin = dbSatu($conn, "SELECT COUNT(*) AS n FROM users WHERE role = 'admin'");
        if ((int)$jumlahAdmin['n'] <= 1) {
            throw new RoleDitolak('Admin terakhir tidak bisa dicabut.');
        }
    }

    dbUbah($conn, 'UPDATE users SET role = ? WHERE id = ?', 'si', [$role, $id]);
    dbUbah(
        $conn,
        'INSERT INTO role_log (target_id, oleh_id, role_lama, role_baru) VALUES (?, ?, ?, ?)',
        'iiss',
        [$id, $admin['id'], $target['role'], $role]
    );

    mysqli_commit($conn);
    jsonOut(200, [
        'success' => true,
        'message' => $role === 'admin'
            ? $target['nama'] . ' sekarang menjadi admin.'
            : 'Hak admin ' . $target['nama'] . ' sudah dicabut.'
    ]);
} catch (RoleDitolak $e) {
    mysqli_rollback($conn);
    jsonOut(409, ['success' => false, 'message' => $e->getMessage()]);
} catch (Throwable $e) {
    mysqli_rollback($conn);
    error_log('ComputerFix admin_pengguna role error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Gagal mengubah role.']);
}
