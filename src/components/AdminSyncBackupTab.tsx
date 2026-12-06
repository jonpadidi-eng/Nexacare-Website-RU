import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AdminDashboardPayload,
  SyncCycleLevel,
  SyncStatusPayload,
} from '../types/puskesmas';
import {
  backupPortalToGoogleSheets,
  buildBackupTables,
  extractSpreadsheetId,
  getGoogleSheetsAccessToken,
  initGoogleSheetsAuth,
  signInWithGoogleSheets,
  signOutGoogleSheets,
} from '../utils/googleSheetsSync';

interface AdminSyncBackupTabProps {
  dashboard: AdminDashboardPayload;
  token: string;
  currentUsername: string;
  onSyncUpdated: (payload: {
    syncStatus: SyncStatusPayload;
    adminNotifications?: AdminDashboardPayload['adminNotifications'];
    logs?: AdminDashboardPayload['logs'];
  }) => void;
  onRefreshDashboard: () => void;
}

function formatDateId(iso: string | null): string {
  if (!iso) return 'Belum pernah tercatat';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(date);
}

function getCycleBadgeMeta(level: SyncCycleLevel, daysRemaining: number | null): {
  label: string;
  badgeClass: string;
  cardBorderClass: string;
} {
  if (level === 'aman') {
    return {
      label: daysRemaining !== null ? `Aktif • Sisa ${daysRemaining} hari` : 'Aktif • Siklus 6 Bulan Aman',
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      cardBorderClass: 'border-emerald-200 bg-emerald-50/40',
    };
  }
  if (level === 'mendekati_jatuh_tempo') {
    return {
      label:
        daysRemaining !== null
          ? `Segera Jatuh Tempo (${daysRemaining} hari lagi)`
          : 'Mendekati Batas 6 Bulan',
      badgeClass: 'bg-amber-100 text-amber-950 border-amber-300',
      cardBorderClass: 'border-amber-300 bg-amber-50/60',
    };
  }
  if (level === 'lewat_batas') {
    return {
      label: 'Lewat Batas 6 Bulan (Wajib Diperbarui)',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
      cardBorderClass: 'border-rose-300 bg-rose-50/60',
    };
  }
  return {
    label: level === 'belum_sinkron' ? 'Belum Diverifikasi' : 'Belum Pernah Backup',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    cardBorderClass: 'border-rose-300 bg-rose-50/60',
  };
}

