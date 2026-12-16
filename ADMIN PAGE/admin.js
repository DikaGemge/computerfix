/* =========================================================
   PANEL ADMIN - Dashboard, Booking, Stok, Pengguna
   Semua data lewat backend/admin_*.php. Server yang memeriksa hak admin,
   halaman ini hanya menampilkan.
   ========================================================= */

const API = "../backend/";
const LOGIN_URL = "../LOGIN%20PAGE/login.html";
const LANDING_URL = "../LANDING%20PAGE/index.html";

const toastEl = document.getElementById("toast");
let toastTimer;
let admin = null;

/* ---------- helper umum ---------- */

function esc(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

function rupiah(value) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency", currency: "IDR", maximumFractionDigits: 0
    }).format(Number(value) || 0);
}

function formatTanggal(dateString) {
    return new Date(dateString + "T12:00:00").toLocaleDateString("id-ID", {
        weekday: "short", day: "numeric", month: "short", year: "numeric"
    });
}

function formatWaktu(text) {
    if (!text) return "-";
    return new Date(text.replace(" ", "T")).toLocaleString("id-ID", {
        day: "numeric", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
    });
}

function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
}

function debounce(fn, ms) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}

// GET kalau tanpa body, POST (JSON) kalau ada body
async function api(path, body) {
    const options = body === undefined
        ? {}
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        };

    const response = await fetch(API + path, options);
    let data = {};

    try {
        data = await response.json();
    } catch (error) {
        throw new Error("Server tidak mengirim data yang valid.");
    }

    if (response.status === 401) {
        window.location.href = LOGIN_URL;
        throw new Error("Belum login.");
    }

    if (response.status === 403) {
        window.location.href = LANDING_URL;
        throw new Error("Bukan admin.");
    }

    if (!response.ok || !data.success) {
        const error = new Error(data.message || "Terjadi kesalahan.");
        error.status = response.status;
        throw error;
    }

    return data;
}

/* ---------- dialog konfirmasi ---------- */

const modal = document.getElementById("modal");
const modalTitle = document.getElementById("modalTitle");
const modalText = document.getElementById("modalText");
const modalOk = document.getElementById("modalOk");
const modalCancel = document.getElementById("modalCancel");

function konfirmasi(judul, teks, labelOk, bahaya) {
    return new Promise(resolve => {
        modalTitle.textContent = judul;
        modalText.textContent = teks;
        modalOk.textContent = labelOk || "Ya";
        modalOk.classList.toggle("bahaya", Boolean(bahaya));
        modal.hidden = false;
        modalCancel.focus();

        function tutup(hasil) {
            modal.hidden = true;
            modalOk.removeEventListener("click", ya);
            modalCancel.removeEventListener("click", tidak);
            modal.removeEventListener("click", klikLatar);
            document.removeEventListener("keydown", tombol);
            resolve(hasil);
        }

        function ya() { tutup(true); }
        function tidak() { tutup(false); }
        function klikLatar(event) { if (event.target === modal) tutup(false); }
        function tombol(event) { if (event.key === "Escape") tutup(false); }

        modalOk.addEventListener("click", ya);
        modalCancel.addEventListener("click", tidak);
        modal.addEventListener("click", klikLatar);
        document.addEventListener("keydown", tombol);
    });
}

/* ---------- navigasi antar bagian ---------- */

const BAGIAN = ["dashboard", "booking", "stok", "pengguna"];

const muat = {
    dashboard: muatDashboard,
    booking: muatBooking,
    stok: muatStok,
    pengguna: muatPengguna
};

function tampilkanBagian(nama) {
    if (!BAGIAN.includes(nama)) nama = "dashboard";

    document.querySelectorAll(".section").forEach(sec => {
        sec.classList.toggle("active", sec.id === "sec-" + nama);
    });

    document.querySelectorAll("#sideNav a").forEach(link => {
        link.classList.toggle("active", link.dataset.section === nama);
    });

    muat[nama]();
}

window.addEventListener("hashchange", () => {
    tampilkanBagian(location.hash.replace("#", ""));
});

/* =========================================================
   DASHBOARD
   ========================================================= */

