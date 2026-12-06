import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Edit3,
  FolderKanban,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Newspaper,
  Palette,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserCog,
  Users,
  Video,
} from 'lucide-react';
import { AdminAccountsTab } from './AdminAccountsTab';
import { AdminCustomizerTab } from './AdminCustomizerTab';
import { AdminDocumentsTab } from './AdminDocumentsTab';
import { AdminKotakSaranTab } from './AdminKotakSaranTab';
import { AdminLeadershipTab } from './AdminLeadershipTab';
import { AdminLocationTab } from './AdminLocationTab';
import { AdminSyncBackupTab } from './AdminSyncBackupTab';
import { BrandMark, DEFAULT_BRAND_LOGO_URL, SafeImage } from './BrandMark';
import { GoogleMapsPinLogo } from './GoogleMapsPinLogo';
import { NotificationBell, NotificationToastStack } from './NotificationCenter';
import { PasswordInput } from './PasswordInput';
import { formatCoordinates, isValidLatLng } from '../utils/coordinates';
import { parseVideoEmbedUrl } from '../utils/videoEmbed';
import type {
  ActivityNews,
  AdminAuthStatus,
  AdminDashboardPayload,
  HealthEducation,
  ServiceSchedule,
  SiteConfig,
  SiteNotification,
} from '../types/puskesmas';

interface AdminPortalProps {
  onNavigatePublic: () => void;
  onPublicDataChanged: () => void;
}

type AdminTab =
  | 'ringkasan'
  | 'pimpinan'
  | 'berita'
  | 'jadwal'
  | 'edukasi'
  | 'dokumen'
  | 'lokasi'
  | 'tampilan'
  | 'aspirasi'
  | 'sinkronisasi'
  | 'akun'
  | 'log';

function formatTimestampId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(date);
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  onNavigatePublic,
  onPublicDataChanged,
}) => {
  // Token kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Login / Bootstrap form state
  const [username, setUsername] = useState('admin');
  const [bootFullName, setBootFullName] = useState('Administrator Utama');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showExtraBootstrapAdmins, setShowExtraBootstrapAdmins] = useState(false);
  const [extraBootstrapAdmins, setExtraBootstrapAdmins] = useState([
    { fullName: '', username: '', roleLabel: 'Admin Pelayanan', password: '' },
    { fullName: '', username: '', roleLabel: 'Admin Promkes & Saran', password: '' },
  ]);
  const [confirmExclusiveRanteuma, setConfirmExclusiveRanteuma] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('ringkasan');
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);

  // Real-time Admin Notifications state
  const [adminToasts, setAdminToasts] = useState<SiteNotification[]>([]);
  const [unreadAdminIds, setUnreadAdminIds] = useState<Set<string>>(new Set());
  const seenAdminToastRef = useRef<Set<string>>(new Set());
  const adminToastTimersRef = useRef<Map<string, number>>(new Map());
  const urgentSyncToastShownRef = useRef(false);

  // News form state
  const newsFormRef = useRef<HTMLFormElement | null>(null);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [confirmDeleteNewsId, setConfirmDeleteNewsId] = useState<string | null>(null);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState<ActivityNews['category']>('Posyandu');
  const [newsDate, setNewsDate] = useState(new Date().toISOString().slice(0, 10));
  const [newsLocation, setNewsLocation] = useState('');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsImageUrl, setNewsImageUrl] = useState('');
  const [newsImageCaption, setNewsImageCaption] = useState('');
  const [newsPrivacyVerified, setNewsPrivacyVerified] = useState(false);
  const [newsSaving, setNewsSaving] = useState(false);
  const [newsMsg, setNewsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Schedule form state
  const schFormRef = useRef<HTMLFormElement | null>(null);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [confirmDeleteSchId, setConfirmDeleteSchId] = useState<string | null>(null);
  const [schPoliName, setSchPoliName] = useState('');
  const [schCluster, setSchCluster] = useState('Klaster 2');
  const [schDays, setSchDays] = useState('');
  const [schHours, setSchHours] = useState('');
  const [schLocation, setSchLocation] = useState('');
  const [schStatus, setSchStatus] = useState<ServiceSchedule['status']>('Buka');
  const [schNotes, setSchNotes] = useState('');
  const [schSaving, setSchSaving] = useState(false);
  const [schMsg, setSchMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Education form state
  const eduFormRef = useRef<HTMLFormElement | null>(null);
  const [editingEduId, setEditingEduId] = useState<string | null>(null);
  const [confirmDeleteEduId, setConfirmDeleteEduId] = useState<string | null>(null);
  const [eduTitle, setEduTitle] = useState('');
  const [eduTopic, setEduTopic] = useState<HealthEducation['topic']>('PHBS');
  const [eduMediaType, setEduMediaType] = useState<'artikel' | 'video'>('artikel');
  const [eduVideoUrl, setEduVideoUrl] = useState('');
  const [eduDurationMinutes, setEduDurationMinutes] = useState('5');
  const [eduReadTime, setEduReadTime] = useState('4 menit baca');
  const [eduSummary, setEduSummary] = useState('');
  const [eduPointsText, setEduPointsText] = useState('');
  const [eduImageUrl, setEduImageUrl] = useState('');
  const [eduSaving, setEduSaving] = useState(false);
  const [eduMsg, setEduMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void checkAuthStatus();
  }, []);

  async function checkAuthStatus() {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/auth/status');
      const status = (await res.json()) as AdminAuthStatus;
      setAuthStatus(status);
    } catch {
      setAuthError('Gagal memeriksa status autentikasi server.');
    } finally {
      setAuthLoading(false);
    }
  }

  const dismissAdminToast = useCallback((id: string) => {
    setAdminToasts((prev) => prev.filter((item) => item.id !== id));
    const timer = adminToastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      adminToastTimersRef.current.delete(id);
    }
  }, []);

  const pushAdminToast = useCallback(
    (notif: SiteNotification) => {
      if (seenAdminToastRef.current.has(notif.id)) return;
      seenAdminToastRef.current.add(notif.id);
      setUnreadAdminIds((prev) => {
        const next = new Set(prev);
        next.add(notif.id);
        return next;
      });
      setAdminToasts((prev) => [notif, ...prev.filter((i) => i.id !== notif.id)].slice(0, 3));
      const timer = window.setTimeout(() => {
        dismissAdminToast(notif.id);
      }, 7500);
      adminToastTimersRef.current.set(notif.id, timer);
    },
    [dismissAdminToast]
  );

  const loadDashboard = useCallback(async (activeToken: string) => {
    setDashLoading(true);
    setDashError(null);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401) {
        setToken(null);
        setAuthError('Sesi Anda telah berakhir. Silakan masuk kembali.');
        return;
      }
      const data = (await res.json()) as AdminDashboardPayload;
      setDashboard(data);

      if (data.syncStatus?.needsUrgentAction && !urgentSyncToastShownRef.current) {
        urgentSyncToastShownRef.current = true;
        const firstWarning = data.syncStatus.warnings[0];
        pushAdminToast({
          id: `sync-reminder-${new Date().toISOString().slice(0, 10)}`,
          timestamp: new Date().toISOString(),
          kind: 'update',
          category: 'Sinkronisasi & Backup',
          title:
            firstWarning?.title || 'Peringatan Siklus 6 Bulan Sinkronisasi & Backup',
          message:
            firstWarning?.message ||
            'Periksa API Key Secrets server dan lakukan backup ke Google Sheets.',
          targetSection: 'sinkronisasi',
        });
      }
    } catch {
      setDashError('Gagal memuat data dashboard petugas.');
    } finally {
      setDashLoading(false);
    }
  }, [pushAdminToast]);

  useEffect(() => {
    if (!token) {
      urgentSyncToastShownRef.current = false;
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    let reconnectTimer: number | null = null;
    let currentController: AbortController | null = null;

    async function connectAdminEvents() {
      if (cancelled || !token) return;
      currentController = new AbortController();
      try {
        const res = await fetch('/api/admin/events', {
          headers: { Authorization: `Bearer ${token}` },
          signal: currentController.signal,
        });
        if (res.status === 401) {
          setToken(null);
          return;
        }
        if (!res.ok || !res.body) {
          throw new Error('Stream gagal dibuka');
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventName = '';
            let dataLine = '';
            for (const line of lines) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              if (line.startsWith('data:')) dataLine += line.slice(5).trim();
            }
            if (eventName === 'admin-update' && dataLine) {
              try {
                const notif = JSON.parse(dataLine) as SiteNotification;
                setDashboard((prev) => {
                  if (!prev) return prev;
                  if (prev.adminNotifications?.some((n) => n.id === notif.id)) return prev;
                  return {
                    ...prev,
                    adminNotifications: [notif, ...(prev.adminNotifications || [])].slice(0, 25),
                  };
                });
                pushAdminToast(notif);
                void loadDashboard(token);
                onPublicDataChanged();
              } catch {
                // Ignore malformed JSON frame
              }
            }
          }
        }
      } catch {
        // Reconnect automatically if still logged in
      }
      if (!cancelled) {
        reconnectTimer = window.setTimeout(connectAdminEvents, 3000);
      }
    }

    void connectAdminEvents();

    return () => {
      cancelled = true;
      currentController?.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    };
  }, [token, loadDashboard, onPublicDataChanged, pushAdminToast]);

  useEffect(() => {
    return () => {
      for (const timer of adminToastTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      adminToastTimersRef.current.clear();
    };
  }, []);

  async function handleBootstrapSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (password.length < 8) {
      setAuthError('Kata sandi petugas minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    const filledExtras = showExtraBootstrapAdmins
      ? extraBootstrapAdmins.filter(
          (item) => item.username.trim() || item.fullName.trim() || item.password.trim()
        )
      : [];

    for (let i = 0; i < filledExtras.length; i++) {
      const item = filledExtras[i];
      if (!item.username.trim() || item.password.length < 8) {
        setAuthError(
          `Admin tambahan #${i + 2} wajib memiliki username dan kata sandi minimal 8 karakter (atau kosongkan semua kolomnya).`
        );
        return;
      }
    }

    if (!confirmExclusiveRanteuma) {
      setAuthError('Harap centang pernyataan petugas resmi UPTD Puskesmas Ranteuma terlebih dahulu.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          fullName: bootFullName,
          password,
          extraAdmins: filledExtras,
          confirmExclusiveRanteuma: true,
        }),
      });
      const json = (await res.json()) as {
        token?: string;
        username?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok || !json.token) {
        setAuthError(json.error || 'Aktivasi gagal.');
      } else {
        setToken(json.token);
        setAuthStatus({
          authenticated: true,
          needsBootstrap: false,
          username: json.username,
          expiresAt: json.expiresAt,
        });
        setPassword('');
        setConfirmPassword('');
        setExtraBootstrapAdmins([
          { fullName: '', username: '', roleLabel: 'Admin Pelayanan', password: '' },
          { fullName: '', username: '', roleLabel: 'Admin Promkes & Saran', password: '' },
        ]);
        await loadDashboard(json.token);
      }
    } catch {
      setAuthError('Terjadi gangguan koneksi.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const json = (await res.json()) as {
        token?: string;
        username?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok || !json.token) {
        setAuthError(json.error || 'Login ditolak.');
      } else {
        setToken(json.token);
        setAuthStatus({
          authenticated: true,
          needsBootstrap: false,
          username: json.username,
          expiresAt: json.expiresAt,
        });
        setPassword('');
        await loadDashboard(json.token);
      }
    } catch {
      setAuthError('Terjadi gangguan jaringan saat login.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    if (token) {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    setToken(null);
    setDashboard(null);
    setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
  }

  async function uploadValidatedImage(file: File): Promise<string> {
    if (!token) throw new Error('Sesi berakhir.');
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      throw new Error('Hanya file gambar JPG, PNG, atau WebP yang diizinkan.');
    }
    if (file.size > 2 * 1024 * 1024) {
      throw new Error('Ukuran gambar maksimal 2 MB.');
    }

    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: {
        'Content-Type': file.type,
        Authorization: `Bearer ${token}`,
      },
      body: file,
    });
    const json = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !json.url) {
      throw new Error(json.error || 'Unggah gambar ditolak server.');
    }
    return json.url;
  }

  // News handlers
  function resetNewsForm() {
    setEditingNewsId(null);
    setNewsTitle('');
    setNewsCategory('Posyandu');
    setNewsDate(new Date().toISOString().slice(0, 10));
    setNewsLocation('');
    setNewsSummary('');
    setNewsContent('');
    setNewsImageUrl('');
    setNewsImageCaption('');
    setNewsPrivacyVerified(false);
  }

  function startEditNews(item: ActivityNews) {
    setEditingNewsId(item.id);
    setConfirmDeleteNewsId(null);
    setNewsTitle(item.title);
    setNewsCategory(item.category);
    setNewsDate(item.publishedDate);
    setNewsLocation(item.location);
    setNewsSummary(item.summary);
    setNewsContent(item.content);
    setNewsImageUrl(item.imageUrl);
    setNewsImageCaption(item.imageCaption);
    setNewsPrivacyVerified(item.privacyVerified);
    setNewsMsg(null);
    newsFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleNewsUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewsMsg(null);
    try {
      const url = await uploadValidatedImage(file);
      setNewsImageUrl(url);
      setNewsMsg({ type: 'success', text: 'Foto kegiatan terunggah dan lolos validasi format/ukuran.' });
    } catch (err) {
      setNewsMsg({ type: 'error', text: err instanceof Error ? err.message : 'Gagal unggah foto.' });
    } finally {
      e.target.value = '';
    }
  }

  async function handleNewsSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setNewsMsg(null);
    setNewsSaving(true);
    try {
      const endpoint = editingNewsId ? `/api/admin/news/${editingNewsId}` : '/api/admin/news';
      const method = editingNewsId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newsTitle,
          category: newsCategory,
          publishedDate: newsDate,
          location: newsLocation,
          summary: newsSummary,
          content: newsContent,
          imageUrl: newsImageUrl,
          imageCaption: newsImageCaption,
          privacyVerified: newsPrivacyVerified,
        }),
      });
      const json = (await res.json()) as { news?: ActivityNews[]; error?: string };
      if (!res.ok) {
        setNewsMsg({ type: 'error', text: json.error || 'Gagal menyimpan berita.' });
      } else {
        const wasEdit = Boolean(editingNewsId);
        resetNewsForm();
        setNewsMsg({
          type: 'success',
          text: wasEdit ? 'Berita kegiatan diperbarui.' : 'Berita kegiatan baru dipublikasikan.',
        });
        await loadDashboard(token);
        onPublicDataChanged();
      }
    } catch {
      setNewsMsg({ type: 'error', text: 'Gangguan jaringan.' });
    } finally {
      setNewsSaving(false);
    }
  }

  async function handleDeleteNews(id: string) {
    if (!token) return;
    setNewsMsg(null);
    try {
      const res = await fetch(`/api/admin/news/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setConfirmDeleteNewsId(null);
        if (editingNewsId === id) resetNewsForm();
        setNewsMsg({ type: 'success', text: 'Berita kegiatan berhasil dihapus.' });
        await loadDashboard(token);
        onPublicDataChanged();
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setNewsMsg({ type: 'error', text: json.error || 'Gagal menghapus berita kegiatan.' });
      }
    } catch {
      setNewsMsg({ type: 'error', text: 'Gangguan jaringan saat menghapus berita.' });
    }
  }

  // Schedule handlers
  function resetScheduleForm() {
    setEditingScheduleId(null);
    setSchPoliName('');
    setSchCluster('Klaster 2');
    setSchDays('');
    setSchHours('');
    setSchLocation('');
    setSchStatus('Buka');
    setSchNotes('');
  }

  function startEditSchedule(item: ServiceSchedule) {
    setEditingScheduleId(item.id);
    setConfirmDeleteSchId(null);
    setSchPoliName(item.poliName);
    setSchCluster(item.cluster);
    setSchDays(item.days);
    setSchHours(item.hours);
    setSchLocation(item.location);
    setSchStatus(item.status);
    setSchNotes(item.notes);
    setSchMsg(null);
    schFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleScheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSchMsg(null);
    setSchSaving(true);
    try {
      const endpoint = editingScheduleId
        ? `/api/admin/schedules/${editingScheduleId}`
        : '/api/admin/schedules';
      const method = editingScheduleId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          poliName: schPoliName,
          cluster: schCluster,
          days: schDays,
          hours: schHours,
          location: schLocation,
          status: schStatus,
          notes: schNotes,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setSchMsg({ type: 'error', text: json.error || 'Gagal menyimpan jadwal.' });
      } else {
        const wasEdit = Boolean(editingScheduleId);
        resetScheduleForm();
        setSchMsg({
          type: 'success',
          text: wasEdit ? 'Jadwal pelayanan diperbarui.' : 'Jadwal pelayanan baru berhasil disimpan.',
        });
        await loadDashboard(token);
        onPublicDataChanged();
      }
    } catch {
      setSchMsg({ type: 'error', text: 'Gangguan jaringan.' });
    } finally {
      setSchSaving(false);
    }
  }

  async function handleDeleteSchedule(id: string) {
    if (!token) return;
    setSchMsg(null);
    try {
      const res = await fetch(`/api/admin/schedules/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setConfirmDeleteSchId(null);
        if (editingScheduleId === id) resetScheduleForm();
        setSchMsg({ type: 'success', text: 'Jadwal pelayanan dihapus.' });
        await loadDashboard(token);
        onPublicDataChanged();
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setSchMsg({ type: 'error', text: json.error || 'Gagal menghapus jadwal pelayanan.' });
      }
    } catch {
      setSchMsg({ type: 'error', text: 'Gangguan jaringan saat menghapus jadwal.' });
    }
  }

  // Education handlers
  function resetEduForm() {
    setEditingEduId(null);
    setEduTitle('');
    setEduTopic('PHBS');
    setEduMediaType('artikel');
    setEduVideoUrl('');
    setEduDurationMinutes('5');
    setEduReadTime('4 menit baca');
    setEduSummary('');
    setEduPointsText('');
    setEduImageUrl('');
  }

  function startEditEdu(item: HealthEducation) {
    setEditingEduId(item.id);
    setConfirmDeleteEduId(null);
    setEduTitle(item.title);
    setEduTopic(item.topic);
    setEduMediaType(item.mediaType === 'video' || Boolean(item.videoUrl) ? 'video' : 'artikel');
    setEduVideoUrl(item.videoUrl || '');
    setEduDurationMinutes(String(item.durationMinutes || 5));
    setEduReadTime(item.readTime);
    setEduSummary(item.summary);
    setEduPointsText((item.keyPoints || []).join('\n'));
    setEduImageUrl(item.imageUrl || '');
    setEduMsg(null);
    eduFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleEduUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setEduMsg(null);
    try {
      const url = await uploadValidatedImage(file);
      setEduImageUrl(url);
      setEduMsg({ type: 'success', text: 'Gambar edukasi berhasil diunggah.' });
    } catch (err) {
      setEduMsg({ type: 'error', text: err instanceof Error ? err.message : 'Gagal unggah gambar.' });
    } finally {
      e.target.value = '';
    }
  }

  async function handleEduSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setEduMsg(null);

    if (eduMediaType === 'video') {
      const check = parseVideoEmbedUrl(eduVideoUrl);
      if (!eduVideoUrl.trim() || !check.valid || check.platform === 'none') {
        setEduMsg({
          type: 'error',
          text: check.error || 'Masukkan link YouTube atau Google Drive yang valid.',
        });
        return;
      }
      const dur = Number(eduDurationMinutes);
      if (!Number.isFinite(dur) || dur < 1 || dur > 10) {
        setEduMsg({
          type: 'error',
          text: 'Durasi video edukasi harus antara 1 hingga maksimal 10 menit.',
        });
        return;
      }
    }

    setEduSaving(true);
    try {
      const keyPoints = eduPointsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const endpoint = editingEduId ? `/api/admin/education/${editingEduId}` : '/api/admin/education';
      const method = editingEduId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: eduTitle,
          topic: eduTopic,
          mediaType: eduMediaType,
          videoUrl: eduMediaType === 'video' ? eduVideoUrl.trim() : '',
          durationMinutes: eduMediaType === 'video' ? Number(eduDurationMinutes) : undefined,
          readTime: eduReadTime,
          summary: eduSummary,
          keyPoints,
          imageUrl: eduImageUrl,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setEduMsg({ type: 'error', text: json.error || 'Gagal menyimpan materi edukasi.' });
      } else {
        const wasEdit = Boolean(editingEduId);
        resetEduForm();
        setEduMsg({
          type: 'success',
          text: wasEdit ? 'Materi edukasi berhasil diperbarui.' : 'Materi edukasi baru ditambahkan.',
        });
        await loadDashboard(token);
        onPublicDataChanged();
      }
    } catch {
      setEduMsg({ type: 'error', text: 'Gangguan jaringan.' });
    } finally {
      setEduSaving(false);
    }
  }

  async function handleDeleteEdu(id: string) {
    if (!token) return;
    setEduMsg(null);
    try {
      const res = await fetch(`/api/admin/education/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setConfirmDeleteEduId(null);
        if (editingEduId === id) resetEduForm();
        setEduMsg({ type: 'success', text: 'Materi edukasi berhasil dihapus.' });
        await loadDashboard(token);
        onPublicDataChanged();
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setEduMsg({ type: 'error', text: json.error || 'Gagal menghapus materi edukasi.' });
      }
    } catch {
      setEduMsg({ type: 'error', text: 'Gangguan jaringan saat menghapus materi edukasi.' });
    }
  }

  function handleConfigSaved(updatedConfig: SiteConfig) {
    setDashboard((prev) => (prev ? { ...prev, config: updatedConfig } : prev));
    if (token) {
      void loadDashboard(token);
    }
    onPublicDataChanged();
  }

  // ---------------------------------------------------------------------------
  // AUTHENTICATION / BOOTSTRAP GATE
  // ---------------------------------------------------------------------------
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Memeriksa akses Admin...</div>
      </div>
    );
  }

  if (!token) {
    const needsBootstrap = Boolean(authStatus?.needsBootstrap);

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
        <div className={`w-full space-y-6 ${needsBootstrap && showExtraBootstrapAdmins ? 'max-w-xl' : 'max-w-md'}`}>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onNavigatePublic}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950 min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Situs Publik</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <BrandMark
                  logoUrl={DEFAULT_BRAND_LOGO_URL}
                  primaryColor="#0D9488"
                  name="NEXACARE"
                  size="md"
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </span>
              </div>
              <div className="p-3 rounded-lg border border-teal-200 bg-teal-50/70 text-xs text-teal-950 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold">
                    Portal Khusus {authStatus?.institutionName || 'UPTD Puskesmas Ranteuma'}
                  </p>
                  <p className="text-[11px] text-teal-900 mt-0.5">
                    Aplikasi ini dikunci eksklusif dan hanya dapat digunakan oleh petugas resmi Puskesmas Ranteuma, Kec. Buntu Pepasan, Kab. Toraja Utara.
                  </p>
                </div>
              </div>
              <h1 className="text-2xl font-display font-bold text-slate-900">
                {needsBootstrap ? 'Aktivasi Akun Admin (Maks. 3 Orang)' : 'Masuk Portal Admin'}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {needsBootstrap
                  ? 'Tentukan akun Admin Utama dan (opsional) langsung daftarkan hingga 2 admin tambahan khusus pengelola portal UPTD Puskesmas Ranteuma.'
                  : 'Masukkan kredensial petugas resmi Puskesmas Ranteuma untuk mengelola berita kegiatan, jadwal poli, lokasi Google Maps, dan kustomisasi tampilan.'}
              </p>
            </div>

            {authError && (
              <div role="alert" className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-sm text-rose-900">
                {authError}
              </div>
            )}

            {needsBootstrap ? (
              <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bootFullName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Lengkap Admin 1
                    </label>
                    <input
                      id="bootFullName"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={bootFullName}
                      onChange={(e) => setBootFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="bootUser" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Username Admin 1
                    </label>
                    <input
                      id="bootUser"
                      type="text"
                      required
                      minLength={3}
                      maxLength={32}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="bootPass" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kata Sandi Admin 1 (min. 8 karakter)
                  </label>
                  <PasswordInput
                    id="bootPass"
                    required
                    minLength={8}
                    value={password}
                    onChange={setPassword}
                    autoComplete="new-password"
                  />
                </div>
                <div>
                  <label htmlFor="bootPassConfirm" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Ulangi Kata Sandi Admin 1
                  </label>
                  <PasswordInput
                    id="bootPassConfirm"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    autoComplete="new-password"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowExtraBootstrapAdmins((prev) => !prev)}
                    className="text-xs font-semibold text-teal-800 hover:underline min-h-[36px]"
                  >
                    {showExtraBootstrapAdmins
                      ? 'Sembunyikan Pendaftaran Admin 2 & 3'
                      : '+ Daftarkan Sekaligus 2 Admin Tambahan (Menjadi 3 Orang)'}
                  </button>
                </div>

                {showExtraBootstrapAdmins && (
                  <div className="space-y-4 pt-2 border-t border-slate-200">
                    {extraBootstrapAdmins.map((extra, idx) => (
                      <div key={idx} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
                        <p className="text-xs font-bold text-slate-800">
                          Admin Tambahan #{idx + 2} (Opsional)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor={`extra-name-${idx}`}
                              className="block text-xs font-semibold text-slate-700 mb-1"
                            >
                              Nama Lengkap
                            </label>
                            <input
                              id={`extra-name-${idx}`}
                              type="text"
                              maxLength={80}
                              value={extra.fullName}
                              onChange={(e) => {
                                const val = e.target.value;
                                setExtraBootstrapAdmins((prev) =>
                                  prev.map((row, rIdx) => (rIdx === idx ? { ...row, fullName: val } : row))
                                );
                              }}
                              placeholder={`Nama Petugas Admin ${idx + 2}`}
                              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`extra-role-${idx}`}
                              className="block text-xs font-semibold text-slate-700 mb-1"
                            >
                              Bidang / Peran
                            </label>
                            <input
                              id={`extra-role-${idx}`}
                              type="text"
                              maxLength={60}
                              value={extra.roleLabel}
                              onChange={(e) => {
                                const val = e.target.value;
                                setExtraBootstrapAdmins((prev) =>
                                  prev.map((row, rIdx) => (rIdx === idx ? { ...row, roleLabel: val } : row))
                                );
                              }}
                              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor={`extra-user-${idx}`}
                              className="block text-xs font-semibold text-slate-700 mb-1"
                            >
                              Username
                            </label>
                            <input
                              id={`extra-user-${idx}`}
                              type="text"
                              maxLength={32}
                              value={extra.username}
                              onChange={(e) => {
                                const val = e.target.value;
                                setExtraBootstrapAdmins((prev) =>
                                  prev.map((row, rIdx) => (rIdx === idx ? { ...row, username: val } : row))
                                );
                              }}
                              placeholder={`admin${idx + 2}`}
                              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`extra-pass-${idx}`}
                              className="block text-xs font-semibold text-slate-700 mb-1"
                            >
                              Kata Sandi (min. 8 karakter)
                            </label>
                            <PasswordInput
                              id={`extra-pass-${idx}`}
                              value={extra.password}
                              onChange={(val) => {
                                setExtraBootstrapAdmins((prev) =>
                                  prev.map((row, rIdx) => (rIdx === idx ? { ...row, password: val } : row))
                                );
                              }}
                              placeholder="Minimal 8 karakter"
                              autoComplete="new-password"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-teal-200 bg-teal-50/60 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={confirmExclusiveRanteuma}
                    onChange={(e) => setConfirmExclusiveRanteuma(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="leading-relaxed">
                    Saya menyatakan bahwa saya adalah petugas resmi <strong>UPTD Puskesmas Ranteuma</strong> dan memahami aplikasi ini hanya digunakan untuk Puskesmas Ranteuma.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg min-h-[44px] disabled:opacity-60"
                >
                  {authSubmitting ? 'Mengaktifkan...' : 'Aktifkan & Masuk Dashboard'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="loginUser" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Username Petugas
                  </label>
                  <input
                    id="loginUser"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label htmlFor="loginPass" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kata Sandi
                  </label>
                  <PasswordInput
                    id="loginPass"
                    required
                    value={password}
                    onChange={setPassword}
                    autoComplete="current-password"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg min-h-[44px] disabled:opacity-60"
                >
                  {authSubmitting ? 'Memverifikasi...' : 'Masuk ke Dashboard Petugas'}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
              Akses dibatasi maksimal 5 percobaan gagal per 15 menit. Sesi otomatis berakhir setelah 2 jam.
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // AUTHENTICATED ADMIN DASHBOARD
  // ---------------------------------------------------------------------------
  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'ringkasan', label: 'Ringkasan & Panduan', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'pimpinan', label: 'Pimpinan & Pejabat', icon: <Users className="w-4 h-4" /> },
    { id: 'berita', label: 'Berita & Kegiatan', icon: <Newspaper className="w-4 h-4" /> },
    { id: 'jadwal', label: 'Jadwal Pelayanan', icon: <CalendarClock className="w-4 h-4" /> },
    { id: 'edukasi', label: 'Edukasi Kesehatan', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'dokumen', label: 'Dokumen & Penjualan', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'lokasi', label: 'Lokasi & Google Maps', icon: <MapPin className="w-4 h-4" /> },
    { id: 'tampilan', label: 'Kustomisasi & Logo', icon: <Palette className="w-4 h-4" /> },
    { id: 'aspirasi', label: 'Kotak Saran', icon: <MessageSquare className="w-4 h-4" /> },
    {
      id: 'sinkronisasi',
      label: 'Sinkronisasi & Backup',
      icon: <RefreshCw className="w-4 h-4" />,
    },
    { id: 'akun', label: 'Akun Admin (3)', icon: <UserCog className="w-4 h-4" /> },
    { id: 'log', label: 'Log Aktivitas', icon: <Activity className="w-4 h-4" /> },
  ];

  const activeLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 bg-white shrink-0">
        <div className="h-16 px-4 border-b border-slate-200 flex items-center gap-2.5">
          <BrandMark
            logoUrl={dashboard?.config.logoUrl}
            primaryColor={dashboard?.config.primaryColor || '#0D9488'}
            name={dashboard?.config.name || 'Puskesmas Ranteuma'}
            size="sm"
          />
          <div className="min-w-0">
            <p className="font-display font-bold text-xs text-slate-900 truncate">
              Puskesmas Ranteuma
            </p>
            <p className="text-[10px] font-semibold text-teal-700 truncate">
              Admin Eksklusif
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Menu Admin">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const showSyncBadge =
              item.id === 'sinkronisasi' && Boolean(dashboard?.syncStatus?.needsUrgentAction);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors text-left ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {showSyncBadge && (
                  <span
                    title="Memerlukan tindakan sinkronisasi/backup 6 bulan"
                    className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 ring-2 ring-rose-200"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2 text-xs text-slate-500">
          <p className="font-semibold text-slate-800">Petugas: {authStatus?.username || 'admin'}</p>
          <p>
            Sesi berakhir:{' '}
            <span className="font-mono-tabular">
              {authStatus?.expiresAt
                ? new Date(authStatus.expiresAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '-'}
            </span>
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs text-slate-400 hidden sm:inline">Admin</span>
            <span className="text-xs text-slate-300 hidden sm:inline">/</span>
            <h1 className="text-sm sm:text-base font-display font-bold text-slate-900 truncate">
              {activeLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell
              notifications={dashboard?.adminNotifications || []}
              unreadIds={unreadAdminIds}
              accentColor={dashboard?.config.accentColor || '#0369A1'}
              onMarkAllRead={() => setUnreadAdminIds(new Set())}
              onSelectNotification={(item) => {
                setUnreadAdminIds((prev) => {
                  const next = new Set(prev);
                  next.delete(item.id);
                  return next;
                });
                dismissAdminToast(item.id);
                if (item.category === 'Kotak Saran' || item.targetSection === 'aspirasi') {
                  setActiveTab('aspirasi');
                } else if (
                  item.category === 'Penjualan Dokumen' ||
                  item.category === 'Dokumen & Template' ||
                  item.targetSection === 'dokumen' ||
                  item.targetSection === '#dokumen'
                ) {
                  setActiveTab('dokumen');
                } else if (
                  item.category === 'Sinkronisasi & Backup' ||
                  item.targetSection === 'sinkronisasi'
                ) {
                  setActiveTab('sinkronisasi');
                } else if (item.category === 'Akun Admin' || item.targetSection === 'akun') {
                  setActiveTab('akun');
                } else if (item.category === 'Jajaran Pimpinan') {
                  setActiveTab('pimpinan');
                } else if (item.category === 'Berita & Kegiatan') {
                  setActiveTab('berita');
                } else if (item.category === 'Jadwal Pelayanan') {
                  setActiveTab('jadwal');
                } else if (item.category === 'Edukasi Kesehatan') {
                  setActiveTab('edukasi');
                } else if (item.category === 'Lokasi & Peta' || item.targetSection === '#lokasi-puskesmas') {
                  setActiveTab('lokasi');
                } else {
                  setActiveTab('tampilan');
                }
              }}
            />
            <button
              type="button"
              onClick={onNavigatePublic}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap min-h-[38px]"
            >
              Lihat Situs Publik
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap min-h-[38px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* Mobile Tab Strip */}
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 overflow-x-auto flex items-center gap-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const showSyncBadge =
              item.id === 'sinkronisasi' && Boolean(dashboard?.syncStatus?.needsUrgentAction);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 min-h-[38px] ${
                  active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {showSyncBadge && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Viewport Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto">
          {dashLoading && !dashboard && (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Memuat data pengelolaan Puskesmas...
            </div>
          )}

          {dashError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 mb-4">
              {dashError}
            </div>
          )}

          {dashboard?.syncStatus?.needsUrgentAction && activeTab !== 'sinkronisasi' && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 p-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold text-rose-950">
                    Peringatan Wajib Siklus 6 Bulan: Sinkronisasi API Key &amp; Backup Google Sheets
                  </p>
                  <p className="text-xs text-rose-900 leading-relaxed">
                    {dashboard.syncStatus.warnings[0]?.message ||
                      'Dalam kurun 6 bulan, petugas wajib memverifikasi API Key Secrets server dan mencadangkan data portal ke Google Sheets.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('sinkronisasi')}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-rose-700 text-white hover:bg-rose-800 whitespace-nowrap shrink-0 min-h-[38px]"
              >
                Buka Sinkronisasi &amp; Backup
              </button>
            </div>
          )}

          {dashboard && activeTab === 'ringkasan' && (() => {
            const loc = dashboard.config.facilityLocation;
            const hasCoords = isValidLatLng(loc?.latitude, loc?.longitude);
            const newCount =
              dashboard.inquiries.filter((i) => i.status === 'Baru').length +
              (dashboard.documentOrders || []).filter(
                (o) => o.status === 'Menunggu Pembayaran' || o.status === 'Bukti Diunggah'
              ).length;
            return (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab('jadwal')}
                    className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-slate-300 hover:bg-slate-50/70 transition-colors"
                  >
                    <p className="text-xs text-slate-500 font-medium">Jadwal Klaster/Poli</p>
                    <p className="text-2xl font-display font-bold text-slate-900 font-mono-tabular mt-1">
                      {dashboard.schedules.length}
                    </p>
                    <p className="text-[11px] font-semibold text-teal-700 mt-2">Kelola Jadwal &rarr;</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('berita')}
                    className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-slate-300 hover:bg-slate-50/70 transition-colors"
                  >
                    <p className="text-xs text-slate-500 font-medium">Berita Kegiatan</p>
                    <p className="text-2xl font-display font-bold text-slate-900 font-mono-tabular mt-1">
                      {dashboard.news.length}
                    </p>
                    <p className="text-[11px] font-semibold text-teal-700 mt-2">Kelola Berita &rarr;</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('dokumen')}
                    className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-slate-300 hover:bg-slate-50/70 transition-colors"
                  >
                    <p className="text-xs text-slate-500 font-medium">Katalog Dokumen &amp; Template</p>
                    <p className="text-2xl font-display font-bold text-slate-900 font-mono-tabular mt-1">
                      {(dashboard.documents || []).length}
                    </p>
                    <p className="text-[11px] font-semibold text-teal-700 mt-2">Kelola Dokumen &rarr;</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('aspirasi')}
                    className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-slate-300 hover:bg-slate-50/70 transition-colors"
                  >
                    <p className="text-xs text-slate-500 font-medium">Pesanan &amp; Saran Baru</p>
                    <p className="text-2xl font-display font-bold text-slate-900 font-mono-tabular mt-1">
                      {newCount}
                    </p>
                    <p className="text-[11px] font-semibold text-teal-700 mt-2">Tinjau Antrean &rarr;</p>
                  </button>
                </div>

                {/* Google Maps Coordinates Status Card */}
                <div
                  className={`rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    hasCoords
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : 'border-amber-200 bg-amber-50/80'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                      <GoogleMapsPinLogo className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-sm sm:text-base font-display font-bold text-slate-900">
                        {hasCoords
                          ? 'Panduan Kunjungan Google Maps Aktif'
                          : 'Koordinat Google Maps Belum Ditetapkan'}
                      </h2>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {hasCoords && loc?.latitude != null && loc?.longitude != null
                          ? `Koordinat aktif: ${formatCoordinates(loc.latitude, loc.longitude)} (Zoom ${loc.zoom}). Pasien akan langsung diarahkan ke halaman Google Maps sesuai titik ini.`
                          : 'Tentukan Latitude & Longitude Puskesmas agar tombol panduan Google Maps langsung mengarahkan pasien ke lokasi yang tepat.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('lokasi')}
                    className="px-4 py-2.5 text-xs font-bold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    {hasCoords ? 'Ubah Titik Koordinat' : 'Atur Lokasi Maps'}
                  </button>
                </div>

                {/* 6-Month API Key & Google Sheets Backup Compliance Card */}
                {dashboard.syncStatus && (
                  <div
                    className={`rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      dashboard.syncStatus.needsUrgentAction
                        ? 'border-amber-300 bg-amber-50/70'
                        : 'border-emerald-200 bg-emerald-50/70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        <RefreshCw
                          className={`w-5 h-5 ${
                            dashboard.syncStatus.needsUrgentAction
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        />
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-sm sm:text-base font-display font-bold text-slate-900">
                          {dashboard.syncStatus.needsUrgentAction
                            ? 'Siklus 6 Bulan API Key & Backup Google Sheets Perlu Tindakan'
                            : 'Kepatuhan 6 Bulan API Key & Backup Google Sheets Aktif'}
                        </h2>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          API Key Server:{' '}
                          <strong>
                            {dashboard.syncStatus.apiKeyStatus === 'aman'
                              ? `Aman (${dashboard.syncStatus.apiKeyDaysRemaining ?? 0} hari tersisa)`
                              : dashboard.syncStatus.apiKeyStatus === 'mendekati_jatuh_tempo'
                              ? `Mendekati batas (${dashboard.syncStatus.apiKeyDaysRemaining ?? 0} hari)`
                              : 'Perlu verifikasi & sinkronisasi'}
                          </strong>
                          {' • '}
                          Google Sheets:{' '}
                          <strong>
                            {dashboard.syncStatus.sheetsStatus === 'aman'
                              ? `Tercadangkan (${dashboard.syncStatus.sheetsDaysRemaining ?? 0} hari tersisa)`
                              : dashboard.syncStatus.sheetsStatus === 'mendekati_jatuh_tempo'
                              ? `Mendekati batas (${dashboard.syncStatus.sheetsDaysRemaining ?? 0} hari)`
                              : 'Perlu backup sekarang'}
                          </strong>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('sinkronisasi')}
                      className="px-4 py-2.5 text-xs font-bold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      Kelola Sinkronisasi &amp; Backup
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                    <div className="flex items-center gap-2 text-teal-800 font-display font-bold text-base">
                      <ShieldCheck className="w-5 h-5" />
                      <h2>Daftar Periksa Privasi Pasien (Wajib Sebelum Publikasi)</h2>
                    </div>
                    <ul className="space-y-2.5 text-sm text-slate-700 leading-relaxed">
                      <li>
                        1. Pastikan foto kegiatan Posyandu, penyuluhan, atau skrining tidak menampilkan
                        wajah pasien/anak secara jelas tanpa persetujuan tertulis atau penyamaran (blur).
                      </li>
                      <li>
                        2. Jangan pernah mengunggah dokumen yang memperlihatkan NIK, nomor rekam medis,
                        nomor BPJS, alamat rumah detail, atau diagnosa medis perorangan.
                      </li>
                      <li>
                        3. Gunakan angka rekapitulasi agregat apabila melaporkan cakupan program (misal:
                        jumlah sasaran terlayani per wilayah), bukan daftar nama peserta.
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                    <h2 className="font-display font-bold text-base text-slate-900">
                      Ringkasan Arsitektur &amp; Konfigurasi
                    </h2>
                    <div className="space-y-2 text-sm text-slate-600 leading-relaxed">
                      <p>
                        Seluruh konten, susunan blok halaman, dan tema tersimpan terstruktur di berkas{' '}
                        <code className="font-mono-tabular text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                          data/puskesmas-data.json
                        </code>
                        .
                      </p>
                      <p>
                        Unggahan gambar dibatasi maksimal <strong>2 MB</strong> dengan verifikasi tipe file
                        biner asli (hanya JPG, PNG, dan WebP) dan disimpan di direktori{' '}
                        <code className="font-mono-tabular text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                          data/uploads/
                        </code>
                        .
                      </p>
                      <p>
                        Portal ini mendukung hingga{' '}
                        <strong className="font-mono-tabular">
                          {dashboard.adminAccounts?.length || 1} / {dashboard.maxAdmins || 3}
                        </strong>{' '}
                        akun pengelola admin aktif. Kelola penambahan 2 admin tambahan dan pembaruan kata
                        sandi melalui menu <strong>Akun Admin (3)</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {dashboard && activeTab === 'pimpinan' && (
            <AdminLeadershipTab
              leadership={dashboard.leadership || []}
              token={token}
              onUploadImage={uploadValidatedImage}
              onUpdated={() => {
                void loadDashboard(token);
                onPublicDataChanged();
              }}
            />
          )}

          {dashboard && activeTab === 'berita' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Form */}
              <form
                ref={newsFormRef}
                onSubmit={handleNewsSubmit}
                className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4 scroll-mt-20"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-display font-bold text-slate-900">
                    {editingNewsId ? 'Edit Berita Kegiatan' : 'Tambah Berita Kegiatan'}
                  </h2>
                  {editingNewsId && (
                    <button
                      type="button"
                      onClick={resetNewsForm}
                      className="text-xs font-semibold text-slate-600 hover:underline"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>

                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-950 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Panduan Foto: Ambil sudut foto alat kesehatan, suasana umum dari belakang, atau blur
                    wajah warga/anak sebelum diunggah.
                  </span>
                </div>

                {newsMsg && (
                  <div
                    role="status"
                    className={`p-3 rounded-lg border text-xs ${
                      newsMsg.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    {newsMsg.text}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Kegiatan</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={newsTitle}
                    onChange={(e) => setNewsTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                    <select
                      value={newsCategory}
                      onChange={(e) => setNewsCategory(e.target.value as ActivityNews['category'])}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="Posyandu">Posyandu</option>
                      <option value="Imunisasi">Imunisasi</option>
                      <option value="Promkes">Promkes</option>
                      <option value="Lintas Sektor">Lintas Sektor</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal</label>
                    <input
                      type="date"
                      required
                      value={newsDate}
                      onChange={(e) => setNewsDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi Kegiatan</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={newsLocation}
                    onChange={(e) => setNewsLocation(e.target.value)}
                    placeholder="Mis. Balai Lembang Ranteuma"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ringkasan Singkat</label>
                  <textarea
                    rows={2}
                    required
                    maxLength={280}
                    value={newsSummary}
                    onChange={(e) => setNewsSummary(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Laporan Kegiatan</label>
                  <textarea
                    rows={4}
                    required
                    maxLength={3000}
                    value={newsContent}
                    onChange={(e) => setNewsContent(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">Foto Dokumentasi (Opsional)</label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Unggah JPG/PNG/WebP</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleNewsUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {newsImageUrl && (
                    <div className="space-y-1.5">
                      <div className="aspect-[16/9] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                        <SafeImage src={newsImageUrl} alt="Pratinjau foto kegiatan" className="w-full h-full object-cover" />
                      </div>
                      <button
                        type="button"
                        onClick={() => setNewsImageUrl('')}
                        className="text-xs font-semibold text-rose-700 hover:underline"
                      >
                        Hapus Foto
                      </button>
                    </div>
                  )}
                  <input
                    type="text"
                    maxLength={160}
                    value={newsImageCaption}
                    onChange={(e) => setNewsImageCaption(e.target.value)}
                    placeholder="Keterangan gambar (caption) yang aman privasi"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                  />
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newsPrivacyVerified}
                    onChange={(e) => setNewsPrivacyVerified(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Saya menyatakan naskah dan foto telah diperiksa serta tidak memuat NIK, nomor rekam
                    medis, maupun wajah pasien/anak tanpa persetujuan.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={newsSaving}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[44px] disabled:opacity-60"
                >
                  {newsSaving ? 'Menyimpan...' : editingNewsId ? 'Simpan Perubahan' : 'Publikasikan Kegiatan'}
                </button>
              </form>

              {/* List */}
              <div className="lg:col-span-7 space-y-3">
                {dashboard.news.map((item) => {
                  const isEditing = editingNewsId === item.id;
                  const isConfirmDelete = confirmDeleteNewsId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-4 flex flex-col sm:flex-row gap-4 justify-between transition-colors ${
                        isEditing
                          ? 'border-teal-600 bg-teal-50/30 ring-2 ring-teal-600/20'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex gap-4 min-w-0">
                        <div className="w-24 h-20 rounded-lg overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                          <SafeImage src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs text-slate-500">
                            <span className="font-semibold text-teal-800">{item.category}</span> ·{' '}
                            <span className="font-mono-tabular">{item.publishedDate}</span>
                          </p>
                          <h3 className="text-sm font-display font-bold text-slate-900 line-clamp-2">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-2">{item.summary}</p>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-end justify-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditNews(item)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isEditing ? 'Sedang Diedit' : 'Edit'}</span>
                        </button>
                        {isConfirmDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteNews(item.id)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-700 text-white hover:bg-rose-800"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteNewsId(null)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteNewsId(item.id)}
                            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dashboard && activeTab === 'jadwal' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                ref={schFormRef}
                onSubmit={handleScheduleSubmit}
                className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4 scroll-mt-20"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-display font-bold text-slate-900">
                    {editingScheduleId ? 'Edit Jadwal Poli' : 'Tambah Jadwal Poli'}
                  </h2>
                  {editingScheduleId && (
                    <button
                      type="button"
                      onClick={resetScheduleForm}
                      className="text-xs font-semibold text-slate-600 hover:underline"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>

                {schMsg && (
                  <div
                    role="status"
                    className={`p-3 rounded-lg border text-xs ${
                      schMsg.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    {schMsg.text}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Poli / Layanan</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={schPoliName}
                    onChange={(e) => setSchPoliName(e.target.value)}
                    placeholder="Mis. Poli Kesehatan Ibu & Anak"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Klaster</label>
                    <select
                      value={schCluster}
                      onChange={(e) => setSchCluster(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="Klaster 1">Klaster 1</option>
                      <option value="Klaster 2">Klaster 2</option>
                      <option value="Klaster 3">Klaster 3</option>
                      <option value="Klaster 4">Klaster 4</option>
                      <option value="Lintas Klaster">Lintas Klaster</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={schStatus}
                      onChange={(e) => setSchStatus(e.target.value as ServiceSchedule['status'])}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="Buka">Buka</option>
                      <option value="Jadwal Khusus">Jadwal Khusus</option>
                      <option value="Siaga 24 Jam">Siaga 24 Jam</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hari Pelayanan</label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={schDays}
                      onChange={(e) => setSchDays(e.target.value)}
                      placeholder="Senin – Sabtu"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Pelayanan</label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={schHours}
                      onChange={(e) => setSchHours(e.target.value)}
                      placeholder="08:00 – 13:00 WITA"
                      className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi Ruangan</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={schLocation}
                    onChange={(e) => setSchLocation(e.target.value)}
                    placeholder="Gedung Utama Lt. 1"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Publik</label>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={schNotes}
                    onChange={(e) => setSchNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <button
                  type="submit"
                  disabled={schSaving}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[44px]"
                >
                  {schSaving ? 'Menyimpan...' : editingScheduleId ? 'Simpan Perubahan' : 'Tambah Jadwal'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {dashboard.schedules.map((sch) => {
                  const isEditing = editingScheduleId === sch.id;
                  const isConfirmDelete = confirmDeleteSchId === sch.id;
                  return (
                    <div
                      key={sch.id}
                      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                        isEditing
                          ? 'border-teal-600 bg-teal-50/30 ring-2 ring-teal-600/20'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="text-xs text-slate-500">
                          {sch.cluster} · <span className="font-semibold text-slate-800">{sch.status}</span>
                        </p>
                        <h3 className="text-sm font-display font-bold text-slate-900">{sch.poliName}</h3>
                        <p className="text-xs text-slate-600 font-mono-tabular">
                          {sch.days} · {sch.hours} · {sch.location}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditSchedule(sch)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isEditing ? 'Sedang Diedit' : 'Edit'}</span>
                        </button>
                        {isConfirmDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDeleteSchedule(sch.id)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-700 text-white hover:bg-rose-800"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSchId(null)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSchId(sch.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dashboard && activeTab === 'edukasi' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                ref={eduFormRef}
                onSubmit={handleEduSubmit}
                className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4 scroll-mt-20"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-display font-bold text-slate-900">
                    {editingEduId ? 'Edit Materi & Video Edukasi' : 'Tambah Materi & Video Edukasi'}
                  </h2>
                  {editingEduId && (
                    <button
                      type="button"
                      onClick={resetEduForm}
                      className="text-xs font-semibold text-slate-600 hover:underline"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>

                {eduMsg && (
                  <div
                    role="status"
                    className={`p-3 rounded-lg border text-xs ${
                      eduMsg.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    {eduMsg.text}
                  </div>
                )}

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Format Materi Edukasi
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEduMediaType('artikel')}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border text-center transition-colors ${
                        eduMediaType === 'artikel'
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Panduan Bacaan
                    </button>
                    <button
                      type="button"
                      onClick={() => setEduMediaType('video')}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                        eduMediaType === 'video'
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Video YouTube / Drive</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Edukasi</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={eduTitle}
                    onChange={(e) => setEduTitle(e.target.value)}
                    placeholder="Mis. Cara Cuci Tangan & Etika Batuk di Rumah"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Topik</label>
                    <select
                      value={eduTopic}
                      onChange={(e) => setEduTopic(e.target.value as HealthEducation['topic'])}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="Gizi">Gizi</option>
                      <option value="PHBS">PHBS</option>
                      <option value="Penyakit Tidak Menular">Penyakit Tidak Menular</option>
                      <option value="Kesehatan Ibu & Anak">Kesehatan Ibu & Anak</option>
                    </select>
                  </div>

                  {eduMediaType === 'video' ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Durasi Video (1–10 Menit)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        step={0.5}
                        required
                        value={eduDurationMinutes}
                        onChange={(e) => setEduDurationMinutes(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Waktu Baca</label>
                      <input
                        type="text"
                        value={eduReadTime}
                        onChange={(e) => setEduReadTime(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                      />
                    </div>
                  )}
                </div>

                {eduMediaType === 'video' && (
                  <div className="p-3.5 rounded-lg border border-teal-200 bg-teal-50/60 space-y-2">
                    <label className="block text-xs font-semibold text-slate-800">
                      Link Video YouTube atau Google Drive (Maks. 10 Menit)
                    </label>
                    <input
                      type="url"
                      required
                      value={eduVideoUrl}
                      onChange={(e) => setEduVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... atau https://drive.google.com/file/d/.../view"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                    {eduVideoUrl.trim() && (() => {
                      const check = parseVideoEmbedUrl(eduVideoUrl);
                      return (
                        <p className={`text-[11px] font-medium ${check.valid ? 'text-teal-800' : 'text-rose-700'}`}>
                          {check.valid
                            ? `Tautan tervalidasi: ${check.platform === 'youtube' ? 'Pemutar YouTube Resmi' : 'Pemutar Video Google Drive'}`
                            : check.error}
                        </p>
                      );
                    })()}
                    <p className="text-[11px] text-slate-600">
                      Pastikan video berdurasi maksimal 10 menit dan file Google Drive disetel agar bisa diakses publik/siapa saja yang memiliki link.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ringkasan</label>
                  <textarea
                    rows={2}
                    required
                    maxLength={280}
                    value={eduSummary}
                    onChange={(e) => setEduSummary(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Poin Panduan (1 baris = 1 poin)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={eduPointsText}
                    onChange={(e) => setEduPointsText(e.target.value)}
                    placeholder={'Poin pertama...\nPoin kedua...\nPoin ketiga...'}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Sampul / Gambar Edukasi</span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Unggah JPG/PNG/WebP</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleEduUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {eduImageUrl && (
                    <div className="space-y-1.5">
                      <div className="aspect-[16/9] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                        <SafeImage
                          src={eduImageUrl}
                          alt="Pratinjau sampul edukasi"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setEduImageUrl('')}
                        className="text-xs font-semibold text-rose-700 hover:underline"
                      >
                        Hapus Gambar
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={eduSaving}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[44px] inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {eduSaving
                      ? 'Menyimpan...'
                      : editingEduId
                      ? 'Simpan Perubahan Edukasi'
                      : 'Tambah Materi Edukasi'}
                  </span>
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {dashboard.education.map((edu) => {
                  const isEditing = editingEduId === edu.id;
                  const isConfirmDelete = confirmDeleteEduId === edu.id;
                  return (
                    <div
                      key={edu.id}
                      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors ${
                        isEditing
                          ? 'border-teal-600 bg-teal-50/30 ring-2 ring-teal-600/20'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sky-700">{edu.topic}</span>
                          <span aria-hidden="true">·</span>
                          <span>{edu.readTime}</span>
                          {edu.videoEmbedUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-teal-800">
                                <Video className="w-3.5 h-3.5" />
                                {edu.videoPlatform === 'youtube' ? 'YouTube' : 'Google Drive'}
                              </span>
                            </>
                          )}
                        </p>
                        <h3 className="text-sm font-display font-bold text-slate-900">{edu.title}</h3>
                        <p className="text-xs text-slate-600">{edu.summary}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditEdu(edu)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isEditing ? 'Sedang Diedit' : 'Edit'}</span>
                        </button>
                        {isConfirmDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDeleteEdu(edu.id)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-700 text-white hover:bg-rose-800"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEduId(null)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEduId(edu.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dashboard && activeTab === 'dokumen' && (
            <AdminDocumentsTab
              documents={dashboard.documents || []}
              orders={dashboard.documentOrders || []}
              paymentAccounts={dashboard.config.paymentAccounts}
              token={token}
              onUploadImage={uploadValidatedImage}
              onUpdated={() => {
                void loadDashboard(token);
                onPublicDataChanged();
              }}
            />
          )}

          {dashboard && activeTab === 'lokasi' && (
            <AdminLocationTab
              config={dashboard.config}
              token={token}
              onConfigSaved={handleConfigSaved}
            />
          )}

          {dashboard && activeTab === 'tampilan' && (
            <AdminCustomizerTab
              config={dashboard.config}
              token={token}
              onConfigSaved={handleConfigSaved}
              onUploadImage={uploadValidatedImage}
            />
          )}

          {dashboard && activeTab === 'aspirasi' && (
            <AdminKotakSaranTab
              inquiries={dashboard.inquiries}
              config={dashboard.config}
              token={token}
              onUploadImage={uploadValidatedImage}
              onUpdated={() => {
                void loadDashboard(token);
                onPublicDataChanged();
              }}
            />
          )}

          {dashboard && activeTab === 'sinkronisasi' && (
            <AdminSyncBackupTab
              dashboard={dashboard}
              token={token}
              currentUsername={authStatus?.username || 'admin'}
              onSyncUpdated={({ syncStatus, adminNotifications, logs }) => {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        syncStatus,
                        adminNotifications: adminNotifications || prev.adminNotifications,
                        logs: logs || prev.logs,
                      }
                    : prev
                );
              }}
              onRefreshDashboard={() => {
                void loadDashboard(token);
              }}
            />
          )}

          {dashboard && activeTab === 'akun' && (
            <AdminAccountsTab
              accounts={dashboard.adminAccounts || []}
              maxAdmins={dashboard.maxAdmins || 3}
              currentUsername={authStatus?.username || ''}
              token={token}
              onUpdated={() => {
                void loadDashboard(token);
              }}
            />
          )}

          {dashboard && activeTab === 'log' && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-display font-bold text-slate-900">
                  Log Aktivitas Petugas & Sistem (Akuntabilitas Internal)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Waktu</th>
                      <th className="py-3 px-4">Aktor</th>
                      <th className="py-3 px-4">Aksi</th>
                      <th className="py-3 px-4">Target</th>
                      <th className="py-3 px-4">Rincian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                    {dashboard.logs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono-tabular whitespace-nowrap text-slate-500">
                          {formatTimestampId(entry.timestamp)}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                          {entry.actor}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular whitespace-nowrap text-slate-800">
                          {entry.action}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">{entry.target}</td>
                        <td className="py-3 px-4 text-slate-600">{entry.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      <NotificationToastStack
        toasts={adminToasts}
        accentColor={dashboard?.config.accentColor || '#0369A1'}
        onDismiss={dismissAdminToast}
        onSelect={(item) => {
          setUnreadAdminIds((prev) => {
            const next = new Set(prev);
            next.delete(item.id);
            return next;
          });
          dismissAdminToast(item.id);
          if (item.category === 'Kotak Saran' || item.targetSection === 'aspirasi') {
            setActiveTab('aspirasi');
          } else if (
            item.category === 'Penjualan Dokumen' ||
            item.category === 'Dokumen & Template' ||
            item.targetSection === 'dokumen' ||
            item.targetSection === '#dokumen'
          ) {
            setActiveTab('dokumen');
          } else if (
            item.category === 'Sinkronisasi & Backup' ||
            item.targetSection === 'sinkronisasi'
          ) {
            setActiveTab('sinkronisasi');
          } else if (item.category === 'Akun Admin' || item.targetSection === 'akun') {
            setActiveTab('akun');
          } else if (item.category === 'Jajaran Pimpinan') {
            setActiveTab('pimpinan');
          } else if (item.category === 'Berita & Kegiatan') {
            setActiveTab('berita');
          } else if (item.category === 'Jadwal Pelayanan') {
            setActiveTab('jadwal');
          } else if (item.category === 'Edukasi Kesehatan') {
            setActiveTab('edukasi');
          } else if (item.category === 'Lokasi & Peta' || item.targetSection === '#lokasi-puskesmas') {
            setActiveTab('lokasi');
          } else {
            setActiveTab('tampilan');
          }
        }}
      />
    </div>
  );
};
