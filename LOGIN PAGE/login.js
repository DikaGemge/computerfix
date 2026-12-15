/* =========================================================
   LOGIN PAGE - login & daftar (memanggil backend/login.php dan register.php)
   ========================================================= */

const tabLogin = document.getElementById("tabLogin");
const tabDaftar = document.getElementById("tabDaftar");
const loginForm = document.getElementById("loginForm");
const daftarForm = document.getElementById("daftarForm");
const formMessage = document.getElementById("formMessage");
const introText = document.getElementById("introText");
const switchText = document.getElementById("switchText");

// tujuan setelah login (hanya dari daftar ini, supaya tidak bisa diarahkan ke situs lain)
const TUJUAN = {
    booking: "../BOOKING%20PAGE/index.html",
    payment: "../PAYMENT%20PAGE/index.html",
    histori: "../HISTORI%20PAGE/index.html"
};
const LANDING = "../LANDING%20PAGE/index.html";
const ADMIN = "../ADMIN%20PAGE/index.html";

const params = new URLSearchParams(location.search);
const kunciTujuan = params.get("next") || "";

function alamatSetelahLogin(user) {
    if (user.role === "admin") return ADMIN;
    return TUJUAN[kunciTujuan] || LANDING;
}

function tampilkanPesan(teks, jenis) {
    formMessage.textContent = teks;
    formMessage.className = "form-message " + (jenis || "error");
    formMessage.hidden = !teks;
}

function pilihMode(mode) {
    const daftar = mode === "daftar";

    loginForm.hidden = daftar;
    daftarForm.hidden = !daftar;
    tabLogin.classList.toggle("active", !daftar);
    tabDaftar.classList.toggle("active", daftar);

    introText.textContent = daftar
        ? "Buat akun baru untuk mulai booking"
        : (kunciTujuan
            ? "Login dulu untuk melanjutkan"
            : "Silakan masuk untuk melanjutkan");

    switchText.innerHTML = daftar
        ? 'Sudah punya akun? <a href="#" id="switchLink">Login</a>'
        : 'Belum punya akun? <a href="#" id="switchLink">Daftar sekarang</a>';

    tampilkanPesan("");
}

tabLogin.addEventListener("click", () => pilihMode("login"));
tabDaftar.addEventListener("click", () => pilihMode("daftar"));

switchText.addEventListener("click", event => {
    if (event.target.id !== "switchLink") return;
    event.preventDefault();
    pilihMode(loginForm.hidden ? "login" : "daftar");
});

async function kirim(url, data, tombol, teksTombol) {
    tombol.disabled = true;
    tombol.textContent = "Memproses...";
    tampilkanPesan("");

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });
        const hasil = await response.json();

        if (!response.ok || !hasil.success) {
            tampilkanPesan(hasil.message || "Terjadi kesalahan.", "error");
            return;
        }

        tampilkanPesan("Berhasil! Mengalihkan...", "ok");
        window.location.href = alamatSetelahLogin(hasil.user);
    } catch (error) {
        console.error(error);
        tampilkanPesan("Gagal terhubung ke server. Buka website lewat http://localhost/ (XAMPP).", "error");
    } finally {
        tombol.disabled = false;
        tombol.textContent = teksTombol;
    }
}

loginForm.addEventListener("submit", event => {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    if (!email || !password) {
        tampilkanPesan("Isi email dan password.", "error");
        return;
    }

    kirim(
        "../backend/login.php",
        { email, password },
        document.getElementById("loginButton"),
        "Login"
    );
});

daftarForm.addEventListener("submit", event => {
    event.preventDefault();

    const nama = document.getElementById("daftarNama").value.trim();
    const email = document.getElementById("daftarEmail").value.trim();
    const password = document.getElementById("daftarPassword").value;
    const password2 = document.getElementById("daftarPassword2").value;

    if (!nama || !email || !password) {
        tampilkanPesan("Lengkapi nama, email, dan password.", "error");
        return;
    }

    if (password.length < 6) {
        tampilkanPesan("Password minimal 6 karakter.", "error");
        return;
    }

    if (password !== password2) {
        tampilkanPesan("Konfirmasi password tidak sama.", "error");
        return;
    }

    kirim(
        "../backend/register.php",
        { nama, email, password },
        document.getElementById("daftarButton"),
        "Buat Akun"
    );
});

// kalau sudah login, tidak perlu melihat halaman ini lagi
fetch("../backend/me.php")
    .then(res => res.json())
    .then(data => {
        if (data && data.user) {
            window.location.href = alamatSetelahLogin(data.user);
        }
    })
    .catch(() => {});

pilihMode(params.get("mode") === "daftar" ? "daftar" : "login");
