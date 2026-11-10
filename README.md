# Signature Scripts · Ruang Coba Font énvelope

Halaman katalog font nama untuk undangan digital énvelope. Klien mengetik nama mereka dan pasangan, memilih font nama dari 303 font, melihatnya langsung di sampul undangan, lalu mengirim pilihannya ke admin lewat WhatsApp.

## Struktur

```
.
├── index.html            Markup halaman, plus <style> kecil untuk huruf é kaca
├── css/
│   ├── 1-tokens.css      Saklar tema terang/gelap, warna, huruf, ukuran, jarak, gerak
│   ├── 2-base.css        Reset dan gaya dasar
│   ├── 3-layout.css      Pembungkus dan tata letak
│   ├── 4-components.css  Tombol, chip, kartu, dialog, kaca
│   ├── 5-sections.css    Navbar, sampul, langkah 1–3, katalog, footer
│   └── 6-responsive.css  Media query dan animasi
└── js/
    ├── fonts-data.js     Data 303 font (konstanta F), satu font per baris
    └── app.js            Seluruh logika halaman, dibagi per modul 0–14
```

Urutan pemuatan penting. File CSS dimuat berurutan 1 sampai 6 karena aturan di file berikutnya menimpa yang sebelumnya, dan `fonts-data.js` harus dimuat sebelum `app.js`.

## Menjalankan

Tidak perlu build atau instalasi. Buka `index.html` langsung di browser, atau jalankan server lokal:

```bash
python3 -m http.server 8000
# lalu buka http://localhost:8000
```

Untuk online lewat GitHub Pages: Settings → Pages → pilih branch `main` dan folder `/ (root)`.

## Mengubah isi

- Nomor WhatsApp admin: `ADMIN_WA` di `js/app.js` (modul 11). Kosongkan string-nya untuk menyembunyikan tombol WhatsApp.
- Menambah atau mengubah font: `js/fonts-data.js`. Jumlah "303 font" juga tertulis di judul katalog `index.html`.
- Warna dan ukuran: semua token ada di `css/1-tokens.css`, jadi cukup ubah di sana.
- Token huruf é kaca (`--e-fill`, `--e-rim`, `--e-filter`) sengaja ditulis di `<style>` dalam `index.html`, karena merujuk `url(#id)` ke SVG di halaman. Jangan dipindah ke file CSS.
