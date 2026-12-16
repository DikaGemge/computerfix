// Tombol halaman bersama (dipakai Histori dan Admin > Booking).
// Pindah halaman tanpa memuat ulang web: daftar hanya digambar ulang.
//
//   buatPager(elemenNav, jumlahData, halamanSekarang, perHalaman, kePilihHalaman)
//
// Tombol: "Sebelumnya", nomor halaman (1, 2, 3, ...), "Selanjutnya".
// Kalau datanya tidak lebih dari satu halaman, tombol disembunyikan.
function buatPager(nav, jumlahData, halaman, perHalaman, kePilihHalaman) {
    const totalHalaman = Math.max(1, Math.ceil(jumlahData / perHalaman));

    nav.hidden = jumlahData <= perHalaman;
    nav.innerHTML = "";
    nav.onclick = null;

    if (nav.hidden) return;

    const awal = (halaman - 1) * perHalaman + 1;
    const akhir = Math.min(halaman * perHalaman, jumlahData);

    // nomor yang ditampilkan: pertama, terakhir, dan sekitar halaman sekarang
    const nomor = [];
    for (let i = 1; i <= totalHalaman; i++) {
        if (i === 1 || i === totalHalaman || Math.abs(i - halaman) <= 1) {
            nomor.push(i);
        }
    }

    let html = `<button type="button" class="pager-btn" data-halaman="${halaman - 1}" ${halaman <= 1 ? "disabled" : ""}>‹ Sebelumnya</button>`;

    let terakhir = 0;
    nomor.forEach(n => {
        if (n - terakhir > 1) html += '<span class="pager-gap">…</span>';
        html += `<button type="button" class="pager-btn ${n === halaman ? "active" : ""}" data-halaman="${n}" ${n === halaman ? 'aria-current="page"' : ""}>${n}</button>`;
        terakhir = n;
    });

    html += `<button type="button" class="pager-btn" data-halaman="${halaman + 1}" ${halaman >= totalHalaman ? "disabled" : ""}>Selanjutnya ›</button>`;
    html += `<span class="pager-info">Menampilkan ${awal}–${akhir} dari ${jumlahData}</span>`;

    nav.innerHTML = html;

    nav.onclick = event => {
        const tombol = event.target.closest("button[data-halaman]");
        if (!tombol || tombol.disabled) return;
        kePilihHalaman(Number(tombol.dataset.halaman));
    };
}
