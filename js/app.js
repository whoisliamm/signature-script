(function(){
"use strict";
/* Selama halaman dimuat tidak ada transisi (lihat .booting di CSS) */
document.documentElement.classList.add("booting");

/* Daftar modul:
   0 utilitas · 1 data · 2 skor suasana · 3 penyimpanan ♡ · 4 pemuat font · 5 kartu font
   6 nama dan langkah 2 · 7 posisi é · 8 rekomendasi · 9 katalog · 10 pratinjau (mini, bandingkan)
   11 kirim/salin · 12 simpan pilihan · 13 dialog dan navigasi · 14 mulai */

/* =====================================================================
   0. Utilitas, titik henti, token gerak, dan elemen yang dipakai banyak modul
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const hasIO = "IntersectionObserver" in window;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const canAnimate = () => !reducedMotion() && !!Element.prototype.animate;

/* Titik henti yang juga dipakai skrip. Angkanya sama dengan media query di CSS (bagian 6) */
const BP_DESKTOP = "(min-width:1200px)";    // é memakai posisi tetap desktop
const BP_NARROW = "(max-width:899.98px)";   // satu kolom langkah 3 dan pratinjau mini
const isDesktop = () => matchMedia(BP_DESKTOP).matches;
const narrow = matchMedia(BP_NARROW);

/* Token gerak dibaca dari CSS, supaya durasi dan kurva langkah 2 hanya ditulis sekali (--dur-reveal, --ease) */
const rootStyle = getComputedStyle(document.documentElement);
function cssDurationMs(token, fallback){
  const v = rootStyle.getPropertyValue(token).trim();
  const ms = v.endsWith("ms") ? parseFloat(v) : parseFloat(v) * 1000;
  return Number.isFinite(ms) ? ms : fallback;
}
const REVEAL_MS = cssDurationMs("--dur-reveal", 1000);
const EASE = rootStyle.getPropertyValue("--ease").trim() || "cubic-bezier(.2,.7,.2,1)";
const EASE_MOVE = "cubic-bezier(.2,.8,.2,1)";   // kartu yang tetap ada bergeser ke posisi barunya saat suasana diganti
/* Durasi dan jeda Web Animations (ms). Gerak yang ditulis di CSS memakai token --dur-* */
const MOTION = {
  fontIn: 320,                       // contoh huruf muncul setelah fontnya selesai dimuat
  descOut: 150, descIn: 220,         // keterangan suasana keluar / masuk
  cardOut: 180, cardMove: 380,       // kartu yang hilang / bergeser saat suasana diganti
  cardIn: 280, cardInDelay: 120, cardInStep: 50,   // kartu baru masuk berurutan
  moodLock: 400,                     // klik suasana berikutnya diproses setelah jeda ini
  headSteps: [0, 60, 100, 140, 180], // penanda langkah, judul, keterangan, deretan chip (satu baris), keterangan suasana
  cardStep: 50, cardStepMax: 300,    // kartu langkah 2 naik berurutan; jeda kartu terakhir paling lama 300 ms
  cardsAfterHead: 150,               // kartu yang terlihat bersama judul menyusul 150 ms setelah judul mulai naik
  sampleStep: 40,                    // nama diperbaiki: contoh huruf di kartu naik berurutan
  fadeOut: 120, fadeIn: 240,         // crossfade pratinjau
  fadeWait: 600                      // crossfade menunggu font baru paling lama selama ini
};

function focusHeading(el){ el.tabIndex = -1; el.focus({preventScroll:true}); }
/* Panjang token CSS dalam piksel (termasuk clamp()), supaya rumusnya tidak perlu disalin ke JS */
function cssLength(token, host){
  const probe = document.createElement("div");
  probe.style.cssText = `position:absolute;visibility:hidden;width:0;height:var(${token})`;
  host.appendChild(probe);
  const px = probe.getBoundingClientRect().height;
  probe.remove();
  return px;
}

const hero = $(".hero"), rec = $("#rec"), sample = $("#sample"), nameInputs = $$(".name-input");
const viewMain = $("#view-main"), viewCat = $("#view-semua");
const previewDlg = $("#preview-dlg"), compareDlg = $("#compare-dlg"), copyDlg = $("#copy-dlg");
const undanganSec = $("#undangan");
const inCatalog = () => !viewCat.hidden;

/* =====================================================================
   1. Data: aksara, kurasi suasana, font pasangan, kutipan, palet.
   Data 303 font ada di konstanta F pada js/fonts-data.js dan tidak diubah.
   ===================================================================== */
const byName = new Map(F.map((f, i) => [f.n, i]));
/* Nilai tag karakter Google Fonts (0–100) */
const fontTag = (f, k) => (f.t && f.t[k]) || 0;
const isChinese = f => f.ps === "Hans" || f.ps === "Hant";

/* Contoh aksara untuk font yang punya aksara non-Latin */
const NATIVE = {Hans:"百年好合 永结同心",Hant:"百年好合 永結同心",Kore:"백년해로",Jpan:"ご結婚おめでとう",Hira:"ごけっこんおめでとう",Thai:"ยินดีด้วย",Deva:"शुभ विवाह",Hebr:"מזל טוב",Arab:"زواج مبارك",Mlym:"വിവാഹ ആശംസകൾ",Taml:"திருமண வாழ்த்துக்கள்",Telu:"వివాహ శుభాకాంక్షలు"};
const SCRIPT_NAME = {Hans:"Mandarin Sederhana",Hant:"Mandarin Tradisional",Kore:"Korea",Jpan:"Jepang",Hira:"Jepang (Hiragana)",Thai:"Thai",Deva:"Devanagari",Hebr:"Ibrani",Arab:"Arab",Mlym:"Malayalam",Taml:"Tamil",Telu:"Telugu"};
const THIN_SX = 46;          // ketebalan goresan (sx) di bawah ini diberi label "Garis tipis"
const DEFAULT_NAMES = "Raka & Nadia";
const DEFAULT_FONT = "Great Vibes";   // font nama di pratinjau sebelum klien mencoba font sendiri
const REC_COUNT = 8;         // kartu per suasana di langkah 2
const LIST_SIZE = 16;        // panjang daftar suasana sebelum dipotong
const PAGE_SIZE = 24;        // kartu per tahap di katalog, supaya halaman di HP tidak puluhan ribu piksel

/* Pilihan kami: kelompok rekomendasi dari katalog PDF */
const CURATED = {
  elegan:["Great Vibes","Pinyon Script","Alex Brush","Rouge Script","Monsieur La Doulaise","Petit Formal Script","Imperial Script","Tangerine"],
  romantis:["Parisienne","Allura","Italianno","Arizonia","Ephesis","WindSong","Corinthia","Lavishly Yours"],
  mewah:["Ballet","Bonheur Royale","Mrs Saint Delafield","Herr Von Muellerhoff","Luxurious Script","Moon Dance","Qwigley","Mr De Haviland"],
  modern:["Ms Madi","Birthstone","Allison","Hurricane","Send Flowers","Mea Culpa","The Nautigal","Ingrid Darling"],
  rustic:["Homemade Apple","Sacramento","Dancing Script","Satisfy","Kristi","Cedarville Cursive","La Belle Aurore","Dawning of a New Day"],
  santai:["Caveat","Pacifico","Cookie","Kaushan Script","Amatic SC","Patrick Hand","Indie Flower","Gloria Hallelujah"],
  mandarin:["Ma Shan Zheng","Long Cang","Zhi Mang Xing","Liu Jian Mao Cao"]
};
/* Suasana: urutan tambahan dihitung dari tag karakter Google Fonts (tidak ditampilkan ke klien) */
const MOODS = [
  {id:"elegan", label:"Elegan", desc:"Klasik dan rapi. Cocok untuk resepsi di gedung atau ballroom.", w:{fo:1, so:.8, ca:.3, ch:-.6, aw:-.4, lw:-.6, lo:-.3}},
  {id:"romantis", label:"Romantis", desc:"Lengkung lembut untuk tema bunga, pastel, atau garden party.", w:{fa:.7, ar:.5, va:.6, so:.3, ch:-.5, ru:-.4, lw:-.6}},
  {id:"mewah", label:"Mewah", desc:"Hiasan huruf yang besar dan dramatis. Paling cantik untuk nama yang ditulis besar.", w:{fa:1, so:.7, fo:.5, ar:.3, ch:-.7, ru:-.5, lw:-.6}},
  {id:"modern", label:"Modern", desc:"Goresan tipis tanpa banyak hiasan. Cocok untuk undangan dengan banyak ruang kosong dan satu warna.", w:{so:.4, ca:.5, up:.2, ch:-.6, lo:-.5, fa:-.2, lw:-.6}, thin:true},
  {id:"rustic", label:"Rustic", desc:"Terasa seperti tulisan tangan sungguhan. Cocok untuk tema outdoor dan kayu.", w:{vi:.6, si:.6, hw:.5, ru:.15, lo:-.5, ch:-.4, fo:-.3, lw:-.4}},
  {id:"santai", label:"Ceria", desc:"Lebih tebal dan ramah. Cocok juga untuk aqiqah atau ulang tahun.", w:{ha:.6, pl:.6, cu:.4, inf:.3, ch:-.25, lo:-.2, so:-.3, fo:-.3}},
  {id:"mandarin", label:"Tulisan Mandarin", desc:"Font bergaya kuas untuk tulisan Mandarin di undangan Chinese wedding."}
];
const MOOD_ALL = {id:"semua", label:"Semua suasana", desc:"Campuran dari semua suasana. Pilih satu suasana untuk melihat font yang sejenis."};

/* Font pasangan untuk judul dan isi. desc ditulis dalam bahasa sehari-hari untuk klien.
   aff = kecocokan dengan suasana elegan, romantis, mewah, modern, rustic, ceria */
const PARTNERS = [
  {n:"Cormorant Garamond", hw:600, body:true, aff:[.9,.8,.7,.4,.3,.1], desc:"Garis tebal dan tipis bergantian, anggun saat ditulis besar"},
  {n:"Playfair Display", hw:600, body:false, aff:[.7,.6,.9,.3,.2,.1], desc:"Tegas dan lebar, judul langsung menonjol"},
  {n:"Bodoni Moda", hw:500, body:false, aff:[.6,.4,1,.6,.1,0], desc:"Sebagian garisnya setipis rambut, seperti judul majalah"},
  {n:"Italiana", hw:400, body:false, aff:[.6,.6,.7,.9,.1,0], desc:"Tinggi dan ramping, terasa ringan di ukuran besar"},
  {n:"Cinzel", hw:500, body:false, aff:[.8,.3,.9,.2,.3,0], desc:"Hanya huruf kapital, seperti ukiran di batu"},
  {n:"Marcellus", hw:400, body:false, aff:[.7,.6,.5,.4,.5,.1], desc:"Klasik seperti tulisan di prasasti kuno, tetap terasa lembut"},
  {n:"Prata", hw:400, body:false, aff:[.7,.6,.7,.4,.2,.1], desc:"Tebal dengan lengkung bulat, kuat untuk judul pendek"},
  {n:"Gilda Display", hw:400, body:false, aff:[.7,.7,.6,.5,.2,.1], desc:"Tipis dan tinggi, pas untuk judul satu baris"},
  {n:"EB Garamond", hw:500, body:true, aff:[.8,.6,.6,.3,.5,.2], desc:"Seperti huruf di buku klasik, nyaman dibaca panjang"},
  {n:"Lora", hw:500, body:true, aff:[.5,.8,.3,.3,.6,.4], desc:"Lengkungnya lembut, tetap jelas untuk paragraf"},
  {n:"Libre Baskerville", hw:600, body:true, aff:[.6,.4,.5,.2,.6,.2], desc:"Huruf lebar dan tegak, terbaca jelas di layar HP"},
  {n:"Montserrat", hw:500, body:true, aff:[.3,.2,.3,.9,.4,.5], desc:"Tanpa hiasan di ujung huruf, juga dipakai di katalog énvelope"},
  {n:"Josefin Sans", hw:600, body:true, aff:[.3,.4,.3,.7,.8,.4], desc:"Rapi dan membulat, bernuansa vintage tahun 1920-an"},
  {n:"Jost", hw:500, body:true, aff:[.3,.3,.4,.9,.4,.4], desc:"Bersih dan rapi, cocok untuk teks pendek"},
  {n:"Raleway", hw:500, body:true, aff:[.4,.4,.5,.7,.3,.3], desc:"Tipis dengan huruf W bersilang yang khas"},
  {n:"Tenor Sans", hw:400, body:true, aff:[.6,.5,.6,.7,.2,.1], desc:"Tenang dan formal, tebal-tipisnya halus"},
  {n:"Mulish", hw:600, body:true, aff:[.2,.3,.2,.7,.5,.6], desc:"Polos dan netral, tidak bersaing dengan font nama"},
  {n:"Quicksand", hw:600, body:true, aff:[.1,.4,0,.5,.4,1], desc:"Ujung hurufnya membulat, terasa santai"},
  {n:"Nunito", hw:700, body:true, aff:[.1,.3,0,.4,.5,.9], desc:"Bulat dan agak tebal, cocok untuk acara anak atau aqiqah"},
  {n:"Noto Serif SC", hw:600, body:true, cjk:"Hans", aff:[.5,.4,.5,.4,.4,.3], desc:"Untuk tulisan Mandarin sederhana, seperti yang dipakai di Tiongkok daratan"},
  {n:"Noto Serif TC", hw:600, body:true, cjk:"Hant", aff:[.5,.4,.5,.4,.4,.3], desc:"Untuk tulisan Mandarin tradisional, seperti yang dipakai di Taiwan dan Hong Kong"},
  {n:"Noto Serif JP", hw:600, body:true, cjk:"Jpan", aff:[.5,.4,.5,.4,.4,.3], desc:"Untuk tulisan Jepang"},
  {n:"Noto Serif KR", hw:600, body:true, cjk:"Kore", aff:[.5,.4,.5,.4,.4,.3], desc:"Untuk tulisan Korea"}
];
const PARTNER_BY_NAME = new Map(PARTNERS.map(p => [p.n, p]));
/* Font pasangan yang hanya punya satu ketebalan di Google Fonts (dimuat tanpa sumbu wght) */
const STATIC_FONTS = new Set(["Marcellus","Prata","Gilda Display","Italiana","Tenor Sans"]);
/* Pasangan pilihan tim: saat klien memilih huruf nama ini, pasangan ini otomatis jadi pilihan pertama di pratinjau */
const PRESETS = new Map([
  ["Great Vibes", ["Cormorant Garamond","Cormorant Garamond"]],
  ["Parisienne", ["Lora","Lora"]],
  ["Pinyon Script", ["Cinzel","EB Garamond"]],
  ["Ms Madi", ["Montserrat","Montserrat"]],
  ["Homemade Apple", ["Josefin Sans","Josefin Sans"]],
  ["Allura", ["Marcellus","Lora"]],
  ["Caveat", ["Quicksand","Nunito"]],
  ["Ma Shan Zheng", ["Cinzel","Noto Serif SC"]]
]);
/* Huruf kutipan: italic yang tetap enak dibaca beberapa baris, dipasangkan dengan huruf Arab untuk ayat.
   Tiga teratas tampil sebagai rekomendasi, sisanya lewat tombol "Lihat pilihan lain". aff sama seperti PARTNERS */
const QUOTES = [
  {n:"Cormorant Garamond", w:500, ar:"Amiri", aff:[.9,.8,.9,.3,.2,.1], desc:"Miring dan tipis, paling cantik untuk kutipan pendek"},
  {n:"EB Garamond", w:400, ar:"Amiri", aff:[.8,.6,.8,.3,.4,.2], desc:"Miring seperti di buku klasik, nyaman untuk terjemahan ayat yang panjang"},
  {n:"Lora", w:400, ar:"Scheherazade New", aff:[.6,.9,.5,.5,.6,.5], desc:"Lengkung lembut, tetap jelas di beberapa baris"},
  {n:"Libre Baskerville", w:400, ar:"Noto Naskh Arabic", aff:[.7,.5,.6,.4,.5,.3], desc:"Huruf lebar, tetap terbaca di layar kecil"},
  {n:"Josefin Sans", w:300, ar:"Noto Naskh Arabic", aff:[.2,.3,.1,.9,.6,.6], desc:"Tipis dan rapi, cocok untuk kutipan satu kalimat"},
  {n:"Playfair Display", w:400, ar:"Amiri", aff:[.7,.6,.9,.4,.2,.2], desc:"Tegas, cocok untuk kutipan yang ditulis besar"},
  {n:"Crimson Pro", w:400, ar:"Scheherazade New", aff:[.7,.7,.6,.4,.5,.3], desc:"Miring gaya buku sastra, nyaman dibaca panjang"},
  {n:"Libre Caslon Text", w:400, ar:"Amiri", aff:[.7,.6,.6,.3,.6,.3], desc:"Miring gaya buku cetakan lama"},
  {n:"Spectral", w:300, ar:"Noto Naskh Arabic", aff:[.6,.5,.5,.7,.3,.2], desc:"Tipis dan tajam, dirancang untuk dibaca di layar"},
  {n:"Merriweather", w:300, ar:"Noto Naskh Arabic", aff:[.4,.4,.3,.5,.7,.6], desc:"Hurufnya agak lebar, paling mudah dibaca di HP"},
  {n:"Montserrat", w:300, ar:"Noto Naskh Arabic", aff:[.2,.2,.2,.9,.4,.5], desc:"Tanpa hiasan di ujung huruf, sama dengan font katalog énvelope"},
  {n:"Nunito", w:400, ar:"Noto Naskh Arabic", aff:[.1,.3,.1,.5,.6,.9], desc:"Ujung membulat, terasa santai untuk acara keluarga"}
];
/* Font teks Arab untuk ayat. Bawaannya mengikuti font kutipan; klien bisa memilih sendiri */
const ARABIC = [
  {n:"Amiri", desc:"Klasik seperti di mushaf cetak, paling umum di undangan"},
  {n:"Scheherazade New", desc:"Lebih lebar dan lapang, harakatnya mudah dibaca"},
  {n:"Noto Naskh Arabic", desc:"Sederhana dan bersih, jelas di layar HP"}
];
/* Contoh isi. Ayat: QS Ar-Rum 21 dengan terjemahan Kemenag. Kutipan biasa: Kahlil Gibran, The Prophet (1923, domain publik) */
const QUOTE_TEXT = {
  ayat: {ar:"وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُمْ مِنْ أَنْفُسِكُمْ أَزْوَاجًا لِتَسْكُنُوا إِلَيْهَا وَجَعَلَ بَيْنَكُمْ مَوَدَّةً وَرَحْمَةً ۚ إِنَّ فِي ذَٰلِكَ لَآيَاتٍ لِقَوْمٍ يَتَفَكَّرُونَ", id:"Di antara tanda-tanda (kebesaran)-Nya ialah bahwa Dia menciptakan pasangan-pasangan untukmu dari (jenis) dirimu sendiri agar kamu merasa tenteram kepadanya. Dia menjadikan di antaramu rasa cinta dan kasih sayang. Sesungguhnya pada yang demikian itu benar-benar terdapat tanda-tanda (kebesaran Allah) bagi kaum yang berpikir.", src:"QS. Ar-Rum: 21"},
  biasa: {id:"And think not you can direct the course of love, for love, if it finds you worthy, directs your course.", lang:"en", src:"Kahlil Gibran, The Prophet"}
};
/* Warna latar undangan. Satu-satunya tempat warna dan nama palet ditulis (tombol warna dirender dari sini) */
const PALETTES = [
  {name:"Putih", bg:"#FFFFFC", ink:"#222426"},
  {name:"Hitam", bg:"#1F2021", ink:"#F2F3F4"},
  {name:"Biru tua", bg:"#385259", ink:"#FFFFFC"},
  {name:"Krem", bg:"#F6EFE4", ink:"#3B2F27"}
];
/* Tumpukan font cadangan: satu tempat untuk semua contoh huruf */
/* Tanda kutip tunggal, supaya aman dipakai di atribut style="…" di dalam template HTML */
const STACK = {
  script: f => `'${f.n}', 'Montserrat', sans-serif`,   // font nama dari katalog
  serif: n => `'${n}', Georgia, serif`,                // font judul dan kutipan
  sans: n => `'${n}', 'Montserrat', sans-serif`,       // font isi
  arabic: n => `'${n}', 'Amiri', serif`                // teks Arab
};

/* =====================================================================
   2. Skor suasana (logika tidak diubah; hanya pengambilan daftar kurasi dijadikan satu fungsi)
   ===================================================================== */
const MOOD6 = MOODS.slice(0, 6);
const thinScore = f => f.sx ? Math.max(0, Math.min(70, (75 - f.sx) * 1.6)) : 0;
const moodScore = (f, m) => { let s = 0; for (const k in m.w) s += fontTag(f, k) * m.w[k]; if (m.thin) s += thinScore(f); return s; };
const moodMax = MOOD6.map(m => Math.max(1, ...F.map(f => moodScore(f, m))));
const moodVec = f => MOOD6.map((m, k) => Math.max(0, moodScore(f, m)) / moodMax[k]);
/* Indeks font pilihan tim untuk satu suasana (nama yang tidak ada di katalog dilewati) */
const curatedIndexes = id => (CURATED[id] || []).filter(n => byName.has(n)).map(n => byName.get(n));
/* Urutan katalog: font pilihan tim (per suasana) lebih dulu, lalu sisanya menurut abjad */
const CURATED_IDX = [...new Set(Object.keys(CURATED).flatMap(curatedIndexes))];
const CURATED_SET = new Set(CURATED_IDX);
const CATALOG_ORDER = CURATED_IDX.concat(F.map((_, i) => i).filter(i => !CURATED_SET.has(i)));
/* Daftar suasana untuk langkah 2: pilihan tim, lalu font dengan skor suasana tertinggi */
function moodList(m){
  const picked = curatedIndexes(m.id);
  if (m.id === "mandarin") {
    F.forEach((f, i) => { if (isChinese(f) && !picked.includes(i)) picked.push(i); });
    return picked;
  }
  const extra = F.map((f, i) => [i, moodScore(f, m)]).filter(([i, s]) => s > 0 && F[i].el && !picked.includes(i)).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  return picked.concat(extra).slice(0, LIST_SIZE);
}
/* Daftar suasana untuk filter katalog: pilihan tim, lalu font yang skor suasananya tinggi. Tulisan Mandarin: semua font beraksara Mandarin */
const MOOD_FIT = .5, moodCache = new Map();
function moodIndexes(id){
  if (moodCache.has(id)) return moodCache.get(id);
  const k = MOOD6.findIndex(m => m.id === id);
  const cur = curatedIndexes(id), set = new Set(cur);
  const rest = id === "mandarin"
    ? F.map((_, i) => i).filter(i => !set.has(i) && isChinese(F[i]))
    : F.map((f, i) => [i, moodVec(f)[k]]).filter(([i, s]) => !set.has(i) && s >= MOOD_FIT).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const list = cur.concat(rest); moodCache.set(id, list); return list;
}

/* =====================================================================
   3. Penyimpanan di perangkat: tanda ♡ (pilihan klien disimpan di bagian 12)
   ===================================================================== */
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} },
  remove(k){ try { localStorage.removeItem(k); } catch(e){} }
};
const MARKS_KEY = "env-font-marks";
const saved = new Set(store.get(MARKS_KEY, []).filter(n => byName.has(n)));
const heartIcon = on => on ? "♥" : "♡";
const heartLabel = on => on ? "Ditandai" : "Tandai";

