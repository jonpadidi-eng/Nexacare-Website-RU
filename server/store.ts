import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getEnvAdminCredentials } from './auth.ts';
import type {
  ActivityLogEntry,
  ActivityNews,
  AdminAccountSummary,
  AdminDashboardPayload,
  DigitalDocumentItem,
  DocumentOrder,
  HealthEducation,
  LeadershipOfficial,
  NotificationCategory,
  NotificationKind,
  PaymentAccountsConfig,
  PublicInquiry,
  PublicPortalPayload,
  ServerApiKeyItem,
  ServiceSchedule,
  SiteConfig,
  SiteNotification,
  SyncComplianceState,
  SyncCycleLevel,
  SyncStatusPayload,
  SyncStatusWarning,
} from '../src/types/puskesmas.ts';

export const MAX_ADMIN_ACCOUNTS = 3;

export const EXCLUSIVE_PUSKESMAS_NAME = 'Puskesmas Ranteuma';
export const EXCLUSIVE_OFFICIAL_NAME = 'UPTD Puskesmas Ranteuma';
export const EXCLUSIVE_DISTRICT = 'Kecamatan Buntu Pepasan, Kabupaten Toraja Utara';
export const EXCLUSIVE_PEMDA_NAME = 'Pemerintah Kabupaten Toraja Utara';

export interface StoredAdminAuth {
  username: string;
  passwordHash: string;
  createdAt: string;
}

export interface StoredAdminAccount {
  id: string;
  username: string;
  fullName: string;
  roleLabel: string;
  passwordHash: string;
  createdAt: string;
  createdBy: string;
}

export interface StoredDigitalDocument extends DigitalDocumentItem {
  storedFileName: string;
}

export interface StoredDocumentOrder extends DocumentOrder {
  accessKey: string;
  proofFileName?: string;
}

