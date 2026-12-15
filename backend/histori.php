<?php
// GET -> riwayat booking milik user yang sedang login (user lain tidak bisa melihatnya).
require_once __DIR__ . '/auth.php';
metodeHarus('GET');

$user = wajibLogin($conn);

try {
    $rows = dbSemua(
        $conn,
        "SELECT b.kode_booking, b.nama, b.tanggal, TIME_FORMAT(b.jam, '%H:%i') AS jam,
                b.subtotal, b.biaya_booking, b.total, b.status,
                b.dibayar_pada, b.dikonfirmasi_pada, b.selesai_pada, b.dibatalkan_pada,
                p.kode_pembayaran, p.metode
         FROM bookings b
         LEFT JOIN payments p ON p.kode_booking = b.kode_booking
         WHERE b.user_id = ?
         ORDER BY b.created_at DESC, b.id DESC",
        'i',
        [$user['id']]
    );

    $histori = [];
    foreach ($rows as $r) {
        $r['items'] = [];
        $histori[$r['kode_booking']] = $r;
    }

    if ($histori) {
        $kodeList = array_keys($histori);
        $ph       = implode(',', array_fill(0, count($kodeList), '?'));
        $items    = dbSemua(
            $conn,
            "SELECT kode_booking, nama_sparepart AS nama, harga, jumlah
             FROM booking_items WHERE kode_booking IN ($ph)",
            str_repeat('s', count($kodeList)),
            $kodeList
        );
        foreach ($items as $it) {
            $histori[$it['kode_booking']]['items'][] = [
                'nama'   => $it['nama'],
                'harga'  => $it['harga'],
                'jumlah' => $it['jumlah']
            ];
        }
    }

    jsonOut(200, [
        'success'  => true,
        'merchant' => NAMA_MERCHANT,
        'nmid'     => NMID,
        'histori'  => array_values($histori)
    ]);
} catch (RuntimeException $e) {
    error_log('ComputerFix histori error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Histori gagal dimuat.']);
}