const STATUS_LABEL = {
    dibayar: "Perlu konfirmasi",
    dikonfirmasi: "Dikonfirmasi",
    selesai: "Selesai",
    dibatalkan: "Dibatalkan"
};

function setBadgeNav(jumlah) {
    const badge = document.getElementById("navPerluKonfirmasi");
    badge.textContent = jumlah;
    badge.hidden = !(jumlah > 0);
}

// "Jadwal hari ini" ditampilkan 5 per halaman supaya tidak perlu scroll panjang
const JADWAL_PER_HALAMAN = 5;
let jadwalData = [];
let jadwalHalaman = 1;

function gambarJadwalHariIni() {
    const totalHalaman = Math.max(1, Math.ceil(jadwalData.length / JADWAL_PER_HALAMAN));
    jadwalHalaman = Math.min(Math.max(1, jadwalHalaman), totalHalaman);

    const awal = (jadwalHalaman - 1) * JADWAL_PER_HALAMAN;
    const tampil = jadwalData.slice(awal, awal + JADWAL_PER_HALAMAN);

    // baris kosong tak terlihat mengisi sisa halaman terakhir, supaya tinggi daftar
    // tetap sama dan tombol halaman tidak naik ke atas
    const kosong = jadwalData.length > JADWAL_PER_HALAMAN
        ? Array(JADWAL_PER_HALAMAN - tampil.length).fill(`
            <div class="mini-row mini-row-kosong" aria-hidden="true">
                <div><strong>-</strong><br><span>-</span></div>
                <span class="badge">-</span>
            </div>`).join("")
        : "";

    document.getElementById("jadwalHariIni").innerHTML = tampil.length
        ? tampil.map(b => `
            <div class="mini-row">
                <div><strong>${esc(b.jam)}</strong> · ${esc(b.nama)}<br><span>${esc(b.kode_booking)}</span></div>
                <span class="badge st-${esc(b.status)}">${STATUS_LABEL[b.status] || esc(b.status)}</span>
            </div>`).join("") + kosong
        : '<p class="state-empty">Tidak ada jadwal hari ini.</p>';

    buatPager(
        document.getElementById("jadwalPager"),
        jadwalData.length,
        jadwalHalaman,
        JADWAL_PER_HALAMAN,
        halaman => {
            jadwalHalaman = halaman;
            gambarJadwalHariIni();
        }
    );
}

async function muatDashboard() {
    try {
        const d = await api("admin_dashboard.php");

        setBadgeNav(d.perlu_konfirmasi);

        document.getElementById("statGrid").innerHTML = `
            <div class="stat-card ${d.perlu_konfirmasi > 0 ? "warn" : ""}">
                <small>Perlu konfirmasi</small>
                <strong>${d.perlu_konfirmasi}</strong>
                <a href="#booking" data-buka-status="dibayar">Lihat booking →</a>
            </div>
            <div class="stat-card">
                <small>Jadwal hari ini</small>
                <strong>${d.jadwal_hari_ini.length}</strong>
            </div>
            <div class="stat-card ${d.stok_menipis.length > 0 ? "danger" : ""}">
                <small>Stok menipis (≤ ${d.batas_menipis})</small>
                <strong>${d.stok_menipis.length}</strong>
                <a href="#stok">Atur stok →</a>
            </div>
            <div class="stat-card">
                <small>Total pengguna</small>
                <strong>${d.total_user}</strong>
                <a href="#pengguna">Kelola →</a>
            </div>`;

        jadwalData = d.jadwal_hari_ini;
        gambarJadwalHariIni();

        document.getElementById("stokMenipis").innerHTML = d.stok_menipis.length
            ? d.stok_menipis.map(p => `
                <div class="mini-row">
                    <div>${esc(p.nama)}</div>
                    <strong>${Number(p.stok) === 0 ? "Habis" : p.stok + " unit"}</strong>
                </div>`).join("")
            : '<p class="state-empty">Semua stok aman.</p>';
    } catch (error) {
        console.error(error);
        showToast(error.message);
    }
}

// kartu "Perlu konfirmasi" langsung membuka tab booking yang sudah difilter
document.getElementById("statGrid").addEventListener("click", event => {
    const link = event.target.closest("[data-buka-status]");
    if (!link) return;
    bookingState.status = link.dataset.bukaStatus;
    bookingState.halaman = 1;
    sinkronChipBooking();
});

