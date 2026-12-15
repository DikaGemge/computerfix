// Data produk dan stok diambil dari database lewat backend/produk.php
let products = [];

const productGrid = document.getElementById("productGrid");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
const resultCount = document.getElementById("resultCount");
const emptyResult = document.getElementById("emptyResult");
const toast = document.getElementById("toast");
let activeCategory = "Semua";
let toastTimer;

function rupiah(value) {
    return new Intl.NumberFormat("id-ID", {
        style:"currency", currency:"IDR", maximumFractionDigits:0
    }).format(value);
}

function getCart() {
    try {
        return JSON.parse(sessionStorage.getItem("computerfix_cart")) || [];
    } catch (error) {
        return [];
    }
}

function updateCartCount() {
    const total = getCart().reduce((sum, item) => sum + Number(item.jumlah || 0), 0);
    document.getElementById("cartCount").textContent = total;
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    })[char]);
}

// ubah nama kolom database (Indonesia) ke bentuk yang dipakai tampilan
function dariServer(p) {
    return {
        id: p.id,
        name: p.nama,
        category: p.kategori,
        price: Number(p.harga),
        stock: Number(p.stok),
        desc: p.deskripsi,
        image: p.gambar
    };
}

async function loadProducts() {
    resultCount.textContent = "Memuat produk...";

    try {
        const response = await fetch("../backend/produk.php");
        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Gagal memuat produk.");
        }

        products = data.produk.map(dariServer);
        renderProducts();
    } catch (error) {
        console.error(error);
        resultCount.textContent = "Produk gagal dimuat";
        productGrid.innerHTML = "";
        emptyResult.hidden = false;
        emptyResult.innerHTML =
            "<h3>Produk gagal dimuat</h3>" +
            "<p>Pastikan Apache dan MySQL di XAMPP menyala, lalu buka lewat http://localhost/.</p>";
    }
}

function renderProducts() {
    let list = products.filter(product => {
        const matchesCategory = activeCategory === "Semua" ||
            product.category === activeCategory;
        const keyword = searchInput.value.toLowerCase().trim();
        const matchesSearch = (product.name + " " + product.category + " " + product.desc)
            .toLowerCase().includes(keyword);
        return matchesCategory && matchesSearch;
    });

    if (sortSelect.value === "low") list.sort((a,b) => a.price - b.price);
    if (sortSelect.value === "high") list.sort((a,b) => b.price - a.price);
    if (sortSelect.value === "name") list.sort((a,b) => a.name.localeCompare(b.name));

    resultCount.textContent = `Menampilkan ${list.length} produk`;
    emptyResult.hidden = list.length !== 0;

    productGrid.innerHTML = list.map(product => `
        <article class="product-card">
            <div class="product-image ${product.image ? "has-image" : ""}">
                ${product.image
                    ? `<img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.name)}" loading="lazy">`
                    : `<span>Gambar produk</span>`}
            </div>
            <div class="product-info">
                <span class="category-label">${escapeHTML(product.category)}</span>
                <h3>${escapeHTML(product.name)}</h3>
                <p class="description">${escapeHTML(product.desc)}</p>
                <p class="price">${rupiah(product.price)}</p>
                <p class="stock ${product.stock <= 4 ? "low-stock" : ""}">
                    Stok: ${product.stock} unit
                </p>
                <button class="add-button" data-id="${escapeHTML(product.id)}"
                    ${product.stock < 1 ? "disabled" : ""}>
                    ${product.stock < 1 ? "Stok Habis" : "＋ Tambah ke Keranjang"}
                </button>
            </div>
        </article>
    `).join("");
}

productGrid.addEventListener("click", event => {
    const button = event.target.closest(".add-button");
    if (!button) return;

    const product = products.find(item => item.id === button.dataset.id);
    if (!product) return;

    const cart = getCart();
    const existing = cart.find(item => item.id === product.id);
    const currentQuantity = existing ? Number(existing.jumlah) : 0;

    if (currentQuantity >= product.stock) {
        showToast("Jumlah di keranjang sudah mencapai stok yang tersedia.");
        return;
    }

    if (existing) {
        existing.jumlah += 1;
    } else {
        cart.push({
            id: product.id,
            nama: product.name,
            kategori: product.category,
            gambar: product.image || "",
            harga: product.price,
            jumlah: 1,
            stok: product.stock
        });
    }

    sessionStorage.setItem("computerfix_cart", JSON.stringify(cart));
    updateCartCount();
    showToast(product.name + " ditambahkan ke keranjang.");
});

document.getElementById("categoryFilters").addEventListener("click", event => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    activeCategory = button.dataset.category;
    document.querySelectorAll(".filter").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    renderProducts();
});

searchInput.addEventListener("input", renderProducts);
sortSelect.addEventListener("change", renderProducts);

loadProducts();
updateCartCount();
