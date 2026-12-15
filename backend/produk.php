<?php
// GET -> daftar produk + stok (publik, dipakai halaman Sparepart dan Keranjang)
require_once __DIR__ . '/auth.php';
metodeHarus('GET');

try {
    $rows = dbSemua(
        $conn,
        'SELECT id, nama, kategori, harga, stok, deskripsi, gambar FROM products ORDER BY urutan, id'
    );
} catch (RuntimeException $e) {
    error_log('ComputerFix produk error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Gagal mengambil produk.']);
}

foreach ($rows as &$r) {
    $r['harga'] = (float)$r['harga'];
    $r['stok']  = (int)$r['stok'];
}
unset($r);

jsonOut(200, ['success' => true, 'produk' => $rows]);