function saveButtonHTML(i){
  const on = saved.has(F[i].n);
  return `<button class="save" type="button" data-act="save" data-i="${i}" aria-pressed="${on}"><span class="heart" aria-hidden="true">${heartIcon(on)}</span><span class="save-label">${heartLabel(on)}</span><span class="sr-only"> ${esc(F[i].n)}</span></button>`;
}
/* Satu font bisa tampil di langkah 2 dan katalog sekaligus: semua tombolnya diperbarui bersama */
function syncSaveButtons(i){
  const on = saved.has(F[i].n);
  $$(`button[data-act="save"][data-i="${i}"]`).forEach(b => {
    b.setAttribute("aria-pressed", on);
    b.querySelector(".heart").textContent = heartIcon(on);
    b.querySelector(".save-label").textContent = heartLabel(on);
  });
}
function toggleSave(i){
  const n = F[i].n;
  if (saved.has(n)) saved.delete(n); else saved.add(n);
  store.set(MARKS_KEY, [...saved]);
  syncSaveButtons(i);
  if ($("#f-saved").checked) applyFiltersAnimated();
  renderSavedState();
}

/* =====================================================================
   4. Pemuat font Google (lazy-load per kartu, dikumpulkan per 10 font)
   ===================================================================== */
const BATCH_SIZE = 10, BATCH_DELAY_MS = 120, LOAD_TIMEOUT_MS = 15000;
const enc = n => encodeURIComponent(n).replace(/%20/g, "+");
const familyParam = f => "family=" + enc(f.n) + (f.i ? ":ital,wght@1," + f.w : (f.w !== 400 ? ":wght@" + f.w : ""));
const fontShorthand = f => `${f.i ? "italic " : ""}${f.w} 40px "${f.n}"`;
const probeText = f => "Aa&" + (f.ps ? NATIVE[f.ps] || "" : "");
/* Status per font: idle → loading → ok | fail */
const status = new Array(F.length).fill("idle");
const fontListeners = new Map(), anyFontListeners = new Set();
function onFont(i, fn){
  if (!fontListeners.has(i)) fontListeners.set(i, new Set());
  fontListeners.get(i).add(fn); fn(status[i]);
  return () => fontListeners.get(i).delete(fn);
}
const onAnyFont = fn => anyFontListeners.add(fn);
function setStatus(i, s){
  status[i] = s;
  (fontListeners.get(i) || []).forEach(fn => fn(s));
  anyFontListeners.forEach(fn => fn(i, s));
}
function fontSettled(i){
  if (status[i] === "ok" || status[i] === "fail") return Promise.resolve();
  return new Promise(res => { const off = onFont(i, s => { if (s === "ok" || s === "fail") { off(); res(); } }); });
}
function addSheet(href){
  return new Promise((res, rej) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href;
    l.onload = () => res(l); l.onerror = () => { l.remove(); rej(new Error("css")); };
    document.head.appendChild(l);
  });
}
async function verifyFonts(idxs){
  await Promise.all(idxs.map(async i => {
    const f = F[i];
    try {
      const timeout = new Promise((_, r) => setTimeout(() => r(new Error("timeout")), LOAD_TIMEOUT_MS));
      const faces = await Promise.race([document.fonts.load(fontShorthand(f), probeText(f)), timeout]);
      setStatus(i, faces && faces.length ? "ok" : "fail");
    } catch(e){ setStatus(i, "fail"); }
  }));
}
/* Satu stylesheet untuk satu kelompok; kalau gagal, dicoba satu per satu supaya satu font rusak tidak menjatuhkan semuanya */
async function loadBatch(idxs){
  idxs.forEach(i => setStatus(i, "loading"));
  const href = "https://fonts.googleapis.com/css2?" + idxs.map(i => familyParam(F[i])).join("&") + "&display=swap";
  try { await addSheet(href); await verifyFonts(idxs); }
  catch(e){
    if (idxs.length === 1) { setStatus(idxs[0], "fail"); return; }
    for (const i of idxs) await loadBatch([i]);
  }
}
let loadQueue = new Set(), queueTimer;
function requestFont(i){
  if (status[i] !== "idle") return;
  loadQueue.add(i); clearTimeout(queueTimer);
  queueTimer = setTimeout(() => {
    const all = [...loadQueue]; loadQueue = new Set();
    for (let k = 0; k < all.length; k += BATCH_SIZE) loadBatch(all.slice(k, k + BATCH_SIZE));
  }, BATCH_DELAY_MS);
}
function retryFont(i){ status[i] = "idle"; requestFont(i); }
const fontObserver = hasIO ? new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { requestFont(+e.target.dataset.font); fontObserver.unobserve(e.target); } });
}, {rootMargin:"300px 0px"}) : null;
function loadWhenVisible(el, i){ el.dataset.font = i; if (fontObserver) fontObserver.observe(el); else requestFont(i); }

