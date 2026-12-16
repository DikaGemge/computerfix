<?php
// POST {tanggal, jam}  -> tahan jam itu untuk user yang login (user lain melihat "Sedang diproses")
// POST {lepas: true}   -> lepas jam yang sedang ditahan user ini
require_once __DIR__ . '/auth.php';
metodeHarus('POST');

$user = wajibLogin($conn);
$in   = inputJson();

try {
    if (!empty($in['lepas'])) {
        lepasSlot($conn, $user['id']);
        jsonOut(200, ['success' => true]);
    }

    $tanggal = trim((string)($in['tanggal'] ?? ''));
    $jam     = trim((string)($in['jam'] ?? ''));

    $date  = DateTime::createFromFormat('!Y-m-d', $tanggal);
    $today = new DateTime('today');
    if (!$date || $date->format('Y-m-d') !== $tanggal || $date < $today) {
        jsonOut(422, ['success' => false, 'message' => 'Tanggal booking tidak valid atau sudah lewat.']);
    }
    if ((int)$date->format('N') > 5) {
        jsonOut(422, ['success' => false, 'message' => 'Booking hanya tersedia Senin sampai Jumat.']);
    }
    if (!preg_match('/^(?:0[8-9]|1[0-9]|20):00$/', $jam)) {
        jsonOut(422, ['success' => false, 'message' => 'Jam booking harus pukul 08:00 sampai 20:00.']);
    }

    $pesan = tahanSlot($conn, $user['id'], $tanggal, $jam);
    if ($pesan !== null) {
        jsonOut(409, ['success' => false, 'message' => $pesan]);
    }

    jsonOut(200, ['success' => true, 'menit' => DURASI_TAHAN_MENIT]);
} catch (RuntimeException $e) {
    error_log('ComputerFix tahan_jadwal error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Gagal memilih jam. Periksa database dan koneksi.']);
}