export interface DatabaseSchema {
  config: SiteConfig;
  schedules: ServiceSchedule[];
  news: ActivityNews[];
  education: HealthEducation[];
  documents: StoredDigitalDocument[];
  documentOrders: StoredDocumentOrder[];
  leadership: LeadershipOfficial[];
  inquiries: PublicInquiry[];
  notifications: SiteNotification[];
  adminNotifications: SiteNotification[];
  logs: ActivityLogEntry[];
  adminAuth: StoredAdminAuth | null;
  admins: StoredAdminAccount[];
  syncCompliance: SyncComplianceState;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
export const DOCUMENTS_DIR = path.resolve(DATA_DIR, 'documents');
export const PAYMENT_PROOFS_DIR = path.resolve(DATA_DIR, 'payment-proofs');
const DB_FILE = path.resolve(DATA_DIR, 'puskesmas-data.json');

export function createDefaultPaymentAccounts(): PaymentAccountsConfig {
  return {
    puskesmas: {
      enabled: true,
      label: 'Rekening Resmi Puskesmas',
      bankName: 'Bank Sulselbar (Bendahara Penerimaan)',
      accountNumber: '060-001-000012345-6',
      accountHolder: 'Bendahara Penerimaan UPTD Puskesmas Ranteuma',
      instructions:
        'Cantumkan Kode Pesanan pada berita transfer, lalu unggah bukti transfer agar petugas dapat membuka akses unduhan dokumen.',
    },
    admin: {
      enabled: true,
      label: 'Rekening Admin Pengelola',
      bankName: 'Bank BRI',
      accountNumber: '0098-01-004567-53-2',
      accountHolder: 'Admin Pengelola Katalog Puskesmas Ranteuma',
      instructions:
        'Alternatif pembayaran langsung ke rekening Admin Pengelola. Setelah transfer, unggah bukti transfer pada halaman pesanan.',
    },
  };
}

function createInitialData(): DatabaseSchema {
  return {
    config: {
      name: EXCLUSIVE_PUSKESMAS_NAME,
      tagline: 'Pelayanan Kesehatan Primer Terpadu, Humanis, dan Mengutamakan Privasi Masyarakat',
      district: EXCLUSIVE_DISTRICT,
      address: 'Jl. Poros Ranteuma, Lembang Ranteuma, Kec. Buntu Pepasan, Kab. Toraja Utara',
      phone: '(0423) 210-118',
      emergencyPhone: '119 / (0423) 210-119 (UGD 24 Jam)',
      email: 'info@puskesmasranteuma.id',
      operatingHoursSummary: 'Poli Rawat Jalan: Senin–Sabtu 08:00–13:00 WITA · UGD & PONED: 24 Jam',
      pemdaName: EXCLUSIVE_PEMDA_NAME,
      pemdaLogoUrl: '',
      logoUrl: '/assets/aistudio/Gemini_Generated_Image_70681f70681f7068__1__484c0186.jpg',
      suggestionBoxImageUrl: '/src/assets/images/kotak_saran_puskesmas_1795692839830.jpg',
      facilityLocation: {
        latitude: null,
        longitude: null,
        zoom: 16,
        landmarkNote: '',
      },
      vision:
        'Terwujudnya Masyarakat Wilayah Kerja Puskesmas Ranteuma yang Sehat, Mandiri, dan Berkeadilan melalui Pelayanan Kesehatan Primer Bermutu.',
      missions: [
        'Menyelenggarakan pelayanan kesehatan tingkat pertama berbasis Integrasi Layanan Primer (ILP) yang bermutu, merata, dan terjangkau.',
        'Mendorong kemandirian keluarga dan masyarakat dalam penerapan Perilaku Hidup Bersih dan Sehat (PHBS).',
        'Memperkuat jaringan layanan Pustu, Poskesdes, dan Posyandu serta kemitraan lintas sektor di wilayah kerja.',
        'Menerapkan tata kelola administrasi yang transparan, responsif melalui Kotak Saran, dan menjaga penuh privasi data pasien.',
      ],
      motto: 'Cepat, Ramah, Bermutu, dan Menjaga Kerahasiaan Pasien',
      primaryColor: '#0D9488',
      accentColor: '#0B1F33',
      surfaceTheme: 'clean-alabaster',
      layoutModel: 'modern-berwarna',
      headingStyle: 'jakarta-modern',
      announcement: {
        enabled: true,
        title: 'Pelayanan Posyandu ILP & Imunisasi Rutin Bulan Ini',
        text: 'Posyandu Integrasi Layanan Primer (ILP) melayani seluruh siklus hidup di 14 posyandu wilayah kerja Ranteuma. Pengunjung diimbau membawa Buku KIA tanpa membagikan dokumen identitas pribadi di ruang publik.',
        linkLabel: 'Lihat Jadwal Poli',
        linkTarget: '#jadwal',
      },
      paymentAccounts: createDefaultPaymentAccounts(),
      sections: [
        { id: 'announcement', label: 'Banner Pengumuman Publik', visible: true },
        { id: 'visimisi', label: 'Spanduk Visi, Misi & Motto Puskesmas', visible: true },
        { id: 'profil', label: 'Profil, Klaster ILP & Jaringan Wilayah', visible: true },
        { id: 'pimpinan', label: 'Jajaran Pimpinan (Bupati hingga Kepala Puskesmas)', visible: true },
        { id: 'jadwal', label: 'Jadwal Pelayanan Klaster & Poli', visible: true },
        { id: 'kegiatan', label: 'Berita & Dokumentasi Kegiatan', visible: true },
        { id: 'edukasi', label: 'Edukasi Kesehatan Masyarakat', visible: true },
        { id: 'dokumen', label: 'Katalog Dokumen PTP, Modul, Artikel & Template Kerja', visible: true },
        { id: 'kontak', label: 'Kontak, Lokasi & Kotak Saran', visible: true },
      ],
      ilpClusters: [
        {
          code: 'Klaster 1',
          name: 'Manajemen Puskesmas',
          focus: 'Tata kelola administrasi, mutu pelayanan, sistem informasi kesehatan, dan pemberdayaan masyarakat.',
        },
        {
          code: 'Klaster 2',
          name: 'Ibu, Anak & Remaja',
          focus: 'Pemeriksaan kehamilan terpadu, persalinan aman, imunisasi rutin, pemantauan tumbuh kembang balita, dan UKS remaja.',
        },
        {
          code: 'Klaster 3',
          name: 'Usia Dewasa & Lansia',
          focus: 'Deteksi dini Penyakit Tidak Menular (hipertensi, diabetes), skrining berkala usia produktif, dan posyandu lansia.',
        },
        {
          code: 'Klaster 4',
          name: 'Penanggulangan Penyakit Menular',
          focus: 'Surveilans epidemiologi, pencegahan TB dan DBD, sanitasi lingkungan, serta respon cepat kejadian luar biasa.',
        },
        {
          code: 'Lintas Klaster',
          name: 'Kegawatdaruratan & Penunjang',
          focus: 'Layanan UGD 24 jam, laboratorium dasar, pelayanan kefarmasian, dan pemeriksaan kesehatan gigi & mulut.',
        },
      ],
      networkUnits: [
        {
          type: 'Puskesmas Pembantu (Pustu)',
          count: 3,
          details: 'Pustu Wilayah Binaan I, II, dan III Puskesmas Ranteuma untuk mendekatkan layanan dasar ke lembang/kelurahan.',
        },
        {
          type: 'Poskesdes Aktif',
          count: 4,
          details: 'Tersebar di wilayah binaan untuk layanan bidan desa, konsultasi ibu hamil, dan pertolongan pertama.',
        },
        {
          type: 'Posyandu Siklus Hidup',
          count: 14,
          details: 'Melayani bayi, balita, ibu hamil, usia produktif, hingga lansia secara terjadwal setiap bulan.',
        },
      ],
    },
    schedules: [
      {
        id: 'sch-umum',
        poliName: 'Poli Umum & Usia Produktif',
        cluster: 'Klaster 3',
        days: 'Senin – Sabtu',
        hours: '08:00 – 13:00 WITA',
        location: 'Gedung Utama Lt. 1, Ruang 02',
        status: 'Buka',
        notes: 'Pendaftaran loket dibuka mulai pukul 07:30 WITA. Bawa kartu identitas resmi saat mendaftar di loket.',
      },
      {
        id: 'sch-kia',
        poliName: 'Poli KIA, KB & Imunisasi',
        cluster: 'Klaster 2',
        days: 'Senin – Kamis',
        hours: '08:00 – 12:30 WITA',
        location: 'Sayap Selatan, Ruang KIA/Imunisasi',
        status: 'Buka',
        notes: 'Pelayanan imunisasi bayi & baduta dilaksanakan khusus Selasa dan Kamis untuk menjaga rantai dingin vaksin.',
      },
      {
        id: 'sch-gizi',
        poliName: 'Konseling Gizi & Laktasi',
        cluster: 'Klaster 2',
        days: 'Selasa & Kamis',
        hours: '08:30 – 12:00 WITA',
        location: 'Ruang Konseling Terpadu',
        status: 'Jadwal Khusus',
        notes: 'Tersedia pendampingan menu MP-ASI lokal dan pemantauan status gizi balita.',
      },
      {
        id: 'sch-gigi',
        poliName: 'Poli Kesehatan Gigi & Mulut',
        cluster: 'Lintas Klaster',
        days: 'Senin, Rabu, Jumat',
        hours: '08:00 – 12:30 WITA',
        location: 'Gedung Utama Lt. 1, Ruang 05',
        status: 'Buka',
        notes: 'Pemeriksaan gigi rutin, pencabutan sederhana, dan edukasi kesehatan rongga mulut anak sekolah.',
      },
      {
        id: 'sch-lansia',
        poliName: 'Poli Lansia & Skrining PTM',
        cluster: 'Klaster 3',
        days: 'Senin – Sabtu',
        hours: '08:00 – 12:30 WITA',
        location: 'Ruang Ramah Lansia Lt. 1',
        status: 'Buka',
        notes: 'Akses jalur landai tanpa tangga untuk pemeriksaan tekanan darah, gula darah, dan kolesterol.',
      },
      {
        id: 'sch-ugd',
        poliName: 'UGD & Persalinan PONED',
        cluster: 'Lintas Klaster',
        days: 'Setiap Hari',
        hours: '24 Jam Non-Stop',
        location: 'Unit Gawat Darurat (Pintu Timur)',
        status: 'Siaga 24 Jam',
        notes: 'Siaga kegawatdaruratan medis, rujukan ambulans, dan persalinan darurat dasar.',
      },
    ],
    news: [
      {
        id: 'news-1',
        title: 'Optimalisasi Posyandu Integrasi Layanan Primer di Wilayah Kerja Ranteuma',
        category: 'Posyandu',
        publishedDate: '2026-11-18',
        location: 'Posyandu Binaan Wilayah Kerja Puskesmas Ranteuma',
        summary:
          'Tim Klaster 2 dan Klaster 3 melaksanakan pelayanan terpadu lintas usia meliputi penimbangan balita, edukasi gizi keluarga, dan skrining hipertensi.',
        content:
          'Puskesmas Ranteuma bersama kader kesehatan setempat menggelar kegiatan Posyandu Integrasi Layanan Primer (ILP) sebagai bagian dari penguatan layanan promotif dan preventif di tingkat lembang/kelurahan.\n\nSelama kegiatan berlangsung, tim tenaga kesehatan memfasilitasi lima langkah pelayanan mulai dari pendaftaran, penimbangan dan pengukuran antropometri, pencatatan Buku KIA, pelayanan kesehatan dasar, hingga penyuluhan kesehatan keluarga.\n\nSeluruh dokumentasi publikasi kegiatan ini hanya menampilkan perangkat layanan dan suasana umum tanpa mengekspos wajah peserta maupun catatan medis individu guna menjaga kerahasiaan data warga.',
        imageUrl: '/src/assets/images/kegiatan_posyandu_1795692294214.jpg',
        imageCaption: 'Meja skrining tekanan darah, buku panduan KIA, dan materi penyuluhan Posyandu ILP.',
        privacyVerified: true,
      },
      {
        id: 'news-2',
        title: 'Kesiapan Rantai Dingin Vaksin untuk Bulan Imunisasi Anak Sekolah',
        category: 'Imunisasi',
        publishedDate: '2026-11-10',
        location: 'Ruang Imunisasi Puskesmas Ranteuma',
        summary:
          'Petugas imunisasi memastikan suhu vaccine carrier tetap terjaga pada kisaran 2–8°C sebelum tim bergerak ke sekolah dasar di wilayah kerja.',
        content:
          'Untuk menjamin efektivitas dan keamanan vaksin selama pelayanan luar gedung, tim imunisasi Puskesmas Ranteuma melakukan pengecekan rutin alat pemantau suhu dan penyiapan vaccine carrier terstandar sebelum keberangkatan ke sekolah dasar binaan.\n\nSelain penyuntikan imunisasi sesuai jadwal nasional, petugas juga berkoordinasi dengan pihak sekolah untuk memberikan edukasi ringan mengenai pentingnya kekebalan kelompok serta tata cara pelaporan keluhan pasca-imunisasi kepada orang tua.',
        imageUrl: '/src/assets/images/kegiatan_imunisasi_1795692294112.jpg',
        imageCaption: 'Persiapan cold-chain vaccine carrier dan perlengkapan steril sebelum kegiatan luar gedung.',
        privacyVerified: true,
      },
      {
        id: 'news-3',
        title: 'Lokakarya Mini Lintas Sektor Penguatan Sanitasi dan Air Bersih',
        category: 'Lintas Sektor',
        publishedDate: '2026-11-02',
        location: 'Aula Puskesmas Ranteuma',
        summary:
          'Pertemuan koordinasi bersama pemerintah kecamatan, kepala lembang/kelurahan, dan kader untuk menyelaraskan program STBM dan pencegahan DBD.',
        content:
          'Puskesmas Ranteuma menyelenggarakan Lokakarya Mini Triwulanan bersama unsur pimpinan kecamatan, kepala lembang/kelurahan, tokoh masyarakat, dan perwakilan kader Posyandu.\n\nAgenda utama membahas hasil pemantauan jentik berkala, ketersediaan sarana cuci tangan di fasilitas umum, serta alur komunikasi cepat apabila ditemukan peningkatan kasus demam berdarah atau diare di wilayah kerja.',
        imageUrl: '/src/assets/images/hero_puskesmas_1795692293546.jpg',
        imageCaption: 'Gedung utama Puskesmas Ranteuma dengan jalur akses ramah lansia dan disabilitas.',
        privacyVerified: true,
      },
    ],
    education: [
      {
        id: 'edu-1',
        title: 'Panduan Gizi Seimbang Keluarga dengan Konsep Isi Piringku',
        topic: 'Gizi',
        readTime: '4 menit baca',
        summary:
          'Mengatur porsi makanan pokok, lauk berprotein, sayuran, dan buah lokal agar kebutuhan nutrisi anak dan orang dewasa terpenuhi setiap hari.',
        keyPoints: [
          'Isi setengah piring dengan sayuran berwarna dan buah segar lokal seperti pepaya atau pisang.',
          'Isi seperempat piring dengan makanan pokok (nasi, jagung, atau umbi-umbian) dan seperempat lainnya dengan lauk sumber protein seperti ikan, telur, atau tempe.',
          'Minum air putih yang cukup minimal 8 gelas per hari serta batasi konsumsi gula, garam, dan lemak berlebih.',
        ],
        imageUrl: '/src/assets/images/edukasi_gizi_1795692295020.jpg',
      },
      {
        id: 'edu-2',
        title: 'Enam Langkah Cuci Tangan Pakai Sabun di Waktu Kritis',
        topic: 'PHBS',
        readTime: '3 menit baca',
        summary:
          'Kebiasaan sederhana mencuci tangan dengan air mengalir dan sabun selama 20 detik mampu memutus penularan diare dan infeksi saluran napas.',
        keyPoints: [
          'Selalu cuci tangan sebelum menyiapkan makanan, sebelum makan, setelah dari jamban, dan setelah memegang hewan atau sampah.',
          'Ratakan sabun di telapak tangan, punggung tangan, sela-sela jari, buku jari, ibu jari, hingga ujung kuku secara menyeluruh.',
          'Bilas di bawah air bersih mengalir dan keringkan menggunakan tisu sekali pakai atau handuk pribadi yang bersih.',
        ],
        imageUrl: '/src/assets/images/edukasi_phbs_1795692294728.jpg',
      },
      {
        id: 'edu-3',
        title: 'Deteksi Dini Hipertensi dan Diabetes melalui Skrining Rutin',
        topic: 'Penyakit Tidak Menular',
        readTime: '5 menit baca',
        summary:
          'Tekanan darah tinggi sering muncul tanpa keluhan awal. Pemeriksaan rutin setiap bulan di Posyandu atau Poli Klaster 3 membantu mencegah komplikasi.',
        keyPoints: [
          'Warga berusia 15 tahun ke atas dianjurkan memeriksa tekanan darah dan lingkar perut minimal 1 kali setiap 6 bulan.',
          'Terapkan pola CERDIK: Cek kesehatan berkala, Enyahkan asap rokok, Rajin aktivitas fisik 30 menit sehari, Diet seimbang, Istirahat cukup, Kelola stres.',
          'Bila sudah mendapat terapi rutin dari dokter Puskesmas, minum obat sesuai anjuran dan kontrol ulang sebelum obat habis.',
        ],
        imageUrl: '/src/assets/images/kegiatan_posyandu_1795692294214.jpg',
      },
    ],
    documents: [
      {
        id: 'doc-ptp-2026',
        title: 'Paket Dokumen Perencanaan Tingkat Puskesmas (PTP: RUK & RPK ILP 2026)',
        category: 'PTP (Perencanaan Tingkat Puskesmas)',
        accessType: 'Berbayar',
        priceIdr: 75000,
        fileFormat: 'PDF',
        fileSizeLabel: '1.4 MB',
        pagesOrSheets: '48 halaman',
        version: 'Edisi 2026',
        summary:
          'Dokumen acuan lengkap penyusunan Rencana Usulan Kegiatan (RUK) dan Rencana Pelaksanaan Kegiatan (RPK) berbasis Klaster 1–4 Integrasi Layanan Primer.',
        highlights: [
          'Matriks analisis situasi wilayah kerja dan pemetaan target SPM Puskesmas',
          'Format RUK & RPK terstruktur per klaster ILP siap diadaptasi tim manajemen',
          'Panduan penyusunan indikator mutu tanpa menampilkan data individu pasien',
        ],
        coverImageUrl: '/src/assets/images/dokumen_ptp_puskesmas_1796567050479.jpg',
        hasAttachedFile: true,
        attachedFileName: 'Paket-PTP-RUK-RPK-ILP-2026.pdf',
        storedFileName: 'seed-ptp-ilp-2026.pdf',
        downloadCount: 24,
        isActive: true,
        createdAt: '2026-11-20T08:00:00.000Z',
      },
      {
        id: 'doc-modul-kader',
        title: 'Modul Pelatihan Kader Posyandu Siklus Hidup & 25 Keterampilan Dasar',
        category: 'Modul & Panduan',
        accessType: 'Berbayar',
        priceIdr: 45000,
        fileFormat: 'PDF',
        fileSizeLabel: '2.1 MB',
        pagesOrSheets: '64 halaman',
        version: 'Edisi Revisi 2026',
        summary:
          'Modul pelatihan praktis bagi bidan desa, pembina wilayah, dan kader Posyandu untuk menyelenggarakan 5 langkah pelayanan terpadu lintas usia.',
        highlights: [
          'Panduan praktik penimbangan antropometri, plotting KMS, dan skrining usia produktif',
          'Lembar balik materi penyuluhan keluarga bebas asap rokok & gizi seimbang',
          'Checklist evaluasi kompetensi kader Posyandu tingkat desa/lembang',
        ],
        coverImageUrl: '/src/assets/images/modul_kesehatan_ilp_1796567049361.jpg',
        hasAttachedFile: true,
        attachedFileName: 'Modul-Kader-Posyandu-ILP-2026.pdf',
        storedFileName: 'seed-modul-kader-ilp.pdf',
        downloadCount: 38,
        isActive: true,
        createdAt: '2026-11-22T09:30:00.000Z',
      },
      {
        id: 'doc-template-kerja',
        title: 'Template Kerja Penilaian Kinerja Puskesmas (PKP) & Jadwal Klaster',
        category: 'Template Kerja',
        accessType: 'Gratis',
        priceIdr: 0,
        fileFormat: 'PDF',
        fileSizeLabel: '850 KB',
        pagesOrSheets: '16 lembar template',
        version: 'Berbagi Terbuka 2026',
        summary:
          'Kumpulan format kerja siap pakai untuk rekapitulasi capaian program bulanan, jadwal jaga piket, dan instrumen audit mutu internal.',
        highlights: [
          'Berbagi gratis untuk sesama tenaga kesehatan dan fasilitas layanan primer',
          'Format rekapitulasi agregat program gizi, KIA, imunisasi, dan PTM',
          'Template jadwal jaga dan instrumen pemantauan PPI / keselamatan fasilitas',
        ],
        coverImageUrl: '/src/assets/images/template_kerja_puskesmas_1796567050195.jpg',
        hasAttachedFile: true,
        attachedFileName: 'Template-Kerja-PKP-Klaster-2026.pdf',
        storedFileName: 'seed-template-kerja-pkp.pdf',
        downloadCount: 112,
        isActive: true,
        createdAt: '2026-11-24T10:00:00.000Z',
      },
      {
        id: 'doc-artikel-mutu',
        title: 'Artikel Kajian: Tata Kelola Publikasi Kesehatan & Perlindungan Privasi Pasien',
        category: 'Artikel Ilmiah & Kajian',
        accessType: 'Gratis',
        priceIdr: 0,
        fileFormat: 'PDF',
        fileSizeLabel: '620 KB',
        pagesOrSheets: '18 halaman',
        version: 'Seri Kajian Mutu 01',
        summary:
          'Artikel kajian terstruktur tentang pemisahan data rekam medis dari informasi publikasi kesehatan masyarakat di Puskesmas.',
        highlights: [
          'Standar anonimisasi dokumentasi foto Posyandu dan kegiatan luar gedung',
          'Contoh SOP pemeriksaan materi sebelum diunggah ke portal publik',
          'Referensi tata kelola keterbukaan informasi publik fasilitas kesehatan',
        ],
        coverImageUrl: '/src/assets/images/dokumen_ptp_puskesmas_1796567050479.jpg',
        hasAttachedFile: true,
        attachedFileName: 'Artikel-Tata-Kelola-Privasi-Puskesmas.pdf',
        storedFileName: 'seed-artikel-privasi-mutu.pdf',
        downloadCount: 67,
        isActive: true,
        createdAt: '2026-11-25T11:00:00.000Z',
      },
    ],
    documentOrders: [],
    leadership: [
      {
        id: 'lead-bupati',
        role: 'Bupati Kabupaten Toraja Utara',
        name: 'Bapak Bupati Daerah',
        institution: 'Pemerintah Kabupaten Toraja Utara',
        period: 'Periode Jabatan Aktif',
        photoUrl: '/src/assets/images/foto_bupati_1795693478618.jpg',
      },
      {
        id: 'lead-wabup',
        role: 'Wakil Bupati Kabupaten Toraja Utara',
        name: 'Ibu Wakil Bupati Daerah',
        institution: 'Pemerintah Kabupaten Toraja Utara',
        period: 'Periode Jabatan Aktif',
        photoUrl: '/src/assets/images/foto_wakil_bupati_1795693479586.jpg',
      },
      {
        id: 'lead-kadis',
        role: 'Kepala Dinas Kesehatan Kabupaten',
        name: 'Kepala Dinas Kesehatan',
        institution: 'Dinas Kesehatan Kab. Toraja Utara',
        period: 'Pembina Layanan Primer',
        photoUrl: '/src/assets/images/foto_kadis_kesehatan_1795693479203.jpg',
      },
      {
        id: 'lead-kapus',
        role: 'Kepala Puskesmas Ranteuma',
        name: 'dr. Kepala Puskesmas',
        institution: 'UPTD Puskesmas Ranteuma',
        period: 'Penanggung Jawab Fasilitas',
        photoUrl: '/src/assets/images/foto_kapus_1795693481784.jpg',
      },
    ],
    inquiries: [
      {
        id: 'inq-1',
        ticketCode: 'KS-2026-1101',
        createdAt: '2026-11-24T09:15:00.000Z',
        senderAlias: 'Warga Ranteuma',
        topic: 'Jadwal Layanan',
        satisfaction: 'Puas',
        message: 'Apakah pelayanan pemeriksaan gigi pada hari Jumat tetap buka sejak pukul 08:00 WITA?',
        status: 'Selesai',
        officialResponse:
          'Poli Kesehatan Gigi & Mulut buka setiap Senin, Rabu, dan Jumat pukul 08:00–12:30 WITA dengan pendaftaran loket dimulai pukul 07:30 WITA.',
        respondedAt: '2026-11-24T11:30:00.000Z',
        isPublic: true,
      },
      {
        id: 'inq-2',
        ticketCode: 'KS-2026-1102',
        createdAt: '2026-11-25T08:40:00.000Z',
        senderAlias: 'Pengunjung Klaster 3',
        topic: 'Kebersihan & Fasilitas',
        satisfaction: 'Cukup',
        message: 'Mohon penambahan papan penunjuk arah menuju Ruang Ramah Lansia dari area parkir depan.',
        status: 'Sedang Ditindaklanjuti',
        officialResponse:
          'Terima kasih atas sarannya. Pemasangan papan petunjuk arah berukuran besar menuju jalur landai dan Ruang Ramah Lansia sedang diproses oleh tim sarana.',
        respondedAt: '2026-11-25T14:20:00.000Z',
        isPublic: true,
      },
    ],
    notifications: [
      {
        id: 'notif-init-visimisi',
        timestamp: '2026-11-26T00:00:00.000Z',
        kind: 'create',
        category: 'Visi & Misi',
        title: 'Spanduk Visi, Misi & Jajaran Pimpinan Dipublikasikan',
        message:
          'Informasi Visi, Misi, Motto pelayanan serta jajaran pimpinan daerah hingga Kepala Puskesmas telah tersedia.',
        targetSection: '#visimisi',
      },
      {
        id: 'notif-init-jadwal',
        timestamp: '2026-11-25T08:00:00.000Z',
        kind: 'update',
        category: 'Jadwal Pelayanan',
        title: 'Jadwal Layanan Klaster ILP Aktif',
        message:
          'Jadwal poliklinik Klaster 1–4, Lintas Klaster, serta kesiapsiagaan UGD 24 Jam telah diperbarui.',
        targetSection: '#jadwal',
      },
    ],
    adminNotifications: [
      {
        id: 'notif-init-admin',
        timestamp: '2026-11-26T00:00:00.000Z',
        kind: 'create',
        category: 'Kotak Saran',
        title: 'Sistem Notifikasi Perubahan Aktif',
        message:
          'Setiap penambahan atau perubahan data oleh petugas maupun masukan Kotak Saran baru akan memunculkan notifikasi.',
        targetSection: 'aspirasi',
      },
    ],
    logs: [
      {
        id: 'log-init',
        timestamp: '2026-11-26T00:00:00.000Z',
        actor: 'sistem',
        action: 'INISIALISASI_DATA',
        target: 'Portal Puskesmas Ranteuma',
        details: 'Data awal profil, klaster ILP, jadwal layanan, dan panduan edukasi dimuat.',
      },
    ],
    adminAuth: null,
    admins: [],
    syncCompliance: {
      cycleDays: 180,
    },
  };
}

function buildSimplePdfBuffer(title: string, lines: string[]): Buffer {
  const escapePdfText = (str: string) =>
    str
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

  const contentLines = [
    'BT',
    '/F1 15 Tf',
    '54 760 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 10 Tf',
    '0 -26 Td',
  ];

  for (const line of lines.slice(0, 28)) {
    contentLines.push(`(${escapePdfText(line)}) Tj`);
    contentLines.push('0 -18 Td');
  }
  contentLines.push('ET');

  const streamContent = contentLines.join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function ensureSeedDocumentFiles(documents: StoredDigitalDocument[]): void {
  ensureDirectories();
  for (const doc of documents) {
    if (!doc.storedFileName) continue;
    const targetPath = path.resolve(DOCUMENTS_DIR, doc.storedFileName);
    if (!targetPath.startsWith(DOCUMENTS_DIR + path.sep)) continue;
    if (!fs.existsSync(targetPath)) {
      const pdfBuf = buildSimplePdfBuffer(doc.title, [
        `Kategori: ${doc.category} | Versi: ${doc.version}`,
        `Diterbitkan oleh: Portal Resmi UPTD Puskesmas Ranteuma`,
        '----------------------------------------------------------------------',
        doc.summary,
        '',
        'Poin Ringkasan Materi:',
        ...(doc.highlights || []).map((h, i) => `${i + 1}. ${h}`),
        '',
        'Catatan: Dokumen ini diterbitkan resmi tanpa memuat data pribadi pasien.',
      ]);
      fs.writeFileSync(targetPath, pdfBuf, { mode: 0o600 });
    }
  }
}

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(DOCUMENTS_DIR)) {
    fs.mkdirSync(DOCUMENTS_DIR, { recursive: true });
  }
  if (!fs.existsSync(PAYMENT_PROOFS_DIR)) {
    fs.mkdirSync(PAYMENT_PROOFS_DIR, { recursive: true });
  }
}