/* Font tambahan untuk pratinjau (judul, isi, kutipan italic, Arab): satu cache untuk semuanya */
const extraFonts = new Map();
function loadExtraFont(family, axes, shorthand, text){
  const key = family + axes;
  if (extraFonts.has(key)) return extraFonts.get(key);
  const href = "https://fonts.googleapis.com/css2?family=" + enc(family) + axes + "&display=swap";
  const pr = addSheet(href).then(() => document.fonts.load(shorthand, text)).then(f => f.length > 0).catch(() => false);
  extraFonts.set(key, pr); return pr;
}
function loadPartner(name){
  const p = PARTNER_BY_NAME.get(name);
  const weights = [...new Set([400, p.hw])].sort((a, b) => a - b).join(";");
  return loadExtraFont(name, STATIC_FONTS.has(name) ? "" : ":wght@" + weights, `400 20px "${name}"`, p.cjk ? NATIVE[p.cjk] : "Aa");
}
const loadItalic = q => loadExtraFont(q.n, ":ital,wght@1," + q.w, `italic ${q.w} 16px "${q.n}"`, "Aa");
const loadArabic = name => loadExtraFont(name, "", `400 22px "${name}"`, "وَمِنْ");

/* =====================================================================
   5. Kartu font (dipakai langkah 2 dan katalog)
   ===================================================================== */
const specHTML = f => `<span class="latin"></span>${f.ps && NATIVE[f.ps] ? `<span class="native">${NATIVE[f.ps]}</span>` : ""}`;
function styleFont(el, f){ el.style.fontFamily = STACK.script(f); el.style.fontWeight = f.w; el.style.fontStyle = f.i ? "italic" : "normal"; }
/* Label kartu hanya yang berguna bagi klien. Info teknis tim (Elementor, variable, tahun rilis) tidak ditampilkan */
function badgesHTML(i, inCatalogGrid){
  const f = F[i], labels = [];
  if (inCatalogGrid && CURATED_SET.has(i)) labels.push("Pilihan énvelope");
  if (f.ps) labels.push(`Ada huruf ${SCRIPT_NAME[f.ps] || f.ps}`);
  return labels.length ? `<div class="badges">${labels.map(t => `<span class="badge">${t}</span>`).join("")}</div>` : "";
}
/* Font bergaris tipis: keterangan singkat di bawah nama font, ditulis sebagai saran pemakaian */
const noteHTML = f => f.sx && f.sx < THIN_SX ? `<p class="card-note">Garis tipis, paling jelas saat ditulis besar</p>` : "";
/* Isi kartu. Katalog memakai ukuran contoh dari slider */
function fontCardHTML(i, inCatalogGrid){
  const f = F[i];
  return `<div class="spec${inCatalogGrid ? " spec-cat" : ""}">${specHTML(f)}</div>
    <p class="state"></p>
    <div class="rcard-foot"><h3>${esc(f.n)}</h3>
      ${noteHTML(f)}
      ${badgesHTML(i, inCatalogGrid)}
      <div class="card-actions">${saveButtonHTML(i)}<button class="btn btn-sm" type="button" data-act="try" data-i="${i}">Coba di undangan</button></div>
    </div>`;
}
/* Kartu yang sedang naik (masuk langkah 2, ganti suasana) atau masih menunggu di bawah layar: contoh hurufnya tidak dianimasikan lagi */
const cardInMotion = el => { const c = el.closest(".rcard"); return !!c && (c.classList.contains("pre-in") || c.getAnimations().some(a => a.playState === "running")); };
/* Menghubungkan satu contoh huruf dengan status pemuatannya; mengembalikan fungsi untuk melepas */
function bindSpec(spec, stateEl, i){
  styleFont(spec, F[i]);
  const off = onFont(i, s => {
    const was = spec.dataset.state;
    spec.dataset.state = s;
    /* Font yang baru selesai dimuat muncul perlahan dari redup .5 (sama dengan status memuat), jadi tidak meredup dulu */
    if (s === "ok" && was === "loading" && canAnimate() && !cardInMotion(spec)) spec.animate([{opacity:.5, transform:"translateY(4px)", offset:0}], {duration:MOTION.fontIn, easing:"ease-out"});
    if (!stateEl) return;
    if (s === "fail") {
      stateEl.innerHTML = `Font ini belum bisa ditampilkan. <button class="link" type="button">Coba lagi</button>`;
      stateEl.querySelector("button").addEventListener("click", () => retryFont(i));
    } else stateEl.textContent = s === "ok" ? "" : "Memuat…";
  });
  loadWhenVisible(spec, i);
  return off;
}

/* =====================================================================
   6. Nama klien dan pembukaan langkah 2
   ===================================================================== */
const TYPE_PAUSE_MS = 600;               // jeda ketik yang dianggap "selesai mengetik"
const UNCLIP_MS = REVEAL_MS + 300;       // cadangan: potongan isi dilepas meski transitionend tidak datang
let typeTimer, unclipTimer, lastAnimatedName = "";
function unclipRec(){ clearTimeout(unclipTimer); rec.classList.remove("is-opening"); }
rec.addEventListener("transitionend", e => { if (e.target === rec && e.propertyName === "grid-template-rows") unclipRec(); });
const hasName = () => sample.value.trim().length >= 2;
const names = () => sample.value.trim() || DEFAULT_NAMES;
const recLabel = () => hasName() ? names() : "nama Anda";

/* Ketiga kolom nama (#sample, #name2, #name3) selalu berisi teks yang sama */
function onNameInput(src){
  nameInputs.forEach(el => { if (el !== src) el.value = src.value; });
  paintNames();
  updateSend();
  updateSampleTag();
  clearTimeout(typeTimer);
  /* Dianggap selesai mengetik setelah jeda, saat menekan Enter, atau saat kolom ditinggalkan. Kolom kosong langsung menutup langkah 2 */
  typeTimer = setTimeout(syncStep2, hasName() ? TYPE_PAUSE_MS : 0);
}
function paintNames(){
  const n = names();
  catalogCards.forEach(c => { c.querySelector(".latin").textContent = n; });
  paintRecNames();
  renderPreview();
}
/* Penanda langkah 2 menutup bersamaan dengan langkah 2 yang membuka (dan sebaliknya saat nama dikosongkan).
   Geraknya ada di CSS (.rec-wait.is-gone) dengan durasi dan kurva yang sama seperti .rec, jadi bisa berbalik arah
   di tengah jalan tanpa melompat. Saat halaman dimuat tidak ada transisi (.booting) */
let booted = false;
function toggleStep2Placeholder(show){ $("#rec-wait").classList.toggle("is-gone", !show); }
/* Membuka atau menutup langkah 2 sesuai isi kolom nama */
function syncStep2(){
  const open = hasName();
  $("#hero-msg").textContent = open ? "Font di bawah sudah memakai nama Anda." : "Setelah nama diketik, pilihan font muncul di bawah.";
  /* Selama membuka, isi dipotong atas-bawah supaya tidak tumpah ke langkah 3. Potongan dilepas begitu transisi tinggi selesai
     (transitionend), dengan timer cadangan untuk browser yang tidak menganimasikan grid-template-rows */
  if (booted && rec.classList.contains("is-empty") && open && !reducedMotion()) {
    rec.classList.add("is-opening");
    clearTimeout(unclipTimer); unclipTimer = setTimeout(unclipRec, UNCLIP_MS);
  }
  rec.classList.toggle("is-empty", !open);
  toggleStep2Placeholder(!open);
  hero.classList.toggle("has-rec", open);
  /* Nama di judul dan kartu langkah 2 sudah dicat oleh paintNames() saat kolom diketik.
     Posisi é sengaja tidak dihitung di sini: hanya saat halaman dimuat dan saat lebar layar berubah.
     Animasi penuh (judul langkah 2, pilihan suasana, kartu) hanya saat nama pertama kali diisi, atau diisi lagi setelah dikosongkan.
     Saat nama hanya diperbaiki, cukup contoh huruf di kartu */
  const n = open ? names() : "";
  if (!n) lastAnimatedName = "";
  else if (n !== lastAnimatedName) { const fresh = !lastAnimatedName; lastAnimatedName = n; if (fresh) animateStep2Entrance(); else animateSampleText(); }
}
nameInputs.forEach(el => el.addEventListener("input", () => onNameInput(el)));
/* Enter atau "Selesai" di keyboard HP: buka langkah 2 dan gulir ke sana, supaya kartu yang muncul tidak terlewat */
sample.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(typeTimer); syncStep2(); if (hasName()) goTo("rec"); } });
sample.addEventListener("change", () => { clearTimeout(typeTimer); syncStep2(); });

/* =====================================================================
   7. Posisi huruf é di bawah 1200px
   Di bawah 1200px é diletakkan di belakang deretan kartu pertama (langkah 2 atau grid katalog).
   Posisi di halaman utama dihitung seolah langkah 2 sudah terbuka, termasuk margin atasnya,
   sehingga hasilnya sama sebelum, selama, dan sesudah langkah 2 membuka
   ===================================================================== */
const E_ACCENT_RATIO = .1;   // aksen é dimulai 10% dari atas SVG (y 90 dari viewBox 900)
const E_NUDGE = 4;           // é turun 4px dari tepi atas deretan kartu
const E_FALLBACK_H = 352;    // tinggi é di HP sebelum SVG sempat diukur
const glassHeight = svg => svg.getBoundingClientRect().height || E_FALLBACK_H;
function placeHeroGlass(){
  if (isDesktop()) return;
  const g = hero.querySelector(".glass-e"), h = glassHeight(g);
  const recBox = rec.getBoundingClientRect();
  const recTop = recBox.top - parseFloat(getComputedStyle(rec).marginTop);
  const railOffset = $("#rec-fonts").getBoundingClientRect().top - recBox.top;
  const openMargin = cssLength("--flow-gap", hero);
  hero.style.setProperty("--e-y", Math.round(recTop - hero.getBoundingClientRect().top + openMargin + railOffset + E_NUDGE - h * E_ACCENT_RATIO) + "px");
}
function placeCatalogGlass(){
  if (!inCatalog() || isDesktop()) return;
  const band = $("#semua"), g = band.querySelector(".glass-e"), h = glassHeight(g);
  band.style.setProperty("--e-y", Math.round($("#grid").getBoundingClientRect().top - band.getBoundingClientRect().top + E_NUDGE - h * E_ACCENT_RATIO) + "px");
}
let glassWidth = 0;
function placeAllGlass(){ glassWidth = innerWidth; placeHeroGlass(); placeCatalogGlass(); }

/* =====================================================================
   8. Rekomendasi (langkah 2)
   ===================================================================== */
