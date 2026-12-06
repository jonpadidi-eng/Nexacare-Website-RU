import path from 'path';

export function sanitizeText(input: unknown, maxLength = 240): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeMultilineText(input: unknown, maxLength = 3000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLength);
}

export function validateHexColor(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function validateSafeAssetOrUrl(input: unknown, allowEmpty = true): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return allowEmpty ? '' : '';
  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/uploads/')
  ) {
    if (trimmed.includes('..') || /[\s<>'"`]/.test(trimmed)) return '';
    return trimmed;
  }
  if (trimmed.startsWith('#')) {
    return /^#[a-zA-Z0-9_-]+$/.test(trimmed) ? trimmed : '#jadwal';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function detectSensitivePatientData(text: string): { flagged: boolean; reason?: string } {
  if (!text) return { flagged: false };

  // 16-digit Indonesian NIK pattern
  if (/\b\d{16}\b/.test(text)) {
    return {
      flagged: true,
      reason: 'Terdeteksi pola 16 digit angka (menyerupai NIK). Demi privasi pasien, jangan mencantumkan NIK pada ruang publik.',
    };
  }

  // Explicit Medical Record / Personal Identity markers
  const sensitiveMarkers = [
    /\bno\.?\s*rm\b/i,
    /\bnomor\s+rekam\s+medis\b/i,
    /\brekam\s+medis\b/i,
    /\bnik\s*[:=]/i,
    /\bno\.?\s*ktp\b/i,
    /\bno\.?\s*bpjs\b/i,
    /\balamat\s+rumah\s*[:=]/i,
  ];

  for (const pattern of sensitiveMarkers) {
    if (pattern.test(text)) {
      return {
        flagged: true,
        reason: 'Terdeteksi keterangan identitas pribadi/rekam medis pasien (NIK, No. RM, BPJS, atau alamat rumah). Hapus data pribadi sebelum menyimpan.',
      };
    }
  }

  return { flagged: false };
}

export function validateImageMagicBytes(
  buffer: Buffer,
  contentType: string
): { valid: boolean; ext?: 'jpg' | 'png' | 'webp'; error?: string } {
  const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'File gambar kosong.' };
  }
  if (buffer.length > MAX_BYTES) {
    return { valid: false, error: 'Ukuran file melebihi batas maksimal 2 MB.' };
  }

  const normalizedType = contentType.split(';')[0].trim().toLowerCase();
  const isJpeg =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (normalizedType === 'image/jpeg' && isJpeg) {
    return { valid: true, ext: 'jpg' };
  }
  if (normalizedType === 'image/png' && isPng) {
    return { valid: true, ext: 'png' };
  }
  if (normalizedType === 'image/webp' && isWebp) {
    return { valid: true, ext: 'webp' };
  }

  return {
    valid: false,
    error: 'Format gambar tidak valid atau tidak sesuai isi file. Hanya JPG, PNG, dan WebP asli yang diizinkan.',
  };
}

export function resolveSafeUploadPath(uploadsDir: string, filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(filename)) {
    return null;
  }
  const baseDir = path.resolve(uploadsDir);
  const resolvedPath = path.resolve(baseDir, filename);
  if (!resolvedPath.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolvedPath;
}

export function validateDocumentMagicBytes(
  buffer: Buffer,
  contentType: string,
  requestedFormat: string
): { valid: boolean; ext?: 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'zip'; error?: string } {
  const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Berkas dokumen kosong.' };
  }
  if (buffer.length > MAX_BYTES) {
    return { valid: false, error: 'Ukuran berkas dokumen melebihi batas maksimal 10 MB.' };
  }

  const normalizedType = contentType.split(';')[0].trim().toLowerCase();
  const fmt = requestedFormat.trim().toLowerCase();

  // PDF signature: %PDF-
  const isPdf =
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d;

  // OOXML / ZIP signature: PK\x03\x04
  const isZipBased =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;

  if ((normalizedType === 'application/pdf' || fmt === 'pdf') && isPdf) {
    return { valid: true, ext: 'pdf' };
  }

  if (isZipBased) {
    if (
      normalizedType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      fmt === 'docx'
    ) {
      return { valid: true, ext: 'docx' };
    }
    if (
      normalizedType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      fmt === 'xlsx'
    ) {
      return { valid: true, ext: 'xlsx' };
    }
    if (
      normalizedType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
      fmt === 'pptx'
    ) {
      return { valid: true, ext: 'pptx' };
    }
    if (normalizedType === 'application/zip' || normalizedType === 'application/x-zip-compressed' || fmt === 'zip') {
      return { valid: true, ext: 'zip' };
    }
  }

  return {
    valid: false,
    error:
      'Format berkas ditolak atau isi berkas tidak cocok. Hanya PDF, DOCX, XLSX, PPTX, atau ZIP asli (maks. 10 MB) yang diizinkan.',
  };
}

