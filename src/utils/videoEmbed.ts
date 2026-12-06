import type { VideoPlatform } from '../types/puskesmas';

export interface ParsedVideoResult {
  valid: boolean;
  platform: VideoPlatform;
  canonicalUrl: string;
  embedUrl: string;
  error?: string;
}

export function parseVideoEmbedUrl(rawUrl: string): ParsedVideoResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: true,
      platform: 'none',
      canonicalUrl: '',
      embedUrl: '',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      platform: 'none',
      canonicalUrl: '',
      embedUrl: '',
      error: 'Format tautan video tidak valid. Gunakan link lengkap https:// dari YouTube atau Google Drive.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      platform: 'none',
      canonicalUrl: '',
      embedUrl: '',
      error: 'Tautan video harus menggunakan protokol aman HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();

  // YouTube hosts allowlist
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
        error: 'ID video YouTube tidak ditemukan atau tidak valid. Contoh: https://www.youtube.com/watch?v=XXXXXXXXXXX',
      };
    }

    return {
      valid: true,
      platform: 'youtube',
      canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
    };
  }

  // Google Drive host allowlist
  if (host === 'drive.google.com') {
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
        error:
          'Link Google Drive tidak dikenali. Gunakan link file video Google Drive seperti https://drive.google.com/file/d/FILE_ID/view',
      };
    }

    return {
      valid: true,
      platform: 'drive',
      canonicalUrl: `https://drive.google.com/file/d/${fileId}/view`,
      embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    };
  }

  return {
    valid: false,
    platform: 'none',
    canonicalUrl: '',
    embedUrl: '',
    error: 'Hanya tautan resmi YouTube atau Google Drive yang didukung untuk pemutaran video edukasi.',
  };
}