export const AdminSyncBackupTab: React.FC<AdminSyncBackupTabProps> = ({
  dashboard,
  token,
  currentUsername,
  onSyncUpdated,
  onRefreshDashboard,
}) => {
  const syncStatus = dashboard.syncStatus;

  // API Key 6-Month Verification State
  const [ackApiKeyRotation, setAckApiKeyRotation] = useState(false);
  const [operatorNote, setOperatorNote] = useState('');
  const [apiSyncSubmitting, setApiSyncSubmitting] = useState(false);
  const [apiSyncMsg, setApiSyncMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Google Sheets Firebase Auth State (token kept in memory in googleSheetsSync.ts)
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState(() => !getGoogleSheetsAccessToken());
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);

  // Google Sheets Backup Form & Confirmation Dialog State
  const [backupMode, setBackupMode] = useState<'new' | 'existing'>(() =>
    syncStatus?.sheetsSpreadsheetId ? 'existing' : 'new'
  );
  const [newSheetTitle, setNewSheetTitle] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    return `Backup Portal UPTD Puskesmas Ranteuma (${today})`;
  });
  const [existingSheetInput, setExistingSheetInput] = useState(
    () => syncStatus?.sheetsSpreadsheetUrl || syncStatus?.sheetsSpreadsheetId || ''
  );
  const [showBackupConfirmModal, setShowBackupConfirmModal] = useState(false);
  const [backupSubmitting, setBackupSubmitting] = useState(false);
  const [backupMsg, setBackupMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    const unsubscribe = initGoogleSheetsAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsGoogleAuth(false);
      },
      () => {
        setGoogleUser(null);
        setNeedsGoogleAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!existingSheetInput && syncStatus?.sheetsSpreadsheetUrl) {
      setExistingSheetInput(syncStatus.sheetsSpreadsheetUrl);
    }
  }, [existingSheetInput, syncStatus?.sheetsSpreadsheetUrl]);

  useEffect(() => {
    if (!showBackupConfirmModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !backupSubmitting) {
        setShowBackupConfirmModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showBackupConfirmModal, backupSubmitting]);

  const backupTables = useMemo(
    () => buildBackupTables(dashboard, currentUsername),
    [dashboard, currentUsername]
  );
  const totalBackupRows = useMemo(
    () => backupTables.reduce((sum, table) => sum + table.rows.length, 0),
    [backupTables]
  );

  const apiMeta = getCycleBadgeMeta(
    syncStatus?.apiKeyStatus || 'belum_sinkron',
    syncStatus?.apiKeyDaysRemaining ?? null
  );
  const sheetsMeta = getCycleBadgeMeta(
    syncStatus?.sheetsStatus || 'belum_backup',
    syncStatus?.sheetsDaysRemaining ?? null
  );

  async function handleConfirmApiKeySync(e: React.FormEvent) {
    e.preventDefault();
    setApiSyncMsg(null);
    if (!ackApiKeyRotation) {
      setApiSyncMsg({
        type: 'error',
        text: 'Centang konfirmasi pemeriksaan API Key pada Secrets server terlebih dahulu.',
      });
      return;
    }

    setApiSyncSubmitting(true);
    try {
      const res = await fetch('/api/admin/sync/api-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          acknowledgeRotation: true,
          operatorNote: operatorNote.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Gagal mencatat sinkronisasi API Key 6 bulan.');
      }
      onSyncUpdated({
        syncStatus: json.syncStatus,
        adminNotifications: json.adminNotifications,
        logs: json.logs,
      });
      setAckApiKeyRotation(false);
      setOperatorNote('');
      setApiSyncMsg({
        type: 'success',
        text: 'Sinkronisasi API Key siklus 6 bulan berhasil dicatat. Pengingat otomatis disetel ulang untuk 6 bulan ke depan.',
      });
    } catch (err) {
      setApiSyncMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyinkronkan API Key.',
      });
    } finally {
      setApiSyncSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setGoogleAuthError(null);
    setBackupMsg(null);
    setGoogleSigningIn(true);
    try {
      const result = await signInWithGoogleSheets();
      setGoogleUser(result.user);
      setNeedsGoogleAuth(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghubungkan akun Google untuk Google Sheets.';
      setGoogleAuthError(msg);
    } finally {
      setGoogleSigningIn(false);
    }
  }

  async function handleGoogleDisconnect() {
    setGoogleAuthError(null);
    await signOutGoogleSheets();
    setGoogleUser(null);
    setNeedsGoogleAuth(true);
  }

  function handleRequestBackupConfirm() {
    setBackupMsg(null);
    const accessToken = getGoogleSheetsAccessToken();
    if (!accessToken || needsGoogleAuth) {
      setNeedsGoogleAuth(true);
      setBackupMsg({
        type: 'error',
        text: 'Silakan masuk menggunakan tombol "Sign in with Google" terlebih dahulu sebelum melakukan backup.',
      });
      return;
    }
    if (backupMode === 'new' && !newSheetTitle.trim()) {
      setBackupMsg({
        type: 'error',
        text: 'Masukkan judul file Google Sheets baru yang ingin dibuat.',
      });
      return;
    }
    if (backupMode === 'existing' && !extractSpreadsheetId(existingSheetInput)) {
      setBackupMsg({
        type: 'error',
        text: 'Masukkan URL atau ID Google Sheets yang valid (contoh: https://docs.google.com/spreadsheets/d/...).',
      });
      return;
    }
    setShowBackupConfirmModal(true);
  }

  async function handleExecuteBackup() {
    const accessToken = getGoogleSheetsAccessToken();
    if (!accessToken) {
      setShowBackupConfirmModal(false);
      setNeedsGoogleAuth(true);
      setBackupMsg({
        type: 'error',
        text: 'Sesi Google Sheets berakhir. Silakan klik "Sign in with Google" kembali.',
      });
      return;
    }

    setBackupSubmitting(true);
    setBackupMsg(null);
    try {
      const result = await backupPortalToGoogleSheets({
        accessToken,
        tables: backupTables,
        mode: backupMode,
        customTitle: newSheetTitle,
        existingSpreadsheetIdOrUrl: existingSheetInput,
      });

      const serverRes = await fetch('/api/admin/sync/sheets-backup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          spreadsheetId: result.spreadsheetId,
          spreadsheetTitle: result.spreadsheetTitle,
          spreadsheetUrl: result.spreadsheetUrl,
          googleEmail: googleUser?.email || '',
          totalSheets: result.totalSheets,
          totalRows: result.totalRows,
        }),
      });

      const serverJson = await serverRes.json();
      if (!serverRes.ok) {
        throw new Error(
          serverJson.error || 'Backup Google Sheets berhasil ditulis, tetapi gagal mencatat jadwal 6 bulan di server.'
        );
      }

      onSyncUpdated({
        syncStatus: serverJson.syncStatus,
        adminNotifications: serverJson.adminNotifications,
        logs: serverJson.logs,
      });
      setExistingSheetInput(result.spreadsheetUrl);
      setBackupMode('existing');
      setShowBackupConfirmModal(false);
      setBackupMsg({
        type: 'success',
        text: `Backup ke "${result.spreadsheetTitle}" berhasil (${result.totalSheets} tab, ${result.totalRows} baris data). Siklus 6 bulan berikutnya telah dijadwalkan.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menjalankan backup ke Google Sheets.';
      if (/Sesi otorisasi Google/i.test(msg)) {
        setNeedsGoogleAuth(true);
        setGoogleUser(null);
      }
      setShowBackupConfirmModal(false);
      setBackupMsg({ type: 'error', text: msg });
    } finally {
      setBackupSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Summary Status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold mb-2">
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Kepatuhan Siklus Wajib 6 Bulan (180 Hari)</span>
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold text-slate-900">
              Sinkronisasi API Key Server &amp; Backup Google Sheets
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
              Setiap 6 bulan sekali, pengelola UPTD Puskesmas Ranteuma wajib memeriksa pembaruan API Key
              server dan mencadangkan seluruh data portal ke Google Sheets akun resmi instansi/pengelola.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shrink-0 self-start sm:self-center min-h-[40px]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Segarkan Status</span>
          </button>
        </div>

        {/* Active Warnings Alert List */}
        {syncStatus && syncStatus.warnings.length > 0 && (
          <div className="space-y-2.5 pt-2">
            {syncStatus.warnings.map((warn) => (
              <div
                key={warn.id}
                role="alert"
                className={`rounded-xl border p-4 flex items-start gap-3 ${
                  warn.severity === 'critical'
                    ? 'border-rose-300 bg-rose-50 text-rose-950'
                    : 'border-amber-300 bg-amber-50 text-amber-950'
                }`}
              >
                {warn.severity === 'critical' ? (
                  <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="text-xs sm:text-sm font-bold">{warn.title}</p>
                  <p className="text-xs mt-0.5 leading-relaxed opacity-90">{warn.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Dual Countdown Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className={`rounded-xl border p-4 space-y-2.5 ${apiMeta.cardBorderClass}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <KeyRound className="w-4 h-4 text-teal-700" />
                <span>Status API Key Server</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${apiMeta.badgeClass}`}
              >
                {apiMeta.label}
              </span>
            </div>
            <div className="text-xs text-slate-700 space-y-1">
              <p>
                Sinkronisasi terakhir:{' '}
                <strong className="font-mono-tabular">
                  {formatDateId(syncStatus?.apiKeyLastSyncedAt || null)}
                </strong>
              </p>
              <p>
                Wajib sinkron ulang sebelum:{' '}
                <strong className="font-mono-tabular">
                  {formatDateId(syncStatus?.apiKeyNextDueAt || null)}
                </strong>
              </p>
              {syncStatus?.apiKeySyncedBy && (
                <p className="text-[11px] text-slate-500">
                  Diverifikasi oleh: <strong>{syncStatus.apiKeySyncedBy}</strong>
                </p>
              )}
            </div>
          </div>

          <div className={`rounded-xl border p-4 space-y-2.5 ${sheetsMeta.cardBorderClass}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Status Backup Google Sheets</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${sheetsMeta.badgeClass}`}
              >
                {sheetsMeta.label}
              </span>
            </div>
            <div className="text-xs text-slate-700 space-y-1">
              <p>
                Backup terakhir:{' '}
                <strong className="font-mono-tabular">
                  {formatDateId(syncStatus?.sheetsLastBackupAt || null)}
                </strong>
              </p>
              <p>
                Wajib backup ulang sebelum:{' '}
                <strong className="font-mono-tabular">
                  {formatDateId(syncStatus?.sheetsNextDueAt || null)}
                </strong>
              </p>
              {syncStatus?.sheetsSpreadsheetTitle && (
                <p className="text-[11px] text-slate-600 truncate">
                  File tujuan: <strong>{syncStatus.sheetsSpreadsheetTitle}</strong>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Workflows */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: 6-Month Server API Key Sync Verification */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-teal-700" />
            </div>
            <div>
              <h3 className="text-base font-display font-bold text-slate-900">
                1. Sinkronisasi API Key (Server Secrets)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Demi keamanan, API Key tidak disimpan atau diketik melalui formulir browser. Kelola
                kunci melalui <strong>Menu Secrets / Environment Server</strong> lalu konfirmasi di sini
                setiap 6 bulan.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {(syncStatus?.serverKeys || []).map((keyItem) => (
              <div
                key={keyItem.envName}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-mono-tabular font-bold text-slate-900">
                    {keyItem.envName}
                  </code>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                      keyItem.configured
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-950'
                    }`}
                  >
                    {keyItem.configured ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Terpasang</span>
                      </>
                    ) : (
                      <>
                        <Clock3 className="w-3 h-3" />
                        <span>Belum Diatur</span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-800">{keyItem.label}</p>
                <p className="text-[11px] text-slate-600 leading-relaxed">{keyItem.description}</p>
                {keyItem.fingerprintPrefix && (
                  <p className="text-[11px] font-mono-tabular text-slate-500">
                    Sidik jari kunci (SHA-256): <strong>{keyItem.fingerprintPrefix}••••</strong>
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1.5">
            <p className="font-bold text-slate-900">Cara Memperbarui API Key Setiap 6 Bulan:</p>
            <ol className="list-decimal list-inside space-y-1 leading-relaxed">
              <li>Buat atau rotasi API Key baru pada Google Cloud / AI Studio Console.</li>
              <li>
                Masukkan nilai kunci baru ke menu <strong>Secrets / Environment Variables</strong>{' '}
                aplikasi (<code className="font-mono-tabular">GEMINI_API_KEY</code> &amp;{' '}
                <code className="font-mono-tabular">VITE_GOOGLE_MAPS_API_KEY</code>).
              </li>
              <li>Kembali ke panel ini dan lakukan konfirmasi sinkronisasi siklus 6 bulan.</li>
            </ol>
          </div>

          {apiSyncMsg && (
            <div
              role="status"
              className={`rounded-xl border p-3 text-xs leading-relaxed ${
                apiSyncMsg.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {apiSyncMsg.text}
            </div>
          )}

          <form onSubmit={handleConfirmApiKeySync} className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Pemeriksaan / Rotasi (Opsional)
              </label>
              <input
                type="text"
                maxLength={180}
                value={operatorNote}
                onChange={(e) => setOperatorNote(e.target.value)}
                placeholder="Mis. Rotasi API Key semester I telah diperbarui di Secrets"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={ackApiKeyRotation}
                onChange={(e) => setAckApiKeyRotation(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Saya mengonfirmasi seluruh API Key server telah diperiksa/diperbarui pada Secrets
                dan siap digunakan untuk siklus <strong>6 bulan berikutnya</strong>.
              </span>
            </label>

            <button
              type="submit"
              disabled={apiSyncSubmitting}
              className="w-full py-2.5 px-4 text-xs sm:text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 min-h-[44px] disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {apiSyncSubmitting
                  ? 'Menyimpan Sinkronisasi...'
                  : 'Konfirmasi & Sinkronkan Siklus 6 Bulan'}
              </span>
            </button>
          </form>
        </section>

        {/* RIGHT COLUMN: Google Sheets Backup & OAuth Sign-In */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-base font-display font-bold text-slate-900">
                  2. Backup Data Portal ke Google Sheets Pengguna
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Masuk dengan akun Google Anda untuk membuat atau memperbarui file Google Sheets berisi
                  cadangan data portal Puskesmas Ranteuma.
                </p>
              </div>
            </div>
          </div>

          {/* Google Account Auth Connection Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900">Koneksi Akun Google Sheets</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {needsGoogleAuth
                    ? 'Belum terhubung pada sesi browser ini. Otorisasi diperlukan untuk menulis ke Google Sheets.'
                    : `Terhubung sebagai ${googleUser?.displayName || 'Pengguna Google'} (${googleUser?.email || 'Terverifikasi'})`}
                </p>
              </div>

              {needsGoogleAuth ? (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={googleSigningIn}
                  className="gsi-material-button shrink-0"
                >
                  <div className="gsi-material-button-state"></div>
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        ></path>
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        ></path>
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        ></path>
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        ></path>
                        <path fill="none" d="M0 0h48v48H0z"></path>
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {googleSigningIn ? 'Menghubungkan...' : 'Sign in with Google'}
                    </span>
                    <span style={{ display: 'none' }}>Sign in with Google</span>
                  </div>
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={googleSigningIn}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 min-h-[38px]"
                  >
                    Ganti Akun
                  </button>
                  <button
                    type="button"
                    onClick={handleGoogleDisconnect}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 min-h-[38px]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Putuskan</span>
                  </button>
                </div>
              )}
            </div>

            {googleAuthError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900">
                {googleAuthError}
              </div>
            )}

            {syncStatus?.sheetsSpreadsheetUrl && (
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">
                  Spreadsheet tersimpan:{' '}
                  <strong className="text-slate-900">
                    {syncStatus.sheetsSpreadsheetTitle || syncStatus.sheetsSpreadsheetId}
                  </strong>
                  {syncStatus.sheetsGoogleAccountEmail
                    ? ` (${syncStatus.sheetsGoogleAccountEmail})`
                    : ''}
                </span>
                <a
                  href={syncStatus.sheetsSpreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-teal-700 hover:underline"
                >
                  <span>Buka Google Sheets</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>

          {/* Target Spreadsheet Selector */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-800">
              Tujuan Penyimpanan Google Sheets
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setBackupMode('new')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  backupMode === 'new'
                    ? 'border-teal-600 bg-teal-50/60 ring-1 ring-teal-600'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <p className="text-xs font-bold text-slate-900">Buat Spreadsheet Baru</p>
                <p className="text-[11px] text-slate-600 mt-1">
                  Membuat file Google Sheets baru di akun Google Anda dengan 8 tab siap pakai.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setBackupMode('existing')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  backupMode === 'existing'
                    ? 'border-teal-600 bg-teal-50/60 ring-1 ring-teal-600'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <p className="text-xs font-bold text-slate-900">Perbarui Spreadsheet yang Ada</p>
                <p className="text-[11px] text-slate-600 mt-1">
                  Memeriksa tab yang ada lalu menulis ulang data terbaru ke file Google Sheets pilihan.
                </p>
              </button>
            </div>

            {backupMode === 'new' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Spreadsheet Baru
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tautan atau ID Google Sheets Tujuan
                </label>
                <input
                  type="text"
                  value={existingSheetInput}
                  onChange={(e) => setExistingSheetInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono-tabular rounded-lg border border-slate-300"
                />
              </div>
            )}
          </div>

          {/* 8-Sheet Payload Breakdown Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-800">
                Ringkasan Lembar Kerja yang Akan Dicadangkan ({backupTables.length} Tab,{' '}
                {totalBackupRows} Baris)
              </p>
              <span className="text-[11px] font-medium text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                Bebas Kredensial &amp; Privasi Pasien
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {backupTables.map((table) => (
                <div
                  key={table.sheetName}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono-tabular font-bold text-slate-900 truncate">
                      {table.sheetName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{table.label}</p>
                  </div>
                  <span className="text-xs font-mono-tabular font-bold text-slate-800 shrink-0">
                    {table.rows.length} baris
                  </span>
                </div>
              ))}
            </div>
          </div>

          {backupMsg && (
            <div
              role="status"
              className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
                backupMsg.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {backupMsg.text}
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500 max-w-md leading-relaxed">
              Sebelum data ditulis ke Google Sheets Anda, sistem akan menampilkan dialog konfirmasi
              rincian tab &amp; jumlah data terlebih dahulu.
            </p>
            <button
              type="button"
              onClick={handleRequestBackupConfirm}
              disabled={backupSubmitting}
              className="px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 min-h-[44px] disabled:opacity-60 inline-flex items-center gap-2 shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Backup ke Google Sheets Sekarang</span>
            </button>
          </div>
        </section>
      </div>

      {/* Explicit Confirmation Dialog before Mutating Google Sheets */}
      {showBackupConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            if (!backupSubmitting) setShowBackupConfirmModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-sheets-backup-title"
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                <h3
                  id="confirm-sheets-backup-title"
                  className="text-base font-display font-bold text-slate-900"
                >
                  Konfirmasi Penulisan Data Google Sheets
                </h3>
              </div>
              <button
                type="button"
                disabled={backupSubmitting}
                onClick={() => setShowBackupConfirmModal(false)}
                aria-label="Tutup dialog konfirmasi"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs sm:text-sm text-slate-700">
              <p className="leading-relaxed">
                {backupMode === 'new' ? (
                  <>
                    Anda akan membuat file Google Sheets baru berjudul{' '}
                    <strong className="text-slate-900">"{newSheetTitle.trim()}"</strong> di akun{' '}
                    <strong className="text-slate-900">{googleUser?.email || 'Google Anda'}</strong>.
                  </>
                ) : (
                  <>
                    Anda akan memperbarui &amp; menimpa isi tab cadangan pada Google Sheets ID{' '}
                    <code className="font-mono-tabular bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
                      {extractSpreadsheetId(existingSheetInput)}
                    </code>{' '}
                    melalui akun{' '}
                    <strong className="text-slate-900">{googleUser?.email || 'Google Anda'}</strong>.
                  </>
                )}
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 max-h-52 overflow-y-auto">
                <p className="text-xs font-bold text-slate-900">
                  Rincian {backupTables.length} Lembar Kerja ({totalBackupRows} baris total):
                </p>
                <ul className="space-y-1 text-xs">
                  {backupTables.map((t) => (
                    <li key={t.sheetName} className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-slate-800">{t.sheetName}</span>
                      <span className="font-mono-tabular font-semibold text-slate-600">
                        {t.rows.length} baris
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                {backupMode === 'existing'
                  ? 'Perhatian: Data lama pada ke-8 tab cadangan tersebut akan dibersihkan dan digantikan dengan salinan portal terbaru.'
                  : 'File baru ini hanya berisi data tata kelola & publikasi portal (tanpa kata sandi maupun kunci akses pesanan).'}
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={backupSubmitting}
                onClick={() => setShowBackupConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 min-h-[40px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={backupSubmitting}
                onClick={handleExecuteBackup}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 min-h-[40px] disabled:opacity-60"
              >
                {backupSubmitting ? 'Menulis ke Google Sheets...' : 'Ya, Jalankan Backup Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
