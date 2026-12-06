import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, LayoutTemplate, Lock, Sparkles, Type, Upload } from 'lucide-react';
import type {
  HeadingStyle,
  SectionConfig,
  SiteConfig,
  SiteLayoutModel,
  SurfaceTheme,
} from '../types/puskesmas';
import { BrandMark, DEFAULT_BRAND_LOGO_URL, PemdaMark, SafeImage } from './BrandMark';

const DEFAULT_KOTAK_SARAN_IMAGE = '/src/assets/images/kotak_saran_puskesmas_1795692839830.jpg';

interface AdminCustomizerTabProps {
  config: SiteConfig;
  token: string;
  onConfigSaved: (updated: SiteConfig) => void;
  onUploadImage: (file: File) => Promise<string>;
}

const PRESET_PALETTES = [
  { name: 'Brand NEXACARE (Teal & Navy)', primary: '#0D9488', accent: '#0B1F33' },
  { name: 'Teal Medis Ranteuma', primary: '#0F766E', accent: '#0369A1' },
  { name: 'Biru Klinis Nusantara', primary: '#1D4ED8', accent: '#0F766E' },
  { name: 'Hijau Sehat Kemenkes', primary: '#15803D', accent: '#0D9488' },
  { name: 'Marun Toraja Elegan', primary: '#881337', accent: '#0F766E' },
  { name: 'Oranye Promkes Aktif', primary: '#C2410C', accent: '#0F766E' },
  { name: 'Indigo Layanan Primer', primary: '#4338CA', accent: '#0D9488' },
];

const LAYOUT_MODEL_OPTIONS: {
  id: SiteLayoutModel;
  name: string;
  desc: string;
  previewSwatches: string[];
}[] = [
  {
    id: 'modern-berwarna',
    name: 'Model 1 · Modern Aktif & Berwarna',
    desc: 'Menu cepat berwarna cerah, kartu modul dengan pita warna kategori, dan judul interaktif.',
    previewSwatches: ['#0F766E', '#0369A1', '#D97706', '#4338CA'],
  },
  {
    id: 'editorial-instansi',
    name: 'Model 2 · Instansi Resmi & Editorial',
    desc: 'Tata letak instansi pemerintah yang tenang, bersih, garis pemisah rapi, dan formal.',
    previewSwatches: ['#0F172A', '#334155', '#0F766E', '#E2E8F0'],
  },
  {
    id: 'sorotan-baliho',
    name: 'Model 3 · Sorotan Baliho & Informasi Cepat',
    desc: 'Hero berlatar penuh warna utama dengan penekanan Spanduk Visi-Misi dan tombol aksi cepat.',
    previewSwatches: ['#0F766E', '#0284C7', '#059669', '#F59E0B'],
  },
  {
    id: 'ringkas-seluler',
    name: 'Model 4 · Ringkas & Ramah Seluler',
    desc: 'Jarak antar bagian lebih padat dan efisien untuk akses cepat lewat layar HP warga.',
    previewSwatches: ['#0369A1', '#0D9488', '#6366F1', '#10B981'],
  },
];

const HEADING_STYLE_OPTIONS: {
  id: HeadingStyle;
  name: string;
  fontPreview: string;
  desc: string;
}[] = [
  {
    id: 'jakarta-modern',
    name: 'Modern Tegas (Plus Jakarta Sans)',
    fontPreview: "'Plus Jakarta Sans', sans-serif",
    desc: 'Proporsional, bersih, dan sangat jelas di layar HP maupun laptop.',
  },
  {
    id: 'serif-resmi',
    name: 'Editorial Klasik (Playfair Display)',
    fontPreview: "'Playfair Display', serif",
    desc: 'Berwibawa dan menonjolkan kesan publikasi resmi daerah.',
  },
  {
    id: 'outfit-dinamis',
    name: 'Dinamis Ramah Publik (Outfit)',
    fontPreview: "'Outfit', sans-serif",
    desc: 'Bulat modern dan energik untuk kampanye promosi kesehatan.',
  },
];

