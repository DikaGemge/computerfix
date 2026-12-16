<?php
// GET ?tanggal=YYYY-MM-DD ->
//   terisi   : jam yang sudah penuh (booking dibatalkan tidak dihitung)
//   diproses : jam yang sedang ditahan user lain (belum dibayar)
//   milikku  : jam yang sedang ditahan user ini (kosong kalau tidak ada)
require_once __DIR__ . '/auth.php';
metodeHarus('GET');

$tanggal = $_GET['tanggal'] ?? '';
$date = DateTime::createFromFormat('!Y-m-d', $tanggal);

if (!$date || $date->format('Y-m-d') !== $tanggal) {
    jsonOut(400, ['success' => false, 'message' => 'Tanggal tidak valid.']);
}

$user = userSekarang($conn);
session_write_close(); // lepas kunci session supaya polling tidak saling menunggu
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Pragma: no-cache');

try {
    $rows = dbSemua(
        $conn,
        "SELECT jam FROM bookings WHERE tanggal = ? AND status <> 'dibatalkan'",
        's',
        [$tanggal]
    );

    $tahanan = dbSemua(
        $conn,
        'SELECT jam, user_id FROM slot_hold WHERE tanggal = ? AND expires_at > NOW()',
        's',
        [$tanggal]
    );
} catch (RuntimeException $e) {
    error_log('ComputerFix cek_jadwal error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Gagal membaca jadwal.']);
}

$terisi = [];
foreach ($rows as $r) {
    $terisi[] = substr($r['jam'], 0, 5);
}

$diproses = [];
$milikku  = '';
foreach ($tahanan as $t) {
    $jam = substr($t['jam'], 0, 5);
    if ($user && (int)$t['user_id'] === $user['id']) {
        $milikku = $jam;
    } else {
        $diproses[] = $jam;
    }
}

jsonOut(200, [
    'success'  => true,
    'tanggal'  => $tanggal,
    'terisi'   => $terisi,
    'diproses' => $diproses,
    'milikku'  => $milikku,
    'menit'    => DURASI_TAHAN_MENIT
]);