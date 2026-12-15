<?php
// GET                      -> daftar produk + stok
// POST {id, delta}         -> tambah / kurangi stok (mis. +1, -1, +5)
// POST {id, stok}          -> isi stok langsung dengan angka tertentu
require_once __DIR__ . '/auth.php';

$admin = wajibAdmin($conn);

const STOK_MAKS = 9999;

class StokDitolak extends Exception
{
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $rows = dbSemua(
            $conn,
            'SELECT id, nama, kategori, harga, stok, gambar FROM products ORDER BY urutan, id'
        );
        foreach ($rows as &$r) {
            $r['harga'] = (float)$r['harga'];
            $r['stok']  = (int)$r['stok'];
        }
        unset($r);
        jsonOut(200, ['success' => true, 'produk' => $rows, 'batas_menipis' => BATAS_STOK_MENIPIS]);
    } catch (RuntimeException $e) {
        error_log('ComputerFix admin_stok list error: ' . $e->getMessage());
        jsonOut(500, ['success' => false, 'message' => 'Daftar stok gagal dimuat.']);
    }
}

metodeHarus('POST');

$in = inputJson();
$id = trim((string)($in['id'] ?? ''));

if ($id === '' || strlen($id) > 20) {
    jsonOut(422, ['success' => false, 'message' => 'Produk tidak valid.']);
}

$pakaiDelta = array_key_exists('delta', $in);
$pakaiSet   = array_key_exists('stok', $in);

if ($pakaiDelta === $pakaiSet) {
    jsonOut(422, ['success' => false, 'message' => 'Kirim salah satu: delta atau stok.']);
}

$angka = filter_var($pakaiDelta ? $in['delta'] : $in['stok'], FILTER_VALIDATE_INT);
if ($angka === false) {
    jsonOut(422, ['success' => false, 'message' => 'Angka stok harus bilangan bulat.']);
}

try {
    mysqli_begin_transaction($conn);

    $p = dbSatu($conn, 'SELECT id, stok FROM products WHERE id = ? FOR UPDATE', 's', [$id]);
    if (!$p) {
        throw new StokDitolak('Produk tidak ditemukan.');
    }

    $sebelum = (int)$p['stok'];
    $sesudah = $pakaiDelta ? $sebelum + $angka : $angka;

    if ($sesudah < 0) {
        throw new StokDitolak('Stok tidak boleh kurang dari 0.');
    }
    if ($sesudah > STOK_MAKS) {
        throw new StokDitolak('Stok maksimal ' . STOK_MAKS . ' unit.');
    }

    if ($sesudah !== $sebelum) {
        dbUbah($conn, 'UPDATE products SET stok = ? WHERE id = ?', 'is', [$sesudah, $id]);
        dbUbah(
            $conn,
            "INSERT INTO stock_log (product_id, user_id, stok_sebelum, stok_sesudah, alasan)
             VALUES (?, ?, ?, ?, 'admin')",
            'siii',
            [$id, $admin['id'], $sebelum, $sesudah]
        );
    }

    mysqli_commit($conn);
    jsonOut(200, ['success' => true, 'id' => $id, 'stok' => $sesudah]);
} catch (StokDitolak $e) {
    mysqli_rollback($conn);
    jsonOut(409, ['success' => false, 'message' => $e->getMessage()]);
} catch (Throwable $e) {
    mysqli_rollback($conn);
    error_log('ComputerFix admin_stok ubah error: ' . $e->getMessage());
    jsonOut(500, ['success' => false, 'message' => 'Gagal mengubah stok.']);
}
