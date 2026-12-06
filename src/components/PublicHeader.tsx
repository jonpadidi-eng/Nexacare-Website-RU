import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Check,
  Copy,
  FileText,
  Menu,
  MessageSquare,
  Newspaper,
  Phone,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { BrandMark, PemdaMark } from './BrandMark';
import { NotificationBell } from './NotificationCenter';
import type { SiteConfig, SiteNotification } from '../types/puskesmas';

const NEXACARE_CONTACT_NUMBER = '081 355 315 819';

interface PublicHeaderProps {
  config: SiteConfig;
  activeSection?: string;
  notifications: SiteNotification[];
  unreadIds: Set<string>;
  onMarkAllRead: () => void;
  onSelectNotification: (item: SiteNotification) => void;
  onNavigateAdmin: () => void;
}

const NAV_ITEMS = [
  {
    id: 'profil',
    href: '#profil',
    label: 'Profil',
    color: '#0D9488',
    softBg: '#F0FDFA',
    softBorder: '#99F6E4',
    textColor: '#0F766E',
    icon: Stethoscope,
  },
  {
    id: 'pimpinan',
    href: '#pimpinan',
    label: 'Pimpinan',
    color: '#0284C7',
    softBg: '#F0F9FF',
    softBorder: '#BAE6FD',
    textColor: '#0369A1',
    icon: Users,
  },
  {
    id: 'jadwal',
    href: '#jadwal',
    label: 'Jadwal',
    color: '#059669',
    softBg: '#ECFDF5',
    softBorder: '#A7F3D0',
    textColor: '#047857',
    icon: CalendarClock,
  },
  {
    id: 'kegiatan',
    href: '#kegiatan',
    label: 'Kegiatan',
    color: '#D97706',
    softBg: '#FFFBEB',
    softBorder: '#FDE68A',
    textColor: '#B45309',
    icon: Newspaper,
  },
  {
    id: 'edukasi',
    href: '#edukasi',
    label: 'Edukasi',
    color: '#E11D48',
    softBg: '#FFF1F2',
    softBorder: '#FECDD3',
    textColor: '#BE123C',
    icon: BookOpen,
  },
  {
    id: 'dokumen',
    href: '#dokumen',
    label: 'Dokumen',
    color: '#4F46E5',
    softBg: '#EEF2FF',
    softBorder: '#C7D2FE',
    textColor: '#4338CA',
    icon: FileText,
  },
  {
    id: 'kontak',
    href: '#kontak',
    label: 'Kontak',
    color: '#0891B2',
    softBg: '#ECFEFF',
    softBorder: '#A5F3FC',
    textColor: '#0E7490',
    icon: MessageSquare,
  },
];

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  config,
  activeSection = 'beranda',
  notifications,
  unreadIds,
  onMarkAllRead,
  onSelectNotification,
  onNavigateAdmin,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [brandContactOpen, setBrandContactOpen] = useState(false);
  const [copiedContact, setCopiedContact] = useState(false);
  const brandPopoverRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  const layoutModel = config.layoutModel || 'modern-berwarna';
  const isEditorial = layoutModel === 'editorial-instansi';

  useEffect(() => {
    if (!brandContactOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (brandPopoverRef.current && !brandPopoverRef.current.contains(e.target as Node)) {
        setBrandContactOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setBrandContactOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [brandContactOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [mobileMenuOpen]);

  function handleCopyContact() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText('081355315819').catch(() => undefined);
    }
    setCopiedContact(true);
    window.setTimeout(() => setCopiedContact(false), 2000);
  }

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md shadow-[0_1px_10px_rgba(15,23,42,0.04)]">
      <div
        className="h-1.5 w-full"
        style={{
          background: !isEditorial
            ? `linear-gradient(90deg, ${config.primaryColor} 0%, #0284C7 35%, #F59E0B 68%, #E11D48 100%)`
            : config.primaryColor,
        }}
        aria-hidden="true"
      />
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 lg:gap-4">
        {/* Zone 1 (Kiri Atas): Identitas Resmi Daerah & Puskesmas */}
        <a
          href="#beranda"
          className="flex items-center gap-2 text-slate-900 font-display font-bold text-sm sm:text-base tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 rounded-sm"
          title={`${config.pemdaName} — ${config.name}`}
        >
          <PemdaMark
            pemdaLogoUrl={config.pemdaLogoUrl}
            accentColor={config.accentColor}
            pemdaName={config.pemdaName}
          />
          <span className="flex flex-col leading-tight min-w-0">
            <span className="font-display font-extrabold text-slate-900 text-xs sm:text-sm md:text-[15px] truncate max-w-[130px] sm:max-w-[180px] xl:max-w-none">
              {config.name}
            </span>
            <span className="hidden sm:block text-[10px] font-medium text-slate-500 truncate max-w-[175px]">
              {config.pemdaName}
            </span>
          </span>
        </a>

        {/* Zone 2 (Tengah): Menu Website Publik Aktif, Menarik & Berwarna */}
        <nav className="hidden lg:flex items-center gap-1.5" aria-label="Navigasi Utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const useColorPalette = !isEditorial;

            return (
              <a
                key={item.href}
                href={item.href}
                className="group relative inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-lg border text-xs xl:text-[13px] font-bold tracking-tight transition-all duration-150 whitespace-nowrap shrink-0 hover:-translate-y-0.5"
                style={
                  isActive
                    ? {
                        backgroundColor: useColorPalette ? item.color : config.primaryColor,
                        borderColor: useColorPalette ? item.color : config.primaryColor,
                        color: '#FFFFFF',
                        boxShadow: '0 4px 12px -2px rgba(15, 23, 42, 0.18)',
                      }
                    : useColorPalette
                    ? {
                        backgroundColor: item.softBg,
                        borderColor: item.softBorder,
                        color: item.textColor,
                      }
                    : {
                        backgroundColor: '#FFFFFF',
                        borderColor: 'transparent',
                        color: '#475569',
                      }
                }
              >
                <Icon className="hidden xl:block w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span
                  className="xl:hidden w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: isActive
                      ? '#FFFFFF'
                      : useColorPalette
                      ? item.color
                      : config.primaryColor,
                  }}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Zone 3 (Kanan Atas): Notifikasi + Portal Petugas + Brand NEXACARE Klik -> Tampilkan Nomor Kontak */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <NotificationBell
            notifications={notifications}
            unreadIds={unreadIds}
            accentColor={config.accentColor}
            onMarkAllRead={onMarkAllRead}
            onSelectNotification={onSelectNotification}
          />

          <button
            type="button"
            onClick={onNavigateAdmin}
            className="hidden sm:inline-flex items-center justify-center px-3 py-2 text-xs font-semibold text-white rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 min-h-[38px] focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ backgroundColor: config.accentColor || '#0B1F33' }}
          >
            Portal Petugas
          </button>

          {/* Brand NEXACARE di Kanan Atas: Ringkas, Klik untuk Melihat Nomor Kontak Pemesanan Produk */}
          <div className="relative" ref={brandPopoverRef}>
            <button
              type="button"
              onClick={() => setBrandContactOpen((prev) => !prev)}
              aria-expanded={brandContactOpen}
              aria-label="Klik untuk melihat nomor kontak & pemesanan produk NEXACARE"
              title="Brand NEXACARE — Klik untuk melihat nomor kontak"
              className="inline-flex items-center rounded-lg transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <BrandMark
                logoUrl={config.logoUrl}
                primaryColor={config.primaryColor}
                name="NEXACARE"
                size="sm"
              />
            </button>

            {brandContactOpen && (
              <div
                role="dialog"
                aria-label="Kontak Brand NEXACARE"
                className="absolute right-0 mt-2 w-[min(19rem,calc(100vw-1.5rem))] sm:w-80 rounded-xl border border-slate-200 bg-white shadow-xl p-4 space-y-3 z-50 text-left"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <BrandMark
                    logoUrl={config.logoUrl}
                    primaryColor={config.primaryColor}
                    name="NEXACARE"
                    size="sm"
                  />
                  <button
                    type="button"
                    onClick={() => setBrandContactOpen(false)}
                    aria-label="Tutup info kontak NEXACARE"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900">
                    Kontak &amp; Pemesanan Produk Digital
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Hubungi nomor resmi NEXACARE berikut untuk pemesanan produk digital atau informasi layanan:
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-teal-200 bg-teal-50/70">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[10px] font-semibold text-teal-800 uppercase tracking-wide">
                        Nomor Kontak / WA
                      </p>
                      <p className="text-sm font-mono-tabular font-extrabold text-slate-900 select-all">
                        {NEXACARE_CONTACT_NUMBER}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyContact}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-300 bg-white hover:bg-teal-50 text-xs font-semibold text-teal-800 shrink-0"
                  >
                    {copiedContact ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Drawer: Menu Berwarna + Portal Petugas */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
          <nav className="grid grid-cols-2 sm:grid-cols-3 gap-2" aria-label="Navigasi Seluler">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2.5 text-sm font-bold rounded-xl border min-h-[46px] flex items-center gap-2.5 transition-all"
                  style={
                    isActive
                      ? {
                          backgroundColor: item.color,
                          borderColor: item.color,
                          color: '#FFFFFF',
                        }
                      : {
                          backgroundColor: item.softBg,
                          borderColor: item.softBorder,
                          color: item.textColor,
                        }
                  }
                >
                  <span
                    className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: isActive ? 'rgba(255,255,255,0.22)' : item.color,
                      color: '#FFFFFF',
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </a>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateAdmin();
              }}
              className="w-full py-3 px-4 text-sm font-semibold text-white rounded-lg min-h-[44px]"
              style={{ backgroundColor: config.accentColor || '#0B1F33' }}
            >
              Portal Petugas Admin
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
