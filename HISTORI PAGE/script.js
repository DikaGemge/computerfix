const listEl = document.getElementById("historyList");
const stateEl = document.getElementById("stateMessage");
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
const searchInfo = document.getElementById("searchInfo");
const resetButton = document.getElementById("resetButton");
const pagerEl = document.getElementById("historyPager");

const PER_HALAMAN = 10;   // satu halaman memuat 10 pesanan
let daftarTampil = [];
let halamanSekarang = 1;

let allHistory = [];
let merchantInfo = { merchant: "COMPUTERFIX", nmid: "" };

function rupiah(v) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency", currency: "IDR", maximumFractionDigits: 0
    }).format(Number(v) || 0);
}

function escapeHTML(v) {
    return String(v).replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
}

function formatDate(d) {
    return new Date(d + "T12:00:00").toLocaleDateString("id-ID", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
}

function formatDateTime(s) {
    if (!s) return "-";
    return new Date(s.replace(" ", "T")).toLocaleString("id-ID", {
        day: "numeric", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
    });
}

// teks & gaya untuk tiap status booking
const STATUS = {
    dibayar: {
        label: "● Dibayar, menunggu konfirmasi admin",
        badge: "pending",
        kartu: "is-pending",
        kata: "dibayar menunggu"
    },
    dikonfirmasi: {
        label: "✓ Dikonfirmasi admin",
        badge: "confirmed",
        kartu: "is-confirmed",
        kata: "dikonfirmasi"
    },
    selesai: {
        label: "✓ Selesai",
        badge: "paid",
        kartu: "is-paid",
        kata: "selesai"
    },
    dibatalkan: {
        label: "✕ Dibatalkan oleh admin",
        badge: "cancelled",
        kartu: "is-cancelled",
        kata: "dibatalkan batal"
    }
};

function langkah(status) {
    // 1 = Dibayar, 2 = Dikonfirmasi, 3 = Selesai
    const kelas = {
        dibayar: ["done", "active", ""],
        dikonfirmasi: ["done", "done", "active"],
        selesai: ["done", "done", "done"]
    }[status];

    if (!kelas) return "";

    return `
        <ol class="hc-steps">
            <li class="${kelas[0]}"><span>1</span>Dibayar</li>
            <li class="${kelas[1]}"><span>2</span>Dikonfirmasi admin</li>
            <li class="${kelas[2]}"><span>3</span>Selesai</li>
        </ol>`;
}

function card(h) {
    const s = STATUS[h.status] || STATUS.dibayar;

    const items = h.items.length
        ? h.items.map(i => `
            <div class="hc-item">
                <span>${escapeHTML(i.nama)} <em>× ${Number(i.jumlah)}</em></span>
                <strong>${rupiah(Number(i.harga) * Number(i.jumlah))}</strong>
            </div>`).join("")
        : "<p class='no-items'>Tanpa sparepart.</p>";

    const catatanBatal = h.status === "dibatalkan" ? `
        <div class="cancel-note">
            <strong>Booking dibatalkan oleh admin</strong>
            <span>${formatDateTime(h.dibatalkan_pada)}. Jadwal dan stok sudah dikembalikan,
            silakan <a href="../BOOKING%20PAGE/index.html">booking ulang</a>.</span>
        </div>` : "";

    return `
    <article class="history-card ${s.kartu}">
        <header class="hc-top">
            <div>
                <span class="hc-label">Kode booking</span>
                <strong class="hcode">${escapeHTML(h.kode_booking)}</strong>
            </div>
            <span class="badge ${s.badge}">${s.label}</span>
        </header>

        ${catatanBatal}
        ${langkah(h.status)}

        <div class="hc-body">
            <div class="hc-info">
                <div class="hc-tile wide">
                    <small>Jadwal kunjungan</small>
                    <strong>${formatDate(h.tanggal)}</strong>
                    <span>Pukul ${escapeHTML(h.jam)} WIB</span>
                </div>
                <div class="hc-tile">
                    <small>Atas nama</small>
                    <strong>${escapeHTML(h.nama)}</strong>
                </div>
                <div class="hc-tile">
                    <small>Metode bayar</small>
                    <strong>${escapeHTML(h.metode || "-")}</strong>
                </div>
                <div class="hc-tile">
                    <small>Dibayar pada</small>
                    <strong>${formatDateTime(h.dibayar_pada)}</strong>
                </div>
                <div class="hc-tile">
                    <small>Kode pembayaran</small>
                    <strong>${escapeHTML(h.kode_pembayaran || "-")}</strong>
                </div>
            </div>

            <div class="hc-order">
                <h4>Rincian pesanan</h4>
                ${items}
                <div class="hc-item">
                    <span>Biaya booking</span>
                    <strong>${rupiah(h.biaya_booking)}</strong>
                </div>
                <div class="hc-total">
                    <span>Total</span>
                    <strong>${rupiah(h.total)}</strong>
                </div>
            </div>
        </div>

        <div class="hc-actions">
            <button type="button" class="btn btn-ghost" data-nota="${escapeHTML(h.kode_booking)}">Lihat Nota</button>
        </div>
    </article>`;
}

const EMPTY_DEFAULT =
    'Belum ada histori. <a href="../BOOKING%20PAGE/index.html">Buat booking →</a>';

function showList(list, emptyHtml) {
    daftarTampil = list;
    halamanSekarang = 1;

    if (list.length === 0) {
        stateEl.hidden = false;
        stateEl.innerHTML = emptyHtml;
        listEl.innerHTML = "";
        pagerEl.hidden = true;
        return;
    }

    stateEl.hidden = true;
    gambarHalaman();
}

// tampilkan 10 pesanan sesuai halaman, lalu gambar tombol halamannya
function gambarHalaman() {
    const awal = (halamanSekarang - 1) * PER_HALAMAN;

    listEl.innerHTML = daftarTampil.slice(awal, awal + PER_HALAMAN).map(card).join("");

    buatPager(pagerEl, daftarTampil.length, halamanSekarang, PER_HALAMAN, halaman => {
        halamanSekarang = halaman;
        gambarHalaman();
        searchForm.scrollIntoView({ behavior: "smooth", block: "start" });
    });
}

function setInfo(text) {
    searchInfo.hidden = !text;
    searchInfo.textContent = text || "";
}

// Histori diambil dari server berdasarkan akun yang login,
// jadi tiap akun hanya melihat bookingnya sendiri.
async function loadHistory() {
    try {
        const res = await fetch("../backend/histori.php");

        if (res.status === 401) {
            window.location.href = window.cfAuth.loginUrl("histori");
            return;
        }

        let data;
        try {
            data = await res.json();
        } catch (e) {
            throw new Error("Server tidak mengirim data yang valid.");
        }
        if (!res.ok || !data.success) throw new Error(data.message || "Gagal");

        allHistory = data.histori;
        merchantInfo = { merchant: data.merchant || "COMPUTERFIX", nmid: data.nmid || "" };
        showList(allHistory, EMPTY_DEFAULT);
    } catch (error) {
        console.error(error);
        stateEl.hidden = false;
        stateEl.textContent = "Histori gagal dimuat: " + error.message;
        listEl.innerHTML = "";
    }
}

// pencarian hanya menyaring booking milik akun sendiri
function runSearch() {
    const raw = searchInput.value.trim();
    const kata = raw.toLowerCase();

    resetButton.hidden = !raw;

    if (!raw) {
        setInfo("");
        showList(allHistory, EMPTY_DEFAULT);
        return;
    }

    const cocok = allHistory.filter(h =>
        h.kode_booking.toLowerCase().includes(kata) ||
        String(h.nama).toLowerCase().includes(kata) ||
        String(h.tanggal).includes(kata) ||
        (STATUS[h.status] && STATUS[h.status].kata.includes(kata))
    );

    setInfo(cocok.length + " hasil untuk \"" + raw + "\"");
    showList(cocok, "Tidak ada booking yang cocok dengan <b>" + escapeHTML(raw) + "</b>.");
}

searchForm.addEventListener("submit", event => {
    event.preventDefault();
    runSearch();
});

searchInput.addEventListener("input", runSearch);

resetButton.addEventListener("click", () => {
    searchInput.value = "";
    runSearch();
    searchInput.focus();
});

/* ---------- nota ---------- */

const notaModal = document.getElementById("notaModal");
const notaPaper = document.getElementById("notaPaper");
const notaPrint = document.getElementById("notaPrint");

// teks status di nota. Nota selalu bisa dilihat sejak booking dibayar.
const NOTA_STATUS = {
    dibayar:      { teks: "MENUNGGU DIKONFIRMASI", kelas: "n-pending" },
    dikonfirmasi: { teks: "TELAH DIKONFIRMASI",    kelas: "n-confirmed" },
    selesai:      { teks: "SELESAI",               kelas: "n-done" },
    dibatalkan:   { teks: "DIBATALKAN",            kelas: "n-cancelled" }
};

function notaHTML(h) {
    const st = NOTA_STATUS[h.status] || NOTA_STATUS.dibayar;

    const baris = h.items.length
        ? h.items.map(i => `
            <tr>
                <td>${escapeHTML(i.nama)}</td>
                <td class="num">${Number(i.jumlah)}</td>
                <td class="num">${rupiah(i.harga)}</td>
                <td class="num">${rupiah(Number(i.harga) * Number(i.jumlah))}</td>
            </tr>`).join("")
        : `<tr><td colspan="4" class="kosong">Tanpa sparepart</td></tr>`;

    // riwayat status yang sudah terjadi
    const jejak = [
        ["Dibayar", h.dibayar_pada],
        ["Dikonfirmasi admin", h.dikonfirmasi_pada],
        ["Selesai", h.selesai_pada],
        ["Dibatalkan", h.dibatalkan_pada]
    ].filter(x => x[1]).map(x => `
        <div class="n-row"><span>${x[0]}</span><strong>${formatDateTime(x[1])}</strong></div>`).join("");

    return `
        <div class="n-head">
            <div>
                <div class="n-brand">${escapeHTML(merchantInfo.merchant)}</div>
                ${merchantInfo.nmid ? `<div class="n-sub">NMID ${escapeHTML(merchantInfo.nmid)}</div>` : ""}
            </div>
            <div class="n-status ${st.kelas}">${st.teks}</div>
        </div>

        <div class="n-meta">
            <div class="n-row"><span>No. booking</span><strong>${escapeHTML(h.kode_booking)}</strong></div>
            <div class="n-row"><span>No. pembayaran</span><strong>${escapeHTML(h.kode_pembayaran || "-")}</strong></div>
            <div class="n-row"><span>Atas nama</span><strong>${escapeHTML(h.nama)}</strong></div>
            <div class="n-row"><span>Jadwal kunjungan</span><strong>${formatDate(h.tanggal)}, ${escapeHTML(h.jam)} WIB</strong></div>
            <div class="n-row"><span>Metode bayar</span><strong>${escapeHTML(h.metode || "-")}</strong></div>
        </div>

        <table class="n-table">
            <thead>
                <tr><th>Item</th><th class="num">Qty</th><th class="num">Harga</th><th class="num">Jumlah</th></tr>
            </thead>
            <tbody>${baris}</tbody>
        </table>

        <div class="n-sum">
            <div class="n-row"><span>Subtotal</span><strong>${rupiah(h.subtotal)}</strong></div>
            <div class="n-row"><span>Biaya booking</span><strong>${rupiah(h.biaya_booking)}</strong></div>
            <div class="n-row n-grand"><span>Total</span><strong>${rupiah(h.total)}</strong></div>
        </div>

        <div class="n-jejak">${jejak}</div>

        ${h.status === "dibatalkan" ? '<div class="n-cap">DIBATALKAN</div>' : ""}

        <p class="n-foot">
            ${h.status === "dibatalkan"
                ? "Booking ini dibatalkan. Nota ini bukan bukti pembayaran yang berlaku."
                : "Simpan nota ini dan tunjukkan kode booking saat datang."}
        </p>`;
}

function bukaNota(kode) {
    const h = allHistory.find(x => x.kode_booking === kode);
    if (!h) return;
    notaPaper.innerHTML = notaHTML(h);
    notaModal.hidden = false;
    document.body.classList.add("nota-open");
    notaPrint.focus();
}

function tutupNota() {
    notaModal.hidden = true;
    document.body.classList.remove("nota-open");
}

listEl.addEventListener("click", event => {
    const btn = event.target.closest("[data-nota]");
    if (btn) bukaNota(btn.dataset.nota);
});

notaModal.addEventListener("click", event => {
    if (event.target.closest("[data-nota-close]")) tutupNota();
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !notaModal.hidden) tutupNota();
});

notaPrint.addEventListener("click", () => window.print());

loadHistory();
