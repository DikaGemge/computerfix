<?php
// GET -> tagihan dari draft pesanan milik user yang sedang login
require_once __DIR__ . '/auth.php';
metodeHarus('GET');

$user  = wajibLogin($conn);
$draft = $_SESSION['draft'] ?? null;

if (!is_array($draft)) {
    jsonOut(404, [
        'success' => false,
        'message' => 'Tidak ada pesanan yang menunggu pembayaran. Silakan buat booking dulu.'
    ]);
}

jsonOut(200, [
    'success'  => true,
    'draft'    => $draft,
    'merchant' => NAMA_MERCHANT,
    'nmid'     => NMID
]);
