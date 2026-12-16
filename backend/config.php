<?php
// Pengaturan umum ComputerFix
const BIAYA_BOOKING = 10000;   // biaya booking tetap (Rp). Isi 0 untuk menghapus.
const NAMA_MERCHANT = 'COMPUTERFIX SURABAYA';
const NMID          = 'ID1026400000001'; // NMID contoh (simulasi)
const BATAS_STOK_MENIPIS = 4;  // stok <= angka ini dianggap menipis
const DURASI_TAHAN_MENIT = 10; // jam yang dipilih user ditahan sebanyak ini menit sampai pembayaran selesai

date_default_timezone_set('Asia/Jakarta');

function jsonOut(int $status, array $data): void
{
    header('Content-Type: application/json; charset=utf-8');
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function metodeHarus(string $metode): void
{
    if ($_SERVER['REQUEST_METHOD'] !== $metode) {
        jsonOut(405, ['success' => false, 'message' => 'Metode tidak diizinkan.']);
    }
}

// Baca data kiriman. Utamanya JSON dari fetch(); kalau bukan JSON
// (form biasa / Postman form-data) dipakai $_POST. Selalu mengembalikan array.
function inputJson(): array
{
    $data = json_decode((string)file_get_contents('php://input'), true);
    if (is_array($data) && $data) {
        return $data;
    }
    return !empty($_POST) ? $_POST : [];
}

function kodeValid(string $kode): bool
{
    return (bool)preg_match('/^[A-Za-z0-9-]{3,20}$/', $kode);
}
