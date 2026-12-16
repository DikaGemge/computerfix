
const dateInput = document.getElementById("bookingDate");
const timeGrid = document.getElementById("timeGrid");
const dateNote = document.getElementById("dateNote");
const timeNote = document.getElementById("timeNote");
const confirmButton = document.getElementById("confirmButton");
const toast = document.getElementById("toast");

let selectedTime = "";
let toastTimer;
let menahanJam = false;          // true selama permintaan "tahan jam" berjalan
const JEDA_SEGARKAN = 2000;      // jadwal dicek ulang tiap 2 detik

const times = Array.from({ length: 13 }, (_, i) =>
    String(i + 8).padStart(2, "0") + ":00"
);

function rupiah(value) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0
    }).format(Number(value) || 0);
}

function getCart() {
    try {
        return JSON.parse(sessionStorage.getItem("computerfix_cart")) || [];
    } catch {
        return [];
    }
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2600);
}

function getToday() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

dateInput.min = getToday();

function isWeekday(dateString) {
    if (!dateString) return false;

    const day = new Date(dateString + "T12:00:00").getDay();
    return day >= 1 && day <= 5;
}

function formatDate(dateString) {
    if (!dateString) return "Belum dipilih";

    return new Date(dateString + "T12:00:00")
        .toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

async function ambilJadwal(date) {
    const response = await fetch(
        `../backend/cek_jadwal.php?tanggal=${encodeURIComponent(date)}&_=${Date.now()}`,
        { cache: "no-store" }
    );
    const data = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(data.message || "Gagal mengambil jadwal.");
    }

    return data;
}
 
function pesanTahan(time, menit) {
    return "Jam " + time + " ditahan untukmu. Jam terbuka lagi kalau kamu " +
        "meninggalkan halaman ini lebih dari " + menit + " menit.";
}

// jam yang sudah kutahan (misalnya dari tab lain) ikut tampil sebagai pilihanku
function pakaiJamku(data) {
    selectedTime = data.milikku;
    document.getElementById("summaryTime").textContent = selectedTime;
    timeNote.textContent = pesanTahan(selectedTime, data.menit);
}

// minta server menahan / memperpanjang jam. true kalau berhasil
async function perpanjangJam(date, time) {
    try {
        const response = await fetch("../backend/tahan_jadwal.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tanggal: date, jam: time })
        });
        return response.ok;
    } catch (error) {
        return false;
    }
}

// Tiga keadaan jam: Penuh (sudah dibayar), Sedang diproses (ditahan user lain), Tersedia
function gambarJam(data) {
    const penuh = data.terisi || [];
    const diproses = data.diproses || [];

    timeGrid.innerHTML = times.map(time => {
        let kelas = "";
        let label = "Tersedia";
        let mati = false;

        if (penuh.includes(time)) {
            kelas = "taken";
            label = "Penuh";
            mati = true;
        } else if (diproses.includes(time)) {
            kelas = "processing";
            label = "Sedang diproses";
            mati = true;
        } else if (time === selectedTime) {
            kelas = "selected";
            label = "Dipilih";
        }

        return `
            <button
                type="button"
                class="time-slot ${kelas}"
                data-time="${time}"
                ${mati ? "disabled" : ""}
            >
                ${time}
                <small>${label}</small>
            </button>
        `;
    }).join("");
}

async function renderTimes() {
    const date = dateInput.value;

    selectedTime = "";
    document.getElementById("summaryTime").textContent = "Belum dipilih";
    timeGrid.innerHTML = "";

    if (!date) {
        dateNote.textContent = "Pilih tanggal kunjungan terlebih dahulu.";
        timeNote.textContent = "Pilih tanggal untuk melihat jadwal.";
        return;
    }

    if (date < getToday()) {
        dateNote.textContent = "Tanggal tidak boleh sudah lewat.";
        timeNote.textContent = "Pilih tanggal lain.";
        return;
    }

    if (!isWeekday(date)) {
        dateNote.textContent = "Booking hanya tersedia Senin–Jumat.";
        timeNote.textContent = "Pilih tanggal pada hari kerja.";
        return;
    }

    dateNote.textContent = "Tanggal dipilih: " + formatDate(date);
    timeNote.textContent = "Memeriksa jadwal...";

    try {
        const data = await ambilJadwal(date);

        if (dateInput.value !== date) return;

        if (data.milikku) pakaiJamku(data);

        gambarJam(data);

        if (!data.milikku) {
            timeNote.textContent =
                "Pilih salah satu jam yang masih tersedia.";
        }
    } catch (error) {
        console.error(error);
        timeNote.textContent =
            "Jadwal gagal dimuat. Periksa koneksi PHP dan database.";
        showToast("Gagal mengambil jadwal dari database.");
    }
}