function writeDatabaseAtomic(data: DatabaseSchema): void {
  ensureDirectories();
  const tmpFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, DB_FILE);
}

let cachedDb: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialData();
    ensureSeedDocumentFiles(initial.documents);
    writeDatabaseAtomic(initial);
    cachedDb = initial;
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    let needsSave = false;
    // Enforce exclusive institutional identity for Puskesmas Ranteuma
    if (parsed.config.name !== EXCLUSIVE_PUSKESMAS_NAME) {
      parsed.config.name = EXCLUSIVE_PUSKESMAS_NAME;
      needsSave = true;
    }
    if (parsed.config.district !== EXCLUSIVE_DISTRICT) {
      parsed.config.district = EXCLUSIVE_DISTRICT;
      needsSave = true;
    }
    if (parsed.config.pemdaName !== EXCLUSIVE_PEMDA_NAME) {
      parsed.config.pemdaName = EXCLUSIVE_PEMDA_NAME;
      needsSave = true;
    }
    if (
      typeof parsed.config.address === 'string' &&
      /Makale Selatan|Tana Toraja/i.test(parsed.config.address)
    ) {
      parsed.config.address = 'Jl. Poros Ranteuma, Lembang Ranteuma, Kec. Buntu Pepasan, Kab. Toraja Utara';
      needsSave = true;
    }
    if (!parsed.config.suggestionBoxImageUrl) {
      parsed.config.suggestionBoxImageUrl =
        '/src/assets/images/kotak_saran_puskesmas_1795692839830.jpg';
      needsSave = true;
    }
    if (parsed.config.pemdaLogoUrl === undefined) {
      parsed.config.pemdaLogoUrl = '';
      needsSave = true;
    }
    if (!parsed.config.logoUrl) {
      parsed.config.logoUrl =
        '/assets/aistudio/Gemini_Generated_Image_70681f70681f7068__1__484c0186.jpg';
      needsSave = true;
    }
    if (!parsed.config.facilityLocation) {
      parsed.config.facilityLocation = {
        latitude: null,
        longitude: null,
        zoom: 16,
        landmarkNote: '',
      };
      needsSave = true;
    }
    if (!parsed.config.vision || !Array.isArray(parsed.config.missions) || parsed.config.missions.length === 0) {
      const defaults = createInitialData().config;
      parsed.config.vision = parsed.config.vision || defaults.vision;
      parsed.config.missions =
        Array.isArray(parsed.config.missions) && parsed.config.missions.length > 0
          ? parsed.config.missions
          : defaults.missions;
      parsed.config.motto = parsed.config.motto || defaults.motto;
      needsSave = true;
    }
    if (
      Array.isArray(parsed.config.sections) &&
      !parsed.config.sections.some((s) => s.id === 'visimisi')
    ) {
      const annIdx = parsed.config.sections.findIndex((s) => s.id === 'announcement');
      const insertAt = annIdx >= 0 ? annIdx + 1 : 0;
      parsed.config.sections.splice(insertAt, 0, {
        id: 'visimisi',
        label: 'Spanduk Visi, Misi & Motto Puskesmas',
        visible: true,
      });
      needsSave = true;
    }
    if (
      Array.isArray(parsed.config.sections) &&
      !parsed.config.sections.some((s) => s.id === 'pimpinan')
    ) {
      const profilIdx = parsed.config.sections.findIndex((s) => s.id === 'profil');
      const insertAt = profilIdx >= 0 ? profilIdx + 1 : 1;
      parsed.config.sections.splice(insertAt, 0, {
        id: 'pimpinan',
        label: 'Jajaran Pimpinan (Bupati hingga Kepala Puskesmas)',
        visible: true,
      });
      needsSave = true;
    }
    if (!Array.isArray(parsed.leadership) || parsed.leadership.length === 0) {
      parsed.leadership = createInitialData().leadership;
      needsSave = true;
    } else {
      for (const official of parsed.leadership) {
        if (/Tana Toraja/i.test(official.role)) {
          official.role = official.role.replace(/Tana Toraja/gi, 'Toraja Utara');
          needsSave = true;
        }
        if (/Tana Toraja/i.test(official.institution)) {
          official.institution = official.institution.replace(/Tana Toraja/gi, 'Toraja Utara');
          needsSave = true;
        }
      }
    }
    if (Array.isArray(parsed.inquiries)) {
      parsed.inquiries = parsed.inquiries.map((inq, idx) => ({
        ...inq,
        ticketCode:
          inq.ticketCode ||
          `KS-2026-${String(1000 + idx).padStart(4, '0')}`,
      }));
      // Upgrade initial unmodified seed from earlier version so public confirmation feed is populated
      if (
        parsed.inquiries.length === 1 &&
        parsed.inquiries[0].id === 'inq-1' &&
        !parsed.inquiries[0].officialResponse
      ) {
        const defaults = createInitialData().inquiries;
        parsed.inquiries = defaults;
        needsSave = true;
      }
    }
    if (!parsed.config.paymentAccounts) {
      parsed.config.paymentAccounts = createDefaultPaymentAccounts();
      needsSave = true;
    }
    if (!parsed.config.layoutModel) {
      parsed.config.layoutModel = 'modern-berwarna';
      needsSave = true;
    }
    if (!parsed.config.headingStyle) {
      parsed.config.headingStyle = 'jakarta-modern';
      needsSave = true;
    }
    if (
      Array.isArray(parsed.config.sections) &&
      !parsed.config.sections.some((s) => s.id === 'dokumen')
    ) {
      const eduIdx = parsed.config.sections.findIndex((s) => s.id === 'edukasi');
      const insertAt = eduIdx >= 0 ? eduIdx + 1 : parsed.config.sections.length;
      parsed.config.sections.splice(insertAt, 0, {
        id: 'dokumen',
        label: 'Katalog Dokumen PTP, Modul, Artikel & Template Kerja',
        visible: true,
      });
      needsSave = true;
    }
    if (!Array.isArray(parsed.documents) || parsed.documents.length === 0) {
      parsed.documents = createInitialData().documents;
      needsSave = true;
    }
    if (!Array.isArray(parsed.documentOrders)) {
      parsed.documentOrders = [];
      needsSave = true;
    }
    ensureSeedDocumentFiles(parsed.documents);
    if (!Array.isArray(parsed.notifications)) {
      parsed.notifications = createInitialData().notifications;
      needsSave = true;
    }
    if (!Array.isArray(parsed.adminNotifications)) {
      parsed.adminNotifications = createInitialData().adminNotifications;
      needsSave = true;
    }
    if (!Array.isArray(parsed.admins)) {
      parsed.admins = [];
      needsSave = true;
    }
    if (!parsed.syncCompliance || typeof parsed.syncCompliance.cycleDays !== 'number') {
      parsed.syncCompliance = {
        ...(parsed.syncCompliance || {}),
        cycleDays: 180,
      };
      needsSave = true;
    }
    if (
      parsed.adminAuth &&
      !parsed.admins.some((a) => a.username === parsed.adminAuth?.username)
    ) {
      parsed.admins.unshift({
        id: `adm-${crypto.randomBytes(4).toString('hex')}`,
        username: parsed.adminAuth.username,
        fullName: 'Admin Utama Puskesmas',
        roleLabel: 'Administrator Utama',
        passwordHash: parsed.adminAuth.passwordHash,
        createdAt: parsed.adminAuth.createdAt,
        createdBy: 'aktivasi-awal',
      });
      needsSave = true;
    }
    if (needsSave) {
      writeDatabaseAtomic(parsed);
    }
    cachedDb = parsed;
    return cachedDb;
  } catch {
    const fallback = createInitialData();
    writeDatabaseAtomic(fallback);
    cachedDb = fallback;
    return cachedDb;
  }
}

