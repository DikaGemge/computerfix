<?php
// GET -> ringkasan untuk dashboard admin
require_once __DIR__ . '/auth.php';
metodeHarus('GET');

wajibAdmin($conn);

try {
    $hariIni = date('Y-m-d');

    $perluKonfirmasi = dbSatu($conn, "SELECT COUNT(*) AS n FROM bookings WHERE status = 'dibayar'");

    $jadwal = dbSemua(
        $conn,
        "SELECT kode_booking, nama, TIME_FORMAT(jam, '%H:%i') AS jam, status
         FROM bookings
         WHERE tanggal = ? AND status IN ('dibayar','dikonfirmasi')
         ORDER BY jam",
        's',
        [$hariIni]
    );

    $menipis = dbSemua(
        $conn,
        'SELECT id, nama, stok FROM products WHERE stok <= ? ORDER BY stok, nama',
        'i',
        [BATAS_STOK_MENIPIS]
    );

    $totalUser    = dbSatu($conn, 'SELECT COUNT(*) AS n FROM users');
    $totalSelesai = dbSatu($conn, "SELECT COUNT(*) AS n FROM bookings WHERE status = 'selesai'");

    jsonOut(200, [
        'success'          => true,
        'perlu_konfirmasi' => (int)$perluKonfirmasi['n'],
        'jadwal_hari_ini'  => $jadwal,
        'stok_menipis'     => $menipis,
        'batas_menipis'    => BATAS_STOK_MENIPIS,
        'total_user'       => (int)$totalUser['n'],
        'total_selesai'    => (int)$totalSelesai['n']
    ]);
} catch (RuntimeException $e) {
    error_log('ComputerFix dashboard error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Dashboard gagal dimuat.']);
}
