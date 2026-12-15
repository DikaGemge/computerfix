<?php
// GET  ?status=semua|dibayar|dikonfirmasi|selesai|dibatalkan&q=kata -> daftar booking
// POST {kode, aksi: konfirmasi|selesai|batal}                        -> ubah status
//
// Alur: dibayar -> dikonfirmasi -> selesai
//       dibayar / dikonfirmasi -> dibatalkan (stok kembali, jadwal terbuka lagi)
require_once __DIR__ . '/auth.php';

$admin = wajibAdmin($conn);

class AksiDitolak extends Exception
{
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $status = (string)($_GET['status'] ?? 'semua');
    $q      = trim((string)($_GET['q'] ?? ''));
    $valid  = ['dibayar', 'dikonfirmasi', 'selesai', 'dibatalkan'];

    $where = [];
    $tipe  = '';
    $param = [];

    if (in_array($status, $valid, true)) {
        $where[] = 'b.status = ?';
        $tipe   .= 's';
        $param[] = $status;
    }
    if ($q !== '') {
        $where[] = '(b.kode_booking LIKE ? OR b.nama LIKE ? OR u.email LIKE ?)';
        $tipe   .= 'sss';
        $like    = '%' . $q . '%';
        array_push($param, $like, $like, $like);
    }

    try {
        $rows = dbSemua(
            $conn,
            "SELECT b.kode_booking, b.nama, b.no_hp, b.catatan, b.tanggal,
                    TIME_FORMAT(b.jam, '%H:%i') AS jam,
                    b.subtotal, b.biaya_booking, b.total, b.status,
                    b.dibayar_pada, b.dikonfirmasi_pada, b.selesai_pada, b.dibatalkan_pada,
                    u.email AS email_akun, p.metode
             FROM bookings b
             JOIN users u ON u.id = b.user_id
             LEFT JOIN payments p ON p.kode_booking = b.kode_booking
             " . ($where ? 'WHERE ' . implode(' AND ', $where) : '') . "
             ORDER BY b.tanggal DESC, b.jam DESC
             LIMIT 300",
            $tipe,
            $param
        );

        $daftar = [];
        foreach ($rows as $r) {
            $r['items'] = [];
            $daftar[$r['kode_booking']] = $r;
        }

        if ($daftar) {
            $kodeList = array_keys($daftar);
            $ph       = implode(',', array_fill(0, count($kodeList), '?'));
            $items    = dbSemua(
                $conn,
                "SELECT kode_booking, nama_sparepart AS nama, harga, jumlah
                 FROM booking_items WHERE kode_booking IN ($ph)",
                str_repeat('s', count($kodeList)),
                $kodeList
            );
            foreach ($items as $it) {
                $daftar[$it['kode_booking']]['items'][] = [
                    'nama'   => $it['nama'],
                    'harga'  => $it['harga'],
                    'jumlah' => $it['jumlah']
                ];
            }
        }

        jsonOut(200, ['success' => true, 'booking' => array_values($daftar)]);
    } catch (RuntimeException $e) {
        error_log('ComputerFix admin_booking list error: ' . $e->getMessage());
        jsonOut(500, ['success' => false, 'message' => 'Daftar booking gagal dimuat.']);
    }
}

metodeHarus('POST');

$in   = inputJson();
$kode = trim((string)($in['kode'] ?? ''));
$aksi = (string)($in['aksi'] ?? '');

if (!kodeValid($kode) || !in_array($aksi, ['konfirmasi', 'selesai', 'batal'], true)) {
    jsonOut(422, ['success' => false, 'message' => 'Permintaan tidak valid.']);
}

try {
    mysqli_begin_transaction($conn);

    $b = dbSatu($conn, 'SELECT kode_booking, status FROM bookings WHERE kode_booking = ? FOR UPDATE', 's', [$kode]);
    if (!$b) {
        throw new AksiDitolak('Booking tidak ditemukan.');
    }

    $sekarang = date('Y-m-d H:i:s');

    if ($aksi === 'konfirmasi') {
        if ($b['status'] !== 'dibayar') {
            throw new AksiDitolak('Booking ini tidak bisa dikonfirmasi (status: ' . $b['status'] . ').');
        }
        dbUbah(
            $conn,
            "UPDATE bookings SET status = 'dikonfirmasi', dikonfirmasi_pada = ? WHERE kode_booking = ?",
            'ss',
            [$sekarang, $kode]
        );
        $pesan = 'Booking dikonfirmasi.';
    } elseif ($aksi === 'selesai') {
        if ($b['status'] !== 'dikonfirmasi') {
            throw new AksiDitolak('Booking harus dikonfirmasi dulu sebelum diselesaikan.');
        }
        dbUbah(
            $conn,
            "UPDATE bookings SET status = 'selesai', selesai_pada = ? WHERE kode_booking = ?",
            'ss',
            [$sekarang, $kode]
        );
        $pesan = 'Booking selesai.';
    } else {
        if (!in_array($b['status'], ['dibayar', 'dikonfirmasi'], true)) {
            throw new AksiDitolak('Booking ini tidak bisa dibatalkan (status: ' . $b['status'] . ').');
        }

        // status dibatalkan + slot_kunci NULL = jadwal terbuka lagi
        dbUbah(
            $conn,
            "UPDATE bookings
             SET status = 'dibatalkan', slot_kunci = NULL, dibatalkan_pada = ?, dibatalkan_oleh = ?
             WHERE kode_booking = ?",
            'sis',
            [$sekarang, $admin['id'], $kode]
        );

        // kembalikan stok
        $items = dbSemua(
            $conn,
            'SELECT product_id, jumlah FROM booking_items WHERE kode_booking = ? AND product_id IS NOT NULL ORDER BY product_id',
            's',
            [$kode]
        );
        foreach ($items as $it) {
            $p = dbSatu($conn, 'SELECT stok FROM products WHERE id = ? FOR UPDATE', 's', [$it['product_id']]);
            if (!$p) {
                continue;
            }
            $sebelum = (int)$p['stok'];
            $sesudah = $sebelum + (int)$it['jumlah'];
            dbUbah($conn, 'UPDATE products SET stok = ? WHERE id = ?', 'is', [$sesudah, $it['product_id']]);
            dbUbah(
                $conn,
                "INSERT INTO stock_log (product_id, user_id, stok_sebelum, stok_sesudah, alasan, kode_booking)
                 VALUES (?, ?, ?, ?, 'batal', ?)",
                'siiis',
                [$it['product_id'], $admin['id'], $sebelum, $sesudah, $kode]
            );
        }
        $pesan = 'Booking dibatalkan. Stok dan jadwal dikembalikan.';
    }

    mysqli_commit($conn);
    jsonOut(200, ['success' => true, 'message' => $pesan]);
} catch (AksiDitolak $e) {
    mysqli_rollback($conn);
    jsonOut(409, ['success' => false, 'message' => $e->getMessage()]);
} catch (Throwable $e) {
    mysqli_rollback($conn);
    error_log('ComputerFix admin_booking aksi error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Gagal memproses aksi.']);
}