export function saveDb(mutator: (db: DatabaseSchema) => void): DatabaseSchema {
  const db = getDb();
  mutator(db);
  writeDatabaseAtomic(db);
  return db;
}

export function createNotificationRecord(params: {
  kind: NotificationKind;
  category: NotificationCategory;
  title: string;
  message: string;
  targetSection: string;
}): SiteNotification {
  return {
    id: `notif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    kind: params.kind,
    category: params.category,
    title: params.title,
    message: params.message,
    targetSection: params.targetSection,
  };
}

export function pushPublicNotification(db: DatabaseSchema, notification: SiteNotification): void {
  db.notifications.unshift(notification);
  if (db.notifications.length > 30) {
    db.notifications = db.notifications.slice(0, 30);
  }
  db.adminNotifications.unshift(notification);
  if (db.adminNotifications.length > 40) {
    db.adminNotifications = db.adminNotifications.slice(0, 40);
  }
}

export function pushAdminOnlyNotification(db: DatabaseSchema, notification: SiteNotification): void {
  db.adminNotifications.unshift(notification);
  if (db.adminNotifications.length > 40) {
    db.adminNotifications = db.adminNotifications.slice(0, 40);
  }
}

export function appendActivityLog(
  db: DatabaseSchema,
  actor: string,
  action: string,
  target: string,
  details: string
): void {
  const entry: ActivityLogEntry = {
    id: `log-${crypto.randomBytes(4).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actor,
    action,
    target,
    details,
  };
  db.logs.unshift(entry);
  if (db.logs.length > 150) {
    db.logs = db.logs.slice(0, 150);
  }
}

function toPublicDocument(doc: StoredDigitalDocument): DigitalDocumentItem {
  return {
    id: doc.id,
    title: doc.title,
    category: doc.category,
    accessType: doc.accessType,
    priceIdr: doc.priceIdr,
    fileFormat: doc.fileFormat,
    fileSizeLabel: doc.fileSizeLabel,
    pagesOrSheets: doc.pagesOrSheets,
    version: doc.version,
    summary: doc.summary,
    highlights: doc.highlights,
    coverImageUrl: doc.coverImageUrl,
    hasAttachedFile: Boolean(doc.storedFileName),
    attachedFileName: doc.attachedFileName,
    downloadCount: doc.downloadCount,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
  };
}

function toSafeOrderSummary(order: StoredDocumentOrder): DocumentOrder {
  return {
    id: order.id,
    orderCode: order.orderCode,
    documentId: order.documentId,
    documentTitle: order.documentTitle,
    priceIdr: order.priceIdr,
    buyerName: order.buyerName,
    buyerInstitution: order.buyerInstitution,
    buyerContact: order.buyerContact,
    destinationType: order.destinationType,
    destinationSummary: order.destinationSummary,
    transferNote: order.transferNote,
    hasPaymentProof: Boolean(order.proofFileName || order.hasPaymentProof),
    status: order.status,
    adminNote: order.adminNote,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    verifiedAt: order.verifiedAt,
    verifiedBy: order.verifiedBy,
  };
}

export function toPublicPayload(db: DatabaseSchema): PublicPortalPayload {
  const publishedSuggestions = db.inquiries
    .filter((item) => Boolean(item.isPublic) && Boolean(item.officialResponse?.trim()))
    .slice(0, 12)
    .map((item) => ({
      id: item.id,
      ticketCode: item.ticketCode,
      createdAt: item.createdAt,
      topic: item.topic,
      message: item.message,
      status: item.status,
      officialResponse: item.officialResponse || '',
      respondedAt: item.respondedAt,
      improvementImageUrl: item.improvementImageUrl,
    }));

  return {
    config: db.config,
    schedules: db.schedules,
    news: db.news,
    education: db.education,
    documents: db.documents.filter((d) => d.isActive).map(toPublicDocument),
    leadership: db.leadership,
    publishedSuggestions,
    notifications: db.notifications.slice(0, 20),
  };
}

export function toAdminAccountsSummary(db: DatabaseSchema): AdminAccountSummary[] {
  const { username: envUsername, passcode: envPasscode } = getEnvAdminCredentials();
  const list: AdminAccountSummary[] = [];

  if (envPasscode) {
    list.push({
      id: 'env-primary',
      username: envUsername,
      fullName: 'Admin Utama (Konfigurasi Server .env)',
      roleLabel: 'Administrator Utama',
      createdAt: '',
      createdBy: 'env',
      isEnvPrimary: true,
    });
  }

  for (const acct of db.admins) {
    if (envPasscode && acct.username === envUsername) continue;
    list.push({
      id: acct.id,
      username: acct.username,
      fullName: acct.fullName,
      roleLabel: acct.roleLabel,
      createdAt: acct.createdAt,
      createdBy: acct.createdBy,
    });
  }

  return list;
}

export function addSixMonthsIso(fromDate: Date): string {
  const next = new Date(fromDate.getTime());
  const originalDay = next.getUTCDate();
  next.setUTCMonth(next.getUTCMonth() + 6);
  if (next.getUTCDate() !== originalDay) {
    next.setUTCDate(0);
  }
  return next.toISOString();
}

function hashFingerprintPrefix(raw: string | undefined): string | null {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return null;
  return crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 10).toUpperCase();
}