let recMood = "semua", recUnbind = [];
const moodById = id => id === "semua" ? MOOD_ALL : MOODS.find(m => m.id === id);
function recFonts(mood){
  if (mood === "semua") {
    /* Delapan font: dua dari elegan dan romantis, satu dari empat suasana lainnya */
    const pick = [];
    MOOD6.forEach(m => CURATED[m.id].slice(0, m.id === "elegan" || m.id === "romantis" ? 2 : 1).forEach(n => pick.push(byName.get(n))));
    return pick;
  }
  return moodList(moodById(mood)).slice(0, REC_COUNT);
}
function renderMoods(){
  $("#moods").innerHTML = [MOOD_ALL].concat(MOODS).map(m => `<button class="chip" type="button" data-m="${m.id}" aria-pressed="${m.id === recMood}">${esc(m.label)}</button>`).join("");
  updateMoodFade();
}
/* Tanda geser chip suasana di HP: tepi memudar hanya di sisi yang masih menyimpan chip */
function updateMoodFade(){
  const el = $("#moods"), max = el.scrollWidth - el.clientWidth;
  el.classList.toggle("can-left", el.scrollLeft > 2);
  el.classList.toggle("at-end", el.scrollLeft >= max - 2);
}
$("#moods").addEventListener("scroll", updateMoodFade, {passive: true});
/* Nama di judul langkah 2 ("nama Anda" selama kosong) dan di contoh huruf setiap kartu */
function paintRecNames(){
  $("#rec-names").textContent = recLabel();
  const n = names(); $$("#rec .latin").forEach(el => { el.textContent = n; });
}
function renderRec(){
  renderMoods();
  $("#mood-desc").textContent = moodById(recMood).desc;
  recUnbind.forEach(off => off()); recUnbind = [];
  const fonts = recFonts(recMood);
  $("#rec-fonts").innerHTML = fonts.map(i => `<article class="rcard glass" data-i="${i}">${fontCardHTML(i, false)}</article>`).join("");
  $$("#rec-fonts .rcard").forEach((el, k) => recUnbind.push(bindSpec(el.querySelector(".spec"), el.querySelector(".state"), fonts[k])));
  paintRecNames();
}
/* Gerak ganti kategori, dipakai bersama oleh pilihan suasana di langkah 2 dan filter di katalog, supaya keduanya sama persis:
   kartu yang tidak ikut keluar dulu bersama keterangannya, kartu yang tetap ada bergeser ke posisi barunya (FLIP),
   lalu kartu baru masuk berurutan */
/* Gerak kartu dicatat sendiri, karena browser tidak melaporkan animasi milik kartu yang sedang dilepas dari halaman
   (getAnimations() kosong). Tanpa catatan ini, kartu katalog yang keluar dengan fill "forwards" tetap transparan
   saat dipasang lagi oleh filter berikutnya */
const cardAnims = new WeakMap();
function animCard(el, keyframes, options){
  const a = el.animate(keyframes, options);
  cardAnims.set(el, (cardAnims.get(el) || []).concat(a));
  return a;
}
const swapOut = el => animCard(el, [{opacity:1, transform:"none"}, {opacity:0, transform:"scale(.9)"}], {duration:MOTION.cardOut, easing:"ease-in", fill:"forwards"});
const swapMove = (el, from) => {
  const to = el.getBoundingClientRect(), dx = from.left - to.left, dy = from.top - to.top;
  if (dx || dy) animCard(el, [{transform:`translate(${dx}px,${dy}px)`}, {transform:"none"}], {duration:MOTION.cardMove, easing:EASE_MOVE});
};
const swapIn = (el, k) => animCard(el, [{opacity:0, transform:"scale(.92)"}, {opacity:1, transform:"none"}], {duration:MOTION.cardIn, delay:MOTION.cardInDelay + Math.min(k * MOTION.cardInStep, MOTION.cardStepMax), easing:"ease-out", fill:"backwards"});
const swapTextOut = el => el.animate([{opacity:1, transform:"none"}, {opacity:0, transform:"translateY(-6px)"}], {duration:MOTION.descOut, easing:"ease-in", fill:"forwards"});
const swapTextIn = el => el.animate([{opacity:0, transform:"translateY(6px)"}, {opacity:1, transform:"none"}], {duration:MOTION.descIn, easing:"ease-out"});
/* Ganti suasana di langkah 2. Klik saat animasi berjalan disimpan dan dijalankan sesudahnya.
   Tanpa animasi kalau pengguna memilih kurangi gerakan */
let moodBusy = false, moodNext = null;
async function switchMood(id){
  if (moodBusy) { moodNext = id; return; }
  if (id === recMood) return;
  const rail = $("#rec-fonts"), desc = $("#mood-desc");
  const hadFocus = $("#moods").contains(document.activeElement);
  const refocus = () => { if (!hadFocus) return; const c = $(`#moods [data-m="${id}"]`); if (c) c.focus({preventScroll:true}); };
  if (!canAnimate()) { recMood = id; renderRec(); refocus(); return; }
  moodBusy = true;
  const next = new Set(recFonts(id));
  const old = $$(".rcard", rail);
  const leaving = old.filter(c => !next.has(+c.dataset.i));
  const descOut = swapTextOut(desc);
  await Promise.all(leaving.map(c => swapOut(c).finished).concat(descOut.finished)).catch(() => {});
  const first = new Map(old.filter(c => next.has(+c.dataset.i)).map(c => [c.dataset.i, c.getBoundingClientRect()]));
  recMood = id; renderRec(); descOut.cancel();
  /* Kartu langkah 2 masih menunggu animasi masuknya: kartu baru ikut menunggu, supaya masuknya hanya diputar sekali */
  const held = entrancePending[1];
  if (held) holdEntranceGroup(ENTRANCE_GROUPS[1]);
  if (rail.scrollWidth > rail.clientWidth) rail.scrollLeft = 0;
  swapTextIn(desc);
  let k = 0;
  if (!held) $$(".rcard", rail).forEach(c => {
    const a = first.get(c.dataset.i);
    if (a) swapMove(c, a);
    else swapIn(c, k++);
  });
  refocus();
  setTimeout(() => { moodBusy = false; const n = moodNext; moodNext = null; if (n) switchMood(n); }, MOTION.moodLock);
}
$("#moods").addEventListener("click", e => {
  const b = e.target.closest("button[data-m]"); if (b) switchMood(b.dataset.m);
});
$("#rec").addEventListener("click", e => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  if (b.dataset.act === "save") toggleSave(+b.dataset.i);
  if (b.dataset.act === "try") { tryFont(+b.dataset.i); revealPreview(); }
});

/* Animasi masuk langkah 2, dua kelompok: (1) judul, deretan chip suasana, keterangan, (2) kartu font.
   Satu momen gerak saja: jarak pendek, kartu berurutan dengan jeda terbatas (MOTION.cardStep, cardStepMax).
   Judul langsung naik kalau sudah terlihat. Kartu selalu menunggu observer, karena posisinya baru final setelah
   langkah 2 terbuka; di HP kartu biasanya masih di bawah layar (atau di bawah keyboard) dan baru naik saat digulir */
const ENTRANCE_GROUPS = [
  {anchor: () => $("#rec .rec-head"), items: () => {
    const [dStep, dTitle, dHint, dMoods, dDesc] = MOTION.headSteps;
    return [[$("#rec .rec-head .step"), dStep], [$("#rec-title"), dTitle], [$("#rec .rec-hint"), dHint], [$("#moods"), dMoods], [$("#mood-desc"), dDesc]];
  }},
  {anchor: () => $("#rec-fonts"), items: () => {
    const cs = $$("#rec-fonts .rcard"), delay = k => Math.min(k * MOTION.cardStep, MOTION.cardStepMax);
    return cs.map((c, k) => [c, delay(k)]).concat([[$("#rec .rec-more"), delay(cs.length)]]);
  }}
];
const entrancePending = [false, false], entranceObs = [];
let headPlayedAt = -Infinity;
const inView = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
function playEl(el, delay){
  el.classList.remove("is-in", "pre-in"); el.classList.add("anim-up");
  el.style.setProperty("--d", delay + "ms");
  void el.offsetWidth;
  el.classList.add("is-in");
}
/* Kartu yang masih di bawah layar saat kelompoknya naik (tablet: baris ketiga dan seterusnya) menunggu sendiri-sendiri
   dan naik saat digulir ke layar, jadi tidak ada kartu yang beranimasi tanpa terlihat */
const cardObs = hasIO ? new IntersectionObserver(es => es.forEach(en => {
  if (!en.isIntersecting) return;
  cardObs.unobserve(en.target);
  if (en.target.isConnected && en.target.classList.contains("pre-in")) playEl(en.target, 0);
}), {threshold:.15}) : null;
/* Kartu naik berurutan. Dipakai bersama oleh langkah 2, hasil pencarian di katalog, dan "Tampilkan lagi", supaya caranya sama.
   Jeda berurutan hanya dihitung di antara kartu yang terlihat; kartu di bawah layar menunggu observer */
function riseCards(els, base){
  if (!canAnimate()) return;
  let k = 0;
  els.forEach(el => {
    if (cardObs && !inView(el)) { el.classList.remove("is-in"); el.classList.add("anim-up", "pre-in"); cardObs.observe(el); return; }
    playEl(el, base + Math.min(k++ * MOTION.cardStep, MOTION.cardStepMax));
  });
}
/* Kartu katalog dipakai ulang (dipindah keluar-masuk grid): sisa gerak sebelumnya dibersihkan, supaya kartu tidak tetap
   tersembunyi dan animasi CSS-nya tidak terulang sendiri setiap kali kartu dipasang lagi */
function resetMotion(el){
  (cardAnims.get(el) || []).forEach(a => a.cancel()); cardAnims.delete(el);
  el.getAnimations().forEach(a => a.cancel());
  el.classList.remove("anim-up", "is-in", "pre-in"); el.style.removeProperty("--d");
  if (cardObs) cardObs.unobserve(el);
}
function playEntranceGroup(g, base){
  if (g === ENTRANCE_GROUPS[1]) { riseCards(g.items().map(([el]) => el), base); return; }
  g.items().forEach(([el, d]) => playEl(el, base + d));
  headPlayedAt = performance.now();
}
/* Kartu yang terlihat bersama judul menyusul MOTION.cardsAfterHead sejak judul mulai naik; kalau judul sudah lama naik, langsung */
const cardsBase = () => Math.max(0, Math.round(headPlayedAt + MOTION.cardsAfterHead - performance.now()));
function holdEntranceGroup(g){ g.items().forEach(([el]) => { el.classList.remove("is-in"); el.classList.add("anim-up", "pre-in"); }); }
function animateStep2Entrance(){
  if (!booted || reducedMotion() || inCatalog()) return;
  ENTRANCE_GROUPS.forEach((g, k) => {
    if (hasIO && (k === 1 || !inView(g.anchor()))) {
      entrancePending[k] = true; holdEntranceGroup(g);
      /* Diamati ulang supaya observer melapor posisi terbaru, juga kalau kelompoknya sudah terlihat sejak awal */
      entranceObs[k].unobserve(g.anchor()); entranceObs[k].observe(g.anchor());
      return;
    }
    entrancePending[k] = false;
    playEntranceGroup(g, k === 1 ? cardsBase() : 0);
  });
}
/* Nama diperbaiki: hanya contoh huruf di kartu yang bergerak. Kalau kartu masih menunggu animasi masuknya, biarkan animasi itu yang berjalan nanti */
function animateSampleText(){
  if (!canAnimate() || inCatalog() || entrancePending[1]) return;
  $$("#rec-fonts .latin").forEach((el, k) => el.animate([{opacity:0, transform:"translateY(8px)", offset:0}], {duration:MOTION.fontIn, delay:k * MOTION.sampleStep, easing:EASE, fill:"backwards"}));
}
if (hasIO) {
  ENTRANCE_GROUPS.forEach((g, k) => {
    entranceObs[k] = new IntersectionObserver(es => {
      if (es[es.length - 1].isIntersecting && entrancePending[k]) { entrancePending[k] = false; playEntranceGroup(g, k === 1 ? cardsBase() : 0); }
    }, {threshold:.15});
    entranceObs[k].observe(g.anchor());
  });
}

/* =====================================================================
   9. Katalog #semua: cari, filter suasana dan gaya, tanda ♡, ukuran, muat lebih banyak
   ===================================================================== */
