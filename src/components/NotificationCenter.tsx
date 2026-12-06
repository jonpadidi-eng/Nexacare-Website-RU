import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, FilePlus2, RefreshCw, Trash2, X } from 'lucide-react';
import type { NotificationKind, SiteNotification } from '../types/puskesmas';

function formatNotifTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function getKindLabel(kind: NotificationKind): string {
  switch (kind) {
    case 'create':
      return 'Penambahan';
    case 'update':
      return 'Perubahan';
    case 'delete':
      return 'Penghapusan';
  }
}

function KindIcon({ kind, accentColor }: { kind: NotificationKind; accentColor: string }) {
  if (kind === 'create') {
    return <FilePlus2 className="w-4 h-4 shrink-0" style={{ color: accentColor }} aria-hidden="true" />;
  }
  if (kind === 'delete') {
    return <Trash2 className="w-4 h-4 shrink-0 text-rose-700" aria-hidden="true" />;
  }
  return <RefreshCw className="w-4 h-4 shrink-0" style={{ color: accentColor }} aria-hidden="true" />;
}

interface NotificationBellProps {
  notifications: SiteNotification[];
  unreadIds: Set<string>;
  accentColor: string;
  onMarkAllRead: () => void;
  onSelectNotification: (item: SiteNotification) => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  notifications,
  unreadIds,
  accentColor,
  onMarkAllRead,
  onSelectNotification,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const unreadCount = notifications.filter((n) => unreadIds.has(n.id)).length;

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  function handleToggle() {
    setOpen((prev) => !prev);
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Notifikasi pembaruan informasi (${unreadCount} belum dibaca)`
            : 'Notifikasi pembaruan informasi'
        }
        className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="hidden lg:inline">Notifikasi</span>
        {unreadCount > 0 && (
          <span
            className="font-mono-tabular font-bold text-xs px-1.5 py-0.5 rounded text-white leading-none"
            style={{ backgroundColor: accentColor }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Daftar Notifikasi Perubahan Informasi"
          className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 rounded-xl border border-slate-200 bg-white shadow-lg z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
            <div>
              <p className="text-xs font-display font-bold text-slate-900">
                Notifikasi Pembaruan Informasi
              </p>
              <p className="text-[11px] text-slate-500">
                Riwayat penambahan & perubahan data terkini
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline whitespace-nowrap shrink-0"
                style={{ color: accentColor }}
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tandai dibaca</span>
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                Belum ada notifikasi perubahan informasi.
              </p>
            ) : (
              notifications.slice(0, 12).map((item) => {
                const isUnread = unreadIds.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(item);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3.5 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                      isUnread ? 'bg-slate-50/80' : 'bg-white'
                    }`}
                  >
                    <div className="mt-0.5">
                      <KindIcon kind={item.kind} accentColor={accentColor} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {getKindLabel(item.kind)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{formatNotifTime(item.timestamp)}</span>
                        {isUnread && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold" style={{ color: accentColor }}>
                              Baru
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs font-display font-bold text-slate-900 leading-snug">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {item.message}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface NotificationToastStackProps {
  toasts: SiteNotification[];
  accentColor: string;
  onDismiss: (id: string) => void;
  onSelect: (item: SiteNotification) => void;
}

export const NotificationToastStack: React.FC<NotificationToastStackProps> = ({
  toasts,
  accentColor,
  onDismiss,
  onSelect,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifikasi langsung"
      className="fixed bottom-4 right-4 z-50 w-[calc(100%-2rem)] max-w-sm space-y-2.5 pointer-events-none"
    >
      {toasts.slice(0, 2).map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="pointer-events-auto rounded-xl border border-slate-200 bg-white shadow-lg p-4 space-y-2"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5">
                <KindIcon kind={toast.kind} accentColor={accentColor} />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-medium text-slate-500">
                  <span className="font-semibold" style={{ color: accentColor }}>
                    Notifikasi {getKindLabel(toast.kind)}
                  </span>{' '}
                  · {toast.category}
                </p>
                <p className="text-sm font-display font-bold text-slate-900 leading-snug">
                  {toast.title}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {toast.message}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Tutup notifikasi"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                onSelect(toast);
                onDismiss(toast.id);
              }}
              className="text-xs font-semibold hover:underline underline-offset-4 py-1"
              style={{ color: accentColor }}
            >
              Lihat Informasi
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
