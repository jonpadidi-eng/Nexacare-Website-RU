import React, { useMemo, useState } from 'react';
import { CheckCircle2, Globe, Search, Trash2, Upload, X } from 'lucide-react';
import { SafeImage } from './BrandMark';
import type { PublicInquiry, SiteConfig, SuggestionStatus } from '../types/puskesmas';

interface AdminKotakSaranTabProps {
  inquiries: PublicInquiry[];
  config: SiteConfig;
  token: string;
  onUpdated: () => void;
  onUploadImage: (file: File) => Promise<string>;
}

const DEFAULT_KOTAK_SARAN_IMAGE = '/src/assets/images/kotak_saran_puskesmas_1795692839830.jpg';

function formatTimestampId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

interface InquiryEditorState {
  status: SuggestionStatus;
  officialResponse: string;
  improvementImageUrl: string;
  isPublic: boolean;
}

export const AdminKotakSaranTab: React.FC<AdminKotakSaranTabProps> = ({
  inquiries,
  config,
  token,
  onUpdated,
  onUploadImage,
}) => {
  const [statusFilter, setStatusFilter] = useState<'Semua' | SuggestionStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, InquiryEditorState>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const counts = useMemo(() => {
    const total = inquiries.length;
    const baru = inquiries.filter((i) => i.status === 'Baru').length;
    const proses = inquiries.filter((i) => i.status === 'Sedang Ditindaklanjuti').length;
    const selesai = inquiries.filter(
      (i) => i.status === 'Selesai' || i.status === 'Ditinjau'
    ).length;
    const publik = inquiries.filter((i) => Boolean(i.isPublic)).length;
    return { total, baru, proses, selesai, publik };
  }, [inquiries]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inquiries.filter((item) => {
      const matchesStatus =
        statusFilter === 'Semua' ||
        item.status === statusFilter ||
        (statusFilter === 'Selesai' && item.status === 'Ditinjau');
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        item.ticketCode.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.senderAlias.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q)
      );
    });
  }, [inquiries, statusFilter, searchQuery]);

  function getDraft(item: PublicInquiry): InquiryEditorState {
    return (
      drafts[item.id] ?? {
        status: item.status === 'Ditinjau' ? 'Selesai' : item.status,
        officialResponse: item.officialResponse || '',
        improvementImageUrl: item.improvementImageUrl || '',
        isPublic: Boolean(item.isPublic),
      }
    );
  }

  function updateDraft(id: string, current: InquiryEditorState, patch: Partial<InquiryEditorState>) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...current, ...patch },
    }));
  }

  async function handleProofUpload(
    item: PublicInquiry,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const current = getDraft(item);
    setFeedback(null);
    setUploadingId(item.id);
    try {
      const url = await onUploadImage(file);
      updateDraft(item.id, current, { improvementImageUrl: url });
      setFeedback({
        type: 'success',
        text: `Foto bukti perbaikan untuk ${item.ticketCode} terunggah. Klik Simpan Tindak Lanjut untuk menerbitkan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah foto bukti perbaikan.',
      });
    } finally {
      setUploadingId(null);
      e.target.value = '';
    }
  }

  async function handleSaveEntry(item: PublicInquiry) {
    const current = getDraft(item);
    setFeedback(null);
    setSavingId(item.id);
    try {
      const res = await fetch(`/api/admin/inquiries/${item.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: current.status,
          officialResponse: current.officialResponse,
          improvementImageUrl: current.improvementImageUrl,
          isPublic: current.isPublic,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Gagal memperbarui kotak saran.' });
      } else {
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
        setFeedback({
          type: 'success',
          text: `Tindak lanjut untuk tiket ${item.ticketCode} berhasil disimpan.`,
        });
        onUpdated();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gangguan jaringan saat menyimpan tanggapan.' });
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeleteEntry(item: PublicInquiry) {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/inquiries/${item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
        setFeedback({
          type: 'success',
          text: `Entri ${item.ticketCode} dihapus.`,
        });
        onUpdated();
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setFeedback({ type: 'error', text: json.error || 'Gagal menghapus entri kotak saran.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gagal menghapus entri kotak saran.' });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner with Kotak Saran Image + KPIs */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-3">
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
              <SafeImage
                src={config.suggestionBoxImageUrl || DEFAULT_KOTAK_SARAN_IMAGE}
                alt={`Kotak Saran ${config.name}`}
                className="w-full h-full object-cover"
                fallbackLabel="Kotak Saran Puskesmas"
              />
            </div>
          </div>

          <div className="lg:col-span-9 space-y-4">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900">
                Sistem Pengelolaan Kotak Saran
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Tinjau saran warga berdasarkan kode tiket, ubah status penanganan, tulis tanggapan resmi,
                dan pilih tindak lanjut yang layak dipublikasikan secara anonim ke situs publik.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
              <div>
                <p className="text-xs text-slate-500">Total Masuk</p>
                <p className="text-xl font-display font-bold font-mono-tabular text-slate-900">
                  {counts.total}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Baru</p>
                <p className="text-xl font-display font-bold font-mono-tabular text-amber-700">
                  {counts.baru}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Ditindaklanjuti</p>
                <p className="text-xl font-display font-bold font-mono-tabular text-sky-700">
                  {counts.proses}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Selesai / Publik</p>
                <p className="text-xl font-display font-bold font-mono-tabular text-emerald-700">
                  {counts.selesai} · {counts.publik}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1 p-1 rounded-lg border border-slate-200 bg-slate-100"
          role="tablist"
          aria-label="Filter status kotak saran"
        >
          {(['Semua', 'Baru', 'Sedang Ditindaklanjuti', 'Selesai'] as const).map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari tiket, kategori, atau isi..."
            aria-label="Cari tiket, kategori, atau isi kotak saran"
            className={`w-full pl-9 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 ${
              searchQuery ? 'pr-9' : 'pr-3'
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Bersihkan pencarian kotak saran"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-lg border text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Entries List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Tidak ada entri kotak saran pada filter yang dipilih.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const draft = getDraft(item);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {item.ticketCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-teal-800">{item.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.senderAlias}</span>
                    {item.satisfaction && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">Kepuasan: {item.satisfaction}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{formatTimestampId(item.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold">
                    {item.isPublic && (
                      <span className="inline-flex items-center gap-1 text-sky-800">
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tampil Publik</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-slate-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                      <span>{item.status}</span>
                    </span>
                  </div>
                </div>

                <p className="text-sm text-slate-800 leading-relaxed">{item.message}</p>

                {/* Officer Response Editor */}
                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-4 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Status Penanganan
                      </label>
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          updateDraft(item.id, draft, {
                            status: e.target.value as SuggestionStatus,
                          })
                        }
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="Baru">Baru</option>
                        <option value="Sedang Ditindaklanjuti">Sedang Ditindaklanjuti</option>
                        <option value="Selesai">Selesai</option>
                      </select>
                    </div>

                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.isPublic}
                        onChange={(e) =>
                          updateDraft(item.id, draft, { isPublic: e.target.checked })
                        }
                        className="mt-0.5"
                      />
                      <span>
                        Publikasikan tanggapan ini di halaman publik (hanya kode tiket, topik, saran,
                        dan respon resmi yang tampil).
                      </span>
                    </label>
                  </div>

                  <div className="lg:col-span-8 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tanggapan Resmi Petugas / Konfirmasi Hasil Perbaikan
                      </label>
                      <textarea
                        rows={2}
                        maxLength={600}
                        value={draft.officialResponse}
                        onChange={(e) =>
                          updateDraft(item.id, draft, { officialResponse: e.target.value })
                        }
                        placeholder="Tuliskan hasil perbaikan atau jawaban resmi Puskesmas (jangan sertakan identitas pribadi pasien)..."
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer min-h-[38px]">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {uploadingId === item.id ? 'Mengunggah...' : 'Bukti Foto Perbaikan'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => handleProofUpload(item, e)}
                            className="hidden"
                            disabled={uploadingId === item.id}
                          />
                        </label>
                        {draft.improvementImageUrl && (
                          <div className="flex items-center gap-2">
                            <div className="w-10 h-8 rounded overflow-hidden border border-slate-200 bg-slate-100">
                              <SafeImage
                                src={draft.improvementImageUrl}
                                alt="Bukti perbaikan"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(item.id, draft, { improvementImageUrl: '' })
                              }
                              className="text-xs text-rose-700 hover:underline"
                            >
                              Hapus Foto
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {confirmDeleteId === item.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDeleteEntry(item)}
                              className="px-3 py-2 text-xs font-semibold rounded-lg bg-rose-700 text-white hover:bg-rose-800 min-h-[38px]"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 min-h-[38px]"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 min-h-[38px]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() => void handleSaveEntry(item)}
                          className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 min-h-[38px] disabled:opacity-60"
                        >
                          {savingId === item.id ? 'Menyimpan...' : 'Simpan Tindak Lanjut'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