/* Kartu katalog dibuat sekali, lalu hanya dipindah keluar-masuk grid */
const catalogCards = F.map((f, i) => {
  const a = document.createElement("article");
  a.className = "rcard glass"; a.dataset.i = i;
  a.innerHTML = fontCardHTML(i, true);
  bindSpec(a.querySelector(".spec"), a.querySelector(".state"), i);
  return a;
});
let shownCount = PAGE_SIZE, filtered = [];
function filterList(){
  const q = $("#q").value.trim().toLowerCase();
  const style = $("#f-style").value, onlySaved = $("#f-saved").checked, mood = $("#f-mood").value;
  return (mood ? moodIndexes(mood) : CATALOG_ORDER).filter(i => {
    const f = F[i];
    if (q && !(f.n.toLowerCase().includes(q) || (f.d || "").toLowerCase().includes(q))) return false;
    if (style === "other") { if (!f.ps) return false; }
    else if (style && fontTag(f, style) < 50) return false;
    if (onlySaved && !saved.has(f.n)) return false;
    return true;
  });
}
let shownQ = "";   // kata kunci yang hasilnya sedang tampil
function applyFilters(){
  const q = $("#q").value.trim(), style = $("#f-style").value, onlySaved = $("#f-saved").checked, mood = $("#f-mood").value;
  filtered = filterList(); shownQ = q;
  shownCount = PAGE_SIZE;
  renderGrid();
  $("#reset-filters").hidden = !(q || style || onlySaved || mood);
  $("#empty").hidden = filtered.length > 0;
  if (!filtered.length) $("#empty-msg").textContent = onlySaved && !saved.size ? "Belum ada font yang ditandai. Tekan “Tandai” di kartu font yang Anda suka." : (q ? `Tidak ada font yang cocok dengan “${$("#q").value.trim()}” dan filter yang aktif.` : "Tidak ada font yang cocok dengan kombinasi filter ini.");
}
function renderGrid(){
  /* Sisa gerak dibersihkan dulu selagi kartu masih terpasang, baru grid diganti dalam satu langkah;
     kalau dicampur, browser sempat mengukur grid yang setengah kosong dan posisi gulir ikut melompat */
  const cards = filtered.slice(0, shownCount).map(i => catalogCards[i]);
  cards.forEach(resetMotion);
  $("#grid").replaceChildren(...cards);
  const n = Math.min(shownCount, filtered.length), rest = filtered.length - n;
  const all = filtered.length === F.length ? `${F.length} font, pilihan énvelope lebih dulu` : `${filtered.length} font yang cocok`;
  $("#result-count").textContent = filtered.length ? `Menampilkan ${n} dari ${all}` : "";
  $("#more").hidden = rest <= 0;
  $("#more-btn").textContent = `Tampilkan ${Math.min(PAGE_SIZE, rest)} lagi (sisa ${rest})`;
  announceResults();
}
/* Pembaca layar mendengar jumlah hasil sekali setelah klien berhenti mengetik (jeda yang sama dengan kolom nama),
   bukan di setiap huruf. Kalau tidak ada hasil, yang diumumkan adalah pesan kosong beserta sarannya */
let announceTimer;
function announceResults(){
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    $("#result-live").textContent = filtered.length ? $("#result-count").textContent : $("#empty-msg").textContent;
  }, TYPE_PAUSE_MS);
}
function resetFilters(){
  $("#q").value = ""; $("#f-mood").value = ""; $("#f-style").value = ""; $("#f-saved").checked = false;
  applyFiltersAnimated();
}
/* Hasil pencarian tampil setelah klien berhenti mengetik sebentar, lalu kartunya naik dengan cara yang sama seperti kartu
   di langkah 2. Kolom yang dikosongkan langsung menampilkan semua font lagi (sama seperti kolom nama) */
const SEARCH_PAUSE_MS = 300;
let searchTimer;
function showSearchResults(){
  clearTimeout(searchTimer);
  if ($("#q").value.trim() === shownQ) return;
  if (catBusy) { searchTimer = setTimeout(showSearchResults, MOTION.moodLock); return; }
  applyFilters();
  riseCards($$("#grid .rcard"), 0);
}
/* Kategori katalog (suasana, gaya, tanda ♡, hapus filter) berganti dengan gerak yang sama seperti pilihan suasana di langkah 2.
   Hanya kartu yang terlihat di layar yang bergerak, supaya HP tidak menganimasikan 24 kartu sekaligus.
   Perubahan saat animasi berjalan disimpan dan dijalankan sesudahnya dengan nilai filter terbaru */
let catBusy = false, catQueued = false;
async function applyFiltersAnimated(){
  if (catBusy) { catQueued = true; return; }
  clearTimeout(searchTimer);
  const grid = $("#grid"), line = $("#result-count");
  const shown = $$(".rcard", grid).filter(c => inView(c) && !c.classList.contains("pre-in"));
  if (!canAnimate() || !shown.length) { applyFilters(); return; }
  catBusy = true;
  const next = new Set(filterList().slice(0, PAGE_SIZE));
  const leaving = shown.filter(c => !next.has(+c.dataset.i));
  const lineOut = swapTextOut(line);
  await Promise.all(leaving.map(c => swapOut(c).finished).concat(lineOut.finished)).catch(() => {});
  const first = new Map(shown.filter(c => next.has(+c.dataset.i)).map(c => [c, c.getBoundingClientRect()]));
  applyFilters(); lineOut.cancel();
  swapTextIn(line);
  let k = 0;
  $$(".rcard", grid).forEach(c => {
    const a = first.get(c);
    if (a) swapMove(c, a);
    else if (inView(c)) swapIn(c, k++);
  });
  setTimeout(() => { catBusy = false; if (catQueued) { catQueued = false; applyFiltersAnimated(); } }, MOTION.moodLock);
}
$("#grid").addEventListener("click", e => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const i = +b.dataset.i;
  if (b.dataset.act === "save") toggleSave(i);
  if (b.dataset.act === "try") { tryFont(i); openPreview(b); }
});
$("#more-btn").addEventListener("click", () => {
  const firstNew = filtered[shownCount], from = shownCount;
  shownCount += PAGE_SIZE; renderGrid();
  /* Kartu yang baru muncul naik dengan cara yang sama seperti kartu di langkah 2 */
  riseCards(filtered.slice(from, shownCount).map(i => catalogCards[i]), 0);
  /* Fokus pindah ke kartu pertama yang baru muncul, supaya pengguna keyboard tidak kehilangan posisi */
  const c = catalogCards[firstNew]; if (c) { const btn = c.querySelector("button"); if (btn) btn.focus({preventScroll:true}); }
});
$("#q").addEventListener("input", e => { clearTimeout(searchTimer); searchTimer = setTimeout(showSearchResults, e.target.value.trim() ? SEARCH_PAUSE_MS : 0); });
$("#q").addEventListener("keydown", e => { if (e.key === "Enter") showSearchResults(); });
/* Opsi "Semua suasana" sudah ada di markup; suasana lainnya ditambahkan dari MOODS */
$("#f-mood").insertAdjacentHTML("beforeend", MOODS.map(m => `<option value="${m.id}">${esc(m.label)}</option>`).join(""));
/* Dari langkah 2 ke katalog: suasana yang sedang dipilih ikut terbawa */
$("#see-all").addEventListener("click", () => { $("#f-mood").value = recMood === "semua" ? "" : recMood; applyFilters(); });
["#f-mood", "#f-style", "#f-saved"].forEach(s => $(s).addEventListener("change", applyFiltersAnimated));
$("#reset-filters").addEventListener("click", resetFilters);
$("#empty-reset").addEventListener("click", resetFilters);
$("#size").addEventListener("input", e => { document.documentElement.style.setProperty("--spec", e.target.value + "px"); });

/* =====================================================================
   10. Pratinjau undangan (langkah 3)
   ===================================================================== */
/* Pilihan klien yang dikembalikan oleh "Mulai dari awal":
   s = font nama di pratinjau. tried = klien sudah mencoba font nama sendiri (sebelum itu pratinjau memakai contoh).
   picked = font nama yang klien tekan "Pakai font ini"; tombol kirim hanya aktif kalau font di pratinjau adalah font itu,
     jadi font yang baru dicoba tidak pernah terkirim tanpa sengaja.
   comboPicked / qPicked / arPicked = font judul-isi, font kutipan, dan font teks Arab yang dipilih sendiri oleh klien
     (dipertahankan saat font nama diganti). pal = warna latar, palPicked = klien mengganti warna sendiri.
   qon = klien membuka bagian kutipan; selama tertutup, undangan memakai font kutipan bawaan template dan kutipan tidak ikut dikirim.
   qmode = jenis kutipan, qopen = daftar font kutipan dibuka penuh, sent = pesan terakhir yang dikirim atau disalin */
const defaultChoices = () => ({s: byName.get(DEFAULT_FONT), tried: false, picked: null, comboPicked: null, pal: 0, palPicked: false,
  qon: false, qmode: "biasa", qPicked: null, qopen: false, arPicked: null, sent: null, waPending: null});
/* Daftar turunan, dihitung ulang setiap font nama berganti: combos/combo = pasangan judul-isi, qlist/q = font kutipan */
const pair = Object.assign(defaultChoices(), {combos: [], combo: 0, qlist: [], q: 0});
const isPicked = () => pair.picked === pair.s;
const arFont = () => pair.arPicked || pair.qlist[pair.q].ar;
const isAyat = () => pair.qmode === "ayat";

/* Kecocokan font pasangan atau kutipan dengan karakter font nama (aff × vektor suasana) */
const affinityScore = (aff, v, sum) => sum > 0 ? aff.reduce((a, x, k) => a + x * v[k], 0) / sum : aff[0] * .5;
function rankPartners(i){
  const f = F[i], v = moodVec(f), sum = v.reduce((a, b) => a + b, 0);
  const script = f.ps === "Hira" ? "Jpan" : f.ps;
  return PARTNERS.filter(p => !p.cjk || p.cjk === script).map(p => {
    let s = affinityScore(p.aff, v, sum);
    if (p.cjk) s += 1;
    return {p, s};
  }).sort((a, b) => b.s - a.s);
}
/* Tiga pilihan dengan huruf judul yang berbeda, supaya perbedaannya terlihat jelas */
function combosFor(i){
  const r = rankPartners(i), bestBody = r.find(x => x.p.body).p, cjkBody = r.find(x => x.p.cjk);
  return r.filter(x => !x.p.cjk).slice(0, 3).map(x => [x.p, cjkBody ? cjkBody.p : (x.p.body ? x.p : bestBody)]);
}
function quotesFor(i){
  const v = moodVec(F[i]), sum = v.reduce((a, b) => a + b, 0);
  return QUOTES.map(q => ({q, s: affinityScore(q.aff, v, sum)})).sort((a, b) => b.s - a.s).map(x => x.q);
}
/* Mengganti font nama di pratinjau dan menghitung ulang pasangan judul-isi serta font kutipan */
function setNameFont(i){
  pair.s = i;
  let list = combosFor(i);
  const pref = PRESETS.get(F[i].n);
  if (pref && PARTNER_BY_NAME.has(pref[0]) && PARTNER_BY_NAME.has(pref[1])) {
    const first = [PARTNER_BY_NAME.get(pref[0]), PARTNER_BY_NAME.get(pref[1])];
    list = [first].concat(list.filter(c => c[0].n !== first[0].n)).slice(0, 3);
  }
  /* Font judul/isi yang dipilih sendiri oleh klien tetap dipakai saat font nama diganti.
     Untuk font nama beraksara Mandarin, Jepang, atau Korea, font isi tetap yang mendukung aksara itu */
  if (pair.comboPicked) {
    const [ph, pb] = pair.comboPicked.map(n => PARTNER_BY_NAME.get(n));
    const needCjk = !!list[0][1].cjk;
    const body = needCjk ? list[0][1] : (pb.cjk ? (ph.body ? ph : list[0][1]) : pb);
    list = [[ph, body]].concat(list.filter(c => c[0].n !== ph.n)).slice(0, 3);
  }
  pair.combos = list; pair.combo = 0;
  /* Huruf kutipan yang dipilih sendiri oleh klien tetap dipertahankan saat huruf nama diganti */
  pair.qlist = quotesFor(i);
  const pk = pair.qPicked ? pair.qlist.findIndex(x => x.n === pair.qPicked) : -1;
  pair.q = pk >= 0 ? pk : 0;
  renderCombos(); renderQuotes(); renderSavedState(); renderPreview();
}
/* "Coba di undangan" dan dialog bandingkan: font tampil di pratinjau sebagai font yang sedang dicoba, belum dipakai */
function tryFont(i){
  pair.tried = true;
  setNameFont(i);
  updateChosen();
}
/* "Pakai font ini": font di pratinjau menjadi pilihan yang akan dikirim */
function useFont(){
  pair.picked = pair.s;
  updateChosen();
  $("#change-font").focus({preventScroll:true});
}
/* Label oranye di atas pratinjau menunjuk langkah berikutnya yang benar-benar terlihat */
function updateSampleTag(){
  $("#sample-tag").textContent = pair.tried
    ? "Anda sedang mencoba font ini. Sudah cocok? Tekan “Pakai font ini”."
    : (hasName() ? "Font nama belum dipilih. Pilih salah satu font di langkah 2." : "Font nama belum dipilih. Ketik nama Anda di langkah 1, lalu pilih font di langkah 2.");
}
/* Status kotak Font nama: belum dipilih, sedang dicoba, atau dipakai */
function updateChosen(){
  const picked = isPicked(), trying = pair.tried && !picked;
  $("#sample-tag").hidden = picked;
  updateSampleTag();
  const tagEl = $("#cur-tag");
  tagEl.textContent = picked ? "✓ Font ini yang Anda pakai" : (trying ? "Sedang dicoba, belum dipakai" : "Belum dipilih");
  tagEl.classList.toggle("badge-warn", !picked);
  tagEl.classList.toggle("badge-ok", picked);
  $("#use-row").hidden = !trying;
  $("#use-inline").hidden = !pair.tried;
  $("#use-font-inline").hidden = !trying;
  $("#use-ok").hidden = !picked;
  $("#use-ok").textContent = picked ? `✓ ${F[pair.s].n} dipakai untuk nama Anda` : "";
  const back = $("#back-font"), canGoBack = trying && pair.picked !== null;
  back.hidden = !canGoBack;
  if (canGoBack) back.textContent = `Kembali ke ${F[pair.picked].n}`;
  const verb = pair.tried ? "Ganti" : "Pilih";
  $("#change-font").textContent = verb;
  $("#change-font").setAttribute("aria-label", verb + " font nama");
  updateSend(); updateChoiceBar();
}