export function getServerApiKeyStatusList(): ServerApiKeyItem[] {
  const definitions = [
    {
      envName: 'GEMINI_API_KEY',
      label: 'API Key Layanan AI Server',
      description: 'Disimpan terenkripsi di environment/Secrets server (tidak pernah dikirim ke browser).',
      value: process.env.GEMINI_API_KEY,
    },
    {
      envName: 'VITE_GOOGLE_MAPS_API_KEY',
      label: 'API Key Google Maps Lokasi Puskesmas',
      description: 'Digunakan untuk peta koordinat fasilitas & panduan arah pasien Puskesmas Ranteuma.',
      value: process.env.VITE_GOOGLE_MAPS_API_KEY,
    },
    {
      envName: 'ADMIN_PASSCODE',
      label: 'Kunci Akses Admin Lingkungan Server',
      description: 'Opsional bila menggunakan kredensial admin utama berbasis Secrets server.',
      value: process.env.ADMIN_PASSCODE,
    },
  ];

  return definitions.map((item) => {
    const prefix = hashFingerprintPrefix(item.value);
    return {
      envName: item.envName,
      label: item.label,
      description: item.description,
      configured: Boolean(prefix),
      fingerprintPrefix: prefix,
    };
  });
}

export function computeCombinedServerKeysFingerprint(): string | null {
  const keys = getServerApiKeyStatusList()
    .map((k) => `${k.envName}:${k.fingerprintPrefix || 'EMPTY'}`)
    .join('|');
  return hashFingerprintPrefix(keys);
}