export function resolveSafeDocumentPath(documentsDir: string, filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.(pdf|docx|xlsx|pptx|zip)$/.test(filename)) {
    return null;
  }
  const baseDir = path.resolve(documentsDir);
  const resolvedPath = path.resolve(baseDir, filename);
  if (!resolvedPath.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolvedPath;
}

export function parseAndValidateEducationVideo(
  rawUrl: unknown,
  rawDurationMinutes?: unknown
): {
  valid: boolean;
  platform: 'none' | 'youtube' | 'drive';
  canonicalUrl: string;
  embedUrl: string;
  durationMinutes?: number;
  error?: string;
} {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: true, platform: 'none', canonicalUrl: '', embedUrl: '' };
  }

  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      platform: 'none',
      canonicalUrl: '',
      embedUrl: '',
      error: 'Format URL video tidak valid. Gunakan link lengkap https:// dari YouTube atau Google Drive.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      platform: 'none',
      canonicalUrl: '',
      embedUrl: '',
      error: 'Link video edukasi wajib menggunakan protokol aman HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  let platform: 'none' | 'youtube' | 'drive' = 'none';
  let canonicalUrl = '';
  let embedUrl = '';

  if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtube-nocookie.com'
  ) {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/watch')) {
      videoId = parsed.searchParams.get('v') || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.replace('/embed/', '').split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.replace('/shorts/', '').split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/live/')) {
      videoId = parsed.pathname.replace('/live/', '').split('/')[0] || '';
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return {
        valid: false,
        platform: 'none',
        canonicalUrl: '',
        embedUrl: '',
        error: 'ID video YouTube tidak valid atau tidak lengkap.',
      };
    }

    platform = 'youtube';
    canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
  } else if (host === 'drive.google.com') {
    let fileId = '';
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,80})/);
    if (fileMatch) {
      fileId = fileMatch[1];
    } else {
      const idParam = parsed.searchParams.get('id') || '';
      if (/^[a-zA-Z0-9_-]{10,80}$/.test(idParam)) {
        fileId = idParam;
      }
    }

    if (!fileId) {
      return {
        valid: false,
        platform: 'none',
        canonicalUrl: '',
        embedUrl: '',
        error: 'Link Google Drive harus mengarah ke berkas video (/file/d/ID_BERKAS/view).',
      };
    }

    platform = 'drive';
    canonicalUrl = `https://drive.google.com/file/d/${fileId}/view`;
    embedUrl = `https://drive.google.com/file/d/${fileId}/preview`;
  } else {
    return {
      valid: false,
      platform: 'none',
      canonicalUrl: '',
      embedUrl: '',
      error: 'Hanya tautan resmi YouTube atau Google Drive yang diizinkan untuk video edukasi.',
    };
  }

  const parsedDuration =
    rawDurationMinutes === undefined || rawDurationMinutes === '' || rawDurationMinutes === null
      ? 5
      : Number(rawDurationMinutes);

  if (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 10) {
    return {
      valid: false,
      platform: 'none',
      canonicalUrl: '',
      embedUrl: '',
      error: 'Durasi video edukasi harus antara 1 hingga maksimal 10 menit.',
    };
  }

  return {
    valid: true,
    platform,
    canonicalUrl,
    embedUrl,
    durationMinutes: Math.round(parsedDuration * 10) / 10,
  };
}

interface RateBucket {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, RateBucket>();

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number
  ) {}

  check(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const bucket = this.buckets.get(key);
    if (!bucket) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    if (bucket.timestamps.length >= this.maxAttempts) {
      const oldest = bucket.timestamps[0];
      const retryAfterMs = oldest + this.windowMs - now;
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  recordAttempt(key: string): void {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}
