import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Info,
  MapPin,
  MessageSquare,
  PhoneCall,
  Play,
  Search,
  ShieldCheck,
  Stethoscope,
  Video,
  X,
} from 'lucide-react';
import { AlurPelayananModal } from './AlurPelayananModal';
import { BrandMark, PemdaMark, SafeImage } from './BrandMark';
import { GoogleMapsPinLogo } from './GoogleMapsPinLogo';
import { GoogleMapsVisitorGuide } from './GoogleMapsVisitorGuide';
import { NotificationToastStack } from './NotificationCenter';
import { PublicDocumentsSection } from './PublicDocumentsSection';
import { PublicHeader } from './PublicHeader';
import { buildGoogleMapsDirectionsUrl, formatCoordinates, isValidLatLng } from '../utils/coordinates';
import { parseVideoEmbedUrl } from '../utils/videoEmbed';
import type {
  ActivityNews,
  HeadingStyle,
  HealthEducation,
  PublicPortalPayload,
  PublicSuggestionFollowup,
  SatisfactionLevel,
  SectionId,
  SiteLayoutModel,
  SiteNotification,
  SuggestionTopic,
} from '../types/puskesmas';

interface PublicPortalProps {
  data: PublicPortalPayload;
  unreadNotificationIds: Set<string>;
  toasts: SiteNotification[];
  onDismissToast: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onSelectNotification: (item: SiteNotification) => void;
  onNavigateAdmin: () => void;
  onRefreshPortal?: () => void;
}

const HERO_IMAGE_URL = '/src/assets/images/hero_puskesmas_1795692293546.jpg';
const DEFAULT_KOTAK_SARAN_IMAGE = '/src/assets/images/kotak_saran_puskesmas_1795692839830.jpg';

const SURFACE_STYLES = {
  'clean-alabaster': {
    pageBg: '#F8FAFC',
    cardBg: '#FFFFFF',
    subtleBg: '#F1F5F9',
  },
  'clinical-white': {
    pageBg: '#FFFFFF',
    cardBg: '#F8FAFC',
    subtleBg: '#F1F5F9',
  },
  'warm-stone': {
    pageBg: '#F7F5F0',
    cardBg: '#FFFFFF',
    subtleBg: '#EFECE4',
  },
};

