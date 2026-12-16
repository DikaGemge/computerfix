<?php
// POST {metode, no_ewallet} -> bayar draft pesanan.
// Di sinilah booking BARU tersimpan: stok berkurang dan jadwal terkunci.
// Siapa yang menekan Bayar lebih dulu, dia yang dapat jadwal / stok terakhir.
//
// CATATAN: ini simulasi. Untuk pembayaran asli, langkah di bawah harus dijalankan
// oleh webhook payment gateway (Midtrans, Xendit, dll), bukan tombol di browser.
// Kalau jadwal/stok ternyata sudah diambil orang lain, di gateway asli perlu refund otomatis.
require_once __DIR__ . '/auth.php';
metodeHarus('POST');

$user  = wajibLogin($conn);
$in    = inputJson();
$draft = $_SESSION['draft'] ?? null;

if (!is_array($draft)) {
    jsonOut(404, ['success' => false, 'message' => 'Tidak ada pesanan yang menunggu pembayaran.']);
}

$metodeKey = strtolower(trim((string)($in['metode'] ?? 'qris')));
$noEwallet = preg_replace('/[\s\-]/', '', (string)($in['no_ewallet'] ?? ''));

$daftarMetode = [
    'qris'      => 'QRIS',
    'dana'      => 'DANA',
    'gopay'     => 'GoPay',
    'shopeepay' => 'ShopeePay'
];

if (!isset($daftarMetode[$metodeKey])) {
    jsonOut(422, ['success' => false, 'message' => 'Metode pembayaran tidak valid.']);
}
$metode = $daftarMetode[$metodeKey];

if ($metodeKey !== 'qris' && !preg_match('/^(\+62|62|0)8[0-9]{8,12}$/', $noEwallet)) {
    jsonOut(422, ['success' => false, 'message' => 'Nomor ' . $metode . ' tidak valid.']);
}

class PembayaranDitolak extends Exception
{
}

try {
    mysqli_begin_transaction($conn);

    // 1) kunci baris produk (urut berdasarkan id supaya tidak saling menunggu), cek stok, hitung ulang harga
    $items = $draft['items'];
    usort($items, function ($a, $b) {
        return strcmp($a['id'], $b['id']);
    });

    $subtotal  = 0.0;
    $itemFinal = [];
    $stokLama  = [];

    foreach ($items as $it) {
        $p = dbSatu(
            $conn,
            'SELECT id, nama, kategori, harga, stok FROM products WHERE id = ? FOR UPDATE',
            's',
            [$it['id']]
        );
        if (!$p) {
            throw new PembayaranDitolak('Produk ' . $it['nama'] . ' sudah tidak tersedia. Silakan pilih ulang.');
        }
        if ((int)$p['stok'] < (int)$it['jumlah']) {
            throw new PembayaranDitolak(
                'Stok ' . $p['nama'] . ' baru saja diambil orang lain (sisa ' . (int)$p['stok'] . '). Silakan pilih ulang.'
            );
        }
        $harga     = (float)$p['harga'];
        $subtotal += $harga * (int)$it['jumlah'];
        $stokLama[$p['id']] = (int)$p['stok'];
        $itemFinal[] = [
            'id'       => $p['id'],
            'nama'     => $p['nama'],
            'kategori' => $p['kategori'],
            'harga'    => $harga,
            'jumlah'   => (int)$it['jumlah']
        ];
    }

    $biaya = (float)BIAYA_BOOKING;
    $total = $subtotal + $biaya;

    // 2) simpan booking. slot_kunci UNIQUE menolak jadwal yang sudah diambil orang lain
    $sekarang    = date('Y-m-d H:i:s');
    $kodeBooking = 'CF-' . date('ymd') . strtoupper(bin2hex(random_bytes(3)));
    $jamDb       = $draft['jam'] . ':00';
    $slot        = $draft['tanggal'] . ' ' . $draft['jam'];

    // jam yang sedang ditahan user lain tidak boleh dibayar oleh user ini
    $tahan = dbSatu(
        $conn,
        'SELECT user_id FROM slot_hold WHERE tanggal = ? AND jam = ? AND expires_at > NOW() FOR UPDATE',
        'ss',
        [$draft['tanggal'], $jamDb]
    );
    if ($tahan && (int)$tahan['user_id'] !== $user['id']) {
        throw new PembayaranDitolak('Jam ini sedang diproses pengguna lain. Silakan pilih jam lain.');
    }

    try {
        dbUbah(
            $conn,
            "INSERT INTO bookings
             (kode_booking, user_id, nama, no_hp, catatan, tanggal, jam, slot_kunci,
              subtotal, biaya_booking, total, status, dibayar_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'dibayar', ?)",
            'sissssssddds',
            [
                $kodeBooking, $user['id'], $draft['nama'], $draft['no_hp'], $draft['catatan'],
                $draft['tanggal'], $jamDb, $slot, $subtotal, $biaya, $total, $sekarang
            ]
        );
    } catch (RuntimeException $e) {
        if ($e->getCode() === 1062) {
            throw new PembayaranDitolak('Jadwal baru saja diambil orang lain. Silakan pilih jam lain.');
        }
        throw $e;
    }

    // jam sudah resmi terisi, tahanannya tidak diperlukan lagi (jam berubah jadi "Penuh")
    dbUbah($conn, 'DELETE FROM slot_hold WHERE tanggal = ? AND jam = ?', 'ss', [$draft['tanggal'], $jamDb]);
    lepasSlot($conn, $user['id']);

    // 3) item, kurangi stok, catat log stok
    foreach ($itemFinal as $it) {
        dbUbah(
            $conn,
            'INSERT INTO booking_items (kode_booking, nama, product_id, nama_sparepart, kategori, harga, jumlah)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            'sssssdi',
            [$kodeBooking, $draft['nama'], $it['id'], $it['nama'], $it['kategori'], $it['harga'], $it['jumlah']]
        );

        $sebelum = $stokLama[$it['id']];
        $sesudah = $sebelum - $it['jumlah'];

        dbUbah($conn, 'UPDATE products SET stok = ? WHERE id = ?', 'is', [$sesudah, $it['id']]);
        dbUbah(
            $conn,
            "INSERT INTO stock_log (product_id, user_id, stok_sebelum, stok_sesudah, alasan, kode_booking)
             VALUES (?, ?, ?, ?, 'booking', ?)",
            'siiis',
            [$it['id'], $user['id'], $sebelum, $sesudah, $kodeBooking]
        );
    }

    // 4) catat pembayaran
    $kodeBayar = 'PAY-' . date('ymd') . strtoupper(bin2hex(random_bytes(4)));
    dbUbah(
        $conn,
        "INSERT INTO payments (kode_pembayaran, kode_booking, metode, jumlah, status, dibayar_pada)
         VALUES (?, ?, ?, ?, 'berhasil', ?)",
        'sssds',
        [$kodeBayar, $kodeBooking, $metode, $total, $sekarang]
    );

    mysqli_commit($conn);
    unset($_SESSION['draft']);

    jsonOut(200, [
        'success'         => true,
        'message'         => 'Pembayaran berhasil.',
        'kode_booking'    => $kodeBooking,
        'kode_pembayaran' => $kodeBayar,
        'metode'          => $metode
    ]);
} catch (PembayaranDitolak $e) {
    mysqli_rollback($conn);
    jsonOut(409, ['success' => false, 'message' => $e->getMessage()]);
} catch (Throwable $e) {
    mysqli_rollback($conn);
    error_log('ComputerFix payment error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Pembayaran gagal diproses.']);
}