/* Kartu pilihan: hanya satu yang terpilih dalam grupnya */
const setPressedOnly = (sel, chosen) => $$(sel).forEach(x => x.setAttribute("aria-pressed", x === chosen));
const ARABIC_SAMPLE = "وَمِنْ آيَاتِهِ";
function renderCombos(){
  $("#combos").innerHTML = pair.combos.map(([h], k) => `<button class="combo" type="button" data-k="${k}" aria-pressed="${k === pair.combo}">
      <span class="combo-sample" style="font-family:${STACK.serif(h.n)};font-weight:${h.hw}">Akad &amp; Resepsi</span>
      <span class="combo-desc">${esc(h.desc)}</span></button>`).join("");
  pair.combos.forEach(([h, b]) => { loadPartner(h.n); loadPartner(b.n); });
}
function renderQuotes(){
  const ayat = isAyat();
  $$("#q-modes .chip").forEach(c => c.setAttribute("aria-pressed", c.dataset.mode === pair.qmode));
  const n = pair.qlist.length, top = [0, 1, 2].filter(k => k < n);
  const extra = pair.qopen ? pair.qlist.map((_, k) => k).slice(3) : (pair.q > 2 ? [pair.q] : []);
  const item = k => { const q = pair.qlist[k]; return `<button class="combo" type="button" data-k="${k}" aria-pressed="${k === pair.q}">
      ${ayat ? `<span class="combo-sample combo-ar" lang="ar" dir="rtl" style="font-family:${STACK.arabic(pair.arPicked || q.ar)}">${ARABIC_SAMPLE}</span>` : ""}
      <span class="combo-sample" style="font-family:${STACK.serif(q.n)};font-style:italic;font-weight:${q.w}" lang="${ayat ? "id" : "en"}">${ayat ? "Di antara tanda-tanda (kebesaran)-Nya" : "for love, if it finds you worthy"}</span>
      <span class="combo-desc">${esc(q.desc)}</span></button>`; };
  const groupLabel = text => `<p class="small q-group">${text}</p>`;
  $("#q-combos").innerHTML = (pair.qopen ? groupLabel("Rekomendasi untuk font nama Anda") : "") + top.map(item).join("")
    + (extra.length ? groupLabel(pair.qopen ? "Pilihan lain" : "Pilihan Anda") + extra.map(item).join("") : "");
  const more = $("#q-more");
  more.textContent = pair.qopen ? "Sembunyikan pilihan lain" : `Lihat ${n - 3} pilihan lain`;
  more.setAttribute("aria-expanded", String(pair.qopen));
  top.concat(extra).forEach(k => { const q = pair.qlist[k]; loadItalic(q); if (ayat) loadArabic(pair.arPicked || q.ar); });
  renderArabic();
}
/* Pilihan font teks Arab, hanya untuk ayat. Yang ditandai = pilihan klien, atau pasangan bawaan font kutipan */
function renderArabic(){
  const ayat = isAyat();
  $("#ar-wrap").hidden = !ayat;
  if (!ayat) return;
  const cur = arFont();
  $("#ar-combos").innerHTML = ARABIC.map(a => `<button class="combo" type="button" data-ar="${esc(a.n)}" aria-pressed="${a.n === cur}">
      <span class="combo-sample combo-ar" lang="ar" dir="rtl" style="font-family:${STACK.arabic(a.n)}">${ARABIC_SAMPLE}</span>
      <span class="combo-desc">${esc(a.desc)}</span></button>`).join("");
  ARABIC.forEach(a => loadArabic(a.n));
}
function renderSwatches(){
  $("#swatches").innerHTML = PALETTES.map((p, k) => `<button class="swatch" type="button" data-pal="${k}" aria-pressed="${k === pair.pal}"><span class="dot" style="background:${p.bg}"></span>${esc(p.name)}</button>`).join("");
}
/* Jumlah font bertanda ♡ di filter katalog, dan tautan ke dialog bandingkan (tampil kalau ada yang ditandai) */
function renderSavedState(){
  $("#saved-count").textContent = saved.size;
  $("#saved-wrap").hidden = saved.size === 0;
  $("#saved-label").textContent = saved.size === 1 ? "Lihat font yang Anda tandai" : "Bandingkan font yang Anda tandai";
}
$("#combos").addEventListener("click", e => {
  const b = e.target.closest(".combo"); if (!b) return;
  pair.combo = +b.dataset.k; pair.comboPicked = pair.combos[pair.combo].map(p => p.n);
  setPressedOnly("#combos .combo", b); renderPreview();
});
$("#swatches").addEventListener("click", e => {
  const b = e.target.closest(".swatch"); if (!b) return;
  pair.pal = +b.dataset.pal; pair.palPicked = true; setPressedOnly("#swatches .swatch", b); renderPreview();
});
$("#q-modes").addEventListener("click", e => {
  const b = e.target.closest("button[data-mode]"); if (!b) return;
  pair.qmode = b.dataset.mode; renderQuotes(); renderPreview();
});
$("#q-combos").addEventListener("click", e => {
  const b = e.target.closest(".combo"); if (!b) return;
  pair.q = +b.dataset.k; pair.qPicked = pair.qlist[pair.q].n;
  setPressedOnly("#q-combos .combo", b);
  if (!pair.arPicked) renderArabic();
  renderPreview();
});
$("#ar-combos").addEventListener("click", e => {
  const b = e.target.closest("button[data-ar]"); if (!b) return;
  const name = b.dataset.ar;
  pair.arPicked = name; renderQuotes(); renderPreview();
  const again = $(`#ar-combos button[data-ar="${name}"]`); if (again) again.focus({preventScroll: true});
});
$("#q-more").addEventListener("click", () => {
  pair.qopen = !pair.qopen; renderQuotes();
  /* Saat dibuka, fokus pindah ke pilihan pertama yang baru muncul */
  if (pair.qopen) { const first = $$("#q-combos .combo")[3]; if (first) first.focus(); }
});
/* Buka/tutup bagian kutipan. Yang terbuka saat dikirim, itu yang ikut dikirim; pilihan tetap diingat saat ditutup */
function setQuoteOn(on){
  pair.qon = on;
  $("#q-toggle").setAttribute("aria-expanded", String(on));
  $("#q-chev").textContent = on ? "−" : "+";
  $("#q-panel").hidden = !on;
  $("#q-frame").hidden = $("#q-frame-label").hidden = !on;
  $("#q-note").textContent = on
    ? "Pilihan kutipan ikut terkirim ke admin. Tutup bagian ini untuk memakai font bawaan template."
    : "Kalau tidak diatur, undangan memakai font kutipan bawaan template.";
  setMiniMode(on ? "quote" : "cover");
  updateSend();
}
$("#q-toggle").addEventListener("click", () => setQuoteOn(!pair.qon));
$("#use-font").addEventListener("click", useFont);
/* Tombol di bawah sampul hilang setelah ditekan, jadi fokus pindah ke konfirmasi di tempat yang sama, bukan melompat ke kotak Font nama */
$("#use-font-inline").addEventListener("click", () => { useFont(); $("#use-ok").focus({preventScroll: true}); });
$("#back-font").addEventListener("click", () => { setNameFont(pair.picked); updateChosen(); $("#change-font").focus({preventScroll:true}); });
/* Dari dialog: kembali ke katalog. Dari halaman utama: ke langkah 1 kalau nama belum diisi, atau ke langkah 2 */
$("#change-font").addEventListener("click", () => {
  if (previewDlg.open) { previewDlg.close(); return; }
  goToPilih();
});

/* Crossfade pratinjau: saat font nama, font judul/isi, font kutipan, atau jenis kutipan berganti,
   isi bingkai yang berubah memudar keluar, font baru dipasang, lalu muncul lagi setelah fontnya siap
   (paling lama MOTION.fadeWait). Mengetik nama dan mengganti warna latar tidak memicu crossfade */
let lastCoverKey = "", lastQuoteKey = "", fadeToken = 0, partnerFail = false;
function renderPreview(){
  if (!pair.combos.length) return;
  const [h, b] = pair.combos[pair.combo], q = pair.qlist[pair.q], ayat = isAyat();
  const coverKey = [pair.s, h.n, b.n].join("|"), quoteKey = [q.n, pair.qmode, b.n, arFont()].join("|");
  const groups = [];
  if (lastCoverKey && coverKey !== lastCoverKey) groups.push([$$("#inv > *"), () => Promise.all([fontSettled(pair.s), loadPartner(h.n), loadPartner(b.n)])]);
  if (lastQuoteKey && quoteKey !== lastQuoteKey) groups.push([$$("#inv-q > *"), () => Promise.all([loadItalic(q), loadPartner(b.n)].concat(ayat ? [loadArabic(arFont())] : []))]);
  lastCoverKey = coverKey; lastQuoteKey = quoteKey;
  if (!groups.length || !canAnimate()) { applyPreview(); return; }
  const token = ++fadeToken, els = groups.flatMap(g => g[0]);
  Promise.all(els.map(el => el.animate([{opacity:0}], {duration:MOTION.fadeOut, easing:"ease-in", fill:"forwards"}).finished)).catch(() => {}).then(() => {
    if (token !== fadeToken) return;
    applyPreview();
    const wait = Promise.all(groups.map(g => g[1]())).catch(() => {});
    return Promise.race([wait, new Promise(r => setTimeout(r, MOTION.fadeWait))]);
  }).then(() => {
    if (token !== fadeToken) return;
    els.forEach(el => { el.getAnimations().forEach(a => a.cancel()); el.animate([{opacity:0, offset:0}], {duration:MOTION.fadeIn, easing:"ease-out"}); });
  });
}
/* Memasang pilihan ke bingkai. Ukuran huruf ada di CSS (token --inv-*); di sini hanya jenis dan ketebalan huruf */
function applyPreview(){
  const f = F[pair.s], [h, b] = pair.combos[pair.combo], pal = PALETTES[pair.pal];
  const q = pair.qlist[pair.q], qd = QUOTE_TEXT[pair.qmode], ayat = isAyat();
  const setFamily = (id, family, weight) => { const el = $(id); el.style.fontFamily = family; if (weight) el.style.fontWeight = weight; return el; };
  const paint = el => { el.style.background = pal.bg; el.style.color = pal.ink; };
  /* Sampul */
  paint($("#inv"));
  setFamily("#i-eyebrow", STACK.serif(h.n));
  const nm = $("#i-names"); nm.textContent = names(); styleFont(nm, f);
  const nat = $("#i-native");
  if (f.ps && NATIVE[f.ps]) { nat.hidden = false; nat.textContent = NATIVE[f.ps]; styleFont(nat, f); } else nat.hidden = true;
  setFamily("#i-title", STACK.serif(h.n), h.hw);
  ["#i-date", "#i-body", "#i-btn"].forEach(id => setFamily(id, STACK.sans(b.n)));
  /* Kutipan */
  paint($("#inv-q"));
  const qar = $("#q-ar"); qar.hidden = !ayat;
  if (ayat) { qar.textContent = qd.ar; qar.style.fontFamily = STACK.arabic(arFont()); }
  const qt = setFamily("#q-text", STACK.serif(q.n), q.w); qt.lang = qd.lang || "id"; qt.textContent = `“${qd.id}”`;
  setFamily("#q-src", STACK.sans(b.n)).textContent = qd.src || names();
  paintMini(f, h, b, pal, q, qd, ayat);
  /* Nama font di kotak Font nama dan di bar pilihan */
  const cur = $("#cur-name"); cur.textContent = f.n; styleFont(cur, f);
  const bar = $("#bar-font"); bar.textContent = f.n; styleFont(bar, f);
  updateSend();
  requestFont(pair.s);
  Promise.all([loadPartner(h.n), loadPartner(b.n), loadItalic(q)].concat(ayat ? [loadArabic(arFont())] : [])).then(r => { partnerFail = r.some(x => !x); updatePairState(); });
  updatePairState();
}
/* Status muat font di atas bingkai sampul */
function updatePairState(){
  const s = status[pair.s], el = $("#pair-state");
  el.textContent = s === "loading" ? "Memuat font…" : "";
  if (s === "fail" || partnerFail) {
    el.textContent = "Sebagian font belum bisa ditampilkan. Periksa koneksi internet Anda. ";
    const btn = document.createElement("button"); btn.className = "link"; btn.type = "button"; btn.textContent = "Coba lagi";
    btn.addEventListener("click", () => { retryFont(pair.s); extraFonts.clear(); renderPreview(); });
    el.appendChild(btn);
  }
}
onAnyFont(i => { if (i === pair.s) updatePairState(); });

