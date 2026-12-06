import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AdminDashboardPayload } from '../types/puskesmas';

export const GOOGLE_SHEETS_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_SHEETS_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

// Token strictly cached in memory (never localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initGoogleSheetsAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleSheets(): Promise<{
  user: User;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Token akses Google Sheets tidak diperoleh. Silakan coba masuk kembali.');
    }
    cachedAccessToken = credential.accessToken;
    return {
      user: result.user,
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleSheetsAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleSheets(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export function extractSpreadsheetId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,120})/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }
  if (/^[a-zA-Z0-9_-]{10,120}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export interface BackupSheetTable {
  sheetName: string;
  label: string;
  headers: string[];
  rows: (string | number | boolean)[][];
}

function safeCell(val: unknown): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const str = String(val);
  // Mitigate spreadsheet formula injection when exporting user-supplied text
  if (/^[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function buildBackupTables(
  dashboard: AdminDashboardPayload,
  operatorUsername?: string
): BackupSheetTable[] {
  const exportedAt = new Date().toISOString();

  const summaryRows: (string | number | boolean)[][] = [
    ['Instansi', safeCell(dashboard.config.name)],
    ['Wilayah Kerja', safeCell(dashboard.config.district)],
    ['Pemerintah Daerah', safeCell(dashboard.config.pemdaName)],
    ['Alamat', safeCell(dashboard.config.address)],
    ['Telepon', safeCell(dashboard.config.phone)],
    ['UGD / Darurat', safeCell(dashboard.config.emergencyPhone)],
    ['Email', safeCell(dashboard.config.email)],
    ['Jam Operasional', safeCell(dashboard.config.operatingHoursSummary)],
    ['Motto', safeCell(dashboard.config.motto)],
    ['Visi', safeCell(dashboard.config.vision)],
    ['Waktu Backup (ISO)', exportedAt],
    ['Petugas Pengelola', safeCell(operatorUsername || 'admin')],
    ['Jumlah Jadwal Poli', dashboard.schedules.length],
    ['Jumlah Berita & Kegiatan', dashboard.news.length],
    ['Jumlah Materi Edukasi', dashboard.education.length],
    ['Jumlah Jajaran Pimpinan', dashboard.leadership.length],
    ['Jumlah Dokumen Katalog', dashboard.documents.length],
    ['Jumlah Pesanan Dokumen', dashboard.documentOrders.length],
    ['Jumlah Masukan Kotak Saran', dashboard.inquiries.length],
  ];

  const scheduleRows = dashboard.schedules.map((item) => [
    safeCell(item.id),
    safeCell(item.poliName),
    safeCell(item.cluster),
    safeCell(item.days),
    safeCell(item.hours),
    safeCell(item.location),
    safeCell(item.status),
    safeCell(item.notes),
  ]);

  const newsRows = dashboard.news.map((item) => [
    safeCell(item.id),
    safeCell(item.publishedDate),
    safeCell(item.category),
    safeCell(item.title),
    safeCell(item.location),
    safeCell(item.summary),
    safeCell(item.privacyVerified ? 'Terverifikasi Privasi' : 'Perlu Cek'),
  ]);

  const educationRows = dashboard.education.map((item) => [
    safeCell(item.id),
    safeCell(item.topic),
    safeCell(item.title),
    safeCell(item.mediaType || 'artikel'),
    safeCell(item.readTime),
    safeCell(item.summary),
    safeCell((item.keyPoints || []).join(' | ')),
    safeCell(item.videoUrl || ''),
  ]);

  const leadershipRows = dashboard.leadership.map((item) => [
    safeCell(item.id),
    safeCell(item.role),
    safeCell(item.name),
    safeCell(item.institution),
    safeCell(item.period),
  ]);

  const documentRows = dashboard.documents.map((item) => [
    safeCell(item.id),
    safeCell(item.category),
    safeCell(item.title),
    safeCell(item.accessType),
    item.priceIdr,
    safeCell(item.fileFormat),
    safeCell(item.version),
    item.downloadCount,
    safeCell(item.isActive ? 'Aktif' : 'Nonaktif'),
    safeCell(item.createdAt),
  ]);

  const orderRows = dashboard.documentOrders.map((item) => [
    safeCell(item.orderCode),
    safeCell(item.documentTitle),
    item.priceIdr,
    safeCell(item.buyerName),
    safeCell(item.buyerInstitution),
    safeCell(item.buyerContact),
    safeCell(item.destinationType),
    safeCell(item.status),
    safeCell(item.createdAt),
    safeCell(item.verifiedAt || ''),
  ]);

  const inquiryRows = dashboard.inquiries.map((item) => [
    safeCell(item.ticketCode),
    safeCell(item.createdAt),
    safeCell(item.senderAlias),
    safeCell(item.topic),
    safeCell(item.satisfaction || ''),
    safeCell(item.message),
    safeCell(item.status),
    safeCell(item.officialResponse || ''),
    safeCell(item.respondedAt || ''),
    safeCell(item.isPublic ? 'Ditampilkan Publik' : 'Internal'),
  ]);

  return [
    {
      sheetName: 'Ringkasan_Backup',
      label: 'Ringkasan Portal & Waktu Backup',
      headers: ['Parameter', 'Nilai'],
      rows: summaryRows,
    },
    {
      sheetName: 'Jadwal_Poli',
      label: 'Jadwal Pelayanan & Poli',
      headers: ['ID', 'Nama Poli', 'Klaster', 'Hari', 'Jam', 'Lokasi', 'Status', 'Catatan'],
      rows: scheduleRows,
    },
    {
      sheetName: 'Berita_Kegiatan',
      label: 'Berita & Kegiatan Masyarakat',
      headers: ['ID', 'Tanggal', 'Kategori', 'Judul', 'Lokasi', 'Ringkasan', 'Privasi'],
      rows: newsRows,
    },
    {
      sheetName: 'Edukasi_Kesehatan',
      label: 'Materi Edukasi Kesehatan',
      headers: ['ID', 'Topik', 'Judul', 'Tipe Media', 'Waktu Baca', 'Ringkasan', 'Poin Kunci', 'Link Video'],
      rows: educationRows,
    },
    {
      sheetName: 'Jajaran_Pimpinan',
      label: 'Struktur Pimpinan Daerah & Puskesmas',
      headers: ['ID', 'Jabatan', 'Nama Pejabat', 'Instansi', 'Periode'],
      rows: leadershipRows,
    },
    {
      sheetName: 'Katalog_Dokumen',
      label: 'Katalog Dokumen, PTP & Template',
      headers: ['ID', 'Kategori', 'Judul Dokumen', 'Akses', 'Harga IDR', 'Format', 'Versi', 'Unduhan', 'Status', 'Dibuat'],
      rows: documentRows,
    },
    {
      sheetName: 'Pesanan_Dokumen',
      label: 'Riwayat Pesanan Dokumen (Tanpa Kunci Akses)',
      headers: ['Kode Pesanan', 'Dokumen', 'Nominal IDR', 'Pemesan', 'Instansi', 'Kontak', 'Tujuan Rekening', 'Status', 'Dibuat', 'Diverifikasi'],
      rows: orderRows,
    },
    {
      sheetName: 'Kotak_Saran',
      label: 'Aspirasi & Kotak Saran Masyarakat',
      headers: ['Kode Tiket', 'Tanggal', 'Pengirim', 'Topik', 'Kepuasan', 'Pesan', 'Status', 'Tanggapan Resmi', 'Tanggal Tanggapan', 'Visibilitas'],
      rows: inquiryRows,
    },
  ];
}

async function parseGoogleApiError(res: Response, fallbackMsg: string): Promise<string> {
  if (res.status === 401) {
    cachedAccessToken = null;
    return 'Sesi otorisasi Google telah berakhir. Silakan klik "Sign in with Google" kembali.';
  }
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    if (json?.error?.message) {
      return `${fallbackMsg} (${json.error.message})`;
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return `${fallbackMsg} (Kode HTTP ${res.status})`;
}

export interface BackupToGoogleSheetsResult {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  totalSheets: number;
  totalRows: number;
}

export async function backupPortalToGoogleSheets(params: {
  accessToken: string;
  tables: BackupSheetTable[];
  mode: 'new' | 'existing';
  customTitle?: string;
  existingSpreadsheetIdOrUrl?: string;
}): Promise<BackupToGoogleSheetsResult> {
  const { accessToken, tables, mode } = params;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  let spreadsheetId = '';
  let spreadsheetTitle = '';
  let spreadsheetUrl = '';

  if (mode === 'new') {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const desiredTitle =
      params.customTitle?.trim() || `Backup Portal UPTD Puskesmas Ranteuma (${dateStamp})`;

    const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        properties: {
          title: desiredTitle,
          locale: 'id_ID',
        },
        sheets: tables.map((table) => ({
          properties: {
            title: table.sheetName,
          },
        })),
      }),
    });

    if (!createRes.ok) {
      throw new Error(await parseGoogleApiError(createRes, 'Gagal membuat file Google Sheets baru'));
    }

    const created = (await createRes.json()) as {
      spreadsheetId: string;
      spreadsheetUrl?: string;
      properties?: { title?: string };
    };

    spreadsheetId = created.spreadsheetId;
    spreadsheetTitle = created.properties?.title || desiredTitle;
    spreadsheetUrl =
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  } else {
    const extracted = extractSpreadsheetId(params.existingSpreadsheetIdOrUrl || '');
    if (!extracted) {
      throw new Error(
        'ID atau tautan Google Sheets tidak valid. Tempel tautan lengkap https://docs.google.com/spreadsheets/d/... atau ID Spreadsheet.'
      );
    }
    spreadsheetId = extracted;

    // Fetch existing metadata first before writing (never assume Sheet1)
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}?fields=properties.title,spreadsheetUrl,sheets.properties.title`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!metaRes.ok) {
      throw new Error(
        await parseGoogleApiError(metaRes, 'Gagal membaca metadata Google Sheets tujuan')
      );
    }

    const meta = (await metaRes.json()) as {
      spreadsheetUrl?: string;
      properties?: { title?: string };
      sheets?: { properties?: { title?: string } }[];
    };

    spreadsheetTitle = meta.properties?.title || `Spreadsheet ${spreadsheetId}`;
    spreadsheetUrl =
      meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

    const existingTitles = new Set(
      (meta.sheets || []).map((s) => s.properties?.title).filter((t): t is string => Boolean(t))
    );

    const missingTables = tables.filter((table) => !existingTitles.has(table.sheetName));
    if (missingTables.length > 0) {
      const addTabsRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}:batchUpdate`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            requests: missingTables.map((table) => ({
              addSheet: {
                properties: {
                  title: table.sheetName,
                },
              },
            })),
          }),
        }
      );

      if (!addTabsRes.ok) {
        throw new Error(
          await parseGoogleApiError(addTabsRes, 'Gagal menyiapkan tab lembar kerja di Google Sheets')
        );
      }
    }

    // Clear target ranges before writing updated backup snapshot
    const clearRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchClear`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ranges: tables.map((table) => `'${table.sheetName}'!A1:Z5000`),
        }),
      }
    );

    if (!clearRes.ok) {
      throw new Error(
        await parseGoogleApiError(clearRes, 'Gagal membersihkan rentang sel lama pada Google Sheets')
      );
    }
  }

  const dataPayload = tables.map((table) => ({
    range: `'${table.sheetName}'!A1`,
    majorDimension: 'ROWS',
    values: [table.headers, ...table.rows],
  }));

  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: dataPayload,
      }),
    }
  );

  if (!writeRes.ok) {
    throw new Error(
      await parseGoogleApiError(writeRes, 'Gagal menulis data backup ke Google Sheets')
    );
  }

  const totalRows = tables.reduce((acc, table) => acc + table.rows.length, 0);

  return {
    spreadsheetId,
    spreadsheetTitle,
    spreadsheetUrl,
    totalSheets: tables.length,
    totalRows,
  };
}