// Dicek ulang otomatis supaya "Sedang diproses" / "Penuh" muncul tanpa refresh halaman
let segarkanBerjalan = false;   // cegah dua pengecekan berjalan bersamaan

async function segarkanJadwal() {
    const date = dateInput.value;

    if (!date || menahanJam || segarkanBerjalan) return;
    if (date < getToday() || !isWeekday(date)) return;

    try {
        segarkanBerjalan = true;
        let data = await ambilJadwal(date);

        if (dateInput.value !== date || menahanJam) return;

        if (data.milikku && data.milikku !== selectedTime) {
            // jam yang kutahan berubah (misalnya dipilih dari tab lain)
            pakaiJamku(data);
        } else if (selectedTime) {
            // tahanan diperpanjang; kalau sudah habis dicoba diambil lagi
            const berhasil = await perpanjangJam(date, selectedTime);

            if (!berhasil) {
                selectedTime = "";
                document.getElementById("summaryTime").textContent = "Belum dipilih";
                timeNote.textContent = "Pilih salah satu jam yang masih tersedia.";
                showToast("Jam yang kamu pilih sudah diambil orang lain. Silakan pilih jam lagi.");
                data = await ambilJadwal(date);
            }
        }

        if (dateInput.value !== date || menahanJam) return;

        gambarJam(data);
    } catch (error) {
        console.error(error);
    } finally {
        segarkanBerjalan = false;
    }
}

// melepas jam yang sedang ditahan (dipanggil saat tanggal diganti)
function lepaskanJam() {
    if (!selectedTime) return;

    fetch("../backend/tahan_jadwal.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lepas: true }),
        keepalive: true
    }).catch(() => { /* abaikan, tahanan akan habis sendiri */ });
}

function renderSummary() {
    const cart = getCart();

    const quantity = cart.reduce(
        (sum, item) => sum + Number(item.jumlah || 0), 0
    );

    const subtotal = cart.reduce(
        (sum, item) =>
            sum + Number(item.harga || 0) * Number(item.jumlah || 0),
        0
    );

    document.getElementById("cartCount").textContent = quantity;
    document.getElementById("summaryDate").textContent =
        formatDate(dateInput.value);
    document.getElementById("summaryQuantity").textContent =
        quantity + " unit";
    document.getElementById("summaryTotal").textContent =
        rupiah(subtotal);

    document.getElementById("summaryItems").innerHTML = cart.length
        ? cart.map(item => `
            <div class="summary-item">
                <span>${escapeHTML(item.nama)} × ${Number(item.jumlah)}</span>
                <strong>
                    ${rupiah(Number(item.harga) * Number(item.jumlah))}
                </strong>
            </div>
        `).join("")
        : "<p class='no-items'>Belum ada sparepart di keranjang.</p>";
}

timeGrid.addEventListener("click", async event => {
    const button = event.target.closest("button[data-time]");

    if (!button || button.disabled || menahanJam) return;

    const time = button.dataset.time;

    // jam hanya bisa ditahan oleh user yang login
    const user = await window.cfAuth.ready;

    if (!user) {
        selectedTime = time;
        keHalamanLogin();
        return;
    }

    menahanJam = true;

    try {
        const response = await fetch("../backend/tahan_jadwal.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tanggal: dateInput.value, jam: time })
        });
        const data = await response.json();

        if (response.status === 401) {
            selectedTime = time;
            keHalamanLogin();
            return;
        }

        if (!response.ok || !data.success) {
            showToast(data.message || "Jam ini tidak bisa dipilih.");
            menahanJam = false;
            await segarkanJadwal();
            return;
        }

        selectedTime = time;

        document.querySelectorAll(".time-slot").forEach(slot => {
            slot.classList.remove("selected");
        });

        button.classList.add("selected");
        document.getElementById("summaryTime").textContent = selectedTime;
        timeNote.textContent = pesanTahan(time, data.menit);
    } catch (error) {
        console.error(error);
        showToast("Gagal terhubung ke server. Buka website lewat localhost.");
    } finally {
        menahanJam = false;
    }
});

dateInput.addEventListener("change", () => {
    lepaskanJam();
    renderTimes();
    renderSummary();
});

const FORM_KEY = "computerfix_booking_form";