/* Pratinjau mini (HP, di bawah 900px): kontrol langkah 3 berada di bawah bingkai besar. Saat klien mengatur pilihan
   dan bingkai yang sedang diubah tidak terlihat, salinan kecil bingkai itu menempel di bawah layar */
const mini = {mode: "cover", side: false, cover: false, quote: false};
function updateMini(){
  const show = narrow.matches && mini.side && !(mini.mode === "cover" ? mini.cover : mini.quote);
  $("#mini").hidden = !show;
  undanganSec.classList.toggle("has-mini", show);
}
function setMiniMode(m){
  if (mini.mode === m) return;
  mini.mode = m;
  $("#mini-cover").hidden = m !== "cover";
  $("#mini-quote").hidden = m !== "quote";
  $("#mini-label").textContent = m === "cover" ? "Pratinjau sampul" : "Pratinjau kutipan";
  updateMini();
}
function paintMini(f, h, b, pal, q, qd, ayat){
  ["#mini-cover", "#mini-quote"].forEach(s => { const c = $(s); c.style.background = pal.bg; c.style.color = pal.ink; });
  const mn = $("#m-names"); mn.textContent = names(); styleFont(mn, f);
  const mt = $("#m-title"); mt.style.fontFamily = STACK.serif(h.n); mt.style.fontWeight = h.hw;
  $("#m-body").style.fontFamily = STACK.sans(b.n);
  const ma = $("#m-ar"); ma.hidden = !ayat;
  if (ayat) { ma.textContent = qd.ar; ma.style.fontFamily = STACK.arabic(arFont()); }
  const mq = $("#m-q"); mq.lang = qd.lang || "id"; mq.textContent = `“${qd.id}”`; mq.style.fontFamily = STACK.serif(q.n); mq.style.fontWeight = q.w;
}
if (hasIO) {
  new IntersectionObserver(es => { mini.side = es[es.length - 1].isIntersecting; updateMini(); }).observe($("#undangan .side"));
  const frameObs = new IntersectionObserver(es => {
    es.forEach(e => { mini[e.target.id === "inv" ? "cover" : "quote"] = e.intersectionRatio >= .5; });
    updateMini();
  }, {threshold: [0, .5]});
  frameObs.observe($("#inv")); frameObs.observe($("#inv-q"));
  if (narrow.addEventListener) narrow.addEventListener("change", updateMini); else narrow.addListener(updateMini);
}
/* Bingkai yang ditampilkan mengikuti kontrol yang terakhir disentuh. composedPath dipakai karena
   sebagian kontrol digambar ulang saat ditekan, sehingga tombolnya sudah lepas dari halaman */
const QUOTE_CTRL = ["q-modes", "q-combos", "q-more", "ar-combos"], COVER_CTRL = ["combos", "use-font", "back-font"];
$("#undangan .side").addEventListener("click", e => {
  const ids = e.composedPath().map(n => n.id).filter(Boolean);
  if (ids.some(id => QUOTE_CTRL.includes(id))) setMiniMode("quote");
  else if (ids.some(id => COVER_CTRL.includes(id))) setMiniMode("cover");
});
$("#name2").addEventListener("input", () => setMiniMode("cover"));

/* Bandingkan font bertanda ♡ berdampingan, masing-masing sebagai sampul kecil dengan nama, font judul, dan warna yang sedang dipilih */
let cmpTried = false;
function openCompare(){
  const list = [...saved].map(n => byName.get(n));
  const [h] = pair.combos[pair.combo], pal = PALETTES[pair.pal];
  $("#compare-grid").innerHTML = list.map(i => `<article class="cmp-card solid">
      <div class="cmp-cover" style="background:${pal.bg};color:${pal.ink}">
        <p class="cmp-names" data-i="${i}"></p>
        <span class="inv-rule" aria-hidden="true"></span>
        <p class="cmp-sub" style="font-family:${STACK.serif(h.n)};font-weight:${h.hw}">Akad &amp; Resepsi</p>
      </div>
      <div class="cmp-foot"><div class="cmp-name"><h3>${esc(F[i].n)}</h3>${i === pair.picked ? `<span class="badge badge-ok">✓ Dipakai</span>` : ""}</div>
        <button class="btn btn-sm" type="button" data-cmp="${i}">Coba di undangan</button></div>
    </article>`).join("");
  $$("#compare-grid .cmp-names").forEach(el => { const i = +el.dataset.i; el.textContent = names(); styleFont(el, F[i]); requestFont(i); });
  compareDlg.showModal(); compareDlg.scrollTop = 0;
  pushDialog(compareDlg);
  focusHeading($("#compare-title"));
}
$("#compare-open").addEventListener("click", openCompare);
$("#compare-close").addEventListener("click", () => compareDlg.close());
compareDlg.addEventListener("click", e => { if (e.target === compareDlg) compareDlg.close(); });
compareDlg.addEventListener("close", () => {
  releaseDialog(compareDlg);
  if (!cmpTried) $("#compare-open").focus({preventScroll: true});
  cmpTried = false;
});
$("#compare-grid").addEventListener("click", e => {
  const b = e.target.closest("button[data-cmp]"); if (!b) return;
  cmpTried = true; compareDlg.close();
  tryFont(+b.dataset.cmp);
  if (previewDlg.open) revealPreviewInDialog(); else revealPreview();
});

/* =====================================================================
   11. Kirim ke admin: WhatsApp, salin otomatis, salin manual
   ===================================================================== */
// Nomor WhatsApp admin énvelope: format 628xxxxxxxxxx, tanpa +, spasi, atau tanda hubung. Kosongkan untuk menyembunyikan tombol WhatsApp.
const ADMIN_WA = "6282211225002";
/* Nomor admin yang ditampilkan ke klien: 6282211225002 → +62 822-1122-5002 */
const adminDisplay = () => { const r = ADMIN_WA.replace(/^62/, ""); return "+62 " + [r.slice(0, 3), r.slice(3, 7), r.slice(7)].filter(Boolean).join("-"); };
const sendReady = () => hasName() && isPicked();
/* Isi pilihan dalam satu daftar: dipakai untuk pesan ke admin dan ringkasan di atas tombol.
   Font bertanda ♡ tidak ikut dikirim, supaya admin hanya menerima satu pilihan.
   Urutan mengikuti prioritas admin: nama, font nama, judul, isi, warna. Kutipan hanya ikut kalau bagiannya dibuka.
   Nilai ketiga = masih rekomendasi (belum diganti klien), ditandai di ringkasan dan pesan */
function choiceRows(){
  const f = F[pair.s], [h, b] = pair.combos[pair.combo];
  const q = pair.qlist[pair.q], ayat = isAyat();
  const rows = [["Nama", names()], ["Font nama", f.n], ["Font judul", h.n, !pair.comboPicked], ["Font isi", b.n, !pair.comboPicked], ["Warna latar", PALETTES[pair.pal].name, !pair.palPicked]];
  if (pair.qon) {
    rows.push(["Jenis kutipan", ayat ? "Ayat dengan teks Arab" : "Kutipan biasa"], ["Font kutipan", q.n + " Italic", !pair.qPicked]);
    if (ayat) rows.push(["Font teks Arab", arFont(), !pair.arPicked]);
  }
  return rows;
}
function choiceText(){
  return ["Halo énvelope, ini pilihan font untuk undangan kami:"].concat(choiceRows().map(([k, v, rec]) => `${k}: ${v}${rec ? " (rekomendasi)" : ""}`)).join("\n");
}
function renderSummary(ready){
  $("#send-summary").hidden = !ready;
  if (ready) $("#summary-list").innerHTML = choiceRows().map(([k, v, rec]) => `<dt>${esc(k)}</dt><dd>${esc(v)}${rec ? ' <span class="rec-mark">(rekomendasi)</span>' : ""}</dd>`).join("");
}
/* Setelah mengirim atau menyalin: tanda selesai tampil selama pilihan belum diubah lagi */
function renderDone(ready){
  const done = !!(ready && pair.sent && pair.sent.text === choiceText());
  $("#send-done").hidden = !done;
  if (!done) return;
  const wa = pair.sent.kind === "wa";
  $("#done-title").textContent = wa ? "✓ Pilihan Anda sudah dikirim lewat WhatsApp" : "✓ Pilihan Anda sudah tersalin";
  $("#done-body").textContent = (wa ? "" : (ADMIN_WA ? `Tempel dan kirim di chat WhatsApp dengan admin énvelope (${adminDisplay()}).` : "Tempel dan kirim di chat dengan admin énvelope.") + " ")
    + "Tim énvelope memakai pilihan ini untuk undangan Anda. Kalau ingin mengganti, ubah di halaman ini lalu kirim lagi.";
}
/* Konfirmasi WhatsApp: tampil setelah tombol WhatsApp ditekan, selama pilihan belum diubah dan belum dijawab */
function renderWaCheck(ready){
  $("#wa-check").hidden = !(ready && pair.waPending && pair.waPending === choiceText());
}
function markSent(kind){ pair.sent = {kind, text: choiceText()}; pair.waPending = null; updateSend(); }
/* Tombol yang ditekan hilang setelah pilihan terkirim atau tersalin, jadi fokus pindah ke tanda selesai di tempat yang sama */
function focusDone(){ if (!$("#send-done").hidden) $("#done-title").focus({preventScroll: true}); }
function setSendHint(text, warn){ const el = $("#send-hint"); el.dataset.warn = warn ? "true" : "false"; el.textContent = text; }
function showSendHint(warn){
  if (!hasName()) setSendHint("Isi nama Anda & pasangan dulu, supaya admin tahu ini undangan siapa.", warn);
  else if (!pair.tried) setSendHint("Pilih font nama dulu lewat tombol “Pilih” di atas.", warn);
  else if (!isPicked()) setSendHint("Tekan “Pakai font ini” dulu, supaya admin tahu font mana yang Anda pilih.", warn);
  else if (!$("#send-done").hidden || !$("#wa-check").hidden) setSendHint("", warn);
  else setSendHint(ADMIN_WA ? "Pesan berisi pilihan Anda akan terbuka di WhatsApp. Tinggal tekan kirim. Kalau WhatsApp tidak terbuka, tekan “Salin pilihan saya” lalu kirim ke nomor admin di bawah." : "Setelah disalin, tempel di chat dengan admin énvelope. Tim énvelope memakai pilihan ini untuk undangan Anda.", warn);
}
function updateSend(){
  const ready = sendReady(), wa = $("#send-wa"), copy = $("#copy-choice");
  wa.hidden = !ADMIN_WA;
  /* Kalau WhatsApp tersedia, tombol itu yang utama dan tombol salin jadi tombol biasa */
  copy.classList.toggle("btn-primary", !ADMIN_WA);
  [wa, copy].forEach(el => el.setAttribute("aria-disabled", String(!ready)));
  wa.href = ready && ADMIN_WA ? "https://wa.me/" + ADMIN_WA + "?text=" + encodeURIComponent(choiceText()) : "#";
  renderSummary(ready);
  renderWaCheck(ready);
  renderDone(ready);
  const admin = $("#admin-line");
  admin.hidden = !ADMIN_WA;
  if (ADMIN_WA) admin.textContent = `Nomor WhatsApp admin énvelope: ${adminDisplay()}`;
  saveState();
  showSendHint(false);
}
/* Saat belum siap, tombol menjelaskan apa yang kurang dan memindahkan fokus ke langkah itu */
function explainNotReady(){
  showSendHint(true);
  if (!hasName()) $("#name2").focus();
  else if (!pair.tried) $("#change-font").focus();
  else $("#use-font").focus();
}
async function copyText(txt){
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(txt); return true; }
    throw new Error("no clipboard");
  } catch(e) {
    try {
      const ta = document.createElement("textarea"); ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove();
      return !!ok;
    } catch(e2){ return false; }
  }
}
/* Kalau salin otomatis ditolak, pesan lengkap ditampilkan dan tetap terbuka sampai klien menutupnya */
function showManualCopy(txt){
  const ta = $("#copy-text"); ta.value = txt;
  const admin = $("#copy-admin"); admin.hidden = !ADMIN_WA;
  if (ADMIN_WA) admin.textContent = `Kirim ke WhatsApp admin énvelope: ${adminDisplay()}`;
  copyDlg.showModal(); ta.focus(); ta.select();
}
$("#copy-close").addEventListener("click", () => { copyDlg.close(); markSent("copy"); focusDone(); });
/* Tombol WhatsApp: halaman tidak bisa memastikan WhatsApp benar-benar terbuka (popup bisa diblokir, browser di dalam aplikasi
   bisa gagal membuka wa.me). Jadi tanda selesai tidak dipasang saat tombol ditekan; klien mengonfirmasi lewat #wa-check.
   Status menunggu ikut disimpan, supaya pertanyaannya tetap muncul kalau halaman dimuat ulang setelah klien kembali dari WhatsApp */
