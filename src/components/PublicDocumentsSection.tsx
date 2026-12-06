import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Landmark,
  Search,
  ShieldCheck,
  ShoppingBag,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  DigitalDocumentItem,
  DocumentCategory,
  PaymentAccountsConfig,
  PaymentDestinationType,
  PublicDocumentOrderStatus,
  SiteLayoutModel,
} from '../types/puskesmas';
import { SafeImage } from './BrandMark';

interface PublicDocumentsSectionProps {
  documents: DigitalDocumentItem[];
  paymentAccounts: PaymentAccountsConfig;
  primaryColor: string;
  accentColor: string;
  cardBg: string;
  subtleBg: string;
  puskesmasName: string;
  layoutModel?: SiteLayoutModel;
  onDocumentsChanged?: () => void;
}

interface SavedOrderReceipt {
  orderCode: string;
  accessKey: string;
  documentId: string;
  documentTitle: string;
}

const ORDERS_STORAGE_KEY = 'puskesmas_doc_order_receipts';

function loadSavedReceipts(): Record<string, SavedOrderReceipt> {
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedOrderReceipt>) : {};
  } catch {
    return {};
  }
}

function saveReceipt(receipt: SavedOrderReceipt): void {
  try {
    const current = loadSavedReceipts();
    current[receipt.orderCode] = receipt;
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

function formatRupiah(amount: number): string {
  if (!amount || amount <= 0) return 'Gratis';
  return `Rp ${new Intl.NumberFormat('id-ID').format(amount)}`;
}

const CATEGORY_OPTIONS: ('Semua' | DocumentCategory)[] = [
  'Semua',
  'PTP (Perencanaan Tingkat Puskesmas)',
  'Modul & Panduan',
  'Template Kerja',
  'Artikel Ilmiah & Kajian',
];

const CATEGORY_COLORS: Record<DocumentCategory, string> = {
  'PTP (Perencanaan Tingkat Puskesmas)': '#0F766E',
  'Modul & Panduan': '#4338CA',
  'Template Kerja': '#D97706',
  'Artikel Ilmiah & Kajian': '#BE123C',
};

export const PublicDocumentsSection: React.FC<PublicDocumentsSectionProps> = ({
  documents,
  paymentAccounts,
  primaryColor,
  accentColor,
  cardBg,
  subtleBg,
  puskesmasName,
  layoutModel = 'modern-berwarna',
  onDocumentsChanged,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | DocumentCategory>('Semua');
  const [accessFilter, setAccessFilter] = useState<'Semua' | 'Gratis' | 'Berbayar'>('Semua');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const isColorful = layoutModel === 'modern-berwarna' || layoutModel === 'sorotan-baliho';

  // Checkout Modal State
  const [checkoutDoc, setCheckoutDoc] = useState<DigitalDocumentItem | null>(null);
  const [destinationType, setDestinationType] = useState<PaymentDestinationType>(
    paymentAccounts?.puskesmas?.enabled ? 'puskesmas' : 'admin'
  );
  const [buyerName, setBuyerName] = useState('');
  const [buyerInstitution, setBuyerInstitution] = useState('');
  const [buyerContact, setBuyerContact] = useState('');
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Active Created Order Receipt + Proof Upload
  const [createdOrder, setCreatedOrder] = useState<{
    order: PublicDocumentOrderStatus;
    accessKey: string;
  } | null>(null);
  const [transferNote, setTransferNote] = useState('');
  const [proofUploading, setProofUploading] = useState(false);
  const [proofMessage, setProofMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Order Lookup Modal State
  const [lookupModalOpen, setLookupModalOpen] = useState(false);
  const [lookupOrderCode, setLookupOrderCode] = useState('');
  const [lookupAccessKey, setLookupAccessKey] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupOrder, setLookupOrder] = useState<PublicDocumentOrderStatus | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!checkoutDoc && !lookupModalOpen) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (checkoutDoc) setCheckoutDoc(null);
        else if (lookupModalOpen) setLookupModalOpen(false);
      }
    }
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [checkoutDoc, lookupModalOpen]);

  const filteredDocuments = useMemo(() => {
    return documents.filter((d) => {
      if (selectedCategory !== 'Semua' && d.category !== selectedCategory) return false;
      const isFree = d.accessType === 'Gratis' || d.priceIdr === 0;
      if (accessFilter === 'Gratis' && !isFree) return false;
      if (accessFilter === 'Berbayar' && isFree) return false;
      return true;
    });
  }, [documents, selectedCategory, accessFilter]);

  const savedReceiptsMap = useMemo(() => loadSavedReceipts(), [createdOrder, lookupModalOpen]);
  const savedReceiptsList = useMemo(() => Object.values(savedReceiptsMap).reverse().slice(0, 4), [savedReceiptsMap]);

  function handleCopyText(key: string, text: string) {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    });
  }

  function openCheckout(doc: DigitalDocumentItem) {
    setCheckoutDoc(doc);
    setCreatedOrder(null);
    setOrderError(null);
    setProofMessage(null);
    setTransferNote('');
    setDestinationType(paymentAccounts?.puskesmas?.enabled ? 'puskesmas' : 'admin');
  }

  async function handleDownloadFile(
    doc: DigitalDocumentItem,
    orderCode?: string,
    accessKey?: string
  ) {
    setDownloadingDocId(doc.id);
    setDownloadError(null);
    try {
      const url = orderCode
        ? `/api/public/documents/${encodeURIComponent(doc.id)}/download?orderCode=${encodeURIComponent(orderCode)}`
        : `/api/public/documents/${encodeURIComponent(doc.id)}/download`;
      const res = await fetch(url, {
        headers: accessKey ? { 'x-order-access-key': accessKey } : undefined,
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        const msg = errJson.error || 'Gagal mengunduh berkas dokumen.';
        setDownloadError(msg);
        setLookupError(msg);
        return;
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download =
        doc.attachedFileName || `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${doc.fileFormat.toLowerCase()}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);
      onDocumentsChanged?.();
    } catch {
      const msg = 'Gangguan jaringan saat mengunduh berkas dokumen.';
      setDownloadError(msg);
      setLookupError(msg);
    } finally {
      setDownloadingDocId(null);
    }
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!checkoutDoc) return;
    setOrderError(null);
    setOrderSubmitting(true);
    try {
      const res = await fetch('/api/public/document-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: checkoutDoc.id,
          buyerName,
          buyerInstitution,
          buyerContact,
          destinationType,
        }),
      });
      const json = (await res.json()) as {
        order?: PublicDocumentOrderStatus;
        accessKey?: string;
        error?: string;
      };
      if (!res.ok || !json.order || !json.accessKey) {
        setOrderError(json.error || 'Gagal membuat pesanan dokumen.');
      } else {
        setCreatedOrder({ order: json.order, accessKey: json.accessKey });
        saveReceipt({
          orderCode: json.order.orderCode,
          accessKey: json.accessKey,
          documentId: json.order.documentId,
          documentTitle: json.order.documentTitle,
        });
        setBuyerName('');
        setBuyerInstitution('');
        setBuyerContact('');
      }
    } catch {
      setOrderError('Gangguan jaringan saat memproses pesanan.');
    } finally {
      setOrderSubmitting(false);
    }
  }

  async function handleProofUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    orderCode: string,
    accessKey: string
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofMessage(null);
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setProofMessage({ type: 'error', text: 'Gunakan bukti transfer format JPG, PNG, atau WebP.' });
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setProofMessage({ type: 'error', text: 'Ukuran gambar bukti transfer maksimal 2 MB.' });
      e.target.value = '';
      return;
    }

    setProofUploading(true);
    try {
      const res = await fetch(`/api/public/document-orders/${encodeURIComponent(orderCode)}/proof`, {
        method: 'POST',
        headers: {
          'Content-Type': file.type,
          'x-order-access-key': accessKey,
          'x-transfer-note': encodeURIComponent(transferNote),
        },
        body: file,
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setProofMessage({ type: 'error', text: json.error || 'Gagal mengunggah bukti transfer.' });
      } else {
        setProofMessage({
          type: 'success',
          text: json.message || 'Bukti transfer berhasil diunggah. Menunggu verifikasi Admin.',
        });
        if (createdOrder && createdOrder.order.orderCode === orderCode) {
          setCreatedOrder({
            ...createdOrder,
            order: { ...createdOrder.order, status: 'Bukti Diunggah', hasPaymentProof: true },
          });
        }
        if (lookupOrder && lookupOrder.orderCode === orderCode) {
          setLookupOrder({ ...lookupOrder, status: 'Bukti Diunggah', hasPaymentProof: true });
        }
      }
    } catch {
      setProofMessage({ type: 'error', text: 'Gangguan jaringan saat mengunggah bukti transfer.' });
    } finally {
      setProofUploading(false);
      e.target.value = '';
    }
  }

  async function handleSubmitTransferNote(
    e: React.FormEvent,
    orderCode: string,
    accessKey: string
  ) {
    e.preventDefault();
    setProofMessage(null);
    setProofUploading(true);
    try {
      const res = await fetch(`/api/public/document-orders/${encodeURIComponent(orderCode)}/note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessKey, transferNote }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setProofMessage({ type: 'error', text: json.error || 'Gagal mengirim konfirmasi transfer.' });
      } else {
        setProofMessage({
          type: 'success',
          text: json.message || 'Konfirmasi transfer terkirim ke petugas admin.',
        });
        if (createdOrder && createdOrder.order.orderCode === orderCode) {
          setCreatedOrder({
            ...createdOrder,
            order: { ...createdOrder.order, status: 'Bukti Diunggah' },
          });
        }
      }
    } catch {
      setProofMessage({ type: 'error', text: 'Gangguan jaringan.' });
    } finally {
      setProofUploading(false);
    }
  }

  async function performLookup(codeToFind: string, keyToUse: string) {
    setLookupError(null);
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/public/document-orders/${encodeURIComponent(codeToFind.trim().toUpperCase())}`,
        {
          headers: keyToUse.trim() ? { 'x-order-access-key': keyToUse.trim() } : undefined,
        }
      );
      const json = (await res.json()) as PublicDocumentOrderStatus & { error?: string };
      if (!res.ok) {
        setLookupOrder(null);
        setLookupError(json.error || 'Kode pesanan tidak ditemukan.');
      } else {
        setLookupOrder(json);
      }
    } catch {
      setLookupError('Gagal memeriksa status pesanan.');
    } finally {
      setLookupLoading(false);
    }
  }

  const hasEnabledBank =
    Boolean(paymentAccounts?.puskesmas?.enabled) || Boolean(paymentAccounts?.admin?.enabled);
  const activeBankOption = paymentAccounts?.[destinationType]?.enabled
    ? paymentAccounts[destinationType]
    : paymentAccounts?.puskesmas?.enabled
    ? paymentAccounts.puskesmas
    : paymentAccounts?.admin?.enabled
    ? paymentAccounts.admin
    : null;

  return (
    <section
      id="dokumen"
      className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16 border-b border-slate-200/80"
    >
      {/* Header & Order Lookup Trigger */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <span
              className="w-7 h-1 rounded-full shrink-0"
              style={{ backgroundColor: isColorful ? '#4338CA' : primaryColor }}
              aria-hidden="true"
            />
            <p className="text-xs font-bold tracking-wide text-slate-600">
              Pustaka Dokumen, Modul & Template Kerja
            </p>
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-[2rem] font-display font-extrabold text-slate-950 tracking-tight text-balance">
            <span style={{ color: primaryColor }}>Dokumen PTP & Modul</span>, Artikel serta{' '}
            <span style={{ color: accentColor }}>Template Kerja</span>
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Berbagi berkas gratis maupun paket dokumen berbayar {puskesmasName} yang dikelola admin
            dengan transfer langsung ke rekening Puskesmas atau Admin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setLookupModalOpen(true);
              setLookupError(null);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors min-h-[42px] whitespace-nowrap"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Cek Pesanan & Unduh Dokumen</span>
          </button>
        </div>
      </div>

      {/* Category & Access Type Filter Bars + Direct Payment Destination Ribbon */}
      <div className="space-y-6 mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg border border-slate-200 w-fit max-w-full"
            style={{ backgroundColor: subtleBg }}
            role="tablist"
            aria-label="Filter kategori dokumen"
          >
            {CATEGORY_OPTIONS.map((cat) => {
              const active = selectedCategory === cat;
              const shortLabel =
                cat === 'PTP (Perencanaan Tingkat Puskesmas)'
                  ? 'Dokumen PTP'
                  : cat === 'Artikel Ilmiah & Kajian'
                  ? 'Artikel & Kajian'
                  : cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                    active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center gap-1 p-1 rounded-lg border border-slate-200"
            style={{ backgroundColor: subtleBg }}
            role="tablist"
            aria-label="Filter akses gratis atau berbayar"
          >
            {(['Semua', 'Gratis', 'Berbayar'] as const).map((acc) => {
              const active = accessFilter === acc;
              return (
                <button
                  key={acc}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setAccessFilter(acc)}
                  className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                    active ? 'text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor:
                            acc === 'Gratis' ? accentColor : acc === 'Berbayar' ? primaryColor : '#0F172A',
                        }
                      : undefined
                  }
                >
                  {acc === 'Gratis' ? 'Unduh Gratis' : acc === 'Berbayar' ? 'Berbayar' : 'Semua'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Official Payment Destinations Summary */}
        <div
          className="rounded-xl border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-2 gap-4"
          style={{ backgroundColor: cardBg }}
        >
          {(['puskesmas', 'admin'] as PaymentDestinationType[]).map((dest) => {
            const acct = paymentAccounts?.[dest];
            if (!acct) return null;
            return (
              <div
                key={dest}
                className={`flex items-start justify-between gap-3 p-3.5 rounded-lg border ${
                  acct.enabled ? 'border-slate-200 bg-slate-50/70' : 'border-slate-200 bg-slate-100/60 opacity-60'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    {dest === 'puskesmas' ? (
                      <Building2 className="w-4 h-4 shrink-0" style={{ color: primaryColor }} aria-hidden="true" />
                    ) : (
                      <UserCheck className="w-4 h-4 shrink-0" style={{ color: accentColor }} aria-hidden="true" />
                    )}
                    <span>{acct.label}</span>
                    {!acct.enabled && <span className="text-slate-500 font-normal">· Nonaktif</span>}
                  </div>
                  <p className="text-xs text-slate-700 font-medium">{acct.bankName}</p>
                  <p className="text-sm font-mono-tabular font-bold text-slate-950">
                    {acct.accountNumber}
                  </p>
                  <p className="text-xs text-slate-600 truncate">a.n. {acct.accountHolder}</p>
                </div>

                {acct.enabled && (
                  <button
                    type="button"
                    onClick={() => handleCopyText(`strip-${dest}`, acct.accountNumber)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shrink-0 min-h-[34px]"
                  >
                    {copiedKey === `strip-${dest}` ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {downloadError && (
        <div role="alert" className="mb-6 p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-900">
          {downloadError}
        </div>
      )}

      {/* Document Cards Grid */}
      {filteredDocuments.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Belum ada dokumen atau template pada kategori ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredDocuments.map((doc) => {
            const isFree = doc.accessType === 'Gratis' || doc.priceIdr === 0;
            const isDownloading = downloadingDocId === doc.id;
            const catColor = isColorful
              ? CATEGORY_COLORS[doc.category] || primaryColor
              : isFree
              ? accentColor
              : primaryColor;
            return (
              <article
                key={doc.id}
                className="rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                style={{ backgroundColor: cardBg }}
              >
                <div>
                  <div className="h-1.5 w-full" style={{ backgroundColor: catColor }} aria-hidden="true" />
                  <div className="aspect-[16/9] bg-slate-100 overflow-hidden border-b border-slate-200/80">
                    <SafeImage
                      src={doc.coverImageUrl}
                      alt={doc.title}
                      className="w-full h-full object-cover"
                      fallbackLabel={doc.category}
                    />
                  </div>

                  <div className="p-5 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className="font-semibold"
                        style={{ color: isFree ? accentColor : primaryColor }}
                      >
                        {doc.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {doc.fileFormat} ({doc.fileSizeLabel})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.pagesOrSheets}</span>
                    </div>

                    <h3 className="text-lg sm:text-xl font-display font-bold text-slate-900 leading-snug">
                      {doc.title}
                    </h3>

                    <p className="text-sm text-slate-600 leading-relaxed">{doc.summary}</p>

                    {doc.highlights && doc.highlights.length > 0 && (
                      <ul className="space-y-1.5 pt-1 text-xs text-slate-700">
                        {doc.highlights.slice(0, 3).map((point, idx) => (
                          <li key={idx} className="flex items-start gap-2 leading-relaxed">
                            <FileText
                              className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400"
                              aria-hidden="true"
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="px-5 sm:px-6 py-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-slate-50/50">
                  <div>
                    <p className="text-[11px] text-slate-500">
                      {doc.version} · <span className="font-mono-tabular">{doc.downloadCount}x diunduh</span>
                    </p>
                    <p
                      className="text-base sm:text-lg font-display font-bold font-mono-tabular"
                      style={{ color: isFree ? accentColor : '#0F172A' }}
                    >
                      {formatRupiah(doc.priceIdr)}
                    </p>
                  </div>

                  {isFree ? (
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => void handleDownloadFile(doc)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white rounded-lg min-h-[44px] transition-opacity hover:opacity-90 whitespace-nowrap disabled:opacity-60"
                      style={{ backgroundColor: accentColor }}
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>{isDownloading ? 'Mengunduh...' : 'Unduh Gratis'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openCheckout(doc)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white rounded-lg min-h-[44px] transition-opacity hover:opacity-90 whitespace-nowrap"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                      <span>Pesan & Transfer</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* CHECKOUT & DIRECT TRANSFER MODAL */}
      {checkoutDoc && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCheckoutDoc(null);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-modal-title"
        >
          <div className="w-full sm:max-w-2xl bg-white sm:rounded-xl rounded-t-xl border border-slate-200 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  {createdOrder ? 'Instruksi Transfer & Bukti Pembayaran' : 'Pemesanan Dokumen Resmi'}
                </p>
                <h3 id="checkout-modal-title" className="text-base sm:text-lg font-display font-bold text-slate-900">
                  {checkoutDoc.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutDoc(null)}
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0"
                aria-label="Tutup formulir pemesanan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {!createdOrder ? (
                <form onSubmit={handleCreateOrder} className="space-y-4">
                  <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-900">{checkoutDoc.category}</span> ·{' '}
                      <span className="font-mono-tabular">
                        {checkoutDoc.fileFormat} ({checkoutDoc.fileSizeLabel})
                      </span>
                    </div>
                    <p className="text-lg font-display font-bold font-mono-tabular text-slate-950">
                      {formatRupiah(checkoutDoc.priceIdr)}
                    </p>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-700 mb-2">
                      Pilih Rekening Tujuan Transfer Langsung
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(['puskesmas', 'admin'] as PaymentDestinationType[]).map((dest) => {
                        const acct = paymentAccounts?.[dest];
                        if (!acct || !acct.enabled) return null;
                        const active = destinationType === dest;
                        return (
                          <button
                            key={dest}
                            type="button"
                            onClick={() => setDestinationType(dest)}
                            className={`text-left p-3.5 rounded-lg border transition-colors space-y-1 ${
                              active
                                ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                              <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{acct.label}</span>
                            </div>
                            <p className="text-xs text-slate-600">{acct.bankName}</p>
                            <p className="text-xs font-mono-tabular font-semibold text-slate-900">
                              {acct.accountNumber}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {activeBankOption ? (
                    <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/80 text-xs text-slate-700 space-y-1">
                      <p className="font-semibold text-slate-900">
                        Tujuan: {activeBankOption.bankName} — {activeBankOption.accountNumber}
                      </p>
                      <p>Atas Nama: {activeBankOption.accountHolder}</p>
                      <p className="text-slate-600">{activeBankOption.instructions}</p>
                    </div>
                  ) : (
                    <div role="alert" className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900">
                      Rekening tujuan transfer belum diaktifkan oleh admin. Silakan hubungi petugas Puskesmas untuk informasi pembayaran.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="ordBuyerName" className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Lengkap Pemesan
                      </label>
                      <input
                        id="ordBuyerName"
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Mis. dr. Andi / Tim Mutu"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label htmlFor="ordBuyerInst" className="block text-xs font-semibold text-slate-700 mb-1">
                        Instansi / Puskesmas (Opsional)
                      </label>
                      <input
                        id="ordBuyerInst"
                        type="text"
                        maxLength={100}
                        value={buyerInstitution}
                        onChange={(e) => setBuyerInstitution(e.target.value)}
                        placeholder="Mis. Puskesmas Ranteuma"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ordBuyerContact" className="block text-xs font-semibold text-slate-700 mb-1">
                      Email atau WhatsApp Aktif (untuk konfirmasi admin)
                    </label>
                    <input
                      id="ordBuyerContact"
                      type="text"
                      required
                      minLength={5}
                      maxLength={80}
                      value={buyerContact}
                      onChange={(e) => setBuyerContact(e.target.value)}
                      placeholder="Mis. nama@puskesmas.id atau 0812..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>

                  <div className="flex items-start gap-2 text-xs text-slate-600">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-teal-700" aria-hidden="true" />
                    <span>
                      Kontak pemesan hanya digunakan secara internal oleh petugas verifikasi dan tidak
                      ditampilkan pada halaman publik.
                    </span>
                  </div>

                  {orderError && (
                    <div role="alert" className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-900">
                      {orderError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={orderSubmitting || !hasEnabledBank}
                    className="w-full py-3 px-5 text-sm font-semibold text-white rounded-lg min-h-[44px] disabled:opacity-60"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {orderSubmitting ? 'Membuat Pesanan...' : 'Buat Kode Pesanan & Lihat Rekening Transfer'}
                  </button>
                </form>
              ) : (
                <div className="space-y-5">
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 space-y-2">
                    <p className="text-xs font-semibold text-emerald-900">
                      Pesanan Berhasil Dicatat — Simpan Kode Pesanan & Kunci Akses Anda
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="p-2.5 rounded-lg bg-white border border-emerald-200 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] text-slate-500">Kode Pesanan</p>
                          <p className="text-sm font-mono-tabular font-bold text-slate-900">
                            {createdOrder.order.orderCode}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText('ord-code', createdOrder.order.orderCode)}
                          className="p-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded"
                        >
                          {copiedKey === 'ord-code' ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white border border-emerald-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-500">Kunci Akses Unduhan</p>
                          <p className="text-xs font-mono-tabular font-bold text-slate-900 truncate">
                            {createdOrder.accessKey}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText('ord-key', createdOrder.accessKey)}
                          className="p-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded shrink-0"
                        >
                          {copiedKey === 'ord-key' ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-600">Total Transfer</span>
                      <span className="font-mono-tabular font-bold text-lg text-slate-950">
                        {formatRupiah(createdOrder.order.priceIdr)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      <strong>Rekening Tujuan:</strong> {createdOrder.order.destinationSummary}
                    </p>
                    <p className="text-xs text-slate-600">
                      Status Saat Ini: <strong>{createdOrder.order.status}</strong>
                    </p>
                  </div>

                  {proofMessage && (
                    <div
                      role="status"
                      className={`p-3 rounded-lg border text-xs ${
                        proofMessage.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      {proofMessage.text}
                    </div>
                  )}

                  <form
                    onSubmit={(e) =>
                      handleSubmitTransferNote(e, createdOrder.order.orderCode, createdOrder.accessKey)
                    }
                    className="space-y-3 pt-2 border-t border-slate-200"
                  >
                    <p className="text-xs font-semibold text-slate-800">
                      Konfirmasi Setelah Transfer (Unggah Bukti / Catatan Referensi)
                    </p>
                    <input
                      type="text"
                      maxLength={180}
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      placeholder="No. referensi transfer / nama pengirim di rekening"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer min-h-[42px]">
                        <Upload className="w-4 h-4" />
                        <span>{proofUploading ? 'Mengunggah...' : 'Unggah Foto Bukti Transfer'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={proofUploading}
                          onChange={(e) =>
                            void handleProofUpload(
                              e,
                              createdOrder.order.orderCode,
                              createdOrder.accessKey
                            )
                          }
                          className="hidden"
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={proofUploading || transferNote.trim().length < 4}
                        className="px-4 py-2.5 text-xs font-semibold text-white rounded-lg min-h-[42px] disabled:opacity-50"
                        style={{ backgroundColor: accentColor }}
                      >
                        Kirim Catatan Transfer
                      </button>
                    </div>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setLookupOrderCode(createdOrder.order.orderCode);
                        setLookupAccessKey(createdOrder.accessKey);
                        setCheckoutDoc(null);
                        setLookupModalOpen(true);
                        void performLookup(createdOrder.order.orderCode, createdOrder.accessKey);
                      }}
                      className="text-xs font-semibold underline underline-offset-4"
                      style={{ color: primaryColor }}
                    >
                      Cek Status Verifikasi & Unduh Nanti
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutDoc(null)}
                      className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ORDER STATUS LOOKUP & DOWNLOAD MODAL */}
      {lookupModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setLookupModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lookup-order-title"
        >
          <div className="w-full sm:max-w-xl bg-white sm:rounded-xl rounded-t-xl border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">Status Pembayaran & Unduhan</p>
                <h3 id="lookup-order-title" className="text-lg font-display font-bold text-slate-900">
                  Cek Pesanan Dokumen
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLookupModalOpen(false)}
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="Tutup pencarian pesanan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {savedReceiptsList.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-600">Pesanan Tersimpan di Perangkat Ini:</p>
                  <div className="flex flex-wrap gap-2">
                    {savedReceiptsList.map((rec) => (
                      <button
                        key={rec.orderCode}
                        type="button"
                        onClick={() => {
                          setLookupOrderCode(rec.orderCode);
                          setLookupAccessKey(rec.accessKey);
                          void performLookup(rec.orderCode, rec.accessKey);
                        }}
                        className="px-3 py-1.5 text-xs font-mono-tabular font-semibold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
                      >
                        {rec.orderCode}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void performLookup(lookupOrderCode, lookupAccessKey);
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="lookupOrdCode" className="block text-xs font-semibold text-slate-700 mb-1">
                      Kode Pesanan
                    </label>
                    <input
                      id="lookupOrdCode"
                      type="text"
                      required
                      value={lookupOrderCode}
                      onChange={(e) => setLookupOrderCode(e.target.value.toUpperCase())}
                      placeholder="ORD-2026-XXXX"
                      className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="lookupOrdKey" className="block text-xs font-semibold text-slate-700 mb-1">
                      Kunci Akses Unduhan
                    </label>
                    <input
                      id="lookupOrdKey"
                      type="text"
                      value={lookupAccessKey}
                      onChange={(e) => setLookupAccessKey(e.target.value)}
                      placeholder="Kunci akses dari struk pesanan"
                      className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white rounded-lg min-h-[44px]"
                  style={{ backgroundColor: accentColor }}
                >
                  {lookupLoading ? 'Memeriksa...' : 'Periksa Status Pesanan'}
                </button>
              </form>

              {lookupError && (
                <div role="alert" className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-900">
                  {lookupError}
                </div>
              )}

              {lookupOrder && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tabular font-bold text-slate-900">
                      {lookupOrder.orderCode}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      <CheckCircle2
                        className="w-4 h-4"
                        style={{
                          color:
                            lookupOrder.status === 'Terverifikasi / Lunas' ? primaryColor : accentColor,
                        }}
                      />
                      <span>{lookupOrder.status}</span>
                    </span>
                  </div>

                  <p className="text-sm font-display font-bold text-slate-900">
                    {lookupOrder.documentTitle}
                  </p>
                  <p className="text-xs text-slate-600">
                    Nominal: <strong className="font-mono-tabular">{formatRupiah(lookupOrder.priceIdr)}</strong> ·{' '}
                    {lookupOrder.destinationSummary}
                  </p>

                  {lookupOrder.adminNote && (
                    <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700">
                      <strong>Catatan Petugas:</strong> {lookupOrder.adminNote}
                    </div>
                  )}

                  {lookupOrder.canDownload ? (
                    <button
                      type="button"
                      onClick={() => {
                        const doc = documents.find((d) => d.id === lookupOrder.documentId);
                        if (doc) {
                          void handleDownloadFile(doc, lookupOrder.orderCode, lookupAccessKey);
                        }
                      }}
                      className="w-full py-3 px-4 text-sm font-semibold text-white rounded-lg min-h-[44px] inline-flex items-center justify-center gap-2"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <Download className="w-4 h-4" />
                      <span>Pembayaran Terverifikasi — Unduh Dokumen Sekarang</span>
                    </button>
                  ) : (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {lookupOrder.status === 'Terverifikasi / Lunas'
                        ? 'Pembayaran lunas. Masukkan Kunci Akses Unduhan yang sesuai untuk membuka tombol unduh.'
                        : 'Akses unduhan akan otomatis terbuka setelah Admin memverifikasi transfer Anda.'}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