/* =========================================================
   BOOKING
   ========================================================= */

const bookingState = { status: "semua", q: "", halaman: 1 };
const PER_HALAMAN = 10;   // satu halaman memuat 10 booking
let bookingData = [];
const bookingList = document.getElementById("bookingList");
const bookingPager = document.getElementById("bookingPager");
const bookingChips = document.getElementById("bookingChips");

function sinkronChipBooking() {
    bookingChips.querySelectorAll(".chip").forEach(chip => {
        chip.classList.toggle("active", chip.dataset.status === bookingState.status);
    });
}

function tombolAksi(b) {
    const kode = esc(b.kode_booking);

    if (b.status === "dibayar") {
        return `
            <button type="button" class="btn btn-sm btn-primary" data-aksi="konfirmasi" data-kode="${kode}">Konfirmasi</button>
            <button type="button" class="btn btn-sm btn-danger" data-aksi="batal" data-kode="${kode}">Batalkan</button>`;
    }

    if (b.status === "dikonfirmasi") {
        return `
            <button type="button" class="btn btn-sm btn-ok" data-aksi="selesai" data-kode="${kode}">Selesai</button>
            <button type="button" class="btn btn-sm btn-danger" data-aksi="batal" data-kode="${kode}">Batalkan</button>`;
    }

    return "";
}

function detailBooking(b) {
    const items = b.items.length
        ? b.items.map(i => `
            <div class="kv"><span>${esc(i.nama)} × ${Number(i.jumlah)}</span><strong>${rupiah(Number(i.harga) * Number(i.jumlah))}</strong></div>`).join("")
        : '<p class="muted">Tanpa sparepart.</p>';

    let riwayat = `<div class="kv"><span>Dibayar</span><strong>${formatWaktu(b.dibayar_pada)}</strong></div>`;
    if (b.dikonfirmasi_pada) riwayat += `<div class="kv"><span>Dikonfirmasi</span><strong>${formatWaktu(b.dikonfirmasi_pada)}</strong></div>`;
    if (b.selesai_pada) riwayat += `<div class="kv"><span>Selesai</span><strong>${formatWaktu(b.selesai_pada)}</strong></div>`;
    if (b.dibatalkan_pada) riwayat += `<div class="kv"><span>Dibatalkan</span><strong>${formatWaktu(b.dibatalkan_pada)}</strong></div>`;

    return `
        <div>
            <h4>Pelanggan</h4>
            <div class="kv"><span>Nama</span><strong>${esc(b.nama)}</strong></div>
            <div class="kv"><span>No. HP</span><strong>${esc(b.no_hp)}</strong></div>
            <div class="kv"><span>Akun</span><strong>${esc(b.email_akun)}</strong></div>
            <div class="kv"><span>Catatan</span><strong>${b.catatan ? esc(b.catatan) : "-"}</strong></div>
            <div class="kv"><span>Metode bayar</span><strong>${esc(b.metode || "-")}</strong></div>
            ${riwayat}
        </div>
        <div>
            <h4>Pesanan</h4>
            ${items}
            <div class="kv"><span>Biaya booking</span><strong>${rupiah(b.biaya_booking)}</strong></div>
            <div class="kv"><span>Total</span><strong>${rupiah(b.total)}</strong></div>
        </div>`;
}

function barisBooking(b) {
    return `
    <article class="b-row st-${esc(b.status)}" data-kode="${esc(b.kode_booking)}">
        <div class="b-top">
            <div class="b-main" data-toggle>
                <strong class="b-kode">${esc(b.kode_booking)}</strong>
                <span class="b-sub">${esc(b.nama)} · ${formatTanggal(b.tanggal)} · ${esc(b.jam)}</span>
            </div>
            <div class="b-total">
                ${rupiah(b.total)}
                <span class="badge st-${esc(b.status)}">${STATUS_LABEL[b.status] || esc(b.status)}</span>
            </div>
            <div class="b-actions">${tombolAksi(b)}</div>
        </div>
        <div class="b-detail" hidden>${detailBooking(b)}</div>
    </article>`;
}

// tampilkan 10 booking sesuai halaman, lalu gambar tombol halamannya
function gambarBooking() {
    const totalHalaman = Math.max(1, Math.ceil(bookingData.length / PER_HALAMAN));

    if (bookingState.halaman > totalHalaman) bookingState.halaman = totalHalaman;

    if (!bookingData.length) {
        bookingList.innerHTML = '<div class="card"><p class="state-empty">Tidak ada booking untuk filter ini.</p></div>';
        bookingPager.hidden = true;
        return;
    }

    const awal = (bookingState.halaman - 1) * PER_HALAMAN;

    bookingList.innerHTML = bookingData.slice(awal, awal + PER_HALAMAN).map(barisBooking).join("");

    buatPager(bookingPager, bookingData.length, bookingState.halaman, PER_HALAMAN, halaman => {
        bookingState.halaman = halaman;
        gambarBooking();
        bookingChips.scrollIntoView({ behavior: "smooth", block: "start" });
    });
}

async function muatBooking() {
    sinkronChipBooking();

    try {
        const qs = new URLSearchParams({ status: bookingState.status, q: bookingState.q });
        const d = await api("admin_booking.php?" + qs.toString());

        bookingData = d.booking;
        gambarBooking();
    } catch (error) {
        console.error(error);
        bookingList.innerHTML = '<div class="card"><p class="state-empty">' + esc(error.message) + "</p></div>";
        bookingPager.hidden = true;
    }
}

bookingChips.addEventListener("click", event => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    bookingState.status = chip.dataset.status;
    bookingState.halaman = 1;
    muatBooking();
});

document.getElementById("bookingSearch").addEventListener("input", debounce(event => {
    bookingState.q = event.target.value.trim();
    bookingState.halaman = 1;
    muatBooking();
}, 300));

const PESAN_KONFIRMASI = {
    konfirmasi: ["Konfirmasi booking?", "Booking ini akan ditandai dikonfirmasi. Stok dan jadwal tetap terkunci.", "Konfirmasi", false],
    selesai: ["Tandai selesai?", "Pastikan servis dan pengambilan barang sudah beres.", "Tandai selesai", false],
    batal: ["Batalkan booking?", "Status menjadi \"Dibatalkan oleh admin\". Stok dan jadwal dikembalikan, dan pelanggan harus booking ulang. Tidak ada refund otomatis.", "Ya, batalkan", true]
};

bookingList.addEventListener("click", async event => {
    const tombol = event.target.closest("button[data-aksi]");

    if (tombol) {
        const aksi = tombol.dataset.aksi;
        const kode = tombol.dataset.kode;
        const [judul, teks, label, bahaya] = PESAN_KONFIRMASI[aksi];

        if (!(await konfirmasi(judul + " " + kode, teks, label, bahaya))) return;

        tombol.disabled = true;

        try {
            const d = await api("admin_booking.php", { kode, aksi });
            showToast(d.message);
        } catch (error) {
            showToast(error.message);
        }

        muatBooking();
        refreshBadgeNav();
        return;
    }

    const kepala = event.target.closest("[data-toggle]");
    if (kepala) {
        const detail = kepala.closest(".b-row").querySelector(".b-detail");
        detail.hidden = !detail.hidden;
    }
});

async function refreshBadgeNav() {
    try {
        const d = await api("admin_dashboard.php");
        setBadgeNav(d.perlu_konfirmasi);
    } catch (error) { /* abaikan */ }
}

/* =========================================================
   STOK
   ========================================================= */

const stokBody = document.getElementById("stokBody");
const stokChips = document.getElementById("stokChips");
const stokState = { kategori: "Semua", q: "" };
let produkList = [];
let batasMenipis = 4;

function kelasStok(stok) {
    if (stok <= 0) return "stok-habis";
    if (stok <= batasMenipis) return "stok-rendah";
    return "";
}

function tagStok(stok) {
    if (stok <= 0) return "Habis";
    if (stok <= batasMenipis) return "Menipis";
    return "";
}

function gambarProduk(p) {
    if (!p.gambar) return "";
    return `<img src="../SPAREPART%20PAGE/${esc(p.gambar)}" alt="" loading="lazy">`;
}

function barisStok(p) {
    return `
    <tr class="${kelasStok(p.stok)}" data-id="${esc(p.id)}">
        <td>
            <div class="prod-cell">
                <span class="prod-img">${gambarProduk(p)}</span>
                <span>${esc(p.nama)}</span>
            </div>
        </td>
        <td class="muted">${esc(p.kategori)}</td>
        <td>${rupiah(p.harga)}</td>
        <td class="col-stok">
            <div class="stok-control">
                <button type="button" class="stok-btn" data-delta="-1" aria-label="Kurangi stok">−</button>
                <input type="number" class="stok-input" min="0" max="9999" value="${p.stok}" data-awal="${p.stok}" aria-label="Stok ${esc(p.nama)}">
                <button type="button" class="stok-btn" data-delta="1" aria-label="Tambah stok">+</button>
            </div>
            <span class="stok-tag">${tagStok(p.stok)}</span>
        </td>
    </tr>`;
}

function renderChipKategori() {
    const kategori = ["Semua", ...new Set(produkList.map(p => p.kategori))];

    stokChips.innerHTML = kategori.map(k => `
        <button type="button" class="chip ${k === stokState.kategori ? "active" : ""}" data-kategori="${esc(k)}">${esc(k)}</button>`).join("");
}

function renderStok() {
    const kata = stokState.q.toLowerCase();

    const daftar = produkList.filter(p =>
        (stokState.kategori === "Semua" || p.kategori === stokState.kategori) &&
        (p.nama + " " + p.kategori).toLowerCase().includes(kata)
    );

    stokBody.innerHTML = daftar.length
        ? daftar.map(barisStok).join("")
        : '<tr><td colspan="4" class="state-empty">Produk tidak ditemukan.</td></tr>';
}

async function muatStok() {
    try {
        const d = await api("admin_stok.php");
        produkList = d.produk;
        batasMenipis = d.batas_menipis;
        renderChipKategori();
        renderStok();
    } catch (error) {
        console.error(error);
        stokBody.innerHTML = '<tr><td colspan="4" class="state-empty">' + esc(error.message) + "</td></tr>";
    }
}

function perbaruiBarisStok(id, stok) {
    const produk = produkList.find(p => p.id === id);
    if (produk) produk.stok = stok;

    const baris = stokBody.querySelector('tr[data-id="' + CSS.escape(id) + '"]');
    if (!baris) return;

    const input = baris.querySelector(".stok-input");
    input.value = stok;
    input.dataset.awal = stok;
    baris.className = kelasStok(stok);
    baris.querySelector(".stok-tag").textContent = tagStok(stok);
}

async function kirimStok(baris, body) {
    const id = baris.dataset.id;
    const tombol = baris.querySelectorAll(".stok-btn");
    tombol.forEach(t => { t.disabled = true; });

    try {
        const d = await api("admin_stok.php", Object.assign({ id }, body));
        perbaruiBarisStok(id, d.stok);
    } catch (error) {
        showToast(error.message);
        const input = baris.querySelector(".stok-input");
        input.value = input.dataset.awal;
    } finally {
        tombol.forEach(t => { t.disabled = false; });
    }
}

stokBody.addEventListener("click", event => {
    const tombol = event.target.closest(".stok-btn");
    if (!tombol || tombol.disabled) return;
    kirimStok(tombol.closest("tr"), { delta: Number(tombol.dataset.delta) });
});

// ketik angka lalu Enter (atau klik di luar kolom) untuk mengisi stok langsung
stokBody.addEventListener("change", event => {
    const input = event.target.closest(".stok-input");
    if (!input) return;

    const nilai = input.value.trim();

    if (!/^\d+$/.test(nilai)) {
        showToast("Stok harus berupa angka 0 atau lebih.");
        input.value = input.dataset.awal;
        return;
    }

    if (nilai === input.dataset.awal) return;
    kirimStok(input.closest("tr"), { stok: Number(nilai) });
});

stokBody.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.classList.contains("stok-input")) {
        event.target.blur();
    }
});

stokChips.addEventListener("click", event => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    stokState.kategori = chip.dataset.kategori;
    renderChipKategori();
    renderStok();
});

document.getElementById("stokSearch").addEventListener("input", event => {
    stokState.q = event.target.value.trim();
    renderStok();
});

/* =========================================================
   PENGGUNA
   ========================================================= */

const penggunaBody = document.getElementById("penggunaBody");
const penggunaChips = document.getElementById("penggunaChips");
const penggunaState = { role: "semua", q: "" };

function barisPengguna(u) {
    let aksi;

    if (u.akun_sendiri) {
        aksi = '<span class="self-note">(akun Anda)</span>';
    } else if (u.role === "admin") {
        aksi = `<button type="button" class="btn btn-sm btn-danger" data-id="${u.id}" data-role="user" data-nama="${esc(u.nama)}">Cabut admin</button>`;
    } else {
        aksi = `<button type="button" class="btn btn-sm btn-primary" data-id="${u.id}" data-role="admin" data-nama="${esc(u.nama)}">Jadikan admin</button>`;
    }

    return `
    <tr>
        <td><strong>${esc(u.nama)}</strong></td>
        <td class="muted">${esc(u.email)}</td>
        <td class="muted">${formatWaktu(u.created_at)}</td>
        <td>${u.jumlah_booking}</td>
        <td><span class="badge role-${esc(u.role)}">${u.role === "admin" ? "Admin" : "User"}</span></td>
        <td>${aksi}</td>
    </tr>`;
}

async function muatPengguna() {
    penggunaChips.querySelectorAll(".chip").forEach(chip => {
        chip.classList.toggle("active", chip.dataset.role === penggunaState.role);
    });

    try {
        const qs = new URLSearchParams({ role: penggunaState.role, q: penggunaState.q });
        const d = await api("admin_pengguna.php?" + qs.toString());

        penggunaBody.innerHTML = d.pengguna.length
            ? d.pengguna.map(barisPengguna).join("")
            : '<tr><td colspan="6" class="state-empty">Tidak ada pengguna.</td></tr>';
    } catch (error) {
        console.error(error);
        penggunaBody.innerHTML = '<tr><td colspan="6" class="state-empty">' + esc(error.message) + "</td></tr>";
    }
}

penggunaChips.addEventListener("click", event => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    penggunaState.role = chip.dataset.role;
    muatPengguna();
});

document.getElementById("penggunaSearch").addEventListener("input", debounce(event => {
    penggunaState.q = event.target.value.trim();
    muatPengguna();
}, 300));

penggunaBody.addEventListener("click", async event => {
    const tombol = event.target.closest("button[data-id]");
    if (!tombol) return;

    const jadikanAdmin = tombol.dataset.role === "admin";
    const nama = tombol.dataset.nama;

    const lanjut = await konfirmasi(
        jadikanAdmin ? "Jadikan " + nama + " sebagai admin?" : "Cabut hak admin " + nama + "?",
        jadikanAdmin
            ? "Dia bisa mengelola booking, stok, dan pengguna lain (termasuk mengangkat atau mencabut admin)."
            : "Dia tidak bisa lagi membuka panel admin, langsung saat ini juga.",
        jadikanAdmin ? "Jadikan admin" : "Cabut admin",
        !jadikanAdmin
    );

    if (!lanjut) return;

    tombol.disabled = true;

    try {
        const d = await api("admin_pengguna.php", {
            id: Number(tombol.dataset.id),
            role: tombol.dataset.role
        });
        showToast(d.message);
    } catch (error) {
        showToast(error.message);
    }

    muatPengguna();
});

/* =========================================================
   MULAI
   ========================================================= */

document.getElementById("logoutButton").addEventListener("click", async () => {
    try {
        await fetch(API + "logout.php", { method: "POST" });
    } catch (error) { /* abaikan */ }
    window.location.href = LANDING_URL;
});

async function mulai() {
    try {
        const res = await fetch(API + "me.php");
        const data = await res.json();

        if (!data.user) {
            window.location.href = LOGIN_URL;
            return;
        }

        if (data.user.role !== "admin") {
            window.location.href = LANDING_URL;
            return;
        }

        admin = data.user;
    } catch (error) {
        showToast("Gagal terhubung ke server. Buka lewat http://localhost/.");
        return;
    }

    document.getElementById("sideUser").textContent = admin.nama + " (" + admin.email + ")";
    tampilkanBagian(location.hash.replace("#", ""));
    refreshBadgeNav();
}

mulai();