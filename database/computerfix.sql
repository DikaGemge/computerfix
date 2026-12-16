-- =========================================================
-- ComputerFix - struktur database lengkap (versi dengan login, admin, stok)
--
-- Database dan tabel sebenarnya dibuat OTOMATIS oleh backend/koneksi.php.
-- File ini hanya untuk jaga-jaga / kalau mau mengosongkan database manual:
--   C:\xampp\mysql\bin\mysql -u root < database\computerfix.sql
--
-- PERHATIAN: file ini MENGHAPUS semua tabel lama lalu membuat ulang dari nol.
-- =========================================================

CREATE DATABASE IF NOT EXISTS computerfix CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE computerfix;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS slot_hold;
DROP TABLE IF EXISTS stock_log;
DROP TABLE IF EXISTS role_log;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS booking_items;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE products (
  id VARCHAR(20) NOT NULL PRIMARY KEY,
  nama VARCHAR(150) NOT NULL,
  kategori VARCHAR(80) NOT NULL,
  harga DECIMAL(12,2) NOT NULL,
  stok INT NOT NULL DEFAULT 0,
  deskripsi VARCHAR(255) NOT NULL DEFAULT '',
  gambar VARCHAR(150) NOT NULL DEFAULT '',
  urutan INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE bookings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_booking VARCHAR(20) NOT NULL UNIQUE,
  user_id INT UNSIGNED NOT NULL,
  nama VARCHAR(100) NOT NULL,
  no_hp VARCHAR(20) NOT NULL,
  catatan VARCHAR(500) NOT NULL DEFAULT '',
  tanggal DATE NOT NULL,
  jam TIME NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
  biaya_booking DECIMAL(12,2) NOT NULL DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,

  status ENUM('dibayar','dikonfirmasi','selesai','dibatalkan')
    NOT NULL DEFAULT 'dibayar',

  slot_kunci VARCHAR(20)
    GENERATED ALWAYS AS (
      CASE
        WHEN status <> 'dibatalkan'
        THEN CONCAT(tanggal, ' ', jam)
        ELSE NULL
      END
    ) STORED,

  dibayar_pada DATETIME NOT NULL,
  dikonfirmasi_pada DATETIME NULL,
  selesai_pada DATETIME NULL,
  dibatalkan_pada DATETIME NULL,
  dibatalkan_oleh INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_user (user_id),
  KEY idx_status (status),
  UNIQUE KEY uq_slot_kunci (slot_kunci),

  CONSTRAINT fk_booking_user
    FOREIGN KEY (user_id) REFERENCES users (id)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Jam yang sedang dipilih user (belum dibayar). Selama belum kedaluwarsa, user lain
-- melihat jam itu sebagai "Sedang diproses". Dihapus saat pembayaran selesai.
CREATE TABLE slot_hold (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tanggal DATE NOT NULL,
  jam TIME NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  UNIQUE KEY uq_slot (tanggal, jam),
  KEY idx_user (user_id),
  CONSTRAINT fk_hold_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE booking_items (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE payments (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE stock_log (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id VARCHAR(20) NOT NULL,
  user_id INT UNSIGNED NULL,
  stok_sebelum INT NOT NULL,
  stok_sesudah INT NOT NULL,
  alasan ENUM('admin','booking','batal') NOT NULL,
  kode_booking VARCHAR(20) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_produk (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE role_log (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  target_id INT UNSIGNED NOT NULL,
  oleh_id INT UNSIGNED NOT NULL,
  role_lama ENUM('user','admin') NOT NULL,
  role_baru ENUM('user','admin') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- produk awal ----------
INSERT INTO products (id, nama, kategori, harga, stok, deskripsi, gambar) VALUES
  ('cpu-01', 'Intel Core i3-10400', 'Prosesor', 1450000, 9, 'Prosesor Intel Core i3 generasi ke-10 untuk PC harian', 'image/intel-i3-10400.png'),
  ('cpu-02', 'Intel Core i5-10400', 'Prosesor', 2250000, 8, 'Prosesor Intel Core i5 generasi ke-10, 6 core', 'image/intel-i5-10400.png'),
  ('cpu-03', 'Intel Core i7-13700K', 'Prosesor', 6250000, 4, 'Prosesor Intel Core i7 unlocked untuk gaming dan kerja berat', 'image/intel-i7-13700k.png'),
  ('cpu-04', 'Intel Core i9-13900K', 'Prosesor', 8950000, 3, 'Prosesor Intel Core i9 unlocked performa tertinggi', 'image/intel-i9-13900k.png'),
  ('cpu-05', 'AMD Ryzen 3', 'Prosesor', 1350000, 10, 'Prosesor AMD Ryzen 3 dengan Radeon Graphics', 'image/ryzen-3.png'),
  ('cpu-06', 'AMD Ryzen 5', 'Prosesor', 2650000, 7, 'Prosesor AMD Ryzen 5 untuk gaming dan multitasking', 'image/ryzen-5.png'),
  ('cpu-07', 'AMD Ryzen 7', 'Prosesor', 4250000, 5, 'Prosesor AMD Ryzen 7 untuk kreator dan gamer', 'image/ryzen-7.png'),
  ('cpu-08', 'AMD Ryzen 9', 'Prosesor', 7950000, 3, 'Prosesor AMD Ryzen 9 kelas enthusiast', 'image/ryzen-9.png'),
  ('gpu-01', 'Gigabyte GeForce RTX 3050', 'Grafis', 3250000, 5, 'Kartu grafis Gigabyte RTX 3050 untuk gaming Full HD', 'image/rtx3050.png'),
  ('gpu-02', 'ASUS Dual GeForce RTX 4050', 'Grafis', 4850000, 4, 'Kartu grafis ASUS Dual dengan pendingin dua kipas', 'image/rtx4050.png'),
  ('gpu-03', 'ASUS Dual GeForce RTX 2060 OC 12GB', 'Grafis', 3950000, 3, 'Kartu grafis ASUS Dual OC Edition dengan VRAM 12GB', 'image/s-l500.jpg'),
  ('ram-01', 'RAM DDR4 4GB', 'Memori', 150000, 18, 'Memori untuk PC kompatibel, cocok untuk upgrade ringan', 'image/ram4gb.png'),
  ('ram-02', 'RAM DDR4 8GB', 'Memori', 280000, 15, 'Memori untuk PC kompatibel', 'image/ram8gb.png'),
  ('ram-03', 'RAM DDR4 16GB', 'Memori', 490000, 10, 'Kapasitas memori lebih besar', 'image/ram16gb.png'),
  ('ssd-01', 'SSD NVMe 256GB', 'Penyimpanan', 350000, 12, 'Penyimpanan cepat untuk sistem', 'image/ssd256.png'),
  ('ssd-02', 'SSD NVMe 512GB', 'Penyimpanan', 620000, 7, 'Penyimpanan cepat berkapasitas besar', 'image/ssd512.png'),
  ('hdd-01', 'HDD 1TB', 'Penyimpanan', 650000, 6, 'Penyimpanan data berkapasitas besar', 'image/hdd1tb.png'),
  ('bat-01', 'Baterai Laptop ASUS', 'Laptop', 450000, 4, 'Pastikan model cocok dengan laptop', 'image/batteraiasustuf.jpg'),
  ('key-01', 'Keyboard Mechanical Compact', 'Periferal', 325000, 14, 'Keyboard mechanical ukuran ringkas dengan keycap dua warna', 'image/keyboard.png'),
  ('key-02', 'Keyboard Mechanical Retro', 'Periferal', 375000, 9, 'Keyboard mechanical bergaya retro', 'image/images.jpg'),
  ('mouse-01', 'Mouse Gaming Vortex ONI R1', 'Periferal', 285000, 20, 'Mouse gaming wireless dengan tiga mode koneksi', 'image/mouseonir1.jpg'),
  ('mon-01', 'Monitor Samsung QLED Gaming Curved', 'Periferal', 5450000, 3, 'Monitor gaming layar lengkung QLED', 'image/gamingmonitor.png'),
  ('mon-02', 'Monitor Curved Gaming', 'Periferal', 1850000, 5, 'Monitor layar lengkung untuk PC desktop', 'image/monitoramoled.png');

SET @n := 0;
UPDATE products SET urutan = (@n := @n + 1) ORDER BY FIELD(id, 'cpu-01','cpu-02','cpu-03','cpu-04','cpu-05','cpu-06','cpu-07','cpu-08','gpu-01','gpu-02','gpu-03','ram-01','ram-02','ram-03','ssd-01','ssd-02','hdd-01','bat-01','key-01','key-02','mouse-01','mon-01','mon-02');

-- ---------- menjadikan akun pertama sebagai admin ----------
-- 1) Daftar dulu lewat halaman Login > Daftar, 2) jalankan perintah ini
--    dengan email akun tersebut, 3) logout lalu login lagi.
-- UPDATE users SET role = 'admin' WHERE email = 'email@admin.com';
