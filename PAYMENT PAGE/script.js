const payLayout = document.getElementById("payLayout");
const stateMessage = document.getElementById("stateMessage");
const successPanel = document.getElementById("successPanel");
const payButton = document.getElementById("payButton");
const toast = document.getElementById("toast");

let toastTimer;
let metode = "qris";

const METODE = {
    qris: {
        label: "QRIS", tombol: "Saya Sudah Bayar",
        cara: [
            "Buka aplikasi e-wallet / mobile banking.",
            "Pilih menu <b>Scan / Bayar QRIS</b>.",
            "Scan kode QR di samping, cek nominal, lalu konfirmasi.",
            "Setelah berhasil, tekan tombol di bawah."
        ]
    },
    dana: { label: "DANA", tombol: "Bayar dengan DANA", cara: [] },
    gopay: { label: "GoPay", tombol: "Bayar dengan GoPay", cara: [] },
    shopeepay: { label: "ShopeePay", tombol: "Bayar dengan ShopeePay", cara: [] }
};

["dana", "gopay", "shopeepay"].forEach(k => {
    METODE[k].cara = [
        "Masukkan nomor HP yang terdaftar di <b>" + METODE[k].label + "</b>.",
        "Cek nominal pembayaran di samping.",
        "Tekan tombol <b>Bayar dengan " + METODE[k].label + "</b>.",
        "Konfirmasi di aplikasi " + METODE[k].label + " (simulasi)."
    ];
});

function pilihMetode(key) {
    metode = key;
    const info = METODE[key];
    const ewallet = key !== "qris";

    document.getElementById("qrisCard").hidden = ewallet;
    document.getElementById("ewalletCard").hidden = !ewallet;
    document.getElementById("howList").innerHTML =
        info.cara.map(c => "<li>" + c + "</li>").join("");
    payButton.textContent = info.tombol;

    if (ewallet) {
        const logo = document.getElementById("ewLogo");
        logo.textContent = info.label;
        logo.className = "pay-logo " + key;
        document.getElementById("ewTitle").textContent = "Bayar dengan " + info.label;
        document.getElementById("ewName").textContent = info.label;
    }
}

function rupiah(value) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency", currency: "IDR", maximumFractionDigits: 0
    }).format(Number(value) || 0);
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
}

