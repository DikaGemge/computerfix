<?php
// GET -> siapa yang sedang login (user = null kalau belum login)
require_once __DIR__ . '/auth.php';
metodeHarus('GET');

$u = userSekarang($conn);
jsonOut(200, [
    'success' => true,
    'user'    => $u ? dataUserPublik($u) : null
]);