function formatDateId(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

const FONT_DISPLAY_MAP: Record<HeadingStyle, string> = {
  'jakarta-modern': "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  'serif-resmi': "'Playfair Display', Georgia, serif",
  'outfit-dinamis': "'Outfit', 'Plus Jakarta Sans', sans-serif",
};

const CLUSTER_ACCENT_COLORS = ['#0F766E', '#0369A1', '#059669', '#D97706', '#4338CA'];
const NEWS_ACCENT_COLORS: Record<ActivityNews['category'], string> = {
  Posyandu: '#0F766E',
  Imunisasi: '#0369A1',
  Promkes: '#D97706',
  'Lintas Sektor': '#4338CA',
};
const EDU_ACCENT_COLORS: Record<HealthEducation['topic'], string> = {
  Gizi: '#059669',
  PHBS: '#0369A1',
  'Penyakit Tidak Menular': '#BE123C',
  'Kesehatan Ibu & Anak': '#D97706',
};

export const PublicPortal: React.FC<PublicPortalProps> = ({
  data,
  unreadNotificationIds,
  toasts,
  onDismissToast,
  onMarkAllNotificationsRead,
  onSelectNotification,
  onNavigateAdmin,
  onRefreshPortal,
}) => {
  const {
    config,
    schedules,
    news,
    education,
    documents = [],
    leadership = [],
    publishedSuggestions = [],
    notifications = [],
  } = data;
  const surface = SURFACE_STYLES[config.surfaceTheme] ?? SURFACE_STYLES['clean-alabaster'];
  const layoutModel: SiteLayoutModel = config.layoutModel || 'modern-berwarna';
  const headingStyle: HeadingStyle = config.headingStyle || 'jakarta-modern';
  const isColorful = layoutModel === 'modern-berwarna' || layoutModel === 'sorotan-baliho';
  const isCompact = layoutModel === 'ringkas-seluler';
  const sectionPadClass = isCompact ? 'py-9 sm:py-11' : 'py-14 sm:py-16';

  const [activeSection, setActiveSection] = useState<string>('beranda');
  const [alurOpen, setAlurOpen] = useState(false);
  const [clusterFilter, setClusterFilter] = useState<string>('Semua');
  const [newsCategory, setNewsCategory] = useState<string>('Semua');
  const [eduTopic, setEduTopic] = useState<string>('Semua');
  const [eduFormatFilter, setEduFormatFilter] = useState<'Semua' | 'Video' | 'Artikel'>('Semua');
  const [selectedNews, setSelectedNews] = useState<ActivityNews | null>(null);
  const [selectedEdu, setSelectedEdu] = useState<HealthEducation | null>(null);

  useEffect(() => {
    if (!selectedNews && !selectedEdu) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (selectedEdu) setSelectedEdu(null);
        else if (selectedNews) setSelectedNews(null);
      }
    }
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [selectedNews, selectedEdu]);

  useEffect(() => {
    const sectionIds = ['beranda', 'profil', 'pimpinan', 'jadwal', 'kegiatan', 'edukasi', 'dokumen', 'kontak'];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.3, 0.6] }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [config.sections]);

  // Kotak Saran state
  const [senderAlias, setSenderAlias] = useState('');
  const [inquiryTopic, setInquiryTopic] = useState<SuggestionTopic>('Pelayanan Loket & Antrean');
  const [satisfaction, setSatisfaction] = useState<SatisfactionLevel | ''>('');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquirySubmitting, setInquirySubmitting] = useState(false);
  const [inquiryFeedback, setInquiryFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    ticketCode?: string;
  } | null>(null);

  // Ticket confirmation lookup state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<PublicSuggestionFollowup | null>(null);
  const [followupFilter, setFollowupFilter] = useState<'Semua' | 'Selesai' | 'Sedang Ditindaklanjuti'>('Semua');

  const uniqueClusters = useMemo(() => {
    const set = new Set(schedules.map((s) => s.cluster));
    return ['Semua', ...Array.from(set)];
  }, [schedules]);

  const filteredSchedules = useMemo(() => {
    if (clusterFilter === 'Semua') return schedules;
    return schedules.filter((s) => s.cluster === clusterFilter);
  }, [schedules, clusterFilter]);

  const newsCategories = ['Semua', 'Posyandu', 'Imunisasi', 'Promkes', 'Lintas Sektor'];
  const filteredNews = useMemo(() => {
    if (newsCategory === 'Semua') return news;
    return news.filter((n) => n.category === newsCategory);
  }, [news, newsCategory]);

  const eduTopics = ['Semua', 'Gizi', 'PHBS', 'Penyakit Tidak Menular', 'Kesehatan Ibu & Anak'];
  const filteredEdu = useMemo(() => {
    return education.filter((e) => {
      if (eduTopic !== 'Semua' && e.topic !== eduTopic) return false;
      const isVideo = Boolean(e.videoEmbedUrl || e.videoUrl);
      if (eduFormatFilter === 'Video' && !isVideo) return false;
      if (eduFormatFilter === 'Artikel' && isVideo) return false;
      return true;
    });
  }, [education, eduTopic, eduFormatFilter]);

  const filteredFollowups = useMemo(() => {
    if (followupFilter === 'Semua') return publishedSuggestions;
    return publishedSuggestions.filter((item) =>
      followupFilter === 'Selesai'
        ? item.status === 'Selesai' || item.status === 'Ditinjau'
        : item.status === followupFilter
    );
  }, [publishedSuggestions, followupFilter]);

  async function handleInquirySubmit(e: React.FormEvent) {
    e.preventDefault();
    setInquiryFeedback(null);
    setInquirySubmitting(true);
    try {
      const res = await fetch('/api/public/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderAlias,
          topic: inquiryTopic,
          satisfaction: satisfaction || undefined,
          message: inquiryMessage,
        }),
      });
      const json = (await res.json()) as {
        message?: string;
        ticketCode?: string;
        error?: string;
      };
      if (!res.ok) {
        setInquiryFeedback({
          type: 'error',
          text: json.error || 'Pengiriman gagal. Periksa kembali isian Anda.',
        });
      } else {
        setInquiryFeedback({
          type: 'success',
          text: json.message || 'Masukan Kotak Saran berhasil dikirim.',
          ticketCode: json.ticketCode,
        });
        if (json.ticketCode) {
          setLookupCode(json.ticketCode);
        }
        setSenderAlias('');
        setSatisfaction('');
        setInquiryMessage('');
      }
    } catch {
      setInquiryFeedback({
        type: 'error',
        text: 'Terjadi gangguan jaringan saat mengirim pesan.',
      });
    } finally {
      setInquirySubmitting(false);
    }
  }

  async function handleLookupTicket(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = lookupCode.trim().toUpperCase();
    if (!cleaned) return;
    setLookupError(null);
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const res = await fetch(`/api/public/suggestions/${encodeURIComponent(cleaned)}`);
      const json = (await res.json()) as PublicSuggestionFollowup & { error?: string };
      if (!res.ok) {
        setLookupError(json.error || 'Kode tiket tidak ditemukan.');
      } else {
        setLookupResult(json);
      }
    } catch {
      setLookupError('Gagal memeriksa kode tiket. Coba beberapa saat lagi.');
    } finally {
      setLookupLoading(false);
    }
  }

  function renderSection(sectionId: SectionId) {
    switch (sectionId) {
      case 'announcement':
        if (!config.announcement.enabled) return null;
        return (
          <section
            key="announcement"
            aria-label="Pengumuman Publik"
            className="max-w-6xl mx-auto px-4 sm:px-6 pt-8"
          >
            <div
              className="rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{ backgroundColor: surface.cardBg }}
            >
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: config.accentColor }}>
                  <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Pengumuman Resmi Puskesmas</span>
                </div>
                <h2 className="text-base sm:text-lg font-display font-bold text-slate-900">
                  {config.announcement.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">{config.announcement.text}</p>
              </div>
              <a
                href={config.announcement.linkTarget || '#jadwal'}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white rounded-lg shrink-0 min-h-[44px] transition-opacity hover:opacity-90 whitespace-nowrap"
                style={{ backgroundColor: config.accentColor }}
              >
                <span>{config.announcement.linkLabel || 'Lihat Detail'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          </section>
        );

      case 'visimisi':
        return (
          <section
            key="visimisi"
            id="visimisi"
            aria-label="Spanduk Visi dan Misi Puskesmas"
            className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14 border-b border-slate-200/80"
          >
            <div
              className="rounded-xl overflow-hidden border border-slate-200"
              style={{ backgroundColor: surface.cardBg }}
            >
              {/* Baliho Top Masthead */}
              <div
                className="px-5 sm:px-8 py-4 sm:py-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-4"
                style={{
                  backgroundColor: config.primaryColor,
                  borderBottomColor: config.accentColor,
                }}
              >
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 shrink-0 bg-white/95 p-1 rounded-lg">
                    <PemdaMark
                      pemdaLogoUrl={config.pemdaLogoUrl}
                      accentColor={config.accentColor}
                      pemdaName={config.pemdaName}
                    />
                    <BrandMark
                      logoUrl={config.logoUrl}
                      primaryColor={config.primaryColor}
                      name={config.name}
                    />
                  </div>
                  <div>
                    <p className="font-display font-bold text-base sm:text-lg leading-tight">
                      {config.name}
                    </p>
                    <p className="text-xs text-white/90">{config.pemdaName}</p>
                  </div>
                </div>
                <p className="text-xs sm:text-sm font-semibold tracking-wide text-white/95">
                  Visi, Misi & Tata Nilai Layanan
                </p>
              </div>

              {/* Centerpiece Monumental Visi */}
              <div className="px-5 sm:px-10 py-8 sm:py-11 text-center bg-white border-b border-slate-200">
                <p
                  className="text-xs sm:text-sm font-bold tracking-wide"
                  style={{ color: config.primaryColor }}
                >
                  Visi {config.name}
                </p>
                <div
                  className="w-16 h-0.5 mx-auto my-3 rounded-full"
                  style={{ backgroundColor: config.accentColor }}
                  aria-hidden="true"
                />
                <blockquote className="text-xl sm:text-3xl lg:text-[2.1rem] font-display font-extrabold text-slate-950 leading-snug tracking-tight max-w-4xl mx-auto text-balance">
                  &ldquo;{config.vision}&rdquo;
                </blockquote>
              </div>

              {/* Baliho Misi Grid */}
              <div
                className="px-5 sm:px-10 py-7 sm:py-9 space-y-5"
                style={{ backgroundColor: surface.subtleBg }}
              >
                <div className="text-center space-y-1">
                  <h2 className="text-base sm:text-lg font-display font-bold text-slate-900">
                    Misi Pelayanan Kesehatan Masyarakat
                  </h2>
                  <p className="text-xs text-slate-600">
                    Komitmen pelaksanaan program kesehatan primer untuk seluruh masyarakat
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(config.missions || []).map((mission, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex items-start gap-4"
                    >
                      <span
                        className="font-mono-tabular text-lg sm:text-xl font-extrabold shrink-0 leading-none pt-0.5"
                        style={{ color: config.primaryColor }}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <p className="text-sm sm:text-base font-semibold text-slate-800 leading-relaxed">
                        {mission}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Baliho Bottom Motto Ribbon */}
              {config.motto && (
                <div
                  className="px-5 sm:px-8 py-4 text-white text-center"
                  style={{ backgroundColor: config.accentColor }}
                >
                  <p className="text-sm sm:text-base font-display font-bold tracking-tight">
                    Motto Layanan: {config.motto}
                  </p>
                </div>
              )}
            </div>
          </section>
        );

      case 'profil':
        return (
          <section
            key="profil"
            id="profil"
            className={`max-w-6xl mx-auto px-4 sm:px-6 ${sectionPadClass} border-b border-slate-200/80`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-1 rounded-full shrink-0"
                    style={{ backgroundColor: config.primaryColor }}
                    aria-hidden="true"
                  />
                  <p className="text-xs font-bold tracking-wide text-slate-600">
                    Profil & Jaringan Wilayah Kerja
                  </p>
                </div>
                <h2 className="text-2xl sm:text-3xl lg:text-[2rem] font-display font-extrabold text-slate-950 tracking-tight text-balance">
                  <span style={{ color: config.primaryColor }}>Integrasi Layanan Primer</span> untuk Seluruh Siklus Hidup
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  {config.name} melayani masyarakat di {config.district} melalui pendekatan klaster
                  Integrasi Layanan Primer (ILP) yang menjangkau fasilitas induk hingga jaringan desa.
                </p>

                <div className="pt-4 space-y-4 border-t border-slate-200">
                  {config.networkUnits.map((unit) => (
                    <div
                      key={unit.type}
                      className="flex items-baseline justify-between gap-4 pb-3 border-b border-slate-100 last:border-b-0"
                    >
                      <div>
                        <p className="text-sm font-display font-semibold text-slate-900">{unit.type}</p>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{unit.details}</p>
                      </div>
                      <span
                        className="font-mono-tabular text-xl font-bold shrink-0"
                        style={{ color: config.primaryColor }}
                      >
                        {unit.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {config.ilpClusters.map((cluster, index) => {
                  const clusterColor = isColorful
                    ? CLUSTER_ACCENT_COLORS[index % CLUSTER_ACCENT_COLORS.length]
                    : config.primaryColor;
                  return (
                    <div
                      key={cluster.code}
                      className={`rounded-xl border border-slate-200 overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 ${
                        index === config.ilpClusters.length - 1 ? 'sm:col-span-2' : ''
                      }`}
                      style={{ backgroundColor: surface.cardBg }}
                    >
                      {isColorful && (
                        <div className="h-1.5 w-full" style={{ backgroundColor: clusterColor }} aria-hidden="true" />
                      )}
                      <div className="p-5">
                        <p
                          className="font-mono-tabular text-xs font-bold"
                          style={{ color: clusterColor }}
                        >
                          {cluster.code}
                        </p>
                        <h3 className="text-base font-display font-bold text-slate-900 mt-1">
                          {cluster.name}
                        </h3>
                        <p className="text-sm text-slate-600 mt-2 leading-relaxed">{cluster.focus}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'pimpinan':
        if (leadership.length === 0) return null;
        return (
          <section
            key="pimpinan"
            id="pimpinan"
            className={`max-w-6xl mx-auto px-4 sm:px-6 ${sectionPadClass} border-b border-slate-200/80`}
          >
            <div className="space-y-2.5 max-w-3xl mb-8">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-7 h-1 rounded-full shrink-0"
                  style={{ backgroundColor: config.accentColor }}
                  aria-hidden="true"
                />
                <p className="text-xs font-bold tracking-wide text-slate-600">{config.pemdaName}</p>
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-[2rem] font-display font-extrabold text-slate-950 tracking-tight text-balance">
                Jajaran <span style={{ color: config.primaryColor }}>Pimpinan Daerah</span> hingga Kepala {config.name}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Susunan pimpinan penyelenggara layanan kesehatan masyarakat mulai dari kepala daerah,
                pimpinan dinas kesehatan, hingga pimpinan fasilitas tingkat pertama.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {leadership.map((official, idx) => {
                const badgeColor = isColorful
                  ? CLUSTER_ACCENT_COLORS[idx % CLUSTER_ACCENT_COLORS.length]
                  : config.primaryColor;
                return (
                  <article
                    key={official.id}
                    className="rounded-xl border border-slate-200 overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                    style={{ backgroundColor: surface.cardBg }}
                  >
                    {isColorful && (
                      <div className="h-1.5 w-full" style={{ backgroundColor: badgeColor }} aria-hidden="true" />
                    )}
                    <div className="aspect-[3/4] bg-slate-100 overflow-hidden border-b border-slate-100">
                      <SafeImage
                        src={official.photoUrl}
                        alt={`${official.role} — ${official.name}`}
                        className="w-full h-full object-cover object-top"
                        fallbackLabel={official.name}
                      />
                    </div>
                    <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold" style={{ color: badgeColor }}>
                          <span className="font-mono-tabular text-slate-400 mr-1.5">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {official.role}
                        </p>
                        <h3 className="text-base font-display font-bold text-slate-900 leading-snug">
                          {official.name}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{official.institution}</p>
                      </div>
                      {official.period && (
                        <p className="text-xs font-mono-tabular text-slate-500 pt-2.5 border-t border-slate-100">
                          Masa Jabatan {official.period}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );

      case 'jadwal':
        return (
          <section
            key="jadwal"
            id="jadwal"
            className={`max-w-6xl mx-auto px-4 sm:px-6 ${sectionPadClass} border-b border-slate-200/80`}
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-1 rounded-full shrink-0"
                    style={{ backgroundColor: isColorful ? '#059669' : config.primaryColor }}
                    aria-hidden="true"
                  />
                  <p className="text-xs font-bold tracking-wide text-slate-600">
                    Jadwal Pelayanan Publik
                  </p>
                </div>
                <h2 className="text-2xl sm:text-3xl lg:text-[2rem] font-display font-extrabold text-slate-950 tracking-tight text-balance">
                  Jadwal <span style={{ color: config.primaryColor }}>Poli & Layanan</span> per Klaster
                </h2>
                <p className="text-sm text-slate-600">
                  Informasi jam buka loket pendaftaran, layanan poliklinik, serta kesiapsiagaan UGD 24 jam.
                </p>
              </div>

              <div
                className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg border border-slate-200"
                style={{ backgroundColor: surface.subtleBg }}
                role="tablist"
                aria-label="Filter klaster jadwal pelayanan"
              >
                {uniqueClusters.map((cluster) => {
                  const active = clusterFilter === cluster;
                  return (
                    <button
                      key={cluster}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setClusterFilter(cluster)}
                      className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                        active
                          ? 'text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                      style={active ? { backgroundColor: config.primaryColor } : undefined}
                    >
                      {cluster}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredSchedules.length === 0 ? (
              <div className="rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600 bg-white">
                Belum ada jadwal layanan pada klaster yang dipilih.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredSchedules.map((item, idx) => {
                  const cardColor = isColorful
                    ? CLUSTER_ACCENT_COLORS[idx % CLUSTER_ACCENT_COLORS.length]
                    : config.primaryColor;
                  return (
                    <article
                      key={item.id}
                      className="rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                      style={{ backgroundColor: surface.cardBg }}
                    >
                      {isColorful && (
                        <div className="h-1.5 w-full" style={{ backgroundColor: cardColor }} aria-hidden="true" />
                      )}
                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-semibold" style={{ color: cardColor }}>
                              {item.cluster}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                              <CheckCircle2
                                className="w-3.5 h-3.5 shrink-0"
                                style={{
                                  color:
                                    item.status === 'Siaga 24 Jam'
                                      ? config.accentColor
                                      : config.primaryColor,
                                }}
                                aria-hidden="true"
                              />
                              <span>{item.status}</span>
                            </span>
                          </div>

                          <h3 className="text-lg font-display font-bold text-slate-900 leading-snug">
                            {item.poliName}
                          </h3>

                          <div className="space-y-1.5 pt-1 text-sm text-slate-700 border-t border-slate-100">
                            <p className="flex items-center justify-between gap-2 pt-2">
                              <span className="text-slate-500">Hari</span>
                              <span className="font-medium text-slate-900 text-right">{item.days}</span>
                            </p>
                            <p className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">Jam</span>
                              <span className="font-mono-tabular font-semibold text-slate-900 text-right">
                                {item.hours}
                              </span>
                            </p>
                            <p className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">Lokasi</span>
                              <span className="text-slate-800 text-right">{item.location}</span>
                            </p>
                          </div>
                        </div>

                        {item.notes && (
                          <p className="text-xs text-slate-600 leading-relaxed pt-3 border-t border-slate-100">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );

      case 'kegiatan':
        return (
          <section
            key="kegiatan"
            id="kegiatan"
            className={`max-w-6xl mx-auto px-4 sm:px-6 ${sectionPadClass} border-b border-slate-200/80`}
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-1 rounded-full shrink-0"
                    style={{ backgroundColor: isColorful ? '#D97706' : config.accentColor }}
                    aria-hidden="true"
                  />
                  <p className="text-xs font-bold tracking-wide text-slate-600">
                    Transparansi & Publikasi Kegiatan
                  </p>
                </div>
                <h2 className="text-2xl sm:text-3xl lg:text-[2rem] font-display font-extrabold text-slate-950 tracking-tight text-balance">
                  Berita & <span style={{ color: config.accentColor }}>Dokumentasi Kegiatan</span> Puskesmas
                </h2>
                <p className="text-sm text-slate-600">
                  Publikasi kegiatan lapangan yang mematuhi standar privasi warga tanpa menampilkan identitas pasien.
                </p>
              </div>

              <div
                className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg border border-slate-200"
                style={{ backgroundColor: surface.subtleBg }}
                role="tablist"
                aria-label="Filter kategori berita kegiatan"
              >
                {newsCategories.map((cat) => {
                  const active = newsCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setNewsCategory(cat)}
                      className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                        active
                          ? 'text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                      style={active ? { backgroundColor: config.accentColor } : undefined}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredNews.length === 0 ? (
              <div className="rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600 bg-white">
                Belum ada publikasi kegiatan pada kategori ini.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredNews.map((article, idx) => {
                  const isLead = idx === 0 && filteredNews.length >= 2;
                  const catHex = isColorful
                    ? NEWS_ACCENT_COLORS[article.category] || config.primaryColor
                    : config.primaryColor;
                  return (
                    <article
                      key={article.id}
                      className={`rounded-xl border border-slate-200 overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 ${
                        isLead ? 'md:col-span-2 lg:col-span-2 lg:flex-row' : ''
                      }`}
                      style={{ backgroundColor: surface.cardBg }}
                    >
                      <div
                        className={`overflow-hidden bg-slate-100 shrink-0 ${
                          isLead ? 'lg:w-1/2 aspect-[4/3] lg:aspect-auto' : 'aspect-[4/3]'
                        }`}
                      >
                        <SafeImage
                          src={article.imageUrl}
                          alt={article.imageCaption || article.title}
                          className="w-full h-full object-cover"
                          fallbackLabel={article.title}
                        />
                      </div>

                      <div className="p-5 sm:p-6 flex flex-col justify-between gap-4 flex-1">
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-bold" style={{ color: catHex }}>
                              {article.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <time dateTime={article.publishedDate} className="font-mono-tabular">
                              {formatDateId(article.publishedDate)}
                            </time>
                          </div>

                          <h3
                            className={`font-display font-bold text-slate-900 leading-snug ${
                              isLead ? 'text-xl sm:text-2xl' : 'text-lg'
                            }`}
                          >
                            {article.title}
                          </h3>

                          <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                            {article.summary}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                          <span className="text-xs text-slate-500 truncate">{article.location}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedNews(article)}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline underline-offset-4 whitespace-nowrap shrink-0 min-h-[40px]"
                            style={{ color: catHex }}
                          >
                            <span>Baca Laporan</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );

      case 'edukasi':
        return (
          <section
            key="edukasi"
            id="edukasi"
            className={`max-w-6xl mx-auto px-4 sm:px-6 ${sectionPadClass} border-b border-slate-200/80`}
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-1 rounded-full shrink-0"
                    style={{ backgroundColor: isColorful ? '#E11D48' : config.accentColor }}
                    aria-hidden="true"
                  />
                  <p className="text-xs font-bold tracking-wide text-slate-600">
                    Promosi Kesehatan & Video Edukasi (Maks. 10 Menit)
                  </p>
                </div>
                <h2 className="text-2xl sm:text-3xl lg:text-[2rem] font-display font-extrabold text-slate-950 tracking-tight text-balance">
                  <span style={{ color: config.primaryColor }}>Edukasi Kesehatan</span> & Video Singkat Masyarakat
                </h2>
                <p className="text-sm text-slate-600">
                  Panduan bacaan maupun video penyuluhan via YouTube dan Google Drive berdurasi hingga
                  10 menit untuk keluarga di wilayah {config.name}.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div
                  className="flex flex-wrap items-center gap-1 p-1 rounded-lg border border-slate-200 w-fit"
                  style={{ backgroundColor: surface.subtleBg }}
                  role="tablist"
                  aria-label="Filter format edukasi"
                >
                  {(['Semua', 'Video', 'Artikel'] as const).map((fmt) => {
                    const active = eduFormatFilter === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setEduFormatFilter(fmt)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                          active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {fmt === 'Video' ? 'Video YouTube/Drive' : fmt === 'Artikel' ? 'Bacaan' : 'Semua'}
                      </button>
                    );
                  })}
                </div>

                <div
                  className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg border border-slate-200"
                  style={{ backgroundColor: surface.subtleBg }}
                  role="tablist"
                  aria-label="Filter topik edukasi kesehatan"
                >
                  {eduTopics.map((topic) => {
                    const active = eduTopic === topic;
                    return (
                      <button
                        key={topic}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setEduTopic(topic)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                          active
                            ? 'text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        style={active ? { backgroundColor: config.primaryColor } : undefined}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {filteredEdu.length === 0 ? (
              <div className="rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600 bg-white">
                Belum ada materi edukasi pada filter topik atau format ini.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {filteredEdu.map((edu) => {
                  const isVideo = Boolean(edu.videoEmbedUrl || edu.videoUrl);
                  const eduColor = isColorful
                    ? EDU_ACCENT_COLORS[edu.topic] || config.accentColor
                    : config.accentColor;
                  return (
                    <article
                      key={edu.id}
                      className="rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                      style={{ backgroundColor: surface.cardBg }}
                    >
                      <div>
                        {isColorful && (
                          <div className="h-1.5 w-full" style={{ backgroundColor: eduColor }} aria-hidden="true" />
                        )}
                        <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                          <SafeImage
                            src={edu.imageUrl}
                            alt={edu.title}
                            className="w-full h-full object-cover"
                            fallbackLabel={edu.title}
                          />
                          {isVideo && (
                            <button
                              type="button"
                              onClick={() => setSelectedEdu(edu)}
                              className="absolute inset-0 flex items-center justify-center bg-slate-950/35 hover:bg-slate-950/45 transition-colors"
                              aria-label={`Putar video ${edu.title}`}
                            >
                              <span
                                className="w-14 h-14 rounded-full flex items-center justify-center text-white shadow-md"
                                style={{ backgroundColor: eduColor }}
                              >
                                <Play className="w-6 h-6 ml-0.5" />
                              </span>
                            </button>
                          )}
                        </div>
                        <div className="p-5 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-bold" style={{ color: eduColor }}>
                              {edu.topic}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              {isVideo && <Video className="w-3.5 h-3.5" aria-hidden="true" />}
                              {edu.readTime}
                            </span>
                          </div>
                          <h3 className="text-lg font-display font-bold text-slate-900 leading-snug">
                            {edu.title}
                          </h3>
                          <p className="text-sm text-slate-600 leading-relaxed">{edu.summary}</p>
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-2">
                        <button
                          type="button"
                          onClick={() => setSelectedEdu(edu)}
                          className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors min-h-[44px] inline-flex items-center justify-center gap-2"
                          style={
                            isVideo
                              ? { backgroundColor: eduColor, color: '#FFFFFF' }
                              : {
                                  border: '1px solid #E2E8F0',
                                  color: '#1E293B',
                                  backgroundColor: '#FFFFFF',
                                }
                          }
                        >
                          {isVideo && <Play className="w-4 h-4" aria-hidden="true" />}
                          <span>{isVideo ? 'Putar Video & Panduan' : 'Lihat Poin Panduan'}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );

      case 'dokumen':
        return (
          <PublicDocumentsSection
            key="dokumen"
            documents={documents}
            paymentAccounts={config.paymentAccounts}
            primaryColor={config.primaryColor}
            accentColor={config.accentColor}
            cardBg={surface.cardBg}
            subtleBg={surface.subtleBg}
            puskesmasName={config.name}
            layoutModel={layoutModel}
            onDocumentsChanged={onRefreshPortal}
          />
        );

      case 'kontak':
        return (
          <section key="kontak" id="kontak" className={`max-w-6xl mx-auto px-4 sm:px-6 ${sectionPadClass}`}>
            <GoogleMapsVisitorGuide
              facilityName={config.name}
              address={config.address}
              emergencyPhone={config.emergencyPhone}
              location={config.facilityLocation}
              primaryColor={config.primaryColor}
              accentColor={config.accentColor}
              cardBg={surface.cardBg}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              {/* Left: Location & Contact Info */}
              <div className="lg:col-span-5 space-y-6">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-7 h-1 rounded-full shrink-0"
                      style={{ backgroundColor: config.primaryColor }}
                      aria-hidden="true"
                    />
                    <p className="text-xs font-bold tracking-wide text-slate-600">
                      Kontak & Lokasi Fasilitas
                    </p>
                  </div>
                  <h2 className="text-2xl sm:text-3xl lg:text-[2rem] font-display font-extrabold text-slate-950 tracking-tight text-balance">
                    Hubungi & Kunjungi <span style={{ color: config.primaryColor }}>{config.name}</span>
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Untuk kondisi gawat darurat medis, silakan datang langsung ke Unit Gawat Darurat (UGD)
                    yang bersiaga 24 jam atau hubungi nomor darurat resmi.
                  </p>
                </div>

                <div
                  className="rounded-xl border border-slate-200 p-5 space-y-4"
                  style={{ backgroundColor: surface.cardBg }}
                >
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 shrink-0 mt-0.5" style={{ color: config.primaryColor }} aria-hidden="true" />
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-500">Alamat Puskesmas</p>
                      <p className="text-sm text-slate-900 leading-relaxed">{config.address}</p>
                      {hasFacilityCoords && directGoogleMapsUrl && facilityLoc?.latitude != null && facilityLoc?.longitude != null && (
                        <div className="pt-1 space-y-2">
                          <p className="text-[11px] font-mono-tabular text-slate-500">
                            Koordinat: {formatCoordinates(facilityLoc.latitude, facilityLoc.longitude)}
                          </p>
                          <a
                            href={directGoogleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-slate-900 bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 rounded-lg shadow-xs transition-colors"
                          >
                            <GoogleMapsPinLogo className="w-4 h-4 shrink-0" />
                            <span>Arahkan ke Google Maps</span>
                            <ExternalLink className="w-3 h-3 text-slate-500" aria-hidden="true" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
                    <PhoneCall className="w-5 h-5 shrink-0 mt-0.5" style={{ color: config.primaryColor }} aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-500">Informasi & UGD 24 Jam</p>
                      <p className="text-sm text-slate-900 font-mono-tabular">
                        Informasi Loket: {config.phone}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 font-mono-tabular">
                        UGD Darurat: {config.emergencyPhone}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
                    <Clock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: config.primaryColor }} aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold text-slate-500">Jam Operasional</p>
                      <p className="text-sm text-slate-900 mt-0.5">{config.operatingHoursSummary}</p>
                      <p className="text-xs text-slate-500 mt-1">Email resmi: {config.email}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Kotak Saran Puskesmas (with Visual Asset & Privacy-Safe Form) */}
              <div className="lg:col-span-7 space-y-6">
                <div
                  id="kotak-saran"
                  className="rounded-xl border border-slate-200 p-6 sm:p-8 space-y-6"
                  style={{ backgroundColor: surface.cardBg }}
                >
                  {/* Kotak Saran Visual Header */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center pb-6 border-b border-slate-100">
                    <div className="sm:col-span-5">
                      <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                        <SafeImage
                          src={config.suggestionBoxImageUrl || DEFAULT_KOTAK_SARAN_IMAGE}
                          alt={`Kotak Saran resmi ${config.name}`}
                          className="w-full h-full object-cover"
                          fallbackLabel="Kotak Saran Puskesmas"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-7 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: config.primaryColor }}>
                        <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Kotak Saran Digital & Terintegrasi</span>
                      </div>
                      <h3 className="text-xl font-display font-bold text-slate-900">
                        Sampaikan Masukan untuk Mutu Layanan
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Setiap masukan yang masuk langsung diteruskan kepada tim manajemen mutu{' '}
                        {config.name} untuk ditinjau dan ditindaklanjuti secara berkala.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 leading-relaxed">
                    <ShieldCheck
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: config.primaryColor }}
                      aria-hidden="true"
                    />
                    <span>
                      <strong>Perlindungan Privasi Pasien:</strong> Kotak Saran hanya untuk masukan
                      mutu layanan, fasilitas, jadwal, atau pertanyaan umum.{' '}
                      <strong>Jangan mencantumkan</strong> NIK, nomor rekam medis, nomor BPJS, alamat
                      rumah detail, nomor HP pribadi, atau keluhan medis rahasia.
                    </span>
                  </div>

                  <form onSubmit={handleInquirySubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="senderAlias"
                          className="block text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          Inisial / Nama Panggilan (Opsional)
                        </label>
                        <input
                          id="senderAlias"
                          type="text"
                          maxLength={60}
                          value={senderAlias}
                          onChange={(e) => setSenderAlias(e.target.value)}
                          placeholder="Mis. Warga Ranteuma (boleh kosong)"
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="inquiryTopic"
                          className="block text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          Kategori Kotak Saran
                        </label>
                        <select
                          id="inquiryTopic"
                          value={inquiryTopic}
                          onChange={(e) => setInquiryTopic(e.target.value as SuggestionTopic)}
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                        >
                          <option value="Pelayanan Loket & Antrean">Pelayanan Loket & Antrean</option>
                          <option value="Poli & Tenaga Kesehatan">Poli & Tenaga Kesehatan</option>
                          <option value="Kebersihan & Fasilitas">Kebersihan & Fasilitas</option>
                          <option value="Jadwal Layanan">Jadwal Layanan</option>
                          <option value="Alur Pendaftaran">Alur Pendaftaran</option>
                          <option value="Informasi Program">Informasi Program</option>
                          <option value="Saran Umum">Saran Umum</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Penilaian Kepuasan Layanan (Opsional)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {(['Sangat Puas', 'Puas', 'Cukup', 'Perlu Perbaikan'] as SatisfactionLevel[]).map(
                          (lvl) => {
                            const active = satisfaction === lvl;
                            return (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => setSatisfaction(active ? '' : lvl)}
                                className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors min-h-[38px] ${
                                  active
                                    ? 'text-white border-transparent'
                                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                                }`}
                                style={active ? { backgroundColor: config.primaryColor } : undefined}
                              >
                                {lvl}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="inquiryMessage"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Isi Saran atau Pertanyaan
                      </label>
                      <textarea
                        id="inquiryMessage"
                        rows={4}
                        required
                        minLength={10}
                        maxLength={600}
                        value={inquiryMessage}
                        onChange={(e) => setInquiryMessage(e.target.value)}
                        placeholder="Tuliskan saran peningkatan layanan, fasilitas, atau pertanyaan umum tanpa mencantumkan data pribadi pasien..."
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                      />
                    </div>

                    {inquiryFeedback && (
                      <div
                        role="status"
                        className={`p-3.5 rounded-lg border text-sm space-y-1 ${
                          inquiryFeedback.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}
                      >
                        <p>{inquiryFeedback.text}</p>
                        {inquiryFeedback.ticketCode && (
                          <p className="text-xs font-mono-tabular font-semibold">
                            Kode Referensi Kotak Saran: {inquiryFeedback.ticketCode}
                          </p>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={inquirySubmitting}
                      className="w-full sm:w-auto px-6 py-3 text-sm font-semibold text-white rounded-lg min-h-[44px] transition-opacity hover:opacity-90 disabled:opacity-60"
                      style={{ backgroundColor: config.primaryColor }}
                    >
                      {inquirySubmitting ? 'Mengirim ke Kotak Saran...' : 'Masukkan ke Kotak Saran'}
                    </button>
                  </form>
                </div>

                {/* Ticket Status & Official Response Lookup */}
                <div
                  className="rounded-xl border border-slate-200 p-6 space-y-4"
                  style={{ backgroundColor: surface.cardBg }}
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-500">
                      Lacak Masukan Anda
                    </p>
                    <h3 className="text-base font-display font-bold text-slate-900">
                      Cek Konfirmasi & Tanggapan Petugas via Kode Tiket
                    </h3>
                    <p className="text-xs text-slate-600">
                      Masukkan kode tiket Kotak Saran (contoh:{' '}
                      <span className="font-mono-tabular font-semibold">KS-2026-1101</span>) untuk
                      melihat status penanganan atau jawaban resmi petugas.
                    </p>
                  </div>

                  <form onSubmit={handleLookupTicket} className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={lookupCode}
                        onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                        placeholder="Masukkan kode tiket (mis. KS-2026-1101)"
                        maxLength={24}
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 min-h-[44px]"
                        aria-label="Kode tiket Kotak Saran"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={lookupLoading || !lookupCode.trim()}
                      className="px-5 py-2.5 text-sm font-semibold text-white rounded-lg min-h-[44px] whitespace-nowrap shrink-0 disabled:opacity-60"
                      style={{ backgroundColor: config.accentColor }}
                    >
                      {lookupLoading ? 'Memeriksa...' : 'Cek Status Tiket'}
                    </button>
                  </form>

                  {lookupError && (
                    <div role="alert" className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-900">
                      {lookupError}
                    </div>
                  )}

                  {lookupResult && (
                    <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular font-bold text-slate-900">
                            {lookupResult.ticketCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{lookupResult.topic}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0"
                            style={{
                              color:
                                lookupResult.status === 'Selesai'
                                  ? config.primaryColor
                                  : config.accentColor,
                            }}
                            aria-hidden="true"
                          />
                          <span>{lookupResult.status}</span>
                        </span>
                      </div>

                      <p className="text-sm text-slate-800 leading-relaxed">
                        &ldquo;{lookupResult.message}&rdquo;
                      </p>

                      {lookupResult.officialResponse ? (
                        <div className="p-3.5 rounded-lg bg-white border border-slate-200 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-slate-900">
                              Konfirmasi & Tanggapan Petugas
                            </span>
                            {lookupResult.respondedAt && (
                              <span className="font-mono-tabular">
                                {formatDateId(lookupResult.respondedAt.slice(0, 10))}
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                            {lookupResult.officialResponse}
                          </p>
                          {lookupResult.improvementImageUrl && (
                            <div className="aspect-[16/9] max-w-sm rounded-lg overflow-hidden border border-slate-200 bg-slate-100 mt-2">
                              <SafeImage
                                src={lookupResult.improvementImageUrl}
                                alt={`Dokumentasi hasil perbaikan ${lookupResult.ticketCode}`}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600 italic">
                          Masukan Anda telah tercatat dan sedang menunggu peninjauan serta tanggapan resmi petugas.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Published Anonymized Follow-ups */}
                <div
                  className="rounded-xl border border-slate-200 p-6 space-y-4"
                  style={{ backgroundColor: surface.cardBg }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-500">
                        Transparansi Mutu Layanan
                      </p>
                      <h3 className="text-base font-display font-bold text-slate-900">
                        Konfirmasi Hasil Perbaikan & Tanggapan Petugas
                      </h3>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-1 p-1 rounded-lg border border-slate-200"
                      style={{ backgroundColor: surface.subtleBg }}
                      role="tablist"
                      aria-label="Filter status tindak lanjut"
                    >
                      {(['Semua', 'Selesai', 'Sedang Ditindaklanjuti'] as const).map((tab) => {
                        const active = followupFilter === tab;
                        return (
                          <button
                            key={tab}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setFollowupFilter(tab)}
                            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {filteredFollowups.length === 0 ? (
                    <p className="text-sm text-slate-600 py-4">
                      Belum ada konfirmasi hasil perbaikan yang dipublikasikan untuk kategori status ini.
                    </p>
                  ) : (
                    <div className="space-y-4 divide-y divide-slate-100">
                      {filteredFollowups.slice(0, 6).map((item) => (
                        <article key={item.id} className="pt-4 first:pt-0 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-tabular font-semibold text-slate-800">
                                {item.ticketCode}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{item.topic}</span>
                              {item.respondedAt && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-tabular">
                                    Ditanggapi {formatDateId(item.respondedAt.slice(0, 10))}
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                              <CheckCircle2
                                className="w-3.5 h-3.5 shrink-0"
                                style={{
                                  color:
                                    item.status === 'Selesai' || item.status === 'Ditinjau'
                                      ? config.primaryColor
                                      : config.accentColor,
                                }}
                                aria-hidden="true"
                              />
                              <span>{item.status}</span>
                            </span>
                          </div>

                          <p className="text-sm text-slate-700 leading-relaxed">
                            &ldquo;{item.message}&rdquo;
                          </p>

                          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2.5">
                            <p className="text-xs text-slate-700 leading-relaxed">
                              <span className="font-semibold text-slate-900">
                                Konfirmasi Petugas:{' '}
                              </span>
                              {item.officialResponse}
                            </p>
                            {item.improvementImageUrl && (
                              <div className="aspect-[16/9] max-w-sm rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                                <SafeImage
                                  src={item.improvementImageUrl}
                                  alt={`Bukti perbaikan ${item.ticketCode}`}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
    }
  }

  const facilityLoc = config.facilityLocation;
  const hasFacilityCoords = isValidLatLng(facilityLoc?.latitude, facilityLoc?.longitude);
  const directGoogleMapsUrl =
    hasFacilityCoords && facilityLoc?.latitude != null && facilityLoc?.longitude != null
      ? buildGoogleMapsDirectionsUrl({
          destLat: facilityLoc.latitude,
          destLng: facilityLoc.longitude,
        })
      : null;

  const activeDisplayFont = FONT_DISPLAY_MAP[headingStyle] || FONT_DISPLAY_MAP['jakarta-modern'];
  const quickModules: {
    label: string;
    desc: string;
    href?: string;
    external?: boolean;
    onClick?: () => void;
    color: string;
    softBg: string;
    softBorder: string;
    icon: typeof CalendarClock;
    customIcon?: React.ReactNode;
  }[] = [
    {
      label: 'Jadwal Poli & ILP',
      desc: 'Cek jam buka layanan',
      href: '#jadwal',
      color: '#0D9488',
      softBg: '#F0FDFA',
      softBorder: '#99F6E4',
      icon: CalendarClock,
    },
    {
      label: 'Alur Pelayanan',
      desc: 'Langkah daftar pasien',
      onClick: () => setAlurOpen(true),
      color: '#0284C7',
      softBg: '#F0F9FF',
      softBorder: '#BAE6FD',
      icon: Stethoscope,
    },
    {
      label: 'Edukasi & Video',
      desc: 'YouTube / Drive ≤ 10m',
      href: '#edukasi',
      color: '#E11D48',
      softBg: '#FFF1F2',
      softBorder: '#FECDD3',
      icon: BookOpen,
    },
    {
      label: 'Dokumen & Template',
      desc: 'Gratis & berbayar resmi',
      href: '#dokumen',
      color: '#4F46E5',
      softBg: '#EEF2FF',
      softBorder: '#C7D2FE',
      icon: FileText,
    },
    {
      label: 'Kotak Saran',
      desc: 'Sampaikan aspirasi',
      href: '#kotak-saran',
      color: '#D97706',
      softBg: '#FFFBEB',
      softBorder: '#FDE68A',
      icon: MessageSquare,
    },
    {
      label: 'Google Maps',
      desc: hasFacilityCoords ? 'Arahkan ke lokasi' : 'Peta & rute kunjungan',
      href: directGoogleMapsUrl || '#lokasi-puskesmas',
      external: Boolean(directGoogleMapsUrl),
      color: '#1A73E8',
      softBg: '#EFF6FF',
      softBorder: '#BFDBFE',
      icon: MapPin,
      customIcon: <GoogleMapsPinLogo className="w-6 h-6" />,
    },
  ];

  const isBannerHero = layoutModel !== 'editorial-instansi';

  return (
    <div
      className="min-h-screen flex flex-col text-slate-900"
      style={
        {
          '--pk-primary': config.primaryColor,
          '--pk-accent': config.accentColor,
          '--pk-bg': surface.pageBg,
          '--pk-surface': surface.cardBg,
          '--pk-font-display': activeDisplayFont,
          backgroundColor: surface.pageBg,
        } as React.CSSProperties
      }
    >
      <PublicHeader
        config={config}
        activeSection={activeSection}
        notifications={notifications}
        unreadIds={unreadNotificationIds}
        onMarkAllRead={onMarkAllNotificationsRead}
        onSelectNotification={onSelectNotification}
        onNavigateAdmin={onNavigateAdmin}
      />

      <main className="flex-1">
        {/* HERO SECTION (Halaman Pertama Atraktif, Aktif & Berwarna) */}
        <section
          id="beranda"
          className={`relative overflow-hidden border-b border-slate-200/90 ${
            isBannerHero ? 'text-white' : 'bg-white text-slate-900'
          }`}
          style={
            isBannerHero
              ? {
                  background: `radial-gradient(circle at 12% 18%, rgba(245, 158, 11, 0.24) 0%, transparent 42%), radial-gradient(circle at 88% 20%, rgba(56, 189, 248, 0.28) 0%, transparent 45%), linear-gradient(125deg, #0B1F33 0%, ${config.primaryColor} 52%, #0284C7 100%)`,
                }
              : { backgroundColor: '#FFFFFF' }
          }
        >
          <div className={`max-w-7xl mx-auto px-4 sm:px-6 ${isCompact ? 'py-7 sm:py-9' : 'py-10 sm:py-14'}`}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                <div
                  className={`inline-flex w-fit items-center gap-2.5 px-3 py-1.5 rounded-lg border text-xs font-semibold tracking-wide ${
                    isBannerHero
                      ? 'bg-white/12 border-white/25 text-white backdrop-blur-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <PemdaMark
                    pemdaLogoUrl={config.pemdaLogoUrl}
                    accentColor={config.accentColor}
                    pemdaName={config.pemdaName}
                    size="sm"
                  />
                  <span>
                    {config.pemdaName} · {config.district}
                  </span>
                </div>

                <h1
                  className={`font-display font-extrabold tracking-tight leading-[1.08] text-balance ${
                    isBannerHero ? 'text-white' : 'text-slate-950'
                  }`}
                  style={{ fontSize: 'clamp(2.15rem, 4vw, 3.4rem)' }}
                >
                  {isBannerHero ? (
                    <>
                      <span>Selamat Datang di </span>
                      <span className="text-amber-300">{config.name}</span>
                    </>
                  ) : (
                    <>
                      <span>{config.name.split(' ')[0]} </span>
                      <span style={{ color: config.primaryColor }}>
                        {config.name.split(' ').slice(1).join(' ') || 'Pelayanan Primer'}
                      </span>
                    </>
                  )}
                </h1>

                <p
                  className={`text-base sm:text-lg leading-relaxed max-w-xl ${
                    isBannerHero ? 'text-teal-50/95' : 'text-slate-600'
                  }`}
                >
                  {config.tagline}
                </p>

                {/* Sorotan Layanan Menarik Masyarakat */}
                {isBannerHero && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="rounded-xl bg-white/10 border border-white/20 px-3 py-2.5 backdrop-blur-sm">
                      <p className="text-[11px] font-bold text-amber-300 uppercase tracking-wide">
                        Layanan Primer
                      </p>
                      <p className="text-xs font-semibold text-white mt-0.5">
                        5 Klaster ILP &amp; UGD 24 Jam
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/10 border border-white/20 px-3 py-2.5 backdrop-blur-sm">
                      <p className="text-[11px] font-bold text-cyan-200 uppercase tracking-wide">
                        Edukasi Aktif
                      </p>
                      <p className="text-xs font-semibold text-white mt-0.5">
                        Artikel &amp; Video ≤ 10 Menit
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/10 border border-white/20 px-3 py-2.5 backdrop-blur-sm">
                      <p className="text-[11px] font-bold text-emerald-300 uppercase tracking-wide">
                        Produk Digital
                      </p>
                      <p className="text-xs font-semibold text-white mt-0.5">
                        PTP, Modul &amp; Template Kerja
                      </p>
                    </div>
                  </div>
                )}

                {/* Mobile-friendly vibrant action buttons (>= 44px touch targets) */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="#jadwal"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-extrabold rounded-xl min-h-[46px] transition-transform hover:-translate-y-0.5 whitespace-nowrap shadow-sm"
                    style={
                      isBannerHero
                        ? { backgroundColor: '#F59E0B', color: '#0B1F33' }
                        : { backgroundColor: config.primaryColor, color: '#FFFFFF' }
                    }
                  >
                    <span>Jadwal Pelayanan</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </a>

                  <a
                    href="#edukasi"
                    className={`inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold rounded-xl min-h-[46px] transition-transform hover:-translate-y-0.5 whitespace-nowrap ${
                      isBannerHero
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
                        : 'text-white bg-rose-600 hover:bg-rose-700'
                    }`}
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>Video &amp; Edukasi</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setAlurOpen(true)}
                    className={`inline-flex items-center justify-center px-4 py-3 text-sm font-semibold rounded-xl min-h-[46px] transition-colors whitespace-nowrap ${
                      isBannerHero
                        ? 'bg-white/15 text-white hover:bg-white/25 border border-white/30'
                        : 'text-slate-800 bg-white border border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Alur Pelayanan
                  </button>

                  <a
                    href={directGoogleMapsUrl || '#lokasi-puskesmas'}
                    target={directGoogleMapsUrl ? '_blank' : undefined}
                    rel={directGoogleMapsUrl ? 'noopener noreferrer' : undefined}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold rounded-xl min-h-[46px] transition-transform hover:-translate-y-0.5 whitespace-nowrap shadow-xs ${
                      isBannerHero
                        ? 'bg-white text-slate-900 hover:bg-slate-50 border border-white/80'
                        : 'text-slate-900 bg-white border-2 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <GoogleMapsPinLogo className="w-5 h-5 shrink-0" />
                    <span>Buka Google Maps</span>
                    {directGoogleMapsUrl && <ExternalLink className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />}
                  </a>

                  <a
                    href="#dokumen"
                    className={`inline-flex items-center justify-center px-3 py-3 text-sm font-semibold underline underline-offset-4 min-h-[46px] whitespace-nowrap ${
                      isBannerHero ? 'text-amber-200 hover:text-white' : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    Katalog Dokumen
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div
                  className={`relative h-64 sm:h-80 lg:h-full min-h-[290px] rounded-2xl overflow-hidden border-2 ${
                    isBannerHero ? 'border-white/30 shadow-xl' : 'border-slate-200'
                  } bg-slate-100`}
                >
                  <SafeImage
                    src={HERO_IMAGE_URL}
                    alt={`Gedung pelayanan utama ${config.name}`}
                    className="w-full h-full object-cover"
                    fallbackLabel={config.name}
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent p-4 text-white flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                        Terbuka Untuk Masyarakat
                      </p>
                      <p className="text-sm font-display font-bold">
                        {config.operatingHoursSummary}
                      </p>
                    </div>
                    <a
                      href="#kotak-saran"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 backdrop-blur-sm text-xs font-bold text-white border border-white/25 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Kotak Saran</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Active Colorful Quick-Module Navigation Cards */}
            {(isColorful || isCompact || isBannerHero) && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-8">
                {quickModules.map((mod) => {
                  const Icon = mod.icon;
                  const inner = (
                    <div
                      className="flex items-center gap-3 p-3.5 rounded-xl border border-t-4 text-slate-900 transition-transform duration-200 hover:-translate-y-1 hover:shadow-md h-full"
                      style={{
                        backgroundColor: mod.softBg,
                        borderColor: mod.softBorder,
                        borderTopColor: mod.color,
                      }}
                    >
                      {mod.customIcon ? (
                        <span className="w-10 h-10 rounded-lg flex items-center justify-center bg-white border border-slate-200 shrink-0 shadow-xs">
                          {mod.customIcon}
                        </span>
                      ) : (
                        <span
                          className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs"
                          style={{ backgroundColor: mod.color }}
                        >
                          <Icon className="w-5 h-5" aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0 text-left flex-1">
                        <p className="text-xs sm:text-sm font-display font-extrabold text-slate-900 truncate">
                          {mod.label}
                        </p>
                        <p className="text-[11px] font-medium text-slate-600 truncate">{mod.desc}</p>
                      </div>
                    </div>
                  );
                  return mod.onClick ? (
                    <button
                      key={mod.label}
                      type="button"
                      onClick={mod.onClick}
                      className="w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 rounded-xl"
                    >
                      {inner}
                    </button>
                  ) : (
                    <a
                      key={mod.label}
                      href={mod.href}
                      target={mod.external ? '_blank' : undefined}
                      rel={mod.external ? 'noopener noreferrer' : undefined}
                      className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      {inner}
                    </a>
                  );
                })}
              </div>
            )}

            {/* Operational Utility Strip (Full-Width 4-Column Row) */}
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8 pt-7 border-t ${
                isBannerHero ? 'border-white/20' : 'border-slate-200'
              }`}
            >
              <div className="space-y-1">
                <p className={`text-xs font-semibold ${isBannerHero ? 'text-teal-200' : 'text-slate-500'}`}>
                  Loket Rawat Jalan
                </p>
                <p className={`text-sm font-bold font-mono-tabular ${isBannerHero ? 'text-white' : 'text-slate-900'}`}>
                  Senin – Sabtu · 08:00 – 13:00 WITA
                </p>
              </div>
              <div className="space-y-1">
                <p className={`text-xs font-semibold ${isBannerHero ? 'text-amber-300' : 'text-slate-500'}`}>
                  Unit Gawat Darurat &amp; PONED
                </p>
                <p className={`text-sm font-bold font-mono-tabular ${isBannerHero ? 'text-white' : 'text-slate-900'}`}>
                  {config.emergencyPhone}
                </p>
              </div>
              <div className="space-y-1">
                <p className={`text-xs font-semibold ${isBannerHero ? 'text-sky-200' : 'text-slate-500'}`}>
                  Jaringan Wilayah Kerja
                </p>
                <p className={`text-sm font-bold font-mono-tabular ${isBannerHero ? 'text-white' : 'text-slate-900'}`}>
                  3 Pustu · 4 Poskesdes · 14 Posyandu
                </p>
              </div>
              <div className="space-y-1">
                <p className={`text-xs font-semibold ${isBannerHero ? 'text-emerald-200' : 'text-slate-500'}`}>
                  Standar Privasi Data
                </p>
                <p className={`text-sm font-bold ${isBannerHero ? 'text-white' : 'text-slate-900'}`}>
                  Tanpa publikasi identitas pasien
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* DYNAMIC ORDERED SECTIONS */}
        {config.sections
          .filter((sec) => sec.visible)
          .map((sec) => renderSection(sec.id))}
      </main>

      {/* QUIET INSTITUTIONAL FOOTER */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="flex items-center gap-2.5">
              <PemdaMark
                pemdaLogoUrl={config.pemdaLogoUrl}
                accentColor={config.accentColor}
                pemdaName={config.pemdaName}
              />
              <BrandMark
                logoUrl={config.logoUrl}
                primaryColor={config.primaryColor}
                name={config.name}
              />
              <div>
                <p className="font-display font-bold text-slate-900 leading-tight">{config.name}</p>
                <p className="text-xs text-slate-500">{config.pemdaName}</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {config.address} · Telp: {config.phone}
            </p>
            <p className="text-xs text-slate-500">
              Portal informasi publik resmi &amp; eksklusif UPTD Puskesmas Ranteuma ({config.district}). Aplikasi ini hanya digunakan oleh Puskesmas Ranteuma dan seluruh publikasi mematuhi perlindungan data pribadi pasien.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
            <a href="#profil" className="hover:text-slate-950">
              Profil
            </a>
            <a href="#jadwal" className="hover:text-slate-950">
              Jadwal
            </a>
            <a href="#kegiatan" className="hover:text-slate-950">
              Kegiatan
            </a>
            <a href="#edukasi" className="hover:text-slate-950">
              Edukasi
            </a>
            <a href="#dokumen" className="hover:text-slate-950">
              Dokumen
            </a>
            <a href="#lokasi-puskesmas" className="hover:text-slate-950">
              Lokasi Maps
            </a>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="text-slate-700 hover:text-slate-950 underline underline-offset-4"
            >
              Portal Petugas
            </button>
          </div>
        </div>
      </footer>

      {/* ALUR PELAYANAN MODAL */}
      <AlurPelayananModal
        open={alurOpen}
        onClose={() => setAlurOpen(false)}
        primaryColor={config.primaryColor}
        puskesmasName={config.name}
      />

      {/* ARTICLE READING MODAL */}
      {selectedNews && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedNews(null);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="news-modal-title"
        >
          <div className="w-full sm:max-w-2xl bg-white sm:rounded-xl rounded-t-xl border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold" style={{ color: config.primaryColor }}>
                  {selectedNews.category}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{formatDateId(selectedNews.publishedDate)}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="Tutup berita kegiatan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <h2 id="news-modal-title" className="text-xl sm:text-2xl font-display font-bold text-slate-900">
                {selectedNews.title}
              </h2>
              <p className="text-xs text-slate-500">Lokasi: {selectedNews.location}</p>

              {selectedNews.imageUrl && (
                <figure className="space-y-2">
                  <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                    <SafeImage
                      src={selectedNews.imageUrl}
                      alt={selectedNews.imageCaption || selectedNews.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {selectedNews.imageCaption && (
                    <figcaption className="text-xs text-slate-500 italic">
                      {selectedNews.imageCaption}
                    </figcaption>
                  )}
                </figure>
              )}

              <div className="space-y-3 text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                {selectedNews.content}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDUCATION DETAIL & SAFE VIDEO PLAYER MODAL */}
      {selectedEdu && (() => {
        const parsedVideo = parseVideoEmbedUrl(selectedEdu.videoUrl || selectedEdu.videoEmbedUrl || '');
        const hasValidVideo = parsedVideo.valid && Boolean(parsedVideo.embedUrl);
        return (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedEdu(null);
            }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edu-modal-title"
          >
            <div className="w-full sm:max-w-2xl bg-white sm:rounded-xl rounded-t-xl border border-slate-200 shadow-2xl max-h-[92vh] overflow-y-auto">
              <div className="sticky top-0 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 z-10">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold" style={{ color: config.accentColor }}>
                    {selectedEdu.topic}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedEdu.readTime}</span>
                  {hasValidVideo && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-teal-800">Maks. 10 Menit</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEdu(null)}
                  className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                  aria-label="Tutup panduan edukasi"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <h2 id="edu-modal-title" className="text-xl sm:text-2xl font-display font-bold text-slate-900">
                  {selectedEdu.title}
                </h2>

                {hasValidVideo && (
                  <div className="space-y-2">
                    <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                      <iframe
                        src={parsedVideo.embedUrl}
                        title={selectedEdu.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    </div>
                    {parsedVideo.canonicalUrl && (
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                        <span>
                          Sumber: {parsedVideo.platform === 'youtube' ? 'YouTube' : 'Google Drive'} · Durasi{' '}
                          {selectedEdu.durationMinutes || 5} menit
                        </span>
                        <a
                          href={parsedVideo.canonicalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold hover:underline"
                          style={{ color: config.primaryColor }}
                        >
                          <span>Buka di Tab Asli</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </div>
                )}

                <p className="text-sm text-slate-600 leading-relaxed">{selectedEdu.summary}</p>
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500">Langkah Praktis untuk Keluarga</p>
                  <ul className="space-y-3">
                    {selectedEdu.keyPoints.map((point, index) => (
                      <li key={index} className="flex items-start gap-3 text-sm text-slate-800 leading-relaxed">
                        <span
                          className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded text-white shrink-0 mt-0.5"
                          style={{ backgroundColor: config.accentColor }}
                        >
                          {index + 1}
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* REAL-TIME PUBLIC NOTIFICATION TOASTS */}
      <NotificationToastStack
        toasts={toasts}
        accentColor={config.accentColor}
        onDismiss={onDismissToast}
        onSelect={onSelectNotification}
      />
    </div>
  );
};
