<?php
// GET ?tanggal=YYYY-MM-DD -> jam yang sudah terisi (booking dibatalkan tidak dihitung)
require_once __DIR__ . '/auth.php';
metodeHarus('GET');

$tanggal = $_GET['tanggal'] ?? '';
$date = DateTime::createFromFormat('!Y-m-d', $tanggal);

if (!$date || $date->format('Y-m-d') !== $tanggal) {
    jsonOut(400, ['success' => false, 'message' => 'Tanggal tidak valid.']);
}

try {
    $rows = dbSemua(
        $conn,
        "SELECT jam FROM bookings WHERE tanggal = ? AND status <> 'dibatalkan'",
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

jsonOut(200, ['success' => true, 'tanggal' => $tanggal, 'terisi' => $terisi]);