// simpan isi form sebelum user diarahkan ke halaman login, lalu pulihkan setelah kembali
function simpanForm() {
    try {
        sessionStorage.setItem(FORM_KEY, JSON.stringify({
            nama: document.getElementById("customerName").value,
            noHp: document.getElementById("customerPhone").value,
            catatan: document.getElementById("bookingNote").value,
            tanggal: dateInput.value,
            jam: selectedTime
        }));
    } catch (error) { /* abaikan */ }
}

async function pulihkanForm() {
    let data = null;

    try {
        data = JSON.parse(sessionStorage.getItem(FORM_KEY));
        sessionStorage.removeItem(FORM_KEY);
    } catch (error) {
        data = null;
    }

    if (!data) return;

    document.getElementById("customerName").value = data.nama || "";
    document.getElementById("customerPhone").value = data.noHp || "";
    document.getElementById("bookingNote").value = data.catatan || "";

    if (data.tanggal) {
        dateInput.value = data.tanggal;
        await renderTimes();
        renderSummary();

        const slot = data.jam
            ? timeGrid.querySelector('button[data-time="' + data.jam + '"]')
            : null;

        if (slot && !slot.disabled) slot.click();
    }
}

function keHalamanLogin() {
    simpanForm();
    showToast("Login dulu untuk melanjutkan ke pembayaran.");
    setTimeout(() => {
        window.location.href = window.cfAuth.loginUrl("booking");
    }, 900);
}

confirmButton.addEventListener("click", async () => {
    const nama = document.getElementById("customerName").value.trim();
    const noHp = document.getElementById("customerPhone").value.trim();
    const catatan = document.getElementById("bookingNote").value.trim();
    const tanggal = dateInput.value;
    const cart = getCart();

    if (!nama || !noHp) {
        showToast("Isi nama dan nomor HP terlebih dahulu.");
        return;
    }

    if (!/^[0-9+\-\s()]{8,20}$/.test(noHp)) {
        showToast("Format nomor HP tidak valid.");
        return;
    }

    if (catatan.length > 500) {
        showToast("Catatan maksimal 500 karakter.");
        return;
    }

    if (!tanggal || tanggal < getToday() || !isWeekday(tanggal)) {
        showToast("Pilih tanggal kerja yang valid.");
        return;
    }

    if (!selectedTime) {
        showToast("Pilih jam booking terlebih dahulu.");
        return;
    }

    const invalidItem = cart.some(item =>
        !item.id ||
        !Number.isInteger(Number(item.jumlah)) ||
        Number(item.jumlah) < 1 ||
        Number(item.jumlah) > 99
    );

    if (invalidItem) {
        showToast("Data sparepart di keranjang tidak valid.");
        return;
    }

    // wajib login sebelum lanjut ke pembayaran
    const user = await window.cfAuth.ready;

    if (!user) {
        keHalamanLogin();
        return;
    }

    confirmButton.disabled = true;
    confirmButton.textContent = "Menyiapkan pembayaran...";

    try {
        // hanya id dan jumlah yang dikirim; harga dihitung server dari database
        const response = await fetch("../backend/buat_draft.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                nama,
                no_hp: noHp,
                catatan,
                tanggal,
                jam: selectedTime,
                barang: cart.map(item => ({
                    id: item.id,
                    jumlah: Number(item.jumlah)
                }))
            })
        });

        const data = await response.json();

        if (response.status === 401) {
            keHalamanLogin();
            return;
        }

        if (!response.ok || !data.success) {
            showToast(data.message || "Gagal menyiapkan pembayaran.");

            if (response.status === 409) {
                segarkanJadwal();
            }

            return;
        }

        window.location.href = "../PAYMENT%20PAGE/index.html";
    } catch (error) {
        console.error(error);
        showToast(
            "Gagal terhubung ke server. Buka website lewat localhost."
        );
    } finally {
        confirmButton.disabled = false;
        confirmButton.textContent = "Konfirmasi Booking →";
    }
});

renderTimes();
renderSummary();
setInterval(segarkanJadwal, JEDA_SEGARKAN);

// begitu tab/jendela dibuka lagi, langsung segarkan (timer di tab tersembunyi diperlambat browser)
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) segarkanJadwal();
});
window.addEventListener("focus", segarkanJadwal);

// isi otomatis nama dari akun, lalu pulihkan form kalau user baru kembali dari login
window.cfAuth.ready.then(async user => {
    await pulihkanForm();

    const kolomNama = document.getElementById("customerName");
    if (user && !kolomNama.value) kolomNama.value = user.nama;
});
