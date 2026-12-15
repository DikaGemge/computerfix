/* =========================================================
   COMPUTERFIX - STATUS LOGIN (dipakai semua halaman)
   - mengecek siapa yang login lewat backend/me.php
   - mengubah menu "Login" di navbar jadi nama + tombol Keluar
   - window.cfAuth.ready  : Promise berisi data user (atau null)
   - window.cfAuth.loginUrl(kunci) : alamat halaman login + tujuan setelah login
   ========================================================= */

(function () {
    var LOGIN_URL = "../LOGIN%20PAGE/login.html";
    var ADMIN_URL = "../ADMIN%20PAGE/index.html";
    var HISTORI_URL = "../HISTORI%20PAGE/index.html";
    var LANDING_URL = "../LANDING%20PAGE/index.html";

    var cfAuth = {
        user: null,
        ready: null,
        loginUrl: function (kunciTujuan) {
            return LOGIN_URL + (kunciTujuan ? "?next=" + encodeURIComponent(kunciTujuan) : "");
        }
    };

    function perbaruiNavbar(user) {
        var loginLink = document.querySelector(".nav-login");
        if (!loginLink) return;

        if (!user) {
            loginLink.setAttribute("href", LOGIN_URL);
            return;
        }

        if (user.role === "admin") {
            loginLink.textContent = "Panel Admin";
            loginLink.setAttribute("href", ADMIN_URL);
        } else {
            var depan = String(user.nama).split(" ")[0];
            loginLink.textContent = "Halo, " + depan;
            loginLink.setAttribute("href", HISTORI_URL);
        }

        var keluar = document.createElement("a");
        keluar.href = "#";
        keluar.className = "nav-login nav-logout";
        keluar.textContent = "Keluar";
        keluar.addEventListener("click", function (event) {
            event.preventDefault();
            fetch("../backend/logout.php", { method: "POST" })
                .catch(function () {})
                .then(function () {
                    window.location.href = LANDING_URL;
                });
        });

        loginLink.parentNode.insertBefore(keluar, loginLink.nextSibling);
    }

    cfAuth.ready = fetch("../backend/me.php")
        .then(function (res) { return res.json(); })
        .then(function (data) {
            cfAuth.user = data && data.user ? data.user : null;
            return cfAuth.user;
        })
        .catch(function () {
            cfAuth.user = null;
            return null;
        })
        .then(function (user) {
            if (document.readyState === "loading") {
                document.addEventListener("DOMContentLoaded", function () { perbaruiNavbar(user); });
            } else {
                perbaruiNavbar(user);
            }
            return user;
        });

    window.cfAuth = cfAuth;
})();
