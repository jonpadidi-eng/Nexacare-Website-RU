import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FilePlus2,
  Landmark,
  ReceiptText,
  Trash2,
  Upload,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { SafeImage } from './BrandMark';
import type {
  DigitalDocumentItem,
  DocumentAccessType,
  DocumentCategory,
  DocumentFileFormat,
  DocumentOrder,
  PaymentAccountsConfig,
} from '../types/puskesmas';

interface AdminDocumentsTabProps {
  documents: DigitalDocumentItem[];
  orders: DocumentOrder[];
  paymentAccounts: PaymentAccountsConfig;
  token: string;
  onUploadImage: (file: File) => Promise<string>;
  onUpdated: () => void;
}

type SubTab = 'pesanan' | 'katalog' | 'rekening';

function formatRupiah(amount: number): string {
  if (!amount || amount <= 0) return 'Gratis';
  return `Rp ${new Intl.NumberFormat('id-ID').format(amount)}`;
}

export const AdminDocumentsTab: React.FC<AdminDocumentsTabProps> = ({
  documents,
  orders,
  paymentAccounts,
  token,
  onUploadImage,
  onUpdated,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('pesanan');

  // Orders Verification State
  const [orderFilter, setOrderFilter] = useState<string>('Semua');
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [orderMsg, setOrderMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofPreviewOrderCode, setProofPreviewOrderCode] = useState<string>('');

  // Document Catalog Form State
  const docFormRef = useRef<HTMLFormElement | null>(null);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('PTP (Perencanaan Tingkat Puskesmas)');
  const [docAccessType, setDocAccessType] = useState<DocumentAccessType>('Berbayar');
  const [docPriceIdr, setDocPriceIdr] = useState('50000');
  const [docPages, setDocPages] = useState('32 halaman');
  const [docVersion, setDocVersion] = useState('Edisi 2026');
  const [docSummary, setDocSummary] = useState('');
  const [docHighlightsText, setDocHighlightsText] = useState('');
  const [docCoverUrl, setDocCoverUrl] = useState('/src/assets/images/dokumen_ptp_puskesmas_1796567050479.jpg');
  const [docStoredFileName, setDocStoredFileName] = useState('');
  const [docAttachedFileName, setDocAttachedFileName] = useState('');
  const [docFormat, setDocFormat] = useState<DocumentFileFormat>('PDF');
  const [docSizeLabel, setDocSizeLabel] = useState('');
  const [docIsActive, setDocIsActive] = useState(true);
  const [docUploading, setDocUploading] = useState(false);
  const [docSaving, setDocSaving] = useState(false);
  const [docMsg, setDocMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Payment Accounts State
  const [accountsDraft, setAccountsDraft] = useState<PaymentAccountsConfig>(paymentAccounts);
  const [acctSaving, setAcctSaving] = useState(false);
  const [acctMsg, setAcctMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setAccountsDraft(paymentAccounts);
  }, [paymentAccounts]);

  useEffect(() => {
    if (!proofPreviewUrl) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setProofPreviewUrl(null);
      }
    }
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('keydown', handleEsc);
      URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  const filteredOrders = orders.filter((o) => {
    if (orderFilter === 'Semua') return true;
    return o.status === orderFilter;
  });

  async function handleViewProof(order: DocumentOrder) {
    setOrderMsg(null);
    try {
      const res = await fetch(`/api/admin/document-orders/${order.id}/proof`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setOrderMsg({ type: 'error', text: 'Bukti transfer tidak ditemukan.' });
        return;
      }
      const blob = await res.blob();
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
      setProofPreviewUrl(URL.createObjectURL(blob));
      setProofPreviewOrderCode(order.orderCode);
    } catch {
      setOrderMsg({ type: 'error', text: 'Gagal memuat gambar bukti transfer.' });
    }
  }

  async function handleOrderStatusUpdate(
    order: DocumentOrder,
    status: DocumentOrder['status']
  ) {
    setOrderMsg(null);
    try {
      const note =
        adminNotes[order.id] ??
        (status === 'Terverifikasi / Lunas'
          ? 'Pembayaran telah dikonfirmasi masuk ke rekening tujuan. Silakan unduh dokumen.'
          : 'Pembayaran belum sesuai. Hubungi petugas melalui kontak resmi.');
      const res = await fetch(`/api/admin/document-orders/${order.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status, adminNote: note }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setOrderMsg({ type: 'error', text: json.error || 'Gagal memperbarui status pesanan.' });
      } else {
        setOrderMsg({
          type: 'success',
          text: `Status pesanan ${order.orderCode} berhasil diubah menjadi "${status}".`,
        });
        onUpdated();
      }
    } catch {
      setOrderMsg({ type: 'error', text: 'Gangguan jaringan.' });
    }
  }

  async function handleDeleteOrder(order: DocumentOrder) {
    setOrderMsg(null);
    try {
      const res = await fetch(`/api/admin/document-orders/${order.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setConfirmDeleteOrderId(null);
        setOrderMsg({ type: 'success', text: `Catatan pesanan ${order.orderCode} dihapus.` });
        onUpdated();
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setOrderMsg({ type: 'error', text: json.error || 'Gagal menghapus catatan pesanan.' });
      }
    } catch {
      setOrderMsg({ type: 'error', text: 'Gangguan jaringan saat menghapus catatan pesanan.' });
    }
  }

  function resetDocForm() {
    setEditingDocId(null);
    setDocTitle('');
    setDocCategory('PTP (Perencanaan Tingkat Puskesmas)');
    setDocAccessType('Berbayar');
    setDocPriceIdr('50000');
    setDocPages('32 halaman');
    setDocVersion('Edisi 2026');
    setDocSummary('');
    setDocHighlightsText('');
    setDocCoverUrl('/src/assets/images/dokumen_ptp_puskesmas_1796567050479.jpg');
    setDocStoredFileName('');
    setDocAttachedFileName('');
    setDocFormat('PDF');
    setDocSizeLabel('');
    setDocIsActive(true);
  }

  function startEditDoc(item: DigitalDocumentItem) {
    setEditingDocId(item.id);
    setConfirmDeleteDocId(null);
    setDocTitle(item.title);
    setDocCategory(item.category);
    setDocAccessType(item.accessType);
    setDocPriceIdr(String(item.priceIdr || 0));
    setDocPages(item.pagesOrSheets);
    setDocVersion(item.version);
    setDocSummary(item.summary);
    setDocHighlightsText((item.highlights || []).join('\n'));
    setDocCoverUrl(item.coverImageUrl);
    setDocStoredFileName('');
    setDocAttachedFileName(item.attachedFileName);
    setDocFormat(item.fileFormat);
    setDocSizeLabel(item.fileSizeLabel);
    setDocIsActive(item.isActive);
    setDocMsg(null);
    docFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleDocumentFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocMsg(null);

    const extMatch = file.name.toLowerCase().match(/\.(pdf|docx|xlsx|pptx|zip)$/);
    if (!extMatch) {
      setDocMsg({
        type: 'error',
        text: 'Format berkas harus PDF, DOCX, XLSX, PPTX, atau ZIP.',
      });
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setDocMsg({ type: 'error', text: 'Ukuran berkas dokumen maksimal 10 MB.' });
      e.target.value = '';
      return;
    }

    setDocUploading(true);
    try {
      const res = await fetch('/api/admin/documents/upload', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'x-file-format': extMatch[1],
          'x-file-name': encodeURIComponent(file.name),
          Authorization: `Bearer ${token}`,
        },
        body: file,
      });
      const json = (await res.json()) as {
        storedFileName?: string;
        attachedFileName?: string;
        fileFormat?: DocumentFileFormat;
        fileSizeLabel?: string;
        error?: string;
      };
      if (!res.ok || !json.storedFileName) {
        setDocMsg({ type: 'error', text: json.error || 'Gagal mengunggah berkas dokumen.' });
      } else {
        setDocStoredFileName(json.storedFileName);
        setDocAttachedFileName(json.attachedFileName || file.name);
        if (json.fileFormat) setDocFormat(json.fileFormat);
        if (json.fileSizeLabel) setDocSizeLabel(json.fileSizeLabel);
        setDocMsg({
          type: 'success',
          text: `Berkas "${json.attachedFileName}" (${json.fileSizeLabel}) terunggah dan lolos verifikasi.`,
        });
      }
    } catch {
      setDocMsg({ type: 'error', text: 'Gangguan jaringan saat mengunggah berkas dokumen.' });
    } finally {
      setDocUploading(false);
      e.target.value = '';
    }
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await onUploadImage(file);
      setDocCoverUrl(url);
      setDocMsg({ type: 'success', text: 'Gambar sampul dokumen berhasil diperbarui.' });
    } catch (err) {
      setDocMsg({ type: 'error', text: err instanceof Error ? err.message : 'Gagal unggah sampul.' });
    } finally {
      e.target.value = '';
    }
  }

  async function handleDocSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDocMsg(null);
    if (!editingDocId && !docStoredFileName) {
      setDocMsg({
        type: 'error',
        text: 'Unggah berkas dokumen asli (PDF/DOCX/XLSX/PPTX/ZIP) terlebih dahulu.',
      });
      return;
    }

    setDocSaving(true);
    try {
      const highlights = docHighlightsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const endpoint = editingDocId ? `/api/admin/documents/${editingDocId}` : '/api/admin/documents';
      const method = editingDocId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: docTitle,
          category: docCategory,
          accessType: docAccessType,
          priceIdr: docAccessType === 'Gratis' ? 0 : Number(docPriceIdr),
          fileFormat: docFormat,
          fileSizeLabel: docSizeLabel || '1.0 MB',
          pagesOrSheets: docPages,
          version: docVersion,
          summary: docSummary,
          highlights,
          coverImageUrl: docCoverUrl,
          storedFileName: docStoredFileName || undefined,
          attachedFileName: docAttachedFileName || undefined,
          isActive: docIsActive,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDocMsg({ type: 'error', text: json.error || 'Gagal menyimpan dokumen.' });
      } else {
        const wasEdit = Boolean(editingDocId);
        resetDocForm();
        setDocMsg({
          type: 'success',
          text: wasEdit ? 'Data dokumen diperbarui.' : 'Dokumen baru berhasil dipublikasikan ke katalog.',
        });
        onUpdated();
      }
    } catch {
      setDocMsg({ type: 'error', text: 'Gangguan jaringan.' });
    } finally {
      setDocSaving(false);
    }
  }

  async function handleAdminDownloadDoc(doc: DigitalDocumentItem) {
    setDocMsg(null);
    try {
      const res = await fetch(`/api/admin/documents/${doc.id}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setDocMsg({ type: 'error', text: 'Berkas dokumen belum tersedia untuk diunduh.' });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.attachedFileName || `${doc.id}.${doc.fileFormat.toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setDocMsg({ type: 'error', text: 'Gangguan jaringan saat mengunduh dokumen.' });
    }
  }

  async function handleDeleteDoc(id: string) {
    setDocMsg(null);
    try {
      const res = await fetch(`/api/admin/documents/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setConfirmDeleteDocId(null);
        if (editingDocId === id) resetDocForm();
        setDocMsg({ type: 'success', text: 'Dokumen dihapus dari katalog.' });
        onUpdated();
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setDocMsg({ type: 'error', text: json.error || 'Gagal menghapus dokumen.' });
      }
    } catch {
      setDocMsg({ type: 'error', text: 'Gangguan jaringan saat menghapus dokumen.' });
    }
  }

  async function handleQuickToggleAccess(item: DigitalDocumentItem) {
    setDocMsg(null);
    const switchingToFree = item.accessType === 'Berbayar' && item.priceIdr > 0;
    const nextPrice = switchingToFree ? 0 : item.priceIdr >= 1000 ? item.priceIdr : 50000;
    const nextAccess: DocumentAccessType = switchingToFree ? 'Gratis' : 'Berbayar';

    try {
      const res = await fetch(`/api/admin/documents/${item.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          accessType: nextAccess,
          priceIdr: nextPrice,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDocMsg({ type: 'error', text: json.error || 'Gagal mengubah akses dokumen.' });
      } else {
        setDocMsg({
          type: 'success',
          text: `"${item.title}" diubah menjadi ${
            nextAccess === 'Gratis' ? 'Unduh Gratis' : `Berbayar (${formatRupiah(nextPrice)})`
          }.`,
        });
        onUpdated();
      }
    } catch {
      setDocMsg({ type: 'error', text: 'Gangguan jaringan.' });
    }
  }

  async function handleQuickToggleVisibility(item: DigitalDocumentItem) {
    setDocMsg(null);
    try {
      const res = await fetch(`/api/admin/documents/${item.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      if (res.ok) {
        onUpdated();
      }
    } catch {
      setDocMsg({ type: 'error', text: 'Gangguan jaringan.' });
    }
  }

  async function handleSaveAccounts(e: React.FormEvent) {
    e.preventDefault();
    setAcctMsg(null);
    setAcctSaving(true);
    try {
      const res = await fetch('/api/admin/payment-accounts', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(accountsDraft),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAcctMsg({ type: 'error', text: json.error || 'Gagal menyimpan rekening tujuan.' });
      } else {
        setAcctMsg({
          type: 'success',
          text: 'Rekening Resmi Puskesmas & Rekening Admin berhasil diperbarui dan langsung tampil di halaman publik.',
        });
        onUpdated();
      }
    } catch {
      setAcctMsg({ type: 'error', text: 'Gangguan jaringan saat menyimpan rekening.' });
    } finally {
      setAcctSaving(false);
    }
  }

  const pendingOrdersCount = orders.filter(
    (o) => o.status === 'Menunggu Pembayaran' || o.status === 'Bukti Diunggah'
  ).length;

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'pesanan'}
            onClick={() => setSubTab('pesanan')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
              subTab === 'pesanan'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ReceiptText className="w-4 h-4" />
            <span>Verifikasi Pesanan ({pendingOrdersCount} aktif)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'katalog'}
            onClick={() => setSubTab('katalog')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
              subTab === 'katalog'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Katalog PTP, Modul & Template ({documents.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'rekening'}
            onClick={() => setSubTab('rekening')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
              subTab === 'rekening'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Landmark className="w-4 h-4" />
            <span>Rekening Puskesmas & Admin</span>
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: ORDER VERIFICATION */}
      {subTab === 'pesanan' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                Verifikasi Pembayaran Pesanan Dokumen
              </h2>
              <p className="text-xs text-slate-600">
                Cocokkan mutasi masuk ke Rekening Puskesmas atau Admin, lalu klik Verifikasi Lunas untuk membuka akses unduhan pemesan.
              </p>
            </div>
            <select
              value={orderFilter}
              onChange={(e) => setOrderFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white"
              aria-label="Filter status pesanan"
            >
              <option value="Semua">Semua Status ({orders.length})</option>
              <option value="Menunggu Pembayaran">Menunggu Pembayaran</option>
              <option value="Bukti Diunggah">Bukti Diunggah</option>
              <option value="Terverifikasi / Lunas">Terverifikasi / Lunas</option>
              <option value="Ditolak">Ditolak</option>
            </select>
          </div>

          {orderMsg && (
            <div
              role="status"
              className={`p-3.5 rounded-lg border text-xs ${
                orderMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {orderMsg.text}
            </div>
          )}

          {filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Belum ada pesanan dokumen untuk filter ini.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs text-slate-500">
                        <span className="font-mono-tabular font-bold text-slate-900">
                          {order.orderCode}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-semibold text-teal-800">{order.status}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-tabular">{formatRupiah(order.priceIdr)}</span>
                      </p>
                      <h3 className="text-sm font-display font-bold text-slate-900">
                        {order.documentTitle}
                      </h3>
                      <p className="text-xs text-slate-600">
                        Pemesan: <strong>{order.buyerName}</strong> ({order.buyerInstitution}) · Kontak:{' '}
                        <span className="font-mono-tabular">{order.buyerContact}</span>
                      </p>
                      <p className="text-xs text-slate-600">
                        Tujuan Transfer: <strong>{order.destinationSummary}</strong>
                      </p>
                      {order.transferNote && (
                        <p className="text-xs text-slate-700 bg-slate-50 p-2 rounded border border-slate-200">
                          Catatan Transfer Pemesan: {order.transferNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.hasPaymentProof && (
                        <button
                          type="button"
                          onClick={() => void handleViewProof(order)}
                          className="px-3 py-2 text-xs font-semibold rounded-lg border border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100 min-h-[38px]"
                        >
                          Lihat Bukti Transfer
                        </button>
                      )}
                      {confirmDeleteOrderId === order.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDeleteOrder(order)}
                            className="px-3 py-2 text-xs font-semibold rounded-lg bg-rose-700 text-white hover:bg-rose-800 min-h-[38px]"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOrderId(null)}
                            className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 min-h-[38px]"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOrderId(order.id)}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 min-h-[38px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={adminNotes[order.id] ?? order.adminNote ?? ''}
                      onChange={(e) =>
                        setAdminNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                      }
                      placeholder="Catatan verifikasi untuk pemesan (opsional)..."
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300"
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleOrderStatusUpdate(order, 'Terverifikasi / Lunas')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg min-h-[38px]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verifikasi Lunas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleOrderStatusUpdate(order, 'Ditolak')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg min-h-[38px]"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: CATALOG MANAGEMENT */}
      {subTab === 'katalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            ref={docFormRef}
            onSubmit={handleDocSubmit}
            className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4 scroll-mt-20"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-bold text-slate-900">
                {editingDocId ? 'Edit Dokumen / Template' : 'Tambah Dokumen / Template Kerja'}
              </h2>
              {editingDocId && (
                <button
                  type="button"
                  onClick={resetDocForm}
                  className="text-xs font-semibold text-slate-600 hover:underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            {docMsg && (
              <div
                role="status"
                className={`p-3 rounded-lg border text-xs ${
                  docMsg.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {docMsg.text}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Judul Dokumen / Artikel / Modul / Template
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Mis. Paket PTP RUK-RPK Puskesmas 2026"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="PTP (Perencanaan Tingkat Puskesmas)">PTP (Perencanaan)</option>
                  <option value="Modul & Panduan">Modul & Panduan</option>
                  <option value="Template Kerja">Template Kerja</option>
                  <option value="Artikel Ilmiah & Kajian">Artikel Ilmiah & Kajian</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Model Akses</label>
                <select
                  value={docAccessType}
                  onChange={(e) => setDocAccessType(e.target.value as DocumentAccessType)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="Berbayar">Berbayar (Transfer Rekening)</option>
                  <option value="Gratis">Gratis (Berbagi Terbuka)</option>
                </select>
              </div>
            </div>

            {docAccessType === 'Berbayar' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Harga Dokumen (Rupiah)
                </label>
                <input
                  type="number"
                  min={1000}
                  max={10000000}
                  step={500}
                  required
                  value={docPriceIdr}
                  onChange={(e) => setDocPriceIdr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jumlah Halaman / Sheet
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={docPages}
                  onChange={(e) => setDocPages(e.target.value)}
                  placeholder="Mis. 42 halaman"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Versi / Edisi</label>
                <input
                  type="text"
                  maxLength={50}
                  value={docVersion}
                  onChange={(e) => setDocVersion(e.target.value)}
                  placeholder="Edisi 2026"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ringkasan Isi</label>
              <textarea
                rows={3}
                required
                minLength={15}
                maxLength={400}
                value={docSummary}
                onChange={(e) => setDocSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Poin Manfaat / Daftar Isi (1 baris = 1 poin)
              </label>
              <textarea
                rows={3}
                value={docHighlightsText}
                onChange={(e) => setDocHighlightsText(e.target.value)}
                placeholder={'Matriks RUK lengkap...\nFormat evaluasi PKP...'}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Berkas Dokumen (PDF / DOCX / XLSX / PPTX / ZIP)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {docAttachedFileName
                      ? `Terlampir: ${docAttachedFileName} (${docFormat} · ${docSizeLabel})`
                      : 'Belum ada berkas terunggah (maks. 10 MB)'}
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{docUploading ? 'Mengunggah...' : 'Unggah File'}</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.xlsx,.pptx,.zip,application/pdf,application/zip"
                    disabled={docUploading}
                    onChange={handleDocumentFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  {docCoverUrl && (
                    <div className="w-12 h-9 rounded overflow-hidden border border-slate-200 bg-white shrink-0">
                      <SafeImage src={docCoverUrl} alt="Sampul dokumen" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <span className="text-xs font-semibold text-slate-700 truncate">Sampul Dokumen (Opsional)</span>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Ganti Sampul JPG/PNG</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={docIsActive}
                onChange={(e) => setDocIsActive(e.target.checked)}
              />
              <span>Tampilkan item ini di katalog publik</span>
            </label>

            <button
              type="submit"
              disabled={docSaving || docUploading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[44px] disabled:opacity-60"
            >
              {docSaving ? 'Menyimpan...' : editingDocId ? 'Simpan Perubahan Dokumen' : 'Publikasikan ke Katalog'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {documents.map((item) => {
              const isEditing = editingDocId === item.id;
              const isConfirmDelete = confirmDeleteDocId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    isEditing
                      ? 'border-teal-600 bg-teal-50/30 ring-2 ring-teal-600/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-slate-500">
                      <span className="font-semibold text-teal-800">{item.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-tabular font-semibold text-slate-800">
                        {formatRupiah(item.priceIdr)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {item.fileFormat} ({item.fileSizeLabel})
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-tabular">{item.downloadCount}x unduh</span>
                      {!item.isActive && <span className="text-rose-700 font-semibold"> · Tersembunyi</span>}
                    </p>
                    <h3 className="text-sm font-display font-bold text-slate-900">{item.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{item.summary}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleQuickToggleAccess(item)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                        item.accessType === 'Gratis' || item.priceIdr === 0
                          ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                          : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      <span>
                        {item.accessType === 'Gratis' || item.priceIdr === 0
                          ? 'Jadikan Berbayar'
                          : 'Jadikan Gratis'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQuickToggleVisibility(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    >
                      <span>{item.isActive ? 'Sembunyikan' : 'Tampilkan'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAdminDownloadDoc(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditDoc(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isEditing ? 'Sedang Diedit' : 'Edit'}</span>
                    </button>
                    {isConfirmDelete ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDoc(item.id)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-700 text-white hover:bg-rose-800"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDocId(null)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDocId(item.id)}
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

      {/* SUB-TAB 3: PAYMENT ACCOUNTS CONFIGURATION */}
      {subTab === 'rekening' && (
        <form onSubmit={handleSaveAccounts} className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                Pengaturan Rekening Tujuan Transfer (Puskesmas & Admin)
              </h2>
              <p className="text-xs text-slate-600">
                Pembeli dokumen berbayar akan diarahkan langsung ke rekening resmi Puskesmas atau rekening Admin yang diaktifkan di bawah ini.
              </p>
            </div>
            <button
              type="submit"
              disabled={acctSaving}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[42px] whitespace-nowrap shrink-0"
            >
              {acctSaving ? 'Menyimpan...' : 'Simpan Pengaturan Rekening'}
            </button>
          </div>

          {acctMsg && (
            <div
              role="status"
              className={`p-3.5 rounded-lg border text-xs ${
                acctMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {acctMsg.text}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Rekening Puskesmas */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-display font-bold text-slate-900">
                  <Building2 className="w-4 h-4 text-teal-700" />
                  <span>Rekening Resmi Puskesmas</span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accountsDraft.puskesmas.enabled}
                    onChange={(e) =>
                      setAccountsDraft((prev) => ({
                        ...prev,
                        puskesmas: { ...prev.puskesmas, enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>Aktifkan</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Label Tampilan</label>
                <input
                  type="text"
                  value={accountsDraft.puskesmas.label}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      puskesmas: { ...prev.puskesmas, label: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Bank</label>
                <input
                  type="text"
                  value={accountsDraft.puskesmas.bankName}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      puskesmas: { ...prev.puskesmas, bankName: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Rekening</label>
                <input
                  type="text"
                  value={accountsDraft.puskesmas.accountNumber}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      puskesmas: { ...prev.puskesmas, accountNumber: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Atas Nama Pemilik Rekening</label>
                <input
                  type="text"
                  value={accountsDraft.puskesmas.accountHolder}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      puskesmas: { ...prev.puskesmas, accountHolder: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Instruksi Transfer</label>
                <textarea
                  rows={2}
                  value={accountsDraft.puskesmas.instructions}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      puskesmas: { ...prev.puskesmas, instructions: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>

            {/* Rekening Admin */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-display font-bold text-slate-900">
                  <UserCheck className="w-4 h-4 text-sky-700" />
                  <span>Rekening Admin Pengelola</span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accountsDraft.admin.enabled}
                    onChange={(e) =>
                      setAccountsDraft((prev) => ({
                        ...prev,
                        admin: { ...prev.admin, enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>Aktifkan</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Label Tampilan</label>
                <input
                  type="text"
                  value={accountsDraft.admin.label}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      admin: { ...prev.admin, label: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Bank / E-Wallet</label>
                <input
                  type="text"
                  value={accountsDraft.admin.bankName}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      admin: { ...prev.admin, bankName: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Rekening</label>
                <input
                  type="text"
                  value={accountsDraft.admin.accountNumber}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      admin: { ...prev.admin, accountNumber: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Atas Nama Pemilik Rekening</label>
                <input
                  type="text"
                  value={accountsDraft.admin.accountHolder}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      admin: { ...prev.admin, accountHolder: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Instruksi Transfer</label>
                <textarea
                  rows={2}
                  value={accountsDraft.admin.instructions}
                  onChange={(e) =>
                    setAccountsDraft((prev) => ({
                      ...prev,
                      admin: { ...prev.admin, instructions: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Authenticated Proof Image Preview Modal */}
      {proofPreviewUrl && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setProofPreviewUrl(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Bukti Transfer ${proofPreviewOrderCode}`}
        >
          <div className="max-w-lg w-full bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <p className="text-sm font-display font-bold text-slate-900">
                Bukti Transfer — {proofPreviewOrderCode}
              </p>
              <button
                type="button"
                onClick={() => {
                  setProofPreviewUrl(null);
                }}
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="Tutup pratinjau bukti transfer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex justify-center max-h-[75vh] overflow-auto">
              <img
                src={proofPreviewUrl}
                alt={`Bukti transfer ${proofPreviewOrderCode}`}
                className="max-w-full rounded-lg border border-slate-200"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