const SURFACE_OPTIONS: { id: SurfaceTheme; label: string; desc: string }[] = [
  { id: 'clean-alabaster', label: 'Alabaster Bersih', desc: 'Latar lembut #F8FAFC dengan kartu putih.' },
  { id: 'clinical-white', label: 'Putih Klinis', desc: 'Latar putih bersih #FFFFFF dengan kartu abu tipis.' },
  { id: 'warm-stone', label: 'Batu Hangat', desc: 'Nuansa hangat #F7F5F0 yang ramah dibaca lama.' },
];

export const AdminCustomizerTab: React.FC<AdminCustomizerTabProps> = ({
  config,
  token,
  onConfigSaved,
  onUploadImage,
}) => {
  const [draft, setDraft] = useState<SiteConfig>(config);
  const [missionsText, setMissionsText] = useState<string>((config.missions || []).join('\n'));
  const [saving, setSaving] = useState(false);
  const [uploadingPemdaLogo, setUploadingPemdaLogo] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBoxImg, setUploadingBoxImg] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setDraft(config);
    setMissionsText((config.missions || []).join('\n'));
  }, [config]);

  function moveSection(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= draft.sections.length) return;
    const next = [...draft.sections];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setDraft({ ...draft, sections: next });
  }

  function toggleSection(index: number) {
    const next: SectionConfig[] = draft.sections.map((sec, idx) =>
      idx === index ? { ...sec, visible: !sec.visible } : sec
    );
    setDraft({ ...draft, sections: next });
  }

  async function persistPartialConfig(nextConfig: SiteConfig, successText: string) {
    const parsedMissions = missionsText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    const payload: SiteConfig = {
      ...nextConfig,
      missions: parsedMissions.length > 0 ? parsedMissions : nextConfig.missions,
    };
    const res = await fetch('/api/admin/config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { config?: SiteConfig; error?: string };
    if (!res.ok || !json.config) {
      throw new Error(json.error || 'Gagal menyimpan pembaruan konfigurasi.');
    }
    setDraft(json.config);
    setMissionsText((json.config.missions || []).join('\n'));
    onConfigSaved(json.config);
    setFeedback({ type: 'success', text: successText });
  }

  async function handlePemdaLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploadingPemdaLogo(true);
    try {
      const url = await onUploadImage(file);
      const next = { ...draft, pemdaLogoUrl: url };
      setDraft(next);
      await persistPartialConfig(
        next,
        'Logo Pemda berhasil diunggah dan langsung diterapkan di situs publik.'
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah logo Pemda.',
      });
    } finally {
      setUploadingPemdaLogo(false);
      e.target.value = '';
    }
  }

  async function handleSavePemdaQuick() {
    setFeedback(null);
    setSaving(true);
    try {
      await persistPartialConfig(
        draft,
        'Logo & Nama Pemerintah Daerah (Pemda) berhasil diperbarui dan diterapkan.'
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan Logo Pemda.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPemdaLogo() {
    setFeedback(null);
    setSaving(true);
    try {
      const next = { ...draft, pemdaLogoUrl: '' };
      setDraft(next);
      await persistPartialConfig(next, 'Logo Pemda dikembalikan ke lambang perisai bawaan.');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mereset Logo Pemda.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploadingLogo(true);
    try {
      const url = await onUploadImage(file);
      setDraft((prev) => ({ ...prev, logoUrl: url }));
      setFeedback({
        type: 'success',
        text: 'Logo Puskesmas berhasil diunggah. Klik Simpan Perubahan untuk menerapkan.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah logo Puskesmas.',
      });
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  }

  async function handleBoxImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploadingBoxImg(true);
    try {
      const url = await onUploadImage(file);
      setDraft((prev) => ({ ...prev, suggestionBoxImageUrl: url }));
      setFeedback({
        type: 'success',
        text: 'Gambar Kotak Saran berhasil diunggah. Klik Simpan Perubahan untuk menerapkan.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah gambar Kotak Saran.',
      });
    } finally {
      setUploadingBoxImg(false);
      e.target.value = '';
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const parsedMissions = missionsText
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      const payload: SiteConfig = {
        ...draft,
        missions: parsedMissions.length > 0 ? parsedMissions : draft.missions,
      };
      const res = await fetch('/api/admin/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { config?: SiteConfig; error?: string };
      if (!res.ok || !json.config) {
        setFeedback({ type: 'error', text: json.error || 'Gagal menyimpan konfigurasi tampilan.' });
      } else {
        setDraft(json.config);
        setMissionsText((json.config.missions || []).join('\n'));
        onConfigSaved(json.config);
        setFeedback({
          type: 'success',
          text: 'Tampilan, Spanduk Visi & Misi, warna tema, dan susunan blok halaman publik berhasil diperbarui.',
        });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Terjadi kesalahan jaringan saat menyimpan.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Live Mini Preview */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Pratinjau Identitas & Warna Tema
            </h2>
            <p className="text-xs text-slate-500">
              Perubahan diterapkan ke situs publik setelah Anda menekan tombol Simpan Perubahan.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2.5 text-sm font-semibold text-white rounded-lg min-h-[42px] whitespace-nowrap shrink-0 disabled:opacity-60"
            style={{ backgroundColor: draft.primaryColor }}
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 shrink-0">
              <PemdaMark
                pemdaLogoUrl={draft.pemdaLogoUrl}
                accentColor={draft.accentColor}
                pemdaName={draft.pemdaName}
              />
              <BrandMark logoUrl={draft.logoUrl} primaryColor={draft.primaryColor} name={draft.name} />
            </div>
            <div>
              <p className="font-display font-bold text-sm text-slate-900">{draft.name}</p>
              <p className="text-xs text-slate-600 line-clamp-1">
                {draft.pemdaName} · {draft.tagline}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="px-3 py-1.5 text-xs font-semibold text-white rounded-md"
              style={{ backgroundColor: draft.primaryColor }}
            >
              Tombol Utama
            </span>
            <span
              className="px-3 py-1.5 text-xs font-semibold text-white rounded-md"
              style={{ backgroundColor: draft.accentColor }}
            >
              Aksen
            </span>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-3 rounded-lg border text-sm ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Model Tampilan Website & Gaya Huruf Judul */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-display font-bold text-slate-900">
              Pilih Model Tampilan Website Publik
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Ubah tata letak hero, gaya kartu modul, dan komposisi warna website secara instan tanpa mengubah kode.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {LAYOUT_MODEL_OPTIONS.map((model) => {
              const active = (draft.layoutModel || 'modern-berwarna') === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => setDraft({ ...draft, layoutModel: model.id })}
                  className={`p-3.5 rounded-xl border text-left transition-all space-y-2 ${
                    active
                      ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{model.name}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {model.previewSwatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{model.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Type className="w-4 h-4 text-sky-700" />
            <h3 className="text-sm font-display font-bold text-slate-900">
              Model Tipografi Judul Halaman
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Atur karakter huruf pada judul utama dan setiap judul bagian agar tampilan makin menarik.
          </p>

          <div className="space-y-2.5">
            {HEADING_STYLE_OPTIONS.map((hs) => {
              const active = (draft.headingStyle || 'jakarta-modern') === hs.id;
              return (
                <button
                  key={hs.id}
                  type="button"
                  onClick={() => setDraft({ ...draft, headingStyle: hs.id })}
                  className={`w-full p-3 rounded-xl border text-left transition-colors space-y-1 ${
                    active
                      ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-sm font-bold text-slate-900"
                      style={{ fontFamily: hs.fontPreview }}
                    >
                      {hs.name}
                    </span>
                    {active && <Sparkles className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-600">{hs.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Theme & Colors */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <h3 className="text-sm font-display font-bold text-slate-900">
            Palet Warna & Permukaan Halaman
          </h3>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">Preset Palet Daerah / Medis</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PRESET_PALETTES.map((preset) => {
                const selected =
                  draft.primaryColor.toUpperCase() === preset.primary &&
                  draft.accentColor.toUpperCase() === preset.accent;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, primaryColor: preset.primary, accentColor: preset.accent })
                    }
                    className={`flex items-center justify-between p-3 rounded-lg border text-left transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-800">{preset.name}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-4 h-4 rounded-sm border border-black/10"
                        style={{ backgroundColor: preset.primary }}
                      />
                      <span
                        className="w-4 h-4 rounded-sm border border-black/10"
                        style={{ backgroundColor: preset.accent }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="primaryColor" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Warna Utama (Hex)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="primaryColorPicker"
                  type="color"
                  value={draft.primaryColor}
                  onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value.toUpperCase() })}
                  className="w-10 h-10 rounded border border-slate-300 cursor-pointer shrink-0"
                  aria-label="Pilih warna utama"
                />
                <input
                  id="primaryColor"
                  type="text"
                  value={draft.primaryColor}
                  onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label htmlFor="accentColor" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Warna Aksen (Hex)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="accentColorPicker"
                  type="color"
                  value={draft.accentColor}
                  onChange={(e) => setDraft({ ...draft, accentColor: e.target.value.toUpperCase() })}
                  className="w-10 h-10 rounded border border-slate-300 cursor-pointer shrink-0"
                  aria-label="Pilih warna aksen"
                />
                <input
                  id="accentColor"
                  type="text"
                  value={draft.accentColor}
                  onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-slate-300"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">Gaya Latar Halaman</p>
            <div className="space-y-2">
              {SURFACE_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer ${
                    draft.surfaceTheme === opt.id
                      ? 'border-slate-900 bg-slate-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="surfaceTheme"
                    checked={draft.surfaceTheme === opt.id}
                    onChange={() => setDraft({ ...draft, surfaceTheme: opt.id })}
                    className="mt-1"
                  />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{opt.label}</p>
                    <p className="text-xs text-slate-500">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Section Visibility & Order */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h3 className="text-sm font-display font-bold text-slate-900">
              Urutan & Visibilitas Blok Halaman Publik
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Aktifkan, sembunyikan, atau ubah urutan blok sesuai kebutuhan publikasi Puskesmas.
            </p>
          </div>

          <div className="space-y-2">
            {draft.sections.map((section, idx) => (
              <div
                key={section.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/60"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{section.label}</p>
                  <p className="text-[11px] text-slate-500">
                    {section.visible ? 'Ditampilkan di publik' : 'Disembunyikan'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleSection(idx)}
                    className="p-2 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    title={section.visible ? 'Sembunyikan blok' : 'Tampilkan blok'}
                    aria-label={section.visible ? `Sembunyikan ${section.label}` : `Tampilkan ${section.label}`}
                  >
                    {section.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                    className="p-2 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    aria-label={`Naikkan posisi ${section.label}`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.sections.length - 1}
                    onClick={() => moveSection(idx, 1)}
                    className="p-2 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    aria-label={`Turunkan posisi ${section.label}`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Announcement Banner & Identity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-display font-bold text-slate-900">Banner Pengumuman Publik</h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.announcement.enabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    announcement: { ...draft.announcement, enabled: e.target.checked },
                  })
                }
              />
              <span>Aktifkan Banner</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Pengumuman</label>
            <input
              type="text"
              maxLength={120}
              value={draft.announcement.title}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  announcement: { ...draft.announcement, title: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Pengumuman</label>
            <textarea
              rows={3}
              maxLength={360}
              value={draft.announcement.text}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  announcement: { ...draft.announcement, text: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Label Tombol</label>
              <input
                type="text"
                maxLength={40}
                value={draft.announcement.linkLabel}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    announcement: { ...draft.announcement, linkLabel: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tujuan Tautan</label>
              <select
                value={draft.announcement.linkTarget}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    announcement: { ...draft.announcement, linkTarget: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="#visimisi">Spanduk Visi & Misi (#visimisi)</option>
                <option value="#pimpinan">Jajaran Pimpinan (#pimpinan)</option>
                <option value="#jadwal">Bagian Jadwal (#jadwal)</option>
                <option value="#kegiatan">Bagian Kegiatan (#kegiatan)</option>
                <option value="#edukasi">Bagian Edukasi (#edukasi)</option>
                <option value="#lokasi-puskesmas">Peta &amp; Rute Google Maps (#lokasi-puskesmas)</option>
                <option value="#kontak">Bagian Kontak (#kontak)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Institutional Identity, Dual Logos (Pemda & Puskesmas) & Footer Contact */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-sm font-display font-bold text-slate-900">
            Pengelolaan Logo Pemda & Puskesmas serta Kontak
          </h3>

          <div className="p-3.5 rounded-xl border border-teal-300 bg-teal-50/70 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-teal-950 leading-relaxed">
              <p className="font-bold">Identitas Terkunci Eksklusif · UPTD Puskesmas Ranteuma</p>
              <p className="text-[11px] text-teal-900 mt-0.5">
                Aplikasi ini dikhususkan hanya untuk <strong>Puskesmas Ranteuma</strong> (Kecamatan Buntu Pepasan, Pemerintah Kabupaten Toraja Utara) dan tidak dapat diubah ke instansi atau Puskesmas lain. Anda tetap bebas mengelola logo, alamat detail, kontak, visi/misi, warna, serta tata letak halaman.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/40 space-y-3">
            <div className="flex flex-wrap items-center gap-3.5">
              <PemdaMark
                pemdaLogoUrl={draft.pemdaLogoUrl}
                accentColor={draft.accentColor}
                pemdaName={draft.pemdaName}
                size="lg"
              />
              <div className="flex-1 min-w-[180px]">
                <p className="text-xs font-bold text-slate-900">
                  Logo Pemerintah Daerah (Kabupaten Toraja Utara)
                </p>
                <p className="text-[11px] text-slate-600">
                  Unggah gambar lambang Kabupaten Toraja Utara (JPG, PNG, WebP maks 2 MB) atau masukkan URL gambar langsung. Perubahan unggahan otomatis tersimpan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingPemdaLogo ? 'Mengunggah...' : 'Unggah / Ganti Logo Pemda'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePemdaLogoUpload}
                    className="hidden"
                    disabled={uploadingPemdaLogo}
                  />
                </label>
                {draft.pemdaLogoUrl && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleResetPemdaLogo}
                    className="px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-200 bg-white disabled:opacity-50"
                  >
                    Reset Default
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-teal-100">
              <div>
                <label className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1">
                  <span>Nama Pemerintah Daerah (Pemda)</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800">
                    <Lock className="w-3 h-3" />
                    Terkunci
                  </span>
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={draft.pemdaName}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  URL / Path Gambar Logo Pemda (Opsional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={300}
                    value={draft.pemdaLogoUrl}
                    onChange={(e) => setDraft({ ...draft, pemdaLogoUrl: e.target.value })}
                    placeholder="https://... atau unggah file di atas"
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono-tabular"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSavePemdaQuick}
                    className="px-3 py-2 text-xs font-semibold text-white rounded-lg shrink-0 disabled:opacity-50"
                    style={{ backgroundColor: draft.primaryColor }}
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
            <BrandMark logoUrl={draft.logoUrl} primaryColor={draft.primaryColor} name={draft.name} size="sm" />
            <div className="flex-1 min-w-[180px]">
              <p className="text-xs font-semibold text-slate-800">Logo Brand Website &amp; Puskesmas</p>
              <p className="text-[11px] text-slate-500">Default menggunakan Brand NEXACARE, atau unggah logo kustom (JPG, PNG, WebP maks 2 MB).</p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingLogo ? 'Mengunggah...' : 'Unggah Logo Brand'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
                disabled={uploadingLogo}
              />
            </label>
            {draft.logoUrl && draft.logoUrl !== DEFAULT_BRAND_LOGO_URL && (
              <button
                type="button"
                onClick={() => setDraft({ ...draft, logoUrl: DEFAULT_BRAND_LOGO_URL })}
                className="text-xs text-rose-700 hover:underline px-2 py-1"
              >
                Reset Brand NEXACARE
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
            <div className="w-16 h-12 rounded-md overflow-hidden border border-slate-200 bg-white shrink-0">
              <SafeImage
                src={draft.suggestionBoxImageUrl || DEFAULT_KOTAK_SARAN_IMAGE}
                alt="Gambar Kotak Saran"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <p className="text-xs font-semibold text-slate-800">Gambar Kotak Saran</p>
              <p className="text-[11px] text-slate-500">Foto kotak saran fisik di lobi Puskesmas.</p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingBoxImg ? 'Mengunggah...' : 'Ganti Foto'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleBoxImageUpload}
                className="hidden"
                disabled={uploadingBoxImg}
              />
            </label>
            {draft.suggestionBoxImageUrl &&
              draft.suggestionBoxImageUrl !== DEFAULT_KOTAK_SARAN_IMAGE && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, suggestionBoxImageUrl: DEFAULT_KOTAK_SARAN_IMAGE })
                  }
                  className="text-xs text-rose-700 hover:underline px-2 py-1"
                >
                  Reset Default
                </button>
              )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Nama Puskesmas</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800">
                  <Lock className="w-3 h-3" />
                  Terkunci
                </span>
              </label>
              <input
                type="text"
                readOnly
                disabled
                value={draft.name}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-100 text-slate-700 font-semibold cursor-not-allowed"
              />
            </div>
            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Wilayah Administrasi</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800">
                  <Lock className="w-3 h-3" />
                  Terkunci
                </span>
              </label>
              <input
                type="text"
                readOnly
                disabled
                value={draft.district}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Slogan / Tagline</label>
            <input
              type="text"
              maxLength={180}
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap</label>
            <input
              type="text"
              maxLength={220}
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Titik koordinat Google Maps untuk memandu pasien dikelola pada tab <strong>Lokasi &amp; Google Maps</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon Informasi</label>
              <input
                type="text"
                maxLength={40}
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kontak UGD 24 Jam</label>
              <input
                type="text"
                maxLength={60}
                value={draft.emergencyPhone}
                onChange={(e) => setDraft({ ...draft, emergencyPhone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Resmi</label>
              <input
                type="email"
                maxLength={80}
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ringkasan Jam Layanan</label>
              <input
                type="text"
                maxLength={160}
                value={draft.operatingHoursSummary}
                onChange={(e) => setDraft({ ...draft, operatingHoursSummary: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Spanduk / Baliho Visi, Misi & Motto Puskesmas */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h3 className="text-sm font-display font-bold text-slate-900">
            Spanduk / Baliho Visi, Misi & Motto Puskesmas
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Teks ini tampil menonjol menyerupai spanduk resmi Puskesmas menggunakan warna utama dan warna
            aksen tema yang aktif.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Visi Puskesmas (Teks Utama Spanduk)
          </label>
          <textarea
            rows={2}
            maxLength={320}
            value={draft.vision || ''}
            onChange={(e) => setDraft({ ...draft, vision: e.target.value })}
            placeholder="Tuliskan visi utama Puskesmas..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Misi Puskesmas (1 baris = 1 poin misi, maks. 8 poin)
          </label>
          <textarea
            rows={5}
            value={missionsText}
            onChange={(e) => setMissionsText(e.target.value)}
            placeholder={'Misi 1...\nMisi 2...\nMisi 3...'}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Motto / Tata Nilai Spanduk
          </label>
          <input
            type="text"
            maxLength={160}
            value={draft.motto || ''}
            onChange={(e) => setDraft({ ...draft, motto: e.target.value })}
            placeholder="Mis. Cepat, Ramah, Bermutu, dan Menjaga Kerahasiaan Pasien"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
        </div>
      </div>
    </form>
  );
};