$("#send-wa").addEventListener("click", e => {
  if (!sendReady()) { e.preventDefault(); explainNotReady(); return; }
  pair.sent = null; pair.waPending = choiceText();
  /* Ditunda sebentar supaya browser sempat membuka tautan sebelum isi di bawah tombol berubah */
  setTimeout(updateSend, 0);
});
/* Salin otomatis; kalau ditolak browser, pesan ditampilkan untuk disalin manual */
async function copyChoice(){
  const txt = choiceText();
  if (await copyText(txt)) { markSent("copy"); focusDone(); }
  else showManualCopy(txt);
}
$("#copy-choice").addEventListener("click", () => { if (!sendReady()) { explainNotReady(); return; } copyChoice(); });
$("#wa-yes").addEventListener("click", () => { markSent("wa"); focusDone(); });
/* WhatsApp tidak terbuka: pesannya langsung disalin dan nomor admin ditunjukkan, supaya klien bisa mengirim sendiri */
$("#wa-no").addEventListener("click", () => { pair.waPending = null; updateSend(); copyChoice(); });

/* =====================================================================
   12. Simpan pilihan di perangkat
   Pilihan klien disimpan di HP ini (bukan dikirim ke mana pun), supaya tidak hilang kalau browser WhatsApp
   memuat ulang halaman setelah klien pindah aplikasi. Tanda ♡ disimpan terpisah (bagian 3) dan tidak ikut dihapus
   ===================================================================== */
const STATE_KEY = "env-font-state";
function saveState(){
  store.set(STATE_KEY, {v: 1, name: sample.value, s: F[pair.s].n, tried: pair.tried, picked: pair.picked === null ? null : F[pair.picked].n,
    comboPicked: pair.comboPicked, pal: pair.pal, qon: pair.qon, qmode: pair.qmode, qPicked: pair.qPicked,
    arPicked: pair.arPicked, palPicked: pair.palPicked, sent: pair.sent, waPending: pair.waPending});
}
/* Mengembalikan pilihan yang tersimpan. Nilai yang tidak dikenal (mis. font yang sudah dihapus dari katalog) dilewati */
function restoreState(){
  const st = store.get(STATE_KEY, null);
  if (!st || st.v !== 1) return false;
  if (typeof st.name === "string") nameInputs.forEach(el => { el.value = st.name; });
  if (byName.has(st.s)) { pair.s = byName.get(st.s); pair.tried = !!st.tried; }
  pair.picked = st.picked && byName.has(st.picked) ? byName.get(st.picked) : null;
  if (Array.isArray(st.comboPicked) && st.comboPicked.length === 2 && st.comboPicked.every(n => PARTNER_BY_NAME.has(n))) pair.comboPicked = st.comboPicked;
  if (PALETTES[st.pal]) pair.pal = st.pal;
  if (st.qmode === "ayat" || st.qmode === "biasa") pair.qmode = st.qmode;
  if (QUOTES.some(q => q.n === st.qPicked)) pair.qPicked = st.qPicked;
  pair.qon = !!st.qon;
  if (ARABIC.some(a => a.n === st.arPicked)) pair.arPicked = st.arPicked;
  pair.palPicked = !!st.palPicked;
  if (st.sent && typeof st.sent.text === "string") pair.sent = {kind: st.sent.kind === "copy" ? "copy" : "wa", text: st.sent.text};
  if (typeof st.waPending === "string") pair.waPending = st.waPending;
  return !!((typeof st.name === "string" && st.name.trim()) || pair.tried);
}
/* "Mulai dari awal": hapus pilihan tersimpan dan kembalikan halaman ke keadaan awal tanpa memuat ulang */
function restart(){
  store.remove(STATE_KEY);
  nameInputs.forEach(el => { el.value = ""; });
  Object.assign(pair, defaultChoices());
  renderSwatches();
  setNameFont(pair.s);
  setQuoteOn(false);
  paintNames(); updateChosen(); syncStep2();
  $("#restore-msg").hidden = true;
  focusName();
}
$("#restart").addEventListener("click", restart);

/* =====================================================================
   13. Dialog pratinjau, navigasi, dan bar pilihan
   ===================================================================== */
/* Pratinjau dibuka di atas katalog supaya posisi gulir klien di katalog tidak hilang. Bagian #undangan dipindah ke dalam dialog */
let previewOpener = null;
/* Tombol Back di HP menutup dialog layar penuh (pratinjau dan bandingkan), bukan meninggalkan halaman: saat dialog dibuka,
   satu entri riwayat ditambahkan. Back menghapus entri itu dan menutup dialog paling atas; menutup dengan tombol juga menghapusnya.
   ignorePop menandai Back yang dipicu skrip sendiri saat dialog ditutup lewat tombol, supaya tidak menutup dialog lain */
const histDialogs = [];
let ignorePop = 0;
function pushDialog(dlg){ try { history.pushState({envDialog: dlg.id}, ""); histDialogs.push(dlg); } catch(e){} }
function releaseDialog(dlg){
  const k = histDialogs.indexOf(dlg); if (k < 0) return;
  histDialogs.splice(k, 1); ignorePop++;
  try { history.back(); } catch(e){ ignorePop--; }
}
addEventListener("popstate", () => {
  if (ignorePop) { ignorePop--; return; }
  const top = histDialogs.pop(); if (top && top.open) top.close();
});
function openPreview(from){
  previewOpener = from;
  $("#preview-slot").append(undanganSec);
  previewDlg.showModal(); previewDlg.scrollTop = 0;
  pushDialog(previewDlg);
  revealPreviewInDialog();
  updateChoiceBar();
}
previewDlg.addEventListener("close", () => {
  releaseDialog(previewDlg);
  $("#undangan-home").append(undanganSec);
  updateChoiceBar();
  if (previewOpener && previewOpener.isConnected && !previewOpener.closest("[hidden]")) previewOpener.focus({preventScroll:true});
  previewOpener = null;
});
$("#preview-close").addEventListener("click", () => previewDlg.close());
previewDlg.addEventListener("click", e => { if (e.target === previewDlg) previewDlg.close(); });

const scrollBehavior = instant => instant || reducedMotion() ? "auto" : "smooth";
const DIALOG_SCROLL_GAP = 8;    // jarak label oranye dari bar atas dialog
const NAME_FORM_GAP = 24;       // ruang di bawah kolom nama saat masih muat tanpa menggulir
/* Label oranye tidak tampil kalau font yang dicoba ternyata sudah dipakai: mendarat di bingkai pratinjau */
const triedAnchor = () => $("#sample-tag").hidden ? $("#undangan .stage") : $("#sample-tag");
/* Setelah "Coba di undangan" di HP: mendarat di label oranye, bukan di judul langkah 3, supaya label, sampul,
   dan tombol "Pakai font ini" di bawahnya terlihat dalam satu layar. Fokus tetap ke judul untuk pembaca layar */
function revealPreview(){
  if (!narrow.matches) { goTo("undangan"); return; }
  triedAnchor().scrollIntoView({behavior: scrollBehavior(false), block: "start"});
  focusHeading($("#undangan-title"));
}
function revealPreviewInDialog(){
  previewDlg.scrollTop = 0;
  if (narrow.matches) {
    const anchor = triedAnchor(), bar = previewDlg.querySelector(".dlg-bar");
    previewDlg.scrollTop = anchor.getBoundingClientRect().top - previewDlg.getBoundingClientRect().top - bar.offsetHeight - DIALOG_SCROLL_GAP;
  }
  focusHeading($("#undangan-title"));
}
function goTo(id, instant){
  const el = $("#" + id); if (!el) return;
  el.scrollIntoView({behavior: scrollBehavior(instant), block:"start"});
  const h = el.querySelector("h2"); if (h) focusHeading(h);
}
/* Ke kolom nama tanpa memotong sampul: kalau kolom nama sudah terlihat dari puncak halaman, gulir ke puncak.
   Hanya di layar yang terlalu pendek kolom nama diletakkan di bawah layar, bukan di tengah */
function focusName(instant){
  const form = $("#nama"), bottom = form.getBoundingClientRect().bottom + scrollY;
  const behavior = scrollBehavior(instant);
  if (bottom + NAME_FORM_GAP <= innerHeight) scrollTo({top:0, behavior});
  else form.scrollIntoView({behavior, block:"end"});
  sample.focus({preventScroll:true});
}
/* Langkah 2 masih tertutup kalau nama kosong, jadi arahkan ke kolom nama */
function goToPilih(instant){ if (!hasName()) focusName(instant); else goTo("rec", instant); }

/* Dua halaman: utama dan katalog (#semua). Posisi gulir masing-masing diingat */
let mainScrollY = 0, catScrollY = 0;
function route(){
  const h = location.hash.slice(1);
  if (compareDlg.open) compareDlg.close();
  if (previewDlg.open) previewDlg.close();
  if (h === "semua") {
    if (!inCatalog()) { mainScrollY = scrollY; viewMain.hidden = true; viewCat.hidden = false; scrollTo(0, catScrollY); }
    placeCatalogGlass();
    markNav("semua");
    focusHeading($("#semua-title"));
  } else {
    const fromCatalog = inCatalog();
    if (fromCatalog) { catScrollY = scrollY; viewCat.hidden = true; viewMain.hidden = false; }
    if (h === "undangan") goTo("undangan", fromCatalog);
    else if (h === "pilih") goToPilih(fromCatalog);
    else if (fromCatalog) { scrollTo(0, mainScrollY); focusHeading($("#hero-title")); }
  }
  updateChoiceBar();
}
addEventListener("hashchange", route);
function navigate(h){ if (location.hash === "#" + h) route(); else location.hash = h; }

$(".topbar").addEventListener("click", e => {
  const a = e.target.closest("a[data-go]"); if (!a) return;
  e.preventDefault();
  const go = a.dataset.go;
  if (go === "top") {
    if (inCatalog()) { mainScrollY = 0; navigate("kembali"); }
    else scrollTo({top:0, behavior: scrollBehavior(false)});
    return;
  }
  navigate(go === "rec" ? "pilih" : go);
});
/* Menu aktif mengikuti bagian yang sedang dilihat */
const navLinks = $$(".navlinks a");
function markNav(id){ navLinks.forEach(a => { if (a.dataset.go === id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); }
if (hasIO) {
  const spy = new IntersectionObserver(entries => {
    if (inCatalog()) return;
    entries.forEach(en => { if (en.isIntersecting) markNav(en.target.id === "top" ? "rec" : en.target.id); });
  }, {rootMargin:"-45% 0px -50% 0px"});
  ["top", "rec", "undangan"].forEach(id => spy.observe($("#" + id)));
}

/* Bar pilihan: tampil setelah klien memilih font, kecuali saat langkah 3 sedang terlihat atau dialog terbuka */
let undanganVisible = false;
function updateChoiceBar(){
  const show = pair.tried && !previewDlg.open && (inCatalog() || !undanganVisible);
  $("#bar-label").textContent = isPicked() ? "Font yang Anda pakai" : "Sedang dicoba";
  $("#choice-bar").hidden = !show;
  document.body.classList.toggle("has-bar", show);
}
if (hasIO) {
  new IntersectionObserver(es => { undanganVisible = es[0].isIntersecting; updateChoiceBar(); }, {rootMargin:"0px 0px -30% 0px"}).observe(undanganSec);
}
$("#bar-go").addEventListener("click", e => {
  if (inCatalog()) openPreview(e.currentTarget); else navigate("undangan");
});

/* =====================================================================
   14. Mulai
   ===================================================================== */
const restored = restoreState();
renderSwatches();
setNameFont(pair.s);
renderRec();
paintNames();
applyFilters();
if (restored) {
  if (pair.qon) { setQuoteOn(true); setMiniMode("cover"); }
  $("#restore-msg").hidden = false;
}
updateChosen();
syncStep2();
booted = true;
placeAllGlass();
/* Transisi dinyalakan lagi setelah tampilan pertama tergambar */
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove("booting")));
/* iOS Safari baru menampilkan :active pada tombol kalau halaman punya pendengar touchstart */
document.addEventListener("touchstart", () => {}, {passive: true});
/* Lebar layar berubah: é dihitung ulang hanya kalau lebarnya benar-benar berubah (bar alamat HP yang muncul/hilang
   hanya mengubah tinggi, dan é tidak boleh ikut bergeser); tanda geser chip suasana selalu diperbarui */
addEventListener("resize", () => { if (innerWidth !== glassWidth) placeAllGlass(); updateMoodFade(); });
/* Setelah font halaman siap, ukuran huruf berubah: posisi é dan tanda geser chip dihitung ulang */
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { placeAllGlass(); updateMoodFade(); });
if (location.hash) route();
})();
