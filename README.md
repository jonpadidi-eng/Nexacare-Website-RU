# Portal Informasi & Publikasi Kegiatan Puskesmas

Aplikasi web modern responsif (mobile-first dan desktop) untuk profil institusi, jadwal pelayanan klaster ILP, publikasi kegiatan, edukasi kesehatan, serta portal admin petugas yang memprioritaskan privasi pasien dan keamanan sistem.

## Struktur Proyek

```text
├── server.ts                       # Server Express, API publik/admin, upload aman & Vite middleware
├── server/
│   ├── auth.ts                     # Hashing scrypt, verifikasi timing-safe, token sesi HMAC
│   ├── security.ts                 # Sanitasi input, deteksi PII/NIK, validasi magic-byte gambar, rate limiter
│   └── store.ts                    # Penyimpanan atomik JSON & data awal eksklusif Puskesmas Ranteuma
├── src/
│   ├── App.tsx                     # Router SPA (/ dan /admin)
│   ├── types/puskesmas.ts          # Definisi tipe TypeScript bersama
│   └── components/
│       ├── PublicPortal.tsx        # Tampilan publik dinamis
│       ├── PublicHeader.tsx        # Navigasi responsif HP & Laptop
│       ├── AlurPelayananModal.tsx  # Panduan alur pendaftaran rawat jalan
│       ├── BrandMark.tsx           # Logo & penangan gambar tahan-gagal
│       ├── AdminPortal.tsx         # Portal petugas terproteksi (/admin)
│       └── AdminCustomizerTab.tsx  # Kustomisasi tema, blok halaman, banner & identitas
└── data/                           # Dibuat otomatis saat server berjalan
    ├── puskesmas-data.json         # Basis data konfigurasi, jadwal, berita, edukasi, aspirasi & log
    └── uploads/                    # Berkas gambar tervalidasi yang diunggah petugas
```

## Cara Menjalankan Aplikasi

1. Pasang dependensi:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env` (opsional untuk pengembangan lokal):
   ```bash
   cp .env.example .env
   ```
3. Jalankan mode pengembangan (port `3000`):
   ```bash
   npm run dev
   ```
4. Untuk produksi:
   ```bash
   npm run build
   npm start
   ```

## Konfigurasi Kredensial & Lingkungan (`.env`)

- `ADMIN_USERNAME`: Username petugas (default: `admin`).
- `ADMIN_PASSCODE`: Kata sandi petugas.
  - Jika `ADMIN_PASSCODE` diisi pada `.env` atau panel Secrets, sistem selalu menggunakan kredensial tersebut untuk masuk ke `/admin`.
  - Jika `ADMIN_PASSCODE` dikosongkan pada pemakaian awal, halaman `/admin` otomatis menampilkan formulir **Aktivasi Akun Petugas Pertama** untuk menetapkan kata sandi awal secara aman (hash `scrypt`) dan langsung mengunci pendaftaran ulang.
- `SESSION_SECRET` (opsional): Kunci penandatangan token sesi HMAC; jika tidak diisi, server membuat kunci acak kuat di memori setiap startup.

## Menambah atau Mengubah Data Awal

- **Melalui Portal Admin (`/admin`)**: Petugas dapat langsung menambah/mengubah jadwal poli, berita kegiatan, materi edukasi, warna tema, susunan blok, banner pengumuman, dan identitas kontak tanpa menyentuh kode sumber.
- **Melalui File Data**: Data awal berada pada fungsi `createInitialData()` di `server/store.ts`. Data aktif yang berjalan disimpan pada `data/puskesmas-data.json` sehingga mudah dicadangkan atau dipindahkan.

## Kepatuhan Privasi & Keamanan

- **Privacy by Design**: Form publik dan publikasi berita memblokir pola 16 digit NIK serta keterangan nomor rekam medis/BPJS, disertai panduan dan konfirmasi privasi sebelum foto kegiatan dipublikasikan.
- **Keamanan Portal Admin**: Token sesi bertanda tangan HMAC (masa berlaku 2 jam) disimpan hanya di memori aplikasi, proteksi brute-force login (`429 Too Many Requests` setelah 5 percobaan gagal dalam 15 menit), sanitasi input teks, pembatasan unggah gambar hanya JPG/PNG/WebP asli (maks. 2 MB) dengan pengecekan magic-byte biner, serta pencatatan log aktivitas setiap perubahan.