function formatDate(dateString) {
    return new Date(dateString + "T12:00:00").toLocaleDateString("id-ID", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function showState(message, withLink) {
    payLayout.hidden = true;
    stateMessage.hidden = false;
    stateMessage.innerHTML = escapeHTML(message) +
        (withLink ? ' <a href="../BOOKING%20PAGE/index.html">Kembali ke booking →</a>' : "");
}

/* ---------- QR simulasi (bukan QR sungguhan) ---------- */
function seededRandom(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return function () {
        h += 0x6D2B79F5;
        let t = Math.imul(h ^ (h >>> 15), 1 | h);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function drawFakeQR(seed) {
    const n = 29;
    const rand = seededRandom(seed);
    const grid = Array.from({ length: n }, () => Array(n).fill(0));
    const reserved = Array.from({ length: n }, () => Array(n).fill(false));

    function finder(r, c) {
        for (let y = -1; y <= 7; y++) {
            for (let x = -1; x <= 7; x++) {
                const yy = r + y, xx = c + x;
                if (yy < 0 || xx < 0 || yy >= n || xx >= n) continue;
                reserved[yy][xx] = true;
                const edge = y === 0 || y === 6 || x === 0 || x === 6;
                const core = y >= 2 && y <= 4 && x >= 2 && x <= 4;
                grid[yy][xx] = (y >= 0 && y <= 6 && x >= 0 && x <= 6 && (edge || core)) ? 1 : 0;
            }
        }
    }
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);

    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            if (!reserved[y][x]) grid[y][x] = rand() < 0.5 ? 1 : 0;
        }
    }

    const cell = 8;
    let rects = "";
    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            if (grid[y][x]) rects += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}"/>`;
        }
    }
    const size = n * cell;
    return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><g fill="#111">${rects}</g></svg>`;
}

/* ---------- Muat tagihan (draft pesanan dari server) ---------- */
async function loadPayment() {
    try {
        const response = await fetch("../backend/draft_pembayaran.php");
        const data = await response.json();

        if (response.status === 401) {
            window.location.href = window.cfAuth.loginUrl("booking");
            return;
        }

        if (!response.ok || !data.success) {
            showState(data.message || "Tagihan tidak ditemukan.", true);
            return;
        }

        const d = data.draft;
        const nilaiQR = d.tanggal + d.jam + "|" + d.total;

        document.getElementById("merchantName").textContent = data.merchant;
        document.getElementById("nmid").textContent = data.nmid;
        document.getElementById("amount").textContent = rupiah(d.total);
        document.getElementById("amount2").textContent = rupiah(d.total);
        document.getElementById("qrBox").innerHTML = drawFakeQR(nilaiQR);

        document.getElementById("dKode").textContent = "Dibuat setelah bayar";
        document.getElementById("dNama").textContent = d.nama;
        document.getElementById("dJadwal").textContent =
            formatDate(d.tanggal) + ", " + d.jam;
        document.getElementById("dBiaya").textContent = rupiah(d.biaya);
        document.getElementById("dTotal").textContent = rupiah(d.total);

        document.getElementById("dItems").innerHTML = d.items.length
            ? d.items.map(i => `
                <div class="summary-item">
                    <span>${escapeHTML(i.nama)} × ${Number(i.jumlah)}</span>
                    <strong>${rupiah(Number(i.harga) * Number(i.jumlah))}</strong>
                </div>`).join("")
            : "<p class='no-items'>Tanpa sparepart.</p>";

        payLayout.hidden = false;
        pilihMetode(metode);
        jagaJam(d.tanggal, d.jam);
    } catch (error) {
        console.error(error);
        showState("Gagal terhubung ke server. Buka website lewat localhost (XAMPP).", false);
    }
}

// Jam hanya ditahan sebentar, jadi selama halaman pembayaran terbuka tahanannya diperpanjang.
// Kalau halaman ditutup / ditinggalkan, jam otomatis terbuka lagi untuk orang lain.
function jagaJam(tanggal, jam) {
    setInterval(() => {
        if (document.hidden || !successPanel.hidden) return;

        fetch("../backend/tahan_jadwal.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tanggal, jam })
        }).catch(() => { /* abaikan */ });
    }, 20000);
}
function showSuccess(data) {
    payLayout.hidden = true;
    stateMessage.hidden = true;
    successPanel.hidden = false;

    document.getElementById("successCode").textContent = data.kode_booking;
    document.getElementById("successMethod").textContent = "Dibayar via " + data.metode;
    document.getElementById("successText").textContent =
        "Terima kasih, " + document.getElementById("dNama").textContent +
        ". Pembayaran berhasil dan jadwal kamu sudah terkunci.";

    // keranjang sudah jadi booking, kosongkan
    try {
        sessionStorage.removeItem("computerfix_cart");
    } catch (error) { /* abaikan */ }

    setTimeout(() => {
        location.href = "../HISTORI%20PAGE/index.html";
    }, 3500);
}

/* ---------- Aksi ---------- */
document.getElementById("methodList").addEventListener("change", event => {
    if (event.target.name === "metode") pilihMetode(event.target.value);
});

payButton.addEventListener("click", async () => {
    const noEwallet = document.getElementById("ewPhone").value.trim();

    if (metode !== "qris" &&
        !/^(\+62|62|0)8[0-9]{8,12}$/.test(noEwallet.replace(/[\s-]/g, ""))) {
        showToast("Isi nomor " + METODE[metode].label + " yang valid.");
        return;
    }

    payButton.disabled = true;
    payButton.textContent = "Memproses pembayaran...";

    try {
        const response = await fetch("../backend/proses_pembayaran.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ metode, no_ewallet: noEwallet })
        });
        const data = await response.json();

        if (response.status === 401) {
            window.location.href = window.cfAuth.loginUrl("booking");
            return;
        }

        if (!response.ok || !data.success) {
            // 409 = jadwal / stok baru saja diambil orang lain, atau 404 = draft sudah hilang
            if (response.status === 409 || response.status === 404) {
                showState(data.message, true);
            } else {
                showToast(data.message || "Pembayaran gagal diproses.");
            }
            return;
        }

        showSuccess(data);
    } catch (error) {
        console.error(error);
        showToast("Gagal terhubung ke server.");
    } finally {
        payButton.disabled = false;
        payButton.textContent = METODE[metode].tombol;
    }
});

loadPayment();
