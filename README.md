<div align="center">

# Signature Scripts

**Ruang coba font nama untuk undangan digital énvelope**

Klien mengetik nama mereka dan pasangan, memilih dari 303 font,<br>
melihatnya langsung di sampul undangan, lalu mengirim pilihannya ke admin lewat WhatsApp.

[![Demo online](https://img.shields.io/badge/demo-online-4997D0?style=flat-square)](https://whoisliamm.github.io/signature-script/)
![303 font](https://img.shields.io/badge/font-303-222426?style=flat-square)
![Tanpa build](https://img.shields.io/badge/build-tidak%20perlu-5C6166?style=flat-square)
![HTML CSS JS](https://img.shields.io/badge/HTML%20%C2%B7%20CSS%20%C2%B7%20JS-vanilla-8A8F94?style=flat-square)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hero-dark.webp">
  <img src="docs/hero-light.webp" alt="Sampul halaman Signature Scripts: judul besar, kolom nama, dan huruf é kaca di sisi kanan" width="100%">
</picture>

**[Buka halaman →](https://whoisliamm.github.io/signature-script/)**

</div>

<br>

## Cara kerja

| 1 · Ketik nama | 2 · Pilih font | 3 · Lihat dan kirim |
| :-- | :-- | :-- |
| Nama klien dan pasangan langsung ditulis dengan setiap font di katalog. | Rekomendasi dikelompokkan per suasana: elegan, romantis, mewah, modern, rustic, ceria, dan tulisan Mandarin. Font yang disukai bisa ditandai ♡. | Pratinjau sampul seperti saat undangan dibuka di HP. Atur font judul, warna latar, dan kutipan, lalu kirim ke admin lewat WhatsApp. |

## Tampilan

<table>
  <tr>
    <td width="77%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/langkah-2-dark.webp">
        <img src="docs/langkah-2-light.webp" alt="Langkah 2: kartu font yang menuliskan nama Raka & Nadia, dengan pilihan suasana di atasnya" width="100%">
      </picture>
      <p align="center"><sub>Langkah 2 · rekomendasi font per suasana</sub></p>
    </td>
    <td width="23%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/hp-langkah-3-dark.webp">
        <img src="docs/hp-langkah-3-light.webp" alt="Langkah 3 di HP: sampul undangan dengan nama dalam font pilihan dan tombol Pakai font ini" width="100%">
      </picture>
      <p align="center"><sub>Langkah 3 di HP</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/katalog-dark.webp">
        <img src="docs/katalog-light.webp" alt="Katalog semua font dengan pencarian, filter suasana dan gaya, serta pengatur besar tulisan" width="100%">
      </picture>
      <p align="center"><sub>Katalog lengkap · cari, filter suasana dan gaya, atur besar tulisan</sub></p>
    </td>
  </tr>
</table>

## Fitur

- **Mode terang dan gelap** mengikuti pengaturan perangkat klien.
- **Pilihan tersimpan di browser**, jadi saat halaman dibuka lagi klien bisa melanjutkan dari pilihan terakhir.
- **Bandingkan font bertanda ♡** berdampingan, dengan nama dan warna latar yang sedang dipilih.
- **Kutipan atau ayat**, termasuk pilihan font untuk teks Arab.
- **Ringan di HP**: efek blur kaca dimatikan di layar sentuh, dan animasi berhenti kalau perangkat memakai pengaturan "kurangi gerakan".
- **Cadangan salin manual** kalau browser menolak salin otomatis.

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
├── js/
│   ├── fonts-data.js     Data 303 font (konstanta F), satu font per baris
│   └── app.js            Seluruh logika halaman, dibagi per modul 0–14
└── docs/                 Screenshot untuk README ini
```

> [!IMPORTANT]
> Urutan pemuatan penting. File CSS dimuat berurutan 1 sampai 6 karena aturan di file berikutnya menimpa yang sebelumnya, dan `fonts-data.js` harus dimuat sebelum `app.js`.

## Menjalankan

Tidak perlu build atau instalasi. Buka `index.html` langsung di browser, atau jalankan server lokal:

```bash
python3 -m http.server 8000
# lalu buka http://localhost:8000
```

Versi online diterbitkan lewat GitHub Pages dari branch `main`, folder `/ (root)`. Setiap push ke `main` otomatis memperbarui halamannya.

## Mengubah isi

| Yang ingin diubah | Lokasi | Catatan |
| :-- | :-- | :-- |
| Nomor WhatsApp admin | `ADMIN_WA` di `js/app.js` (modul 11) | Kosongkan string-nya untuk menyembunyikan tombol WhatsApp |
| Daftar font | `js/fonts-data.js` | Ubah juga angka "303 font" di judul katalog `index.html` |
| Warna, ukuran, jarak, durasi gerak | `css/1-tokens.css` | Semua token ada di satu file, jadi cukup diubah di sana |

> [!WARNING]
> Token huruf é kaca (`--e-fill`, `--e-rim`, `--e-filter`) sengaja ditulis di `<style>` dalam `index.html` karena merujuk `url(#id)` ke SVG di halaman. Jangan dipindah ke file CSS, karena sebagian browser lalu mencari `#id` itu di file CSS-nya dan é tampil tanpa efek kaca.

<br>

<div align="center">
<sub>© 2026 énvelope · <a href="https://envelope.id">envelope.id</a> · <a href="https://www.instagram.com/envelope.id/">@envelope.id</a></sub>
</div>