export function computeSyncStatusPayload(db: DatabaseSchema): SyncStatusPayload {
  const sync = db.syncCompliance || { cycleDays: 180 };
  const serverKeys = getServerApiKeyStatusList();
  const currentCombinedFingerprint = computeCombinedServerKeysFingerprint();
  const nowMs = Date.now();
  const warnings: SyncStatusWarning[] = [];

  const allRecommendedKeysConfigured = serverKeys
    .filter((k) => k.envName !== 'ADMIN_PASSCODE')
    .every((k) => k.configured);

  let apiKeyStatus: SyncCycleLevel = 'belum_sinkron';
  let apiKeyDaysRemaining: number | null = null;
  const apiKeyFingerprintChanged =
    Boolean(sync.apiKeyLastSyncedAt) &&
    Boolean(sync.apiKeyFingerprintPrefix) &&
    sync.apiKeyFingerprintPrefix !== currentCombinedFingerprint;

  if (!sync.apiKeyLastSyncedAt || !sync.apiKeyNextDueAt) {
    apiKeyStatus = 'belum_sinkron';
    warnings.push({
      id: 'warn-apikey-unverified',
      severity: 'critical',
      title: 'Verifikasi Sinkronisasi API Key 6 Bulan Belum Dilakukan',
      message:
        'Petugas wajib memeriksa kesiapan API Key pada Secrets server dan menekan konfirmasi sinkronisasi 6 bulan.',
    });
  } else {
    const dueMs = new Date(sync.apiKeyNextDueAt).getTime();
    const diffMs = dueMs - nowMs;
    apiKeyDaysRemaining = Math.ceil(diffMs / 86400000);
    if (!Number.isFinite(dueMs) || diffMs <= 0) {
      apiKeyStatus = 'lewat_batas';
      warnings.push({
        id: 'warn-apikey-overdue',
        severity: 'critical',
        title: 'Siklus 6 Bulan API Key Sudah Jatuh Tempo',
        message:
          'Batas verifikasi & rotasi berkala 6 bulan API Key server telah terlewati. Segera perbarui/verifikasi API Key di Secrets server lalu sinkronkan ulang.',
      });
    } else if (apiKeyDaysRemaining <= 14) {
      apiKeyStatus = 'mendekati_jatuh_tempo';
      warnings.push({
        id: 'warn-apikey-due-soon',
        severity: 'warning',
        title: `Sinkronisasi API Key Berakhir dalam ${apiKeyDaysRemaining} Hari`,
        message:
          'Jadwal verifikasi dan rotasi API Key 6 bulan akan segera berakhir. Lakukan pengecekan ulang sebelum jatuh tempo.',
      });
    } else {
      apiKeyStatus = 'aman';
    }
  }

  if (apiKeyFingerprintChanged) {
    warnings.push({
      id: 'warn-apikey-changed',
      severity: 'warning',
      title: 'Perubahan Konfigurasi API Key Server Terdeteksi',
      message:
        'Terdeteksi pembaruan variabel API Key pada environment server. Lakukan konfirmasi sinkronisasi untuk mencatat siklus 6 bulan baru.',
    });
  }

  let sheetsStatus: SyncCycleLevel = 'belum_backup';
  let sheetsDaysRemaining: number | null = null;

  if (!sync.sheetsLastBackupAt || !sync.sheetsNextDueAt) {
    sheetsStatus = 'belum_backup';
    warnings.push({
      id: 'warn-sheets-unbacked',
      severity: 'critical',
      title: 'Backup Google Sheets 6 Bulan Belum Pernah Dilakukan',
      message:
        'Hubungkan akun Google Anda dan lakukan backup jadwal, dokumen, berita, edukasi, pimpinan, serta Kotak Saran ke Google Sheets sekarang.',
    });
  } else {
    const dueMs = new Date(sync.sheetsNextDueAt).getTime();
    const diffMs = dueMs - nowMs;
    sheetsDaysRemaining = Math.ceil(diffMs / 86400000);
    if (!Number.isFinite(dueMs) || diffMs <= 0) {
      sheetsStatus = 'lewat_batas';
      warnings.push({
        id: 'warn-sheets-overdue',
        severity: 'critical',
        title: 'Jadwal Backup Google Sheets 6 Bulan Sudah Lewat Batas',
        message:
          'Data portal Puskesmas belum di-backup kembali ke Google Sheets melewati batas 6 bulan. Segera jalankan backup terbaru.',
      });
    } else if (sheetsDaysRemaining <= 14) {
      sheetsStatus = 'mendekati_jatuh_tempo';
      warnings.push({
        id: 'warn-sheets-due-soon',
        severity: 'warning',
        title: `Jadwal Backup Google Sheets Berakhir dalam ${sheetsDaysRemaining} Hari`,
        message:
          'Mendekati batas siklus 6 bulan. Pastikan cadangan data portal terbaru tersimpan di Google Sheets pengguna.',
      });
    } else {
      sheetsStatus = 'aman';
    }
  }

  const needsUrgentAction =
    apiKeyStatus !== 'aman' || sheetsStatus !== 'aman' || apiKeyFingerprintChanged;

  return {
    cycleDays: sync.cycleDays || 180,
    serverKeys,
    allRecommendedKeysConfigured,
    apiKeyStatus,
    apiKeyLastSyncedAt: sync.apiKeyLastSyncedAt || null,
    apiKeyNextDueAt: sync.apiKeyNextDueAt || null,
    apiKeySyncedBy: sync.apiKeySyncedBy || null,
    apiKeyDaysRemaining,
    apiKeyFingerprintChanged,
    sheetsStatus,
    sheetsLastBackupAt: sync.sheetsLastBackupAt || null,
    sheetsNextDueAt: sync.sheetsNextDueAt || null,
    sheetsBackedUpBy: sync.sheetsBackedUpBy || null,
    sheetsDaysRemaining,
    sheetsSpreadsheetId: sync.sheetsSpreadsheetId || null,
    sheetsSpreadsheetTitle: sync.sheetsSpreadsheetTitle || null,
    sheetsSpreadsheetUrl: sync.sheetsSpreadsheetUrl || null,
    sheetsGoogleAccountEmail: sync.sheetsGoogleAccountEmail || null,
    needsUrgentAction,
    warnings,
  };
}

export function toAdminPayload(db: DatabaseSchema): AdminDashboardPayload {
  const pub = toPublicPayload(db);
  return {
    ...pub,
    documents: db.documents.map(toPublicDocument),
    inquiries: db.inquiries,
    documentOrders: db.documentOrders.map(toSafeOrderSummary),
    logs: db.logs,
    adminNotifications: db.adminNotifications.slice(0, 25),
    adminAccounts: toAdminAccountsSummary(db),
    maxAdmins: MAX_ADMIN_ACCOUNTS,
    syncStatus: computeSyncStatusPayload(db),
  };
}
