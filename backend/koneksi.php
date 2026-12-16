<?php

$host = "localhost";
$user = "root";
$password = "";
$database = "computerfix";
$port = 3306; // ganti kalau MySQL XAMPP-mu pakai port lain (lihat XAMPP Control Panel)

// Biar error database tidak jadi halaman fatal error
mysqli_report(MYSQLI_REPORT_OFF);

$conn = mysqli_connect($host, $user, $password, "", $port);

if (!$conn) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    die(json_encode([
        'success' => false,
        'message' => 'Koneksi database gagal. Pastikan MySQL di XAMPP sudah menyala. Detail: ' . mysqli_connect_error()
    ]));
}

mysqli_set_charset($conn, "utf8mb4");

// ---------- Siapkan database & tabel otomatis ----------
mysqli_query($conn, "CREATE DATABASE IF NOT EXISTS `$database`
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
mysqli_select_db($conn, $database);

// Database versi lama (belum ada role / user_id) dikosongkan sekali,
// sesuai keputusan: data uji coba tidak dipertahankan.
function kolomAda(mysqli $conn, string $tabel, string $kolom): bool
{
    $r = mysqli_query($conn, "SHOW COLUMNS FROM `$tabel` LIKE '$kolom'");
    return $r && mysqli_num_rows($r) > 0;
}

function tabelAda(mysqli $conn, string $tabel): bool
{
    $r = mysqli_query($conn, "SHOW TABLES LIKE '$tabel'");
    return $r && mysqli_num_rows($r) > 0;
}

$versiLama =
    (tabelAda($conn, 'users') && !kolomAda($conn, 'users', 'role')) ||
    (tabelAda($conn, 'bookings') && !kolomAda($conn, 'bookings', 'user_id'));

if ($versiLama) {
    mysqli_query($conn, "SET FOREIGN_KEY_CHECKS = 0");
    foreach (['slot_hold', 'stock_log', 'role_log', 'payments', 'booking_items', 'bookings', 'products', 'users'] as $t) {
        mysqli_query($conn, "DROP TABLE IF EXISTS `$t`");
    }
    mysqli_query($conn, "SET FOREIGN_KEY_CHECKS = 1");
}

mysqli_query($conn, "CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

mysqli_query($conn, "CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(20) NOT NULL PRIMARY KEY,
  nama VARCHAR(150) NOT NULL,
  kategori VARCHAR(80) NOT NULL,
  harga DECIMAL(12,2) NOT NULL,
  stok INT NOT NULL DEFAULT 0,
  deskripsi VARCHAR(255) NOT NULL DEFAULT '',
  gambar VARCHAR(150) NOT NULL DEFAULT '',
  urutan INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

// slot_kunci berisi 'YYYY-MM-DD HH:MM' selama booking aktif dan NULL kalau dibatalkan,
// jadi satu jam hanya bisa dipakai satu booking aktif, dan terbuka lagi setelah dibatalkan.
mysqli_query($conn, "CREATE TABLE IF NOT EXISTS bookings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_booking VARCHAR(20) NOT NULL UNIQUE,
  user_id INT UNSIGNED NOT NULL,
  nama VARCHAR(100) NOT NULL,
  no_hp VARCHAR(20) NOT NULL,
  catatan VARCHAR(500) NOT NULL DEFAULT '',
  tanggal DATE NOT NULL,
  jam TIME NOT NULL,
  slot_kunci VARCHAR(20) NULL UNIQUE,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
  biaya_booking DECIMAL(12,2) NOT NULL DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('dibayar','dikonfirmasi','selesai','dibatalkan') NOT NULL DEFAULT 'dibayar',
  dibayar_pada DATETIME NOT NULL,
  dikonfirmasi_pada DATETIME NULL,
  selesai_pada DATETIME NULL,
  dibatalkan_pada DATETIME NULL,
  dibatalkan_oleh INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_user (user_id),
  KEY idx_status (status),
  CONSTRAINT fk_booking_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

// Jam yang sedang dipilih user (belum dibayar). Selama belum kedaluwarsa, user lain
// melihat jam itu sebagai "Sedang diproses". Dihapus saat pembayaran selesai.
mysqli_query($conn, "CREATE TABLE IF NOT EXISTS slot_hold (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tanggal DATE NOT NULL,
  jam TIME NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  UNIQUE KEY uq_slot (tanggal, jam),
  KEY idx_user (user_id),
  CONSTRAINT fk_hold_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

mysqli_query($conn, "CREATE TABLE IF NOT EXISTS booking_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_booking VARCHAR(20) NOT NULL,
  nama VARCHAR(100) NOT NULL,
  product_id VARCHAR(20) NULL,
  nama_sparepart VARCHAR(150) NOT NULL,
  kategori VARCHAR(80) NOT NULL DEFAULT 'Sparepart',
  harga DECIMAL(12,2) NOT NULL,
  jumlah INT NOT NULL,
  KEY idx_kode (kode_booking),
  CONSTRAINT fk_item_booking FOREIGN KEY (kode_booking)
    REFERENCES bookings (kode_booking) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

mysqli_query($conn, "CREATE TABLE IF NOT EXISTS payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_pembayaran VARCHAR(24) NOT NULL UNIQUE,
  kode_booking VARCHAR(20) NOT NULL,
  metode VARCHAR(20) NOT NULL DEFAULT 'QRIS',
  jumlah DECIMAL(12,2) NOT NULL,
  status ENUM('berhasil','gagal') NOT NULL DEFAULT 'berhasil',
  dibayar_pada DATETIME NOT NULL,
  KEY idx_kode (kode_booking),
  CONSTRAINT fk_pay_booking FOREIGN KEY (kode_booking)
    REFERENCES bookings (kode_booking) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

// Catatan perubahan stok: siapa, kapan, sebelum -> sesudah
mysqli_query($conn, "CREATE TABLE IF NOT EXISTS stock_log (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id VARCHAR(20) NOT NULL,
  user_id INT UNSIGNED NULL,
  stok_sebelum INT NOT NULL,
  stok_sesudah INT NOT NULL,
  alasan ENUM('admin','booking','batal') NOT NULL,
  kode_booking VARCHAR(20) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_produk (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

// Catatan perubahan role: siapa mengubah role siapa
mysqli_query($conn, "CREATE TABLE IF NOT EXISTS role_log (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  target_id INT UNSIGNED NOT NULL,
  oleh_id INT UNSIGNED NOT NULL,
  role_lama ENUM('user','admin') NOT NULL,
  role_baru ENUM('user','admin') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

// Isi produk awal kalau tabel masih kosong
$cekProduk = mysqli_query($conn, "SELECT COUNT(*) AS n FROM products");
$jumlahProduk = $cekProduk ? (int)mysqli_fetch_assoc($cekProduk)['n'] : 1;

if ($jumlahProduk === 0) {
    $seed = require __DIR__ . '/data_produk.php';
    $stmt = mysqli_prepare(
        $conn,
        "INSERT INTO products (id, nama, kategori, harga, stok, deskripsi, gambar, urutan)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    foreach ($seed as $i => $p) {
        $urutan = $i + 1;
        mysqli_stmt_bind_param($stmt, 'sssdissi', $p[0], $p[1], $p[2], $p[3], $p[4], $p[5], $p[6], $urutan);
        mysqli_stmt_execute($stmt);
    }
    mysqli_stmt_close($stmt);
}