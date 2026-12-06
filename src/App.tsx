/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPortal } from './components/AdminPortal';
import { PublicPortal } from './components/PublicPortal';
import type { PublicPortalPayload, SiteNotification } from './types/puskesmas';

const READ_STORAGE_KEY = 'puskesmas_read_notif_ids';

function loadReadIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(Array.from(ids).slice(-100)));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [route, setRoute] = useState<'public' | 'admin'>(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'public'
  );
  const [publicData, setPublicData] = useState<PublicPortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [readIds, setReadIds] = useState<Set<string>>(() => loadReadIds());
  const [toasts, setToasts] = useState<SiteNotification[]>([]);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const seenToastIdsRef = useRef<Set<string>>(new Set());
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const initializedReadBaselineRef = useRef(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    (notif: SiteNotification) => {
      if (seenToastIdsRef.current.has(notif.id)) return;
      seenToastIdsRef.current.add(notif.id);
      setToasts((prev) => [notif, ...prev.filter((item) => item.id !== notif.id)].slice(0, 3));
      const timer = window.setTimeout(() => {
        dismissToast(notif.id);
      }, 7500);
      toastTimersRef.current.set(notif.id, timer);
    },
    [dismissToast]
  );

  const fetchPublicPortal = useCallback(async () => {
    try {
      const res = await fetch('/api/public/portal');
      if (!res.ok) throw new Error('Gagal memuat data portal Puskesmas.');
      const json = (await res.json()) as PublicPortalPayload;
      setPublicData(json);
      setError(null);

      // Initialize baseline read state only on very first visit so seeded items don't spam as unread
      if (!initializedReadBaselineRef.current) {
        initializedReadBaselineRef.current = true;
        if (!window.localStorage.getItem(READ_STORAGE_KEY) && Array.isArray(json.notifications)) {
          const initialSeen = new Set(json.notifications.map((n) => n.id));
          setReadIds(initialSeen);
          saveReadIds(initialSeen);
        }
        for (const n of json.notifications || []) {
          seenToastIdsRef.current.add(n.id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memuat data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPublicPortal();
  }, [fetchPublicPortal]);

  // Real-time Server-Sent Events stream for public portal updates
  useEffect(() => {
    const source = new EventSource('/api/public/events');

    const handlePortalUpdate = (event: MessageEvent) => {
      try {
        const notif = JSON.parse(event.data) as SiteNotification;
        setPublicData((prev) => {
          if (!prev) return prev;
          if (prev.notifications?.some((n) => n.id === notif.id)) return prev;
          return {
            ...prev,
            notifications: [notif, ...(prev.notifications || [])].slice(0, 20),
          };
        });
        pushToast(notif);
        void fetchPublicPortal();
      } catch {
        // Ignore malformed payloads
      }
    };

    source.addEventListener('portal-update', handlePortalUpdate as EventListener);

    return () => {
      source.removeEventListener('portal-update', handlePortalUpdate as EventListener);
      source.close();
    };
  }, [fetchPublicPortal, pushToast]);

  useEffect(() => {
    return () => {
      for (const timer of toastTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      toastTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname.startsWith('/admin') ? 'admin' : 'public');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const unreadNotificationIds = useMemo(() => {
    const list = publicData?.notifications || [];
    const unread = new Set<string>();
    for (const item of list) {
      if (!readIds.has(item.id)) {
        unread.add(item.id);
      }
    }
    return unread;
  }, [publicData?.notifications, readIds]);

  const handleMarkAllRead = useCallback(() => {
    const list = publicData?.notifications || [];
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const item of list) next.add(item.id);
      saveReadIds(next);
      return next;
    });
  }, [publicData?.notifications]);

  const handleSelectNotification = useCallback(
    (item: SiteNotification) => {
      setReadIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        saveReadIds(next);
        return next;
      });
      dismissToast(item.id);

      const target = item.targetSection?.startsWith('#') ? item.targetSection.slice(1) : '';
      if (target) {
        const el = document.getElementById(target);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [dismissToast]
  );

  function navigateTo(target: 'public' | 'admin') {
    const nextPath = target === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(target);
    window.scrollTo({ top: 0 });
  }

  const quotaBanner = gmpQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (route === 'admin') {
    return (
      <>
        {quotaBanner}
        <AdminPortal
          onNavigatePublic={() => navigateTo('public')}
          onPublicDataChanged={() => void fetchPublicPortal()}
        />
      </>
    );
  }

  if (loading && !publicData) {
    return (
      <>
        {quotaBanner}
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <p className="text-sm text-slate-600">Memuat informasi layanan Puskesmas...</p>
        </div>
      </>
    );
  }

  if (error || !publicData) {
    return (
      <>
        {quotaBanner}
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4">
            <p className="text-sm font-medium text-slate-800">
              {error || 'Data portal belum tersedia.'}
            </p>
            <button
              type="button"
              onClick={() => void fetchPublicPortal()}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg min-h-[44px]"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {quotaBanner}
      <PublicPortal
        data={publicData}
        unreadNotificationIds={unreadNotificationIds}
        toasts={toasts}
        onDismissToast={dismissToast}
        onMarkAllNotificationsRead={handleMarkAllRead}
        onSelectNotification={handleSelectNotification}
        onNavigateAdmin={() => navigateTo('admin')}
        onRefreshPortal={() => void fetchPublicPortal()}
      />
    </>
  );
}
