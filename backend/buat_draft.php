<?php
// POST {nama, no_hp, catatan, tanggal, jam, barang:[{id, jumlah}]}
// Membuat DRAFT pesanan di session (belum masuk database booking).
// Harga selalu diambil dari tabel products, bukan dari browser.
// Booking baru tersimpan, stok berkurang, dan jadwal terkunci saat user menekan Bayar.
require_once __DIR__ . '/auth.php';
metodeHarus('POST');

$user = wajibLogin($conn);
$in   = inputJson();

$nama    = trim((string)($in['nama'] ?? ''));
$noHp    = trim((string)($in['no_hp'] ?? ''));
$catatan = trim((string)($in['catatan'] ?? ''));
$tanggal = trim((string)($in['tanggal'] ?? ''));
$jam     = trim((string)($in['jam'] ?? ''));
$barang  = $in['barang'] ?? [];

function tolak(int $status, string $pesan): void
{
    jsonOut($status, ['success' => false, 'message' => $pesan]);
}

if ($nama === '' || mb_strlen($nama) > 100) {
    tolak(422, 'Nama wajib diisi, maksimal 100 karakter.');
}
if (!preg_match('/^[0-9+\-\s()]{8,20}$/', $noHp)) {
    tolak(422, 'Nomor HP tidak valid.');
}
if (mb_strlen($catatan) > 500) {
    tolak(422, 'Catatan maksimal 500 karakter.');
}

$date  = DateTime::createFromFormat('!Y-m-d', $tanggal);
$today = new DateTime('today');
if (!$date || $date->format('Y-m-d') !== $tanggal || $date < $today) {
    tolak(422, 'Tanggal booking tidak valid atau sudah lewat.');
}
if ((int)$date->format('N') > 5) {
    tolak(422, 'Booking hanya tersedia Senin sampai Jumat.');
}
if (!preg_match('/^(?:0[8-9]|1[0-9]|20):00$/', $jam)) {
    tolak(422, 'Jam booking harus pukul 08:00 sampai 20:00.');
}
if (!is_array($barang)) {
    tolak(422, 'Data barang tidak valid.');
}

// gabungkan barang yang sama, validasi jumlah
$diminta = [];
foreach ($barang as $b) {
    if (!is_array($b)) {
        tolak(422, 'Data barang tidak valid.');
    }
    $id     = trim((string)($b['id'] ?? ''));
    $jumlah = filter_var($b['jumlah'] ?? null, FILTER_VALIDATE_INT);
    if ($id === '' || strlen($id) > 20 || $jumlah === false || $jumlah < 1 || $jumlah > 99) {
        tolak(422, 'ID atau jumlah barang tidak valid.');
    }
    $diminta[$id] = ($diminta[$id] ?? 0) + $jumlah;
}

try {
    $items    = [];
    $subtotal = 0.0;

    foreach ($diminta as $id => $jumlah) {
        $p = dbSatu(
            $conn,
            'SELECT id, nama, kategori, harga, stok FROM products WHERE id = ?',
            's',
            [$id]
        );
        if (!$p) {
            tolak(422, 'Produk tidak ditemukan. Hapus dari keranjang lalu pilih ulang.');
        }
        if ((int)$p['stok'] < $jumlah) {
            tolak(409, 'Stok ' . $p['nama'] . ' tinggal ' . (int)$p['stok'] . ' unit. Kurangi jumlah di keranjang.');
        }
        $harga = (float)$p['harga'];
        $subtotal += $harga * $jumlah;
        $items[] = [
            'id'       => $p['id'],
            'nama'     => $p['nama'],
            'kategori' => $p['kategori'],
            'harga'    => $harga,
            'jumlah'   => $jumlah
        ];
    }

    // jam ditahan untuk user ini (atau diperpanjang kalau sudah ditahan olehnya).
    // Ditolak kalau jam sudah penuh atau sedang diproses user lain.
    $alasan = tahanSlot($conn, $user['id'], $tanggal, $jam);
    if ($alasan !== null) {
        tolak(409, $alasan);
    }
} catch (RuntimeException $e) {
    error_log('ComputerFix draft error: ' . $e->getMessage());
    tolak(500, 'Gagal menyiapkan pembayaran. Periksa database dan koneksi.');
}

$biaya = (float)BIAYA_BOOKING;

$_SESSION['draft'] = [
    'nama'     => $nama,
    'no_hp'    => $noHp,
    'catatan'  => $catatan,
    'tanggal'  => $tanggal,
    'jam'      => $jam,
    'items'    => $items,
    'subtotal' => $subtotal,
    'biaya'    => $biaya,
    'total'    => $subtotal + $biaya
];

jsonOut(200, ['success' => true, 'message' => 'Silakan lanjut ke pembayaran.']);
