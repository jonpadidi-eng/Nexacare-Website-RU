export const DEFAULT_OWNER_BRAND_NAME = 'Karya Digital Studio';
export const DEFAULT_OWNER_BRAND_TAGLINE = 'Pesan Produk Digital · WA 081 355 315 819';
export const DEFAULT_OWNER_WHATSAPP = '081 355 315 819';

/**
 * Normalizes an Indonesian or international phone string to a digits-only WhatsApp ID
 * suitable for `https://wa.me/<digits>`.
 */
export function normalizeWhatsappDigits(rawPhone?: string): string {
  const digitsOnly = (rawPhone || DEFAULT_OWNER_WHATSAPP).replace(/\D/g, '');
  if (!digitsOnly) return '6281355315819';
  if (digitsOnly.startsWith('0')) {
    return `62${digitsOnly.slice(1)}`;
  }
  if (digitsOnly.startsWith('62')) {
    return digitsOnly;
  }
  if (digitsOnly.startsWith('8')) {
    return `62${digitsOnly}`;
  }
  return digitsOnly;
}

/**
 * Formats WhatsApp URL safely for direct digital product ordering.
 */
export function buildWhatsappOrderUrl(rawPhone?: string, customMessage?: string): string {
  const digits = normalizeWhatsappDigits(rawPhone);
  const message =
    customMessage ||
    'Halo Admin, saya ingin memesan produk digital (PTP / Modul / Artikel / Template Kerja). Mohon informasi lebih lanjut.';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
