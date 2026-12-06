import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Edit3, Plus, Trash2, Upload } from 'lucide-react';
import type { LeadershipOfficial } from '../types/puskesmas';
import { SafeImage } from './BrandMark';

interface AdminLeadershipTabProps {
  leadership: LeadershipOfficial[];
  token: string;
  onUploadImage: (file: File) => Promise<string>;
  onUpdated: () => void;
}

export const AdminLeadershipTab: React.FC<AdminLeadershipTabProps> = ({
  leadership,
  token,
  onUploadImage,
  onUpdated,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [role, setRole] = useState('');
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [period, setPeriod] = useState('2025 – 2030');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  function resetForm() {
    setEditingId(null);
    setRole('');
    setName('');
    setInstitution('');
    setPeriod('2025 – 2030');
    setPhotoUrl('');
  }

  function startEdit(item: LeadershipOfficial) {
    setEditingId(item.id);
    setConfirmDeleteId(null);
    setRole(item.role);
    setName(item.name);
    setInstitution(item.institution);
    setPeriod(item.period);
    setPhotoUrl(item.photoUrl);
    setFeedback(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploading(true);
    try {
      const url = await onUploadImage(file);
      setPhotoUrl(url);
      setFeedback({
        type: 'success',
        text: 'Foto pejabat berhasil diunggah. Klik Simpan untuk menerapkan ke halaman publik.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah foto pejabat.',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const endpoint = editingId ? `/api/admin/leadership/${editingId}` : '/api/admin/leadership';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role, name, institution, period, photoUrl }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Gagal menyimpan data pimpinan.' });
      } else {
        const wasEdit = Boolean(editingId);
        resetForm();
        setFeedback({
          type: 'success',
          text: wasEdit
            ? 'Profil pimpinan berhasil diperbarui.'
            : 'Pejabat baru berhasil ditambahkan ke jajaran pimpinan.',
        });
        onUpdated();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Terjadi gangguan jaringan saat menyimpan.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleMove(id: string, direction: -1 | 1) {
    setFeedback(null);
    setReorderingId(id);
    try {
      const res = await fetch('/api/admin/leadership/reorder', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id, direction }),
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: 'Gagal mengubah urutan pimpinan.' });
      } else {
        onUpdated();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gangguan jaringan saat mengurutkan.' });
    } finally {
      setReorderingId(null);
    }
  }

  async function handleDelete(id: string) {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/leadership/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        if (editingId === id) resetForm();
        setFeedback({ type: 'success', text: 'Entri pimpinan dihapus dari daftar publik.' });
        onUpdated();
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setFeedback({ type: 'error', text: json.error || 'Gagal menghapus data pimpinan.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gangguan jaringan saat menghapus data pimpinan.' });
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Add / Edit Official Form */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4 scroll-mt-20"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-display font-bold text-slate-900">
            {editingId ? 'Edit Data Pimpinan' : 'Tambah Jajaran Pimpinan'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-600 hover:underline"
            >
              Batal Edit
            </button>
          )}
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Kelola foto resmi dan keterangan jabatan berurutan mulai dari Bupati, Wakil Bupati, Kepala
          Dinas Kesehatan, hingga Kepala Puskesmas.
        </p>

        {feedback && (
          <div
            role="status"
            className={`p-3 rounded-lg border text-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan Resmi</label>
          <input
            type="text"
            required
            maxLength={80}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Mis. Bupati Toraja Utara / Kepala Puskesmas Ranteuma"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Lengkap & Gelar
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mis. dr. Yosafat Tandilolo, M.Kes."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Instansi / Unit</label>
            <input
              type="text"
              required
              maxLength={120}
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="Mis. Pemerintah Kab. Toraja Utara"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Masa Jabatan</label>
            <input
              type="text"
              maxLength={40}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder="2025 – 2030"
              className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">Foto Resmi (Rasio 3:4)</span>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Mengunggah...' : 'Unggah Foto'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
          </div>

          {photoUrl ? (
            <div className="flex items-start gap-3">
              <div className="w-24 aspect-[3/4] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                <SafeImage
                  src={photoUrl}
                  alt={name || 'Pratinjau foto pejabat'}
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="space-y-2 pt-1">
                <p className="text-[11px] text-slate-500">
                  Foto ditampilkan dalam bingkai potret 3:4 dengan fokus bagian atas agar wajah dan
                  atribut resmi tetap utuh.
                </p>
                <button
                  type="button"
                  onClick={() => setPhotoUrl('')}
                  className="text-xs text-rose-700 hover:underline"
                >
                  Hapus Foto
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
              Unggah foto potret resmi JPG, PNG, atau WebP (maks. 2 MB).
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving || uploading}
          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[44px] inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          {!editingId && <Plus className="w-4 h-4" />}
          <span>{saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambahkan Pimpinan'}</span>
        </button>
      </form>

      {/* Ordered List of Officials */}
      <div className="lg:col-span-7 space-y-3">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-display font-bold text-slate-900">
              Urutan Hierarki Pimpinan di Situs Publik
            </h3>
            <p className="text-xs text-slate-500">
              Gunakan panah naik/turun untuk mengatur susunan dari Bupati hingga Kepala Puskesmas.
            </p>
          </div>
          <span className="font-mono-tabular text-xs font-semibold text-slate-700 shrink-0">
            {leadership.length} Pejabat
          </span>
        </div>

        {leadership.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            Belum ada data pimpinan yang ditambahkan.
          </div>
        ) : (
          leadership.map((item, idx) => {
            const isEditing = editingId === item.id;
            const isConfirmDelete = confirmDeleteId === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isEditing
                    ? 'border-teal-600 bg-teal-50/30 ring-2 ring-teal-600/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-16 aspect-[3/4] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                    <SafeImage
                      src={item.photoUrl}
                      alt={`${item.role} ${item.name}`}
                      className="w-full h-full object-cover object-top"
                      fallbackLabel={item.name}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold text-teal-800">
                      <span className="font-mono-tabular text-slate-400 mr-1.5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {item.role}
                    </p>
                    <h4 className="text-sm font-display font-bold text-slate-900">{item.name}</h4>
                    <p className="text-xs text-slate-600">{item.institution}</p>
                    {item.period && (
                      <p className="text-[11px] font-mono-tabular text-slate-500">
                        Periode: {item.period}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex sm:flex-col items-end gap-2 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0 || reorderingId === item.id}
                      onClick={() => handleMove(item.id, -1)}
                      className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      aria-label={`Naikkan posisi ${item.role}`}
                      title="Naikkan urutan"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === leadership.length - 1 || reorderingId === item.id}
                      onClick={() => handleMove(item.id, 1)}
                      className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      aria-label={`Turunkan posisi ${item.role}`}
                      title="Turunkan urutan"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isEditing ? 'Sedang Diedit' : 'Edit'}</span>
                    </button>
                    {isConfirmDelete ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-700 text-white hover:bg-rose-800"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
