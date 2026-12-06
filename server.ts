import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  createSessionToken,
  getEnvAdminCredentials,
  hashPassword,
  timingSafeEqualString,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import {
  detectSensitivePatientData,
  parseAndValidateEducationVideo,
  resolveSafeDocumentPath,
  resolveSafeUploadPath,
  sanitizeMultilineText,
  sanitizeText,
  SlidingWindowRateLimiter,
  validateDocumentMagicBytes,
  validateHexColor,
  validateImageMagicBytes,
  validateSafeAssetOrUrl,
} from './server/security.ts';
import {
  broadcastAdminNotification,
  broadcastPublicNotification,
  registerAdminSseClient,
  registerPublicSseClient,
} from './server/events.ts';
import {
  addSixMonthsIso,
  appendActivityLog,
  computeCombinedServerKeysFingerprint,
  computeSyncStatusPayload,
  createNotificationRecord,
  DOCUMENTS_DIR,
  EXCLUSIVE_DISTRICT,
  EXCLUSIVE_OFFICIAL_NAME,
  EXCLUSIVE_PEMDA_NAME,
  EXCLUSIVE_PUSKESMAS_NAME,
  getDb,
  MAX_ADMIN_ACCOUNTS,
  PAYMENT_PROOFS_DIR,
  pushAdminOnlyNotification,
  pushPublicNotification,
  saveDb,
  type StoredAdminAccount,
  type StoredDigitalDocument,
  type StoredDocumentOrder,
  toAdminAccountsSummary,
  toAdminPayload,
  toPublicPayload,
  UPLOADS_DIR,
} from './server/store.ts';
import type {
  ActivityNews,
  DocumentAccessType,
  DocumentCategory,
  DocumentFileFormat,
  DocumentOrderStatus,
  HeadingStyle,
  HealthEducation,
  LeadershipOfficial,
  PaymentDestinationType,
  PublicInquiry,
  SatisfactionLevel,
  SectionConfig,
  SectionId,
  ServiceSchedule,
  SiteLayoutModel,
  SuggestionStatus,
  SuggestionTopic,
  SurfaceTheme,
} from './src/types/puskesmas.ts';

interface AuthenticatedRequest extends Request {
  adminUser?: string;
  sessionExpiresAt?: number;
}

const PORT = Number(process.env.PORT) || 3000;
const VALID_SECTION_IDS: SectionId[] = [
  'announcement',
  'visimisi',
  'profil',
  'pimpinan',
  'jadwal',
  'kegiatan',
  'edukasi',
  'dokumen',
  'kontak',
];
const VALID_SURFACE_THEMES: SurfaceTheme[] = ['clean-alabaster', 'clinical-white', 'warm-stone'];
const VALID_LAYOUT_MODELS: SiteLayoutModel[] = [
  'modern-berwarna',
  'editorial-instansi',
  'sorotan-baliho',
  'ringkas-seluler',
];
const VALID_HEADING_STYLES: HeadingStyle[] = ['jakarta-modern', 'serif-resmi', 'outfit-dinamis'];

// Rate limiters: 5 login/bootstrap attempts per 15 mins; 5 public inquiries per 10 mins; 12 orders/proofs per 10 mins
const authRateLimiter = new SlidingWindowRateLimiter(5, 15 * 60 * 1000);
const inquiryRateLimiter = new SlidingWindowRateLimiter(5, 10 * 60 * 1000);
const orderRateLimiter = new SlidingWindowRateLimiter(12, 10 * 60 * 1000);

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi petugas tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sesi petugas telah berakhir atau tidak valid. Silakan masuk kembali.' });
    return;
  }
  req.adminUser = session.sub;
  req.sessionExpiresAt = session.exp;
  next();
}

async function startServer(): Promise<void> {
  // Ensure initial store exists on boot
  getDb();

  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers (avoid X-Frame-Options so iframe preview works cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  // Safely serve uploaded images with path confinement and nosniff
  app.get('/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    const safePath = resolveSafeUploadPath(UPLOADS_DIR, filename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(safePath);
  });

  // ---------------------------------------------------------------------------
  // PUBLIC READ-ONLY ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/public/portal', (_req, res) => {
    const db = getDb();
    res.json(toPublicPayload(db));
  });

  // Real-time SSE stream for public information updates
  app.get('/api/public/events', (req, res) => {
    registerPublicSseClient(req, res);
  });

  app.get('/api/public/suggestions/:ticketCode', (req, res) => {
    const rawCode = sanitizeText(req.params.ticketCode, 24).toUpperCase();
    if (!/^KS-\d{4}-[A-Z0-9]{4}$/.test(rawCode)) {
      res.status(400).json({
        error: 'Format kode tiket tidak valid. Gunakan format seperti KS-2026-1101.',
      });
      return;
    }

    const db = getDb();
    const match = db.inquiries.find((i) => i.ticketCode.toUpperCase() === rawCode);
    if (!match) {
      res.status(404).json({
        error: `Kode tiket ${rawCode} tidak ditemukan.`,
      });
      return;
    }

    // Return strictly anonymized confirmation details (never senderAlias or internal logs)
    res.json({
      ticketCode: match.ticketCode,
      createdAt: match.createdAt,
      topic: match.topic,
      message: match.message,
      status: match.status,
      officialResponse: match.officialResponse || '',
      respondedAt: match.respondedAt,
      improvementImageUrl: match.improvementImageUrl,
    });
  });

  app.post('/api/public/inquiries', (req, res) => {
    const clientKey = `inq:${getClientKey(req)}`;
    const rate = inquiryRateLimiter.check(clientKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Terlalu banyak pengiriman dalam waktu singkat. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      });
      return;
    }

    const senderAlias = sanitizeText(req.body?.senderAlias, 60) || 'Warga Anonim';
    const topicRaw = sanitizeText(req.body?.topic, 50);
    const allowedTopics: SuggestionTopic[] = [
      'Pelayanan Loket & Antrean',
      'Poli & Tenaga Kesehatan',
      'Kebersihan & Fasilitas',
      'Jadwal Layanan',
      'Alur Pendaftaran',
      'Informasi Program',
      'Saran Umum',
    ];
    const topic: SuggestionTopic = allowedTopics.includes(topicRaw as SuggestionTopic)
      ? (topicRaw as SuggestionTopic)
      : 'Saran Umum';

    const satisfactionRaw = sanitizeText(req.body?.satisfaction, 30);
    const allowedSatisfaction: SatisfactionLevel[] = [
      'Sangat Puas',
      'Puas',
      'Cukup',
      'Perlu Perbaikan',
    ];
    const satisfaction = allowedSatisfaction.includes(satisfactionRaw as SatisfactionLevel)
      ? (satisfactionRaw as SatisfactionLevel)
      : undefined;

    const message = sanitizeMultilineText(req.body?.message, 600);

    if (message.length < 10) {
      res.status(400).json({ error: 'Masukan atau saran minimal terdiri dari 10 karakter.' });
      return;
    }

    const piiCheck = detectSensitivePatientData(`${senderAlias} ${message}`);
    if (piiCheck.flagged) {
      res.status(400).json({ error: piiCheck.reason });
      return;
    }

    inquiryRateLimiter.recordAttempt(clientKey);

    const year = new Date().getFullYear();
    const ticketCode = `KS-${year}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const newInquiry: PublicInquiry = {
      id: `inq-${crypto.randomBytes(4).toString('hex')}`,
      ticketCode,
      createdAt: new Date().toISOString(),
      senderAlias,
      topic,
      satisfaction,
      message,
      status: 'Baru',
      isPublic: false,
    };

    const adminNotif = createNotificationRecord({
      kind: 'create',
      category: 'Kotak Saran',
      title: `Masukan Kotak Saran Baru (${topic})`,
      message: `Tiket ${ticketCode} baru masuk dan menunggu peninjauan petugas.`,
      targetSection: 'aspirasi',
    });

    saveDb((db) => {
      db.inquiries.unshift(newInquiry);
      if (db.inquiries.length > 100) {
        db.inquiries = db.inquiries.slice(0, 100);
      }
      pushAdminOnlyNotification(db, adminNotif);
      appendActivityLog(
        db,
        'publik',
        'KIRIM_KOTAK_SARAN',
        `${ticketCode} (${topic})`,
        `Masukan kotak saran dari "${senderAlias}" diterima.`
      );
    });

    broadcastAdminNotification(adminNotif);

    res.status(201).json({
      ticketCode,
      message: `Terima kasih. Masukan Anda tercatat di Kotak Saran dengan kode referensi ${ticketCode}.`,
    });
  });

  // ---------------------------------------------------------------------------
  // ADMIN AUTH ROUTES (Rate-Limited + First-Run Bootstrap)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/auth/status', (req, res) => {
    const db = getDb();
    const { passcode } = getEnvAdminCredentials();
    const needsBootstrap = !passcode && !db.adminAuth && db.admins.length === 0;
    const summary = toAdminAccountsSummary(db);

    const token = extractBearerToken(req);
    const session = token ? verifySessionToken(token) : null;

    res.json({
      authenticated: Boolean(session),
      needsBootstrap,
      username: session?.sub,
      expiresAt: session?.exp,
      adminCount: summary.length,
      maxAdmins: MAX_ADMIN_ACCOUNTS,
      institutionName: EXCLUSIVE_OFFICIAL_NAME,
    });
  });

  app.post('/api/admin/auth/bootstrap', (req, res) => {
    const clientKey = `auth:${getClientKey(req)}`;
    const rate = authRateLimiter.check(clientKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Terlalu banyak percobaan. Silakan tunggu ${rate.retryAfterSeconds} detik.`,
      });
      return;
    }

    const db = getDb();
    const { passcode: envPasscode } = getEnvAdminCredentials();
    if (envPasscode || db.adminAuth || db.admins.length > 0) {
      res.status(403).json({
        error: 'Aktivasi awal sudah terkunci karena kredensial petugas telah dikonfigurasi.',
      });
      return;
    }

    if (req.body?.confirmExclusiveRanteuma !== true) {
      res.status(400).json({
        error: `Harap centang pernyataan bahwa Anda adalah petugas resmi ${EXCLUSIVE_OFFICIAL_NAME}.`,
      });
      return;
    }

    const username = sanitizeText(req.body?.username, 40) || 'admin';
    const fullName = sanitizeText(req.body?.fullName, 80) || `Admin Utama ${EXCLUSIVE_PUSKESMAS_NAME}`;
    const roleLabel = sanitizeText(req.body?.roleLabel, 60) || 'Administrator Utama';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({ error: 'Username harus 3–32 karakter (huruf, angka, titik, atau garis bawah).' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Kata sandi petugas minimal 8 karakter.' });
      return;
    }

    const accountsToCreate: StoredAdminAccount[] = [
      {
        id: `adm-${crypto.randomBytes(4).toString('hex')}`,
        username,
        fullName,
        roleLabel,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
        createdBy: 'aktivasi-awal',
      },
    ];

    const seenUsernames = new Set<string>([username.toLowerCase()]);
    if (Array.isArray(req.body?.extraAdmins)) {
      for (const rawExtra of req.body.extraAdmins.slice(0, MAX_ADMIN_ACCOUNTS - 1)) {
        if (!rawExtra || typeof rawExtra !== 'object') continue;
        const extraUser = sanitizeText((rawExtra as Record<string, unknown>).username, 40);
        const extraName = sanitizeText((rawExtra as Record<string, unknown>).fullName, 80);
        const extraRole = sanitizeText((rawExtra as Record<string, unknown>).roleLabel, 60) || 'Admin Pelayanan';
        const rawPass = (rawExtra as Record<string, unknown>).password;
        const extraPass = typeof rawPass === 'string' ? rawPass.trim() : '';

        if (!extraUser && !extraName && !extraPass) continue;

        if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(extraUser)) {
          res.status(400).json({
            error: `Username admin tambahan "${extraUser || '(kosong)'}" harus 3–32 karakter (huruf, angka, titik, atau garis bawah).`,
          });
          return;
        }
        if (seenUsernames.has(extraUser.toLowerCase())) {
          res.status(400).json({
            error: `Username "${extraUser}" duplikat. Setiap admin wajib memiliki username unik.`,
          });
          return;
        }
        if (extraPass.length < 8 || extraPass.length > 128) {
          res.status(400).json({
            error: `Kata sandi untuk admin "${extraUser}" minimal 8 karakter.`,
          });
          return;
        }
        seenUsernames.add(extraUser.toLowerCase());
        accountsToCreate.push({
          id: `adm-${crypto.randomBytes(4).toString('hex')}`,
          username: extraUser,
          fullName: extraName || extraUser,
          roleLabel: extraRole,
          passwordHash: hashPassword(extraPass),
          createdAt: new Date().toISOString(),
          createdBy: username,
        });
      }
    }

    authRateLimiter.recordAttempt(clientKey);
    const primaryAccount = accountsToCreate[0];

    saveDb((mutableDb) => {
      if (mutableDb.adminAuth || mutableDb.admins.length > 0) return;
      mutableDb.adminAuth = {
        username: primaryAccount.username,
        passwordHash: primaryAccount.passwordHash,
        createdAt: primaryAccount.createdAt,
      };
      mutableDb.admins = accountsToCreate;
      appendActivityLog(
        mutableDb,
        username,
        'AKTIVASI_ADMIN_PERTAMA',
        `Portal ${EXCLUSIVE_OFFICIAL_NAME}`,
        `Mengaktifkan ${accountsToCreate.length} akun admin awal (${accountsToCreate.map((a) => a.username).join(', ')}).`
      );
    });

    authRateLimiter.reset(clientKey);
    const session = createSessionToken(username);
    res.status(201).json({
      token: session.token,
      username,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const clientKey = `auth:${getClientKey(req)}`;
    const rate = authRateLimiter.check(clientKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Batas percobaan login tercapai. Demi keamanan, coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        retryAfterSeconds: rate.retryAfterSeconds,
      });
      return;
    }

    const db = getDb();
    const { username: envUsername, passcode: envPasscode } = getEnvAdminCredentials();
    const inputUsername = sanitizeText(req.body?.username, 40);
    const inputPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!inputUsername || !inputPassword) {
      res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
      return;
    }

    if (!envPasscode && db.admins.length === 0 && !db.adminAuth) {
      res.status(400).json({
        error: 'Akun petugas belum diaktifkan. Silakan lengkapi formulir aktivasi awal terlebih dahulu.',
      });
      return;
    }

    let valid = false;
    let verifiedUsername = inputUsername;

    if (envPasscode && timingSafeEqualString(inputUsername, envUsername)) {
      // Configured .env ADMIN_PASSCODE always overrides any fallback hash for envUsername
      valid = timingSafeEqualString(inputPassword, envPasscode);
      verifiedUsername = envUsername;
    } else if (db.admins.length > 0) {
      const matchedAccount = db.admins.find((acct) =>
        timingSafeEqualString(inputUsername, acct.username)
      );
      if (matchedAccount) {
        valid = verifyPassword(inputPassword, matchedAccount.passwordHash);
        verifiedUsername = matchedAccount.username;
      }
    } else if (db.adminAuth) {
      const userMatch = timingSafeEqualString(inputUsername, db.adminAuth.username);
      const passMatch = verifyPassword(inputPassword, db.adminAuth.passwordHash);
      valid = userMatch && passMatch;
      verifiedUsername = db.adminAuth.username;
    }

    if (!valid) {
      authRateLimiter.recordAttempt(clientKey);
      saveDb((mutableDb) => {
        appendActivityLog(
          mutableDb,
          inputUsername || 'tidak-dikenal',
          'LOGIN_GAGAL',
          'Portal Petugas',
          'Percobaan masuk ditolak karena kredensial tidak cocok.'
        );
      });
      res.status(401).json({ error: 'Username atau kata sandi tidak sesuai.' });
      return;
    }

    authRateLimiter.reset(clientKey);
    const session = createSessionToken(verifiedUsername);

    saveDb((mutableDb) => {
      appendActivityLog(
        mutableDb,
        verifiedUsername,
        'LOGIN_BERHASIL',
        'Portal Petugas',
        'Petugas berhasil masuk ke dashboard pengelolaan.'
      );
    });

    res.json({
      token: session.token,
      username: verifiedUsername,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/auth/logout', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    saveDb((db) => {
      appendActivityLog(db, actor, 'LOGOUT', 'Portal Petugas', 'Petugas mengakhiri sesi admin.');
    });
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // PROTECTED ADMIN MANAGEMENT ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
    let db = getDb();
    const syncStatus = computeSyncStatusPayload(db);
    if (syncStatus.needsUrgentAction) {
      const todayKey = new Date().toISOString().slice(0, 10);
      if (db.syncCompliance?.lastReminderNotifiedDate !== todayKey) {
        const primaryWarning = syncStatus.warnings[0];
        const reminderNotif = createNotificationRecord({
          kind: 'update',
          category: 'Sinkronisasi & Backup',
          title: primaryWarning?.title || 'Pengingat Wajib Siklus 6 Bulan Sinkronisasi & Backup',
          message:
            primaryWarning?.message ||
            'Segera lakukan verifikasi API Key server dan backup data portal ke Google Sheets dalam siklus 6 bulan.',
          targetSection: 'sinkronisasi',
        });
        db = saveDb((mutableDb) => {
          mutableDb.syncCompliance = {
            ...(mutableDb.syncCompliance || { cycleDays: 180 }),
            lastReminderNotifiedDate: todayKey,
          };
          pushAdminOnlyNotification(mutableDb, reminderNotif);
        });
        broadcastAdminNotification(reminderNotif);
      }
    }
    res.json(toAdminPayload(db));
  });

  // Multi-Admin Accounts Management (Up to MAX_ADMIN_ACCOUNTS = 3 people)
  app.post('/api/admin/accounts', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const db = getDb();
    const currentAccounts = toAdminAccountsSummary(db);

    if (currentAccounts.length >= MAX_ADMIN_ACCOUNTS) {
      res.status(400).json({
        error: `Batas maksimal ${MAX_ADMIN_ACCOUNTS} akun admin telah tercapai. Hapus salah satu akun terlebih dahulu jika ingin mengganti.`,
      });
      return;
    }

    const username = sanitizeText(req.body?.username, 40);
    const fullName = sanitizeText(req.body?.fullName, 80);
    const roleLabel = sanitizeText(req.body?.roleLabel, 60) || 'Admin Pengelola';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({
        error: 'Username harus 3–32 karakter (huruf, angka, titik, tanda hubung, atau garis bawah).',
      });
      return;
    }
    if (!fullName || fullName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap petugas admin wajib diisi.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Kata sandi admin minimal 8 karakter.' });
      return;
    }

    const { username: envUsername, passcode: envPasscode } = getEnvAdminCredentials();
    const duplicateInDb = db.admins.some(
      (a) => a.username.toLowerCase() === username.toLowerCase()
    );
    const duplicateInEnv =
      Boolean(envPasscode) && envUsername.toLowerCase() === username.toLowerCase();

    if (duplicateInDb || duplicateInEnv) {
      res.status(409).json({ error: `Username "${username}" sudah terdaftar.` });
      return;
    }

    const newAccount: StoredAdminAccount = {
      id: `adm-${crypto.randomBytes(4).toString('hex')}`,
      username,
      fullName,
      roleLabel,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
      createdBy: actor,
    };

    const notif = createNotificationRecord({
      kind: 'create',
      category: 'Akun Admin',
      title: `Akun Admin Ditambahkan: ${fullName}`,
      message: `Petugas "${username}" (${roleLabel}) kini memiliki akses Portal Admin.`,
      targetSection: 'akun',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.admins.push(newAccount);
      pushAdminOnlyNotification(mutableDb, notif);
      appendActivityLog(
        mutableDb,
        actor,
        'TAMBAH_AKUN_ADMIN',
        username,
        `Menambahkan ${fullName} (${roleLabel}) sebagai admin.`
      );
    });

    broadcastAdminNotification(notif);

    res.status(201).json({
      adminAccounts: toAdminAccountsSummary(updatedDb),
      maxAdmins: MAX_ADMIN_ACCOUNTS,
    });
  });

  app.patch('/api/admin/accounts/:id/password', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';

    if (id === 'env-primary') {
      res.status(400).json({
        error: 'Kata sandi Admin Utama dari konfigurasi server (.env) hanya dapat diubah melalui Secrets / variabel lingkungan.',
      });
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
      return;
    }

    const db = getDb();
    const existing = db.admins.find((a) => a.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Akun Admin',
      title: `Kata Sandi Diperbarui: ${existing.username}`,
      message: `Kata sandi akses Portal Admin untuk ${existing.fullName} telah diperbarui.`,
      targetSection: 'akun',
    });

    const newHash = hashPassword(newPassword);
    const updatedDb = saveDb((mutableDb) => {
      const target = mutableDb.admins.find((a) => a.id === id);
      if (target) {
        target.passwordHash = newHash;
        if (mutableDb.adminAuth && mutableDb.adminAuth.username === target.username) {
          mutableDb.adminAuth.passwordHash = newHash;
        }
        pushAdminOnlyNotification(mutableDb, notif);
        appendActivityLog(
          mutableDb,
          actor,
          'UBAH_SANDI_ADMIN',
          target.username,
          `Memperbarui kata sandi akun admin ${target.fullName}.`
        );
      }
    });

    broadcastAdminNotification(notif);

    res.json({
      adminAccounts: toAdminAccountsSummary(updatedDb),
      maxAdmins: MAX_ADMIN_ACCOUNTS,
    });
  });

  app.delete('/api/admin/accounts/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);

    if (id === 'env-primary') {
      res.status(400).json({
        error: 'Akun Admin Utama dari konfigurasi server (.env) tidak dapat dihapus dari dashboard.',
      });
      return;
    }

    const db = getDb();
    const existing = db.admins.find((a) => a.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
      return;
    }

    if (timingSafeEqualString(existing.username, actor)) {
      res.status(400).json({
        error: 'Anda tidak dapat menghapus akun admin yang sedang Anda gunakan untuk login.',
      });
      return;
    }

    const { passcode: envPasscode } = getEnvAdminCredentials();
    if (!envPasscode && db.admins.length <= 1) {
      res.status(400).json({
        error: 'Minimal harus tersisa 1 akun admin aktif agar portal tidak terkunci.',
      });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'delete',
      category: 'Akun Admin',
      title: `Akun Admin Dihapus: ${existing.fullName}`,
      message: `Akses admin untuk "${existing.username}" telah dinonaktifkan.`,
      targetSection: 'akun',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.admins = mutableDb.admins.filter((a) => a.id !== id);
      if (mutableDb.adminAuth && mutableDb.adminAuth.username === existing.username) {
        const nextPrimary = mutableDb.admins[0];
        mutableDb.adminAuth = nextPrimary
          ? {
              username: nextPrimary.username,
              passwordHash: nextPrimary.passwordHash,
              createdAt: nextPrimary.createdAt,
            }
          : null;
      }
      pushAdminOnlyNotification(mutableDb, notif);
      appendActivityLog(
        mutableDb,
        actor,
        'HAPUS_AKUN_ADMIN',
        existing.username,
        `Menghapus akun admin ${existing.fullName}.`
      );
    });

    broadcastAdminNotification(notif);

    res.json({
      adminAccounts: toAdminAccountsSummary(updatedDb),
      maxAdmins: MAX_ADMIN_ACCOUNTS,
    });
  });

  // Real-time SSE stream for authenticated staff (receives public updates + new Kotak Saran)
  app.get('/api/admin/events', requireAdmin, (req, res) => {
    registerAdminSseClient(req, res);
  });

  // Secure image upload: raw binary image/jpeg | image/png | image/webp up to 2 MB + magic-byte check
  app.post(
    '/api/admin/upload',
    requireAdmin,
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp'],
      limit: '2mb',
    }),
    (req: AuthenticatedRequest, res) => {
      const contentType = req.headers['content-type'] || '';
      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

      const check = validateImageMagicBytes(bodyBuffer, contentType);
      if (!check.valid || !check.ext) {
        res.status(400).json({ error: check.error || 'Berkas gambar ditolak.' });
        return;
      }

      const ext = check.ext;
      const filename = `img-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
      const safePath = resolveSafeUploadPath(UPLOADS_DIR, filename);
      if (!safePath) {
        res.status(400).json({ error: 'Nama berkas tidak valid.' });
        return;
      }

      fs.writeFileSync(safePath, bodyBuffer, { mode: 0o644 });
      const publicUrl = `/uploads/${filename}`;
      const actor = req.adminUser || 'admin';

      saveDb((db) => {
        appendActivityLog(
          db,
          actor,
          'UNGGAH_GAMBAR',
          filename,
          `Mengunggah gambar tervalidasi (${ext.toUpperCase()}, ${Math.round(bodyBuffer.length / 1024)} KB).`
        );
      });

      res.status(201).json({ url: publicUrl });
    }
  );

  // Update Site Config & Theme / Layout Customizer
  app.put('/api/admin/config', requireAdmin, (req: AuthenticatedRequest, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Payload konfigurasi tidak valid.' });
      return;
    }

    const actor = req.adminUser || 'admin';
    const current = getDb().config;

    const requestedName = sanitizeText(body.name, 80);
    const requestedDistrict = sanitizeText(body.district, 120);
    const requestedPemda = sanitizeText(body.pemdaName, 120);

    if (
      (requestedName && requestedName.toLowerCase() !== EXCLUSIVE_PUSKESMAS_NAME.toLowerCase()) ||
      (requestedDistrict && requestedDistrict.toLowerCase() !== EXCLUSIVE_DISTRICT.toLowerCase()) ||
      (requestedPemda && requestedPemda.toLowerCase() !== EXCLUSIVE_PEMDA_NAME.toLowerCase())
    ) {
      res.status(403).json({
        error: `Identitas instansi dikunci eksklusif hanya untuk ${EXCLUSIVE_OFFICIAL_NAME} (${EXCLUSIVE_DISTRICT}) dan tidak dapat dialihkan ke Puskesmas lain.`,
      });
      return;
    }

    const name = EXCLUSIVE_PUSKESMAS_NAME;
    const tagline = sanitizeText(body.tagline, 180) || current.tagline;
    const district = EXCLUSIVE_DISTRICT;
    const address = sanitizeText(body.address, 220) || current.address;
    const phone = sanitizeText(body.phone, 40) || current.phone;
    const emergencyPhone = sanitizeText(body.emergencyPhone, 60) || current.emergencyPhone;
    const email = sanitizeText(body.email, 80) || current.email;
    const operatingHoursSummary =
      sanitizeText(body.operatingHoursSummary, 160) || current.operatingHoursSummary;
    const pemdaName = EXCLUSIVE_PEMDA_NAME;
    const pemdaLogoUrl =
      body.pemdaLogoUrl !== undefined
        ? validateSafeAssetOrUrl(body.pemdaLogoUrl, true)
        : current.pemdaLogoUrl;
    const logoUrl =
      body.logoUrl !== undefined ? validateSafeAssetOrUrl(body.logoUrl, true) : current.logoUrl;
    const suggestionBoxImageUrl =
      body.suggestionBoxImageUrl !== undefined
        ? validateSafeAssetOrUrl(body.suggestionBoxImageUrl, true) ||
          '/src/assets/images/kotak_saran_puskesmas_1795692839830.jpg'
        : current.suggestionBoxImageUrl;
    const vision =
      body.vision !== undefined ? sanitizeText(body.vision, 320) || current.vision : current.vision;
    const motto =
      body.motto !== undefined ? sanitizeText(body.motto, 160) || current.motto : current.motto;
    let missions = current.missions;
    if (Array.isArray(body.missions)) {
      const cleanedMissions = body.missions
        .map((m: unknown) => sanitizeText(m, 260))
        .filter((m: string) => m.length > 0)
        .slice(0, 8);
      if (cleanedMissions.length > 0) {
        missions = cleanedMissions;
      }
    }

    const visiMisiPii = detectSensitivePatientData(`${vision} ${motto} ${missions.join(' ')}`);
    if (visiMisiPii.flagged) {
      res.status(400).json({ error: visiMisiPii.reason });
      return;
    }

    const primaryColor = validateHexColor(body.primaryColor, current.primaryColor);
    const accentColor = validateHexColor(body.accentColor, current.accentColor);
    const surfaceTheme: SurfaceTheme = VALID_SURFACE_THEMES.includes(body.surfaceTheme)
      ? body.surfaceTheme
      : current.surfaceTheme;
    const layoutModel: SiteLayoutModel = VALID_LAYOUT_MODELS.includes(body.layoutModel)
      ? body.layoutModel
      : current.layoutModel || 'modern-berwarna';
    const headingStyle: HeadingStyle = VALID_HEADING_STYLES.includes(body.headingStyle)
      ? body.headingStyle
      : current.headingStyle || 'jakarta-modern';

    const announcement = {
      enabled: Boolean(body.announcement?.enabled),
      title: sanitizeText(body.announcement?.title, 120) || current.announcement.title,
      text: sanitizeText(body.announcement?.text, 360) || current.announcement.text,
      linkLabel: sanitizeText(body.announcement?.linkLabel, 40) || 'Lihat Jadwal',
      linkTarget:
        validateSafeAssetOrUrl(body.announcement?.linkTarget, false) || '#jadwal',
    };

    let sections: SectionConfig[] = current.sections;
    if (Array.isArray(body.sections)) {
      const seen = new Set<SectionId>();
      const cleaned: SectionConfig[] = [];
      for (const item of body.sections) {
        if (
          item &&
          VALID_SECTION_IDS.includes(item.id) &&
          !seen.has(item.id)
        ) {
          seen.add(item.id);
          cleaned.push({
            id: item.id,
            label: sanitizeText(item.label, 80) || item.id,
            visible: Boolean(item.visible),
          });
        }
      }
      // Ensure no section is lost
      for (const def of current.sections) {
        if (!seen.has(def.id)) {
          cleaned.push(def);
        }
      }
      sections = cleaned;
    }

    const visiMisiChanged =
      vision !== current.vision ||
      motto !== current.motto ||
      JSON.stringify(missions) !== JSON.stringify(current.missions);
    const announcementChanged =
      announcement.enabled !== current.announcement.enabled ||
      announcement.title !== current.announcement.title ||
      announcement.text !== current.announcement.text;

    const notif = createNotificationRecord({
      kind: 'update',
      category: visiMisiChanged && !announcementChanged ? 'Visi & Misi' : 'Pengumuman & Tampilan',
      title: visiMisiChanged
        ? 'Spanduk Visi, Misi & Motto Diperbarui'
        : announcementChanged
        ? 'Pengumuman Publik Puskesmas Diperbarui'
        : 'Identitas, Logo & Tampilan Portal Diperbarui',
      message: visiMisiChanged
        ? `Informasi Visi, Misi, dan Motto layanan ${name} telah diperbarui.`
        : announcementChanged && announcement.enabled
        ? announcement.title
        : `Identitas instansi, logo Pemda/Puskesmas, atau tata letak halaman ${name} telah diperbarui.`,
      targetSection: visiMisiChanged ? '#visimisi' : '#beranda',
    });

    const updatedDb = saveDb((db) => {
      db.config = {
        ...db.config,
        name,
        tagline,
        district,
        address,
        phone,
        emergencyPhone,
        email,
        operatingHoursSummary,
        pemdaName,
        pemdaLogoUrl,
        logoUrl,
        suggestionBoxImageUrl,
        vision,
        missions,
        motto,
        primaryColor,
        accentColor,
        surfaceTheme,
        layoutModel,
        headingStyle,
        announcement,
        sections,
      };
      pushPublicNotification(db, notif);
      appendActivityLog(
        db,
        actor,
        'UBAH_TAMPILAN',
        name,
        `Memperbarui model tampilan (${layoutModel}), huruf (${headingStyle}), warna (${primaryColor}), dan susunan blok halaman.`
      );
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ config: updatedDb.config });
  });

  // Update Facility Coordinates & Google Maps Visitor Guide Settings
  app.put('/api/admin/location', requireAdmin, (req: AuthenticatedRequest, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Data koordinat lokasi tidak valid.' });
      return;
    }

    const actor = req.adminUser || 'admin';
    const current = getDb().config;
    const clear = Boolean(body.clear);

    let latitude: number | null = null;
    let longitude: number | null = null;

    if (!clear) {
      const rawLat = body.latitude;
      const rawLng = body.longitude;
      if (rawLat === null || rawLat === '' || rawLng === null || rawLng === '') {
        res.status(400).json({
          error: 'Latitude (lintang) dan Longitude (bujur) wajib diisi keduanya.',
        });
        return;
      }
      const parsedLat = Number(rawLat);
      const parsedLng = Number(rawLng);
      if (
        !Number.isFinite(parsedLat) ||
        !Number.isFinite(parsedLng) ||
        parsedLat < -90 ||
        parsedLat > 90 ||
        parsedLng < -180 ||
        parsedLng > 180
      ) {
        res.status(400).json({
          error: 'Koordinat tidak valid. Latitude harus -90 s.d. 90 dan Longitude -180 s.d. 180.',
        });
        return;
      }
      latitude = Math.round(parsedLat * 1_000_000) / 1_000_000;
      longitude = Math.round(parsedLng * 1_000_000) / 1_000_000;
    }

    const rawZoom = Number(body.zoom);
    const zoom = Number.isFinite(rawZoom) ? Math.min(20, Math.max(10, Math.round(rawZoom))) : 16;
    const landmarkNote = sanitizeText(body.landmarkNote, 220);
    const address =
      body.address !== undefined && sanitizeText(body.address, 220)
        ? sanitizeText(body.address, 220)
        : current.address;

    const piiCheck = detectSensitivePatientData(`${landmarkNote} ${address}`);
    if (piiCheck.flagged) {
      res.status(400).json({ error: piiCheck.reason });
      return;
    }

    const notif = createNotificationRecord({
      kind: clear ? 'delete' : 'update',
      category: 'Lokasi & Peta',
      title: clear
        ? 'Titik Koordinat Peta Puskesmas Dihapus'
        : `Titik Google Maps ${current.name} Diperbarui`,
      message: clear
        ? 'Pin koordinat Google Maps sementara dinonaktifkan oleh petugas.'
        : `Koordinat lokasi (${latitude?.toFixed(6)}, ${longitude?.toFixed(6)}) siap memandu kunjungan masyarakat.`,
      targetSection: '#lokasi-puskesmas',
    });

    const updatedDb = saveDb((db) => {
      db.config = {
        ...db.config,
        address,
        facilityLocation: {
          latitude,
          longitude,
          zoom,
          landmarkNote,
          updatedAt: new Date().toISOString(),
        },
      };
      pushPublicNotification(db, notif);
      appendActivityLog(
        db,
        actor,
        clear ? 'HAPUS_KOORDINAT_MAPS' : 'ATUR_KOORDINAT_MAPS',
        current.name,
        clear
          ? 'Menghapus titik koordinat Google Maps fasilitas.'
          : `Menetapkan koordinat (${latitude}, ${longitude}) zoom ${zoom}.`
      );
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ config: updatedDb.config });
  });

  // Schedules CRUD
  app.post('/api/admin/schedules', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const poliName = sanitizeText(req.body?.poliName, 80);
    const cluster = sanitizeText(req.body?.cluster, 40);
    const days = sanitizeText(req.body?.days, 60);
    const hours = sanitizeText(req.body?.hours, 60);
    const location = sanitizeText(req.body?.location, 100);
    const notes = sanitizeText(req.body?.notes, 240);
    const statusRaw = sanitizeText(req.body?.status, 30);
    const allowedStatuses: ServiceSchedule['status'][] = ['Buka', 'Jadwal Khusus', 'Siaga 24 Jam'];
    const status = allowedStatuses.includes(statusRaw as ServiceSchedule['status'])
      ? (statusRaw as ServiceSchedule['status'])
      : 'Buka';

    if (!poliName || !days || !hours) {
      res.status(400).json({ error: 'Nama poli, hari, dan jam layanan wajib diisi.' });
      return;
    }

    const item: ServiceSchedule = {
      id: `sch-${crypto.randomBytes(4).toString('hex')}`,
      poliName,
      cluster: cluster || 'Klaster 1',
      days,
      hours,
      location: location || 'Gedung Utama Puskesmas',
      status,
      notes,
    };

    const notif = createNotificationRecord({
      kind: 'create',
      category: 'Jadwal Pelayanan',
      title: `Jadwal Baru: ${poliName}`,
      message: `${item.cluster} · ${days}, ${hours} (${item.status}).`,
      targetSection: '#jadwal',
    });

    const updatedDb = saveDb((db) => {
      db.schedules.push(item);
      pushPublicNotification(db, notif);
      appendActivityLog(db, actor, 'TAMBAH_JADWAL', poliName, `${days} (${hours})`);
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.status(201).json({ schedules: updatedDb.schedules, item });
  });

  app.put('/api/admin/schedules/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.schedules.find((s) => s.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
      return;
    }

    const poliName = sanitizeText(req.body?.poliName, 80) || existing.poliName;
    const cluster = sanitizeText(req.body?.cluster, 40) || existing.cluster;
    const days = sanitizeText(req.body?.days, 60) || existing.days;
    const hours = sanitizeText(req.body?.hours, 60) || existing.hours;
    const location = sanitizeText(req.body?.location, 100) || existing.location;
    const notes = sanitizeText(req.body?.notes, 240);
    const statusRaw = sanitizeText(req.body?.status, 30);
    const allowedStatuses: ServiceSchedule['status'][] = ['Buka', 'Jadwal Khusus', 'Siaga 24 Jam'];
    const status = allowedStatuses.includes(statusRaw as ServiceSchedule['status'])
      ? (statusRaw as ServiceSchedule['status'])
      : existing.status;

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Jadwal Pelayanan',
      title: `Perubahan Jadwal: ${poliName}`,
      message: `${cluster} · ${days}, ${hours} (${status}).`,
      targetSection: '#jadwal',
    });

    const updatedDb = saveDb((mutableDb) => {
      const idx = mutableDb.schedules.findIndex((s) => s.id === id);
      if (idx !== -1) {
        mutableDb.schedules[idx] = {
          id,
          poliName,
          cluster,
          days,
          hours,
          location,
          status,
          notes,
        };
        pushPublicNotification(mutableDb, notif);
        appendActivityLog(mutableDb, actor, 'EDIT_JADWAL', poliName, `${days} (${hours})`);
      }
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ schedules: updatedDb.schedules });
  });

  app.delete('/api/admin/schedules/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.schedules.find((s) => s.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'delete',
      category: 'Jadwal Pelayanan',
      title: `Jadwal Dihapus: ${existing.poliName}`,
      message: `Layanan ${existing.poliName} (${existing.cluster}) dihapus dari daftar jadwal aktif.`,
      targetSection: '#jadwal',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.schedules = mutableDb.schedules.filter((s) => s.id !== id);
      pushPublicNotification(mutableDb, notif);
      appendActivityLog(mutableDb, actor, 'HAPUS_JADWAL', existing.poliName, 'Jadwal dihapus.');
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ schedules: updatedDb.schedules });
  });

  // Activity News CRUD (with Privacy-by-Design check)
  app.post('/api/admin/news', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const title = sanitizeText(req.body?.title, 140);
    const categoryRaw = sanitizeText(req.body?.category, 40);
    const allowedCategories: ActivityNews['category'][] = [
      'Posyandu',
      'Imunisasi',
      'Promkes',
      'Lintas Sektor',
    ];
    const category = allowedCategories.includes(categoryRaw as ActivityNews['category'])
      ? (categoryRaw as ActivityNews['category'])
      : 'Promkes';
    const publishedDate =
      sanitizeText(req.body?.publishedDate, 20) || new Date().toISOString().slice(0, 10);
    const location = sanitizeText(req.body?.location, 120) || 'Wilayah Kerja Puskesmas Ranteuma';
    const summary = sanitizeText(req.body?.summary, 280);
    const content = sanitizeMultilineText(req.body?.content, 3000);
    const imageUrl = validateSafeAssetOrUrl(req.body?.imageUrl, true);
    const imageCaption = sanitizeText(req.body?.imageCaption, 160);
    const privacyVerified = Boolean(req.body?.privacyVerified);

    if (!title || !summary || !content) {
      res.status(400).json({ error: 'Judul, ringkasan, dan isi berita kegiatan wajib diisi.' });
      return;
    }
    if (!privacyVerified) {
      res.status(400).json({
        error: 'Harap centang konfirmasi kepatuhan privasi bahwa berita/foto bebas dari wajah pasien tanpa izin dan bebas NIK/Rekam Medis.',
      });
      return;
    }

    const pii = detectSensitivePatientData(`${title} ${summary} ${content} ${imageCaption}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const item: ActivityNews = {
      id: `news-${crypto.randomBytes(4).toString('hex')}`,
      title,
      category,
      publishedDate,
      location,
      summary,
      content,
      imageUrl,
      imageCaption,
      privacyVerified: true,
    };

    const notif = createNotificationRecord({
      kind: 'create',
      category: 'Berita & Kegiatan',
      title: `Berita Baru: ${title}`,
      message: `${category} · ${location}`,
      targetSection: '#kegiatan',
    });

    const updatedDb = saveDb((db) => {
      db.news.unshift(item);
      pushPublicNotification(db, notif);
      appendActivityLog(db, actor, 'TAMBAH_BERITA', title, `Kategori: ${category}`);
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.status(201).json({ news: updatedDb.news, item });
  });

  app.put('/api/admin/news/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.news.find((n) => n.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Berita tidak ditemukan.' });
      return;
    }

    const title = sanitizeText(req.body?.title, 140) || existing.title;
    const categoryRaw = sanitizeText(req.body?.category, 40);
    const allowedCategories: ActivityNews['category'][] = [
      'Posyandu',
      'Imunisasi',
      'Promkes',
      'Lintas Sektor',
    ];
    const category = allowedCategories.includes(categoryRaw as ActivityNews['category'])
      ? (categoryRaw as ActivityNews['category'])
      : existing.category;
    const publishedDate = sanitizeText(req.body?.publishedDate, 20) || existing.publishedDate;
    const location = sanitizeText(req.body?.location, 120) || existing.location;
    const summary = sanitizeText(req.body?.summary, 280) || existing.summary;
    const content = sanitizeMultilineText(req.body?.content, 3000) || existing.content;
    const imageUrl =
      req.body?.imageUrl !== undefined
        ? validateSafeAssetOrUrl(req.body.imageUrl, true)
        : existing.imageUrl;
    const imageCaption = sanitizeText(req.body?.imageCaption, 160);
    const privacyVerified = Boolean(req.body?.privacyVerified);

    if (!privacyVerified) {
      res.status(400).json({
        error: 'Konfirmasi kepatuhan privasi wajib dicentang sebelum menyimpan perubahan.',
      });
      return;
    }

    const pii = detectSensitivePatientData(`${title} ${summary} ${content} ${imageCaption}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Berita & Kegiatan',
      title: `Pembaruan Berita: ${title}`,
      message: `${category} · ${location}`,
      targetSection: '#kegiatan',
    });

    const updatedDb = saveDb((mutableDb) => {
      const idx = mutableDb.news.findIndex((n) => n.id === id);
      if (idx !== -1) {
        mutableDb.news[idx] = {
          id,
          title,
          category,
          publishedDate,
          location,
          summary,
          content,
          imageUrl,
          imageCaption,
          privacyVerified: true,
        };
        pushPublicNotification(mutableDb, notif);
        appendActivityLog(mutableDb, actor, 'EDIT_BERITA', title, `Memperbarui publikasi ${category}.`);
      }
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ news: updatedDb.news });
  });

  app.delete('/api/admin/news/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.news.find((n) => n.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Berita tidak ditemukan.' });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'delete',
      category: 'Berita & Kegiatan',
      title: `Berita Dihapus: ${existing.title}`,
      message: `Publikasi kategori ${existing.category} telah ditarik dari daftar berita.`,
      targetSection: '#kegiatan',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.news = mutableDb.news.filter((n) => n.id !== id);
      pushPublicNotification(mutableDb, notif);
      appendActivityLog(mutableDb, actor, 'HAPUS_BERITA', existing.title, 'Publikasi dihapus.');
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ news: updatedDb.news });
  });

  // Health Education CRUD (Supports Articles & YouTube / Google Drive Videos up to 10 mins)
  app.post('/api/admin/education', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const title = sanitizeText(req.body?.title, 140);
    const topicRaw = sanitizeText(req.body?.topic, 40);
    const allowedTopics: HealthEducation['topic'][] = [
      'Gizi',
      'PHBS',
      'Penyakit Tidak Menular',
      'Kesehatan Ibu & Anak',
    ];
    const topic = allowedTopics.includes(topicRaw as HealthEducation['topic'])
      ? (topicRaw as HealthEducation['topic'])
      : 'PHBS';
    const summary = sanitizeText(req.body?.summary, 280);
    const keyPointsRaw = Array.isArray(req.body?.keyPoints) ? req.body.keyPoints : [];
    const keyPoints = keyPointsRaw
      .map((p: unknown) => sanitizeText(p, 240))
      .filter((p: string) => p.length > 0)
      .slice(0, 6);
    const imageUrl = validateSafeAssetOrUrl(req.body?.imageUrl, true);
    const mediaType: 'artikel' | 'video' = req.body?.mediaType === 'video' ? 'video' : 'artikel';
    const rawVideoUrl = typeof req.body?.videoUrl === 'string' ? req.body.videoUrl.trim() : '';

    if (mediaType === 'video' && !rawVideoUrl) {
      res.status(400).json({ error: 'Masukkan link video YouTube atau Google Drive terlebih dahulu.' });
      return;
    }

    const videoCheck = parseAndValidateEducationVideo(rawVideoUrl, req.body?.durationMinutes);
    if (!videoCheck.valid) {
      res.status(400).json({ error: videoCheck.error || 'Tautan video edukasi tidak valid.' });
      return;
    }

    const hasVideo = videoCheck.platform !== 'none';
    const readTime = hasVideo
      ? `Video ${videoCheck.durationMinutes || 5} menit · ${
          videoCheck.platform === 'youtube' ? 'YouTube' : 'Google Drive'
        }`
      : sanitizeText(req.body?.readTime, 30) || '4 menit baca';

    if (!title || !summary || keyPoints.length === 0) {
      res.status(400).json({ error: 'Judul, ringkasan, dan minimal satu poin edukasi wajib diisi.' });
      return;
    }

    const pii = detectSensitivePatientData(`${title} ${summary} ${keyPoints.join(' ')}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const item: HealthEducation = {
      id: `edu-${crypto.randomBytes(4).toString('hex')}`,
      title,
      topic,
      readTime,
      summary,
      keyPoints,
      imageUrl,
      mediaType: hasVideo ? 'video' : 'artikel',
      videoPlatform: videoCheck.platform,
      videoUrl: videoCheck.canonicalUrl || undefined,
      videoEmbedUrl: videoCheck.embedUrl || undefined,
      durationMinutes: videoCheck.durationMinutes,
    };

    const notif = createNotificationRecord({
      kind: 'create',
      category: 'Edukasi Kesehatan',
      title: hasVideo ? `Video Edukasi Baru: ${title}` : `Edukasi Baru: ${title}`,
      message: `Topik ${topic} (${readTime}) ditambahkan ke panduan masyarakat.`,
      targetSection: '#edukasi',
    });

    const updatedDb = saveDb((db) => {
      db.education.unshift(item);
      pushPublicNotification(db, notif);
      appendActivityLog(db, actor, 'TAMBAH_EDUKASI', title, `Topik: ${topic} (${readTime})`);
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.status(201).json({ education: updatedDb.education, item });
  });

  app.put('/api/admin/education/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.education.find((e) => e.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Materi edukasi tidak ditemukan.' });
      return;
    }

    const title = sanitizeText(req.body?.title, 140) || existing.title;
    const topicRaw = sanitizeText(req.body?.topic, 40);
    const allowedTopics: HealthEducation['topic'][] = [
      'Gizi',
      'PHBS',
      'Penyakit Tidak Menular',
      'Kesehatan Ibu & Anak',
    ];
    const topic = allowedTopics.includes(topicRaw as HealthEducation['topic'])
      ? (topicRaw as HealthEducation['topic'])
      : existing.topic;
    const summary = sanitizeText(req.body?.summary, 280) || existing.summary;
    const keyPoints = Array.isArray(req.body?.keyPoints)
      ? req.body.keyPoints
          .map((p: unknown) => sanitizeText(p, 240))
          .filter((p: string) => p.length > 0)
          .slice(0, 6)
      : existing.keyPoints;
    const imageUrl =
      req.body?.imageUrl !== undefined
        ? validateSafeAssetOrUrl(req.body.imageUrl, true)
        : existing.imageUrl;

    const mediaType: 'artikel' | 'video' =
      req.body?.mediaType === 'video'
        ? 'video'
        : req.body?.mediaType === 'artikel'
        ? 'artikel'
        : existing.mediaType || 'artikel';

    const rawVideoUrl =
      mediaType === 'artikel'
        ? ''
        : typeof req.body?.videoUrl === 'string'
        ? req.body.videoUrl.trim()
        : existing.videoUrl || '';

    if (mediaType === 'video' && !rawVideoUrl) {
      res.status(400).json({ error: 'Masukkan link video YouTube atau Google Drive terlebih dahulu.' });
      return;
    }

    const videoCheck = parseAndValidateEducationVideo(
      rawVideoUrl,
      req.body?.durationMinutes ?? existing.durationMinutes
    );
    if (!videoCheck.valid) {
      res.status(400).json({ error: videoCheck.error || 'Tautan video edukasi tidak valid.' });
      return;
    }

    const hasVideo = videoCheck.platform !== 'none';
    const readTime = hasVideo
      ? `Video ${videoCheck.durationMinutes || 5} menit · ${
          videoCheck.platform === 'youtube' ? 'YouTube' : 'Google Drive'
        }`
      : sanitizeText(req.body?.readTime, 30) || existing.readTime || '4 menit baca';

    const pii = detectSensitivePatientData(`${title} ${summary} ${keyPoints.join(' ')}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Edukasi Kesehatan',
      title: `Pembaruan Edukasi: ${title}`,
      message: `Materi topik ${topic} (${readTime}) telah diperbarui.`,
      targetSection: '#edukasi',
    });

    const updatedDb = saveDb((mutableDb) => {
      const idx = mutableDb.education.findIndex((e) => e.id === id);
      if (idx !== -1) {
        mutableDb.education[idx] = {
          ...mutableDb.education[idx],
          title,
          topic,
          readTime,
          summary,
          keyPoints,
          imageUrl,
          mediaType: hasVideo ? 'video' : 'artikel',
          videoPlatform: videoCheck.platform,
          videoUrl: videoCheck.canonicalUrl || undefined,
          videoEmbedUrl: videoCheck.embedUrl || undefined,
          durationMinutes: videoCheck.durationMinutes,
        };
        pushPublicNotification(mutableDb, notif);
        appendActivityLog(mutableDb, actor, 'EDIT_EDUKASI', title, `Topik: ${topic} (${readTime})`);
      }
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ education: updatedDb.education });
  });

  app.delete('/api/admin/education/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.education.find((e) => e.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Materi edukasi tidak ditemukan.' });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'delete',
      category: 'Edukasi Kesehatan',
      title: `Materi Edukasi Dihapus: ${existing.title}`,
      message: `Materi topik ${existing.topic} telah dihapus dari portal publik.`,
      targetSection: '#edukasi',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.education = mutableDb.education.filter((e) => e.id !== id);
      pushPublicNotification(mutableDb, notif);
      appendActivityLog(mutableDb, actor, 'HAPUS_EDUKASI', existing.title, 'Materi edukasi dihapus.');
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ education: updatedDb.education });
  });

  // Kotak Saran management (status, official response, public transparency toggle)
  app.patch('/api/admin/inquiries/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.inquiries.find((i) => i.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Entri kotak saran tidak ditemukan.' });
      return;
    }

    const allowedStatuses: SuggestionStatus[] = [
      'Baru',
      'Sedang Ditindaklanjuti',
      'Selesai',
      'Ditinjau',
    ];
    const statusRaw = sanitizeText(req.body?.status, 30);
    const status: SuggestionStatus = allowedStatuses.includes(statusRaw as SuggestionStatus)
      ? (statusRaw as SuggestionStatus)
      : existing.status;

    const officialResponse =
      req.body?.officialResponse !== undefined
        ? sanitizeMultilineText(req.body.officialResponse, 600)
        : existing.officialResponse;

    if (officialResponse) {
      const pii = detectSensitivePatientData(officialResponse);
      if (pii.flagged) {
        res.status(400).json({ error: pii.reason });
        return;
      }
    }

    const improvementImageUrl =
      req.body?.improvementImageUrl !== undefined
        ? validateSafeAssetOrUrl(req.body.improvementImageUrl, true)
        : existing.improvementImageUrl;

    const isPublic =
      req.body?.isPublic !== undefined ? Boolean(req.body.isPublic) : Boolean(existing.isPublic);

    if (isPublic && (!officialResponse || officialResponse.trim().length < 5)) {
      res.status(400).json({
        error: 'Isi tanggapan resmi petugas sebelum mempublikasikan tindak lanjut ke halaman publik.',
      });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Kotak Saran',
      title: isPublic
        ? `Tanggapan Kotak Saran ${existing.ticketCode}`
        : `Pembaruan Internal Kotak Saran ${existing.ticketCode}`,
      message: isPublic
        ? `${existing.topic} · Status ${status}: ${(officialResponse || '').slice(0, 110)}`
        : `${existing.topic} · Status diperbarui menjadi ${status}.`,
      targetSection: isPublic ? '#kotak-saran' : 'aspirasi',
    });

    const updatedDb = saveDb((mutableDb) => {
      const idx = mutableDb.inquiries.findIndex((i) => i.id === id);
      if (idx !== -1) {
        mutableDb.inquiries[idx] = {
          ...mutableDb.inquiries[idx],
          status,
          officialResponse,
          respondedAt: officialResponse ? new Date().toISOString() : mutableDb.inquiries[idx].respondedAt,
          improvementImageUrl,
          isPublic,
        };
        if (isPublic) {
          pushPublicNotification(mutableDb, notif);
        } else {
          pushAdminOnlyNotification(mutableDb, notif);
        }
        appendActivityLog(
          mutableDb,
          actor,
          'KELOLA_KOTAK_SARAN',
          `${mutableDb.inquiries[idx].ticketCode} (${mutableDb.inquiries[idx].topic})`,
          `Status: ${status}${isPublic ? ' · Dipublikasikan ke halaman publik' : ''}.`
        );
      }
    });

    if (isPublic) {
      broadcastPublicNotification(notif);
    }
    broadcastAdminNotification(notif);

    res.json({ inquiries: updatedDb.inquiries });
  });

  app.delete('/api/admin/inquiries/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const existing = getDb().inquiries.find((i) => i.id === id);

    const notif = createNotificationRecord({
      kind: 'delete',
      category: 'Kotak Saran',
      title: `Entri Kotak Saran Dihapus`,
      message: `Tiket ${existing?.ticketCode || id} telah dihapus oleh petugas.`,
      targetSection: 'aspirasi',
    });

    const updatedDb = saveDb((db) => {
      db.inquiries = db.inquiries.filter((i) => i.id !== id);
      pushAdminOnlyNotification(db, notif);
      appendActivityLog(db, actor, 'HAPUS_ASPIRASI', id, 'Pesan publik dihapus oleh petugas.');
    });

    broadcastAdminNotification(notif);
    if (existing?.isPublic) {
      broadcastPublicNotification(
        createNotificationRecord({
          kind: 'delete',
          category: 'Kotak Saran',
          title: 'Pembaruan Daftar Konfirmasi Kotak Saran',
          message: 'Daftar tindak lanjut Kotak Saran telah diperbarui.',
          targetSection: '#kotak-saran',
        })
      );
    }

    res.json({ inquiries: updatedDb.inquiries });
  });

  // Leadership Officials CRUD & Reorder (Bupati -> Kepala Puskesmas)
  app.post('/api/admin/leadership', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const role = sanitizeText(req.body?.role, 80);
    const name = sanitizeText(req.body?.name, 120);
    const institution = sanitizeText(req.body?.institution, 120);
    const period = sanitizeText(req.body?.period, 40) || '2025 – 2030';
    const photoUrl = validateSafeAssetOrUrl(req.body?.photoUrl, true);

    if (!role || !name || !institution) {
      res.status(400).json({ error: 'Jabatan, nama pejabat, dan instansi wajib diisi.' });
      return;
    }

    const pii = detectSensitivePatientData(`${role} ${name} ${institution} ${period}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const item: LeadershipOfficial = {
      id: `lead-${crypto.randomBytes(4).toString('hex')}`,
      role,
      name,
      institution,
      period,
      photoUrl,
    };

    const notif = createNotificationRecord({
      kind: 'create',
      category: 'Jajaran Pimpinan',
      title: `Pimpinan Ditambahkan: ${role}`,
      message: `${name} (${institution}) ditambahkan ke profil jajaran pimpinan.`,
      targetSection: '#pimpinan',
    });

    const updatedDb = saveDb((db) => {
      db.leadership.push(item);
      pushPublicNotification(db, notif);
      appendActivityLog(db, actor, 'TAMBAH_PIMPINAN', `${role} — ${name}`, institution);
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.status(201).json({ leadership: updatedDb.leadership, item });
  });

  app.patch('/api/admin/leadership/reorder', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
    const targetId = sanitizeText(req.body?.id, 40);
    const direction = Number(req.body?.direction);

    const db = getDb();
    let reordered: LeadershipOfficial[] = [...db.leadership];

    if (ids) {
      const cleanedIds = ids
        .map((val: unknown) => sanitizeText(val, 40))
        .filter((val: string) => val.length > 0);
      const map = new Map(db.leadership.map((item) => [item.id, item]));
      const next: LeadershipOfficial[] = [];
      const seen = new Set<string>();
      for (const id of cleanedIds) {
        const found = map.get(id);
        if (found && !seen.has(id)) {
          seen.add(id);
          next.push(found);
        }
      }
      for (const existing of db.leadership) {
        if (!seen.has(existing.id)) {
          next.push(existing);
        }
      }
      reordered = next;
    } else if (targetId && (direction === -1 || direction === 1)) {
      const idx = reordered.findIndex((item) => item.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Data pimpinan tidak ditemukan.' });
        return;
      }
      const nextIdx = idx + direction;
      if (nextIdx >= 0 && nextIdx < reordered.length) {
        const [moved] = reordered.splice(idx, 1);
        reordered.splice(nextIdx, 0, moved);
      }
    } else {
      res.status(400).json({ error: 'Parameter pengurutan pimpinan tidak valid.' });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Jajaran Pimpinan',
      title: 'Urutan Jajaran Pimpinan Diperbarui',
      message: 'Susunan hierarki pimpinan daerah hingga Kepala Puskesmas telah diperbarui.',
      targetSection: '#pimpinan',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.leadership = reordered;
      pushPublicNotification(mutableDb, notif);
      appendActivityLog(
        mutableDb,
        actor,
        'URUTKAN_PIMPINAN',
        'Jajaran Pimpinan',
        'Memperbarui urutan hierarki pimpinan.'
      );
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ leadership: updatedDb.leadership });
  });

  app.put('/api/admin/leadership/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.leadership.find((l) => l.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data pimpinan tidak ditemukan.' });
      return;
    }

    const role = sanitizeText(req.body?.role, 80) || existing.role;
    const name = sanitizeText(req.body?.name, 120) || existing.name;
    const institution = sanitizeText(req.body?.institution, 120) || existing.institution;
    const period = sanitizeText(req.body?.period, 40) || existing.period;
    const photoUrl =
      req.body?.photoUrl !== undefined
        ? validateSafeAssetOrUrl(req.body.photoUrl, true)
        : existing.photoUrl;

    const pii = detectSensitivePatientData(`${role} ${name} ${institution} ${period}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Jajaran Pimpinan',
      title: `Perubahan Profil Pimpinan: ${role}`,
      message: `Data ${name} (${institution}) telah diperbarui.`,
      targetSection: '#pimpinan',
    });

    const updatedDb = saveDb((mutableDb) => {
      const idx = mutableDb.leadership.findIndex((l) => l.id === id);
      if (idx !== -1) {
        mutableDb.leadership[idx] = {
          id,
          role,
          name,
          institution,
          period,
          photoUrl,
        };
        pushPublicNotification(mutableDb, notif);
        appendActivityLog(mutableDb, actor, 'EDIT_PIMPINAN', `${role} — ${name}`, institution);
      }
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ leadership: updatedDb.leadership });
  });

  app.delete('/api/admin/leadership/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.leadership.find((l) => l.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data pimpinan tidak ditemukan.' });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'delete',
      category: 'Jajaran Pimpinan',
      title: `Pimpinan Dihapus: ${existing.role}`,
      message: `Data ${existing.name} telah dihapus dari daftar jajaran pimpinan.`,
      targetSection: '#pimpinan',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.leadership = mutableDb.leadership.filter((l) => l.id !== id);
      pushPublicNotification(mutableDb, notif);
      appendActivityLog(
        mutableDb,
        actor,
        'HAPUS_PIMPINAN',
        `${existing.role} — ${existing.name}`,
        'Data pimpinan dihapus.'
      );
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ leadership: updatedDb.leadership });
  });

  // ---------------------------------------------------------------------------
  // DIGITAL DOCUMENTS, TEMPLATES & DIRECT BANK PAYMENT WORKFLOW
  // ---------------------------------------------------------------------------
  const VALID_DOC_CATEGORIES: DocumentCategory[] = [
    'PTP (Perencanaan Tingkat Puskesmas)',
    'Modul & Panduan',
    'Template Kerja',
    'Artikel Ilmiah & Kajian',
  ];
  const VALID_DOC_FORMATS: DocumentFileFormat[] = ['PDF', 'DOCX', 'XLSX', 'PPTX', 'ZIP'];

  function sanitizeAttachmentName(name: string, ext: string): string {
    const base = sanitizeText(name, 80)
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const cleanBase = base.replace(/\.(pdf|docx|xlsx|pptx|zip)$/i, '') || 'dokumen-puskesmas';
    return `${cleanBase}.${ext}`;
  }

  function formatSizeLabel(bytes: number): string {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  // Public Download (Free directly, or Paid with verified orderCode + accessKey)
  app.get('/api/public/documents/:id/download', (req, res) => {
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const doc = db.documents.find((d) => d.id === id && d.isActive);
    if (!doc || !doc.storedFileName) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan atau sedang tidak tersedia.' });
      return;
    }

    const isFree = doc.accessType === 'Gratis' && doc.priceIdr === 0;
    if (!isFree) {
      const orderCode = sanitizeText(req.query.orderCode, 32).toUpperCase();
      const accessKey =
        typeof req.query.accessKey === 'string'
          ? req.query.accessKey.trim()
          : typeof req.headers['x-order-access-key'] === 'string'
          ? req.headers['x-order-access-key'].trim()
          : '';

      const order = db.documentOrders.find(
        (o) => o.orderCode.toUpperCase() === orderCode && o.documentId === doc.id
      );

      if (
        !order ||
        order.status !== 'Terverifikasi / Lunas' ||
        !accessKey ||
        !timingSafeEqualString(accessKey, order.accessKey)
      ) {
        res.status(403).json({
          error:
            'Akses unduhan belum terbuka. Selesaikan transfer dan tunggu verifikasi pembayaran dari Admin.',
        });
        return;
      }
    }

    const filePath = resolveSafeDocumentPath(DOCUMENTS_DIR, doc.storedFileName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Berkas fisik dokumen belum tersedia di server.' });
      return;
    }

    saveDb((mutableDb) => {
      const target = mutableDb.documents.find((d) => d.id === id);
      if (target) {
        target.downloadCount = (target.downloadCount || 0) + 1;
      }
    });

    const downloadName = sanitizeAttachmentName(
      doc.attachedFileName || doc.title,
      doc.fileFormat.toLowerCase()
    );
    if (!isFree) {
      res.setHeader('Cache-Control', 'no-store');
    }
    res.download(filePath, downloadName);
  });

  // Public Create Order (direct to Puskesmas or Admin bank account)
  app.post('/api/public/document-orders', (req, res) => {
    const clientKey = `ord:${getClientKey(req)}`;
    const rate = orderRateLimiter.check(clientKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Terlalu banyak permintaan pesanan. Silakan tunggu ${rate.retryAfterSeconds} detik.`,
      });
      return;
    }

    const documentId = sanitizeText(req.body?.documentId, 40);
    const buyerName = sanitizeText(req.body?.buyerName, 80);
    const buyerInstitution = sanitizeText(req.body?.buyerInstitution, 100);
    const buyerContact = sanitizeText(req.body?.buyerContact, 80);
    const destinationType: PaymentDestinationType =
      req.body?.destinationType === 'admin' ? 'admin' : 'puskesmas';

    if (!documentId || buyerName.length < 2 || buyerContact.length < 5) {
      res.status(400).json({
        error: 'Pilih dokumen serta isi nama pemesan dan kontak email/WhatsApp yang aktif.',
      });
      return;
    }

    const pii = detectSensitivePatientData(`${buyerName} ${buyerInstitution} ${buyerContact}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const db = getDb();
    const doc = db.documents.find((d) => d.id === documentId && d.isActive);
    if (!doc) {
      res.status(404).json({ error: 'Dokumen yang dipesan tidak ditemukan.' });
      return;
    }
    if (doc.accessType === 'Gratis' || doc.priceIdr <= 0) {
      res.status(400).json({ error: 'Dokumen ini gratis dan dapat langsung diunduh tanpa pemesanan.' });
      return;
    }

    const bankOption = db.config.paymentAccounts?.[destinationType];
    if (!bankOption || !bankOption.enabled || !bankOption.accountNumber) {
      res.status(400).json({
        error: 'Rekening tujuan pembayaran yang dipilih sedang tidak aktif.',
      });
      return;
    }

    orderRateLimiter.recordAttempt(clientKey);

    const year = new Date().getFullYear();
    const orderCode = `ORD-${year}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const accessKey = crypto.randomBytes(12).toString('hex');
    const destinationSummary = `${bankOption.label} · ${bankOption.bankName} (${bankOption.accountNumber}) a.n. ${bankOption.accountHolder}`;

    const newOrder: StoredDocumentOrder = {
      id: `ord-${crypto.randomBytes(4).toString('hex')}`,
      orderCode,
      documentId: doc.id,
      documentTitle: doc.title,
      priceIdr: doc.priceIdr,
      buyerName,
      buyerInstitution: buyerInstitution || 'Perorangan / Umum',
      buyerContact,
      destinationType,
      destinationSummary,
      hasPaymentProof: false,
      status: 'Menunggu Pembayaran',
      createdAt: new Date().toISOString(),
      accessKey,
    };

    const adminNotif = createNotificationRecord({
      kind: 'create',
      category: 'Penjualan Dokumen',
      title: `Pesanan Dokumen Baru (${orderCode})`,
      message: `${buyerName} memesan "${doc.title}" (Rp ${doc.priceIdr.toLocaleString('id-ID')}) ke ${bankOption.label}.`,
      targetSection: 'dokumen',
    });

    saveDb((mutableDb) => {
      mutableDb.documentOrders.unshift(newOrder);
      if (mutableDb.documentOrders.length > 200) {
        mutableDb.documentOrders = mutableDb.documentOrders.slice(0, 200);
      }
      pushAdminOnlyNotification(mutableDb, adminNotif);
      appendActivityLog(
        mutableDb,
        'publik',
        'PESANAN_DOKUMEN',
        `${orderCode} — ${doc.title}`,
        `Tujuan: ${bankOption.label} · Nominal Rp ${doc.priceIdr.toLocaleString('id-ID')}.`
      );
    });

    broadcastAdminNotification(adminNotif);

    res.status(201).json({
      order: {
        orderCode: newOrder.orderCode,
        documentId: newOrder.documentId,
        documentTitle: newOrder.documentTitle,
        priceIdr: newOrder.priceIdr,
        destinationType: newOrder.destinationType,
        destinationSummary: newOrder.destinationSummary,
        status: newOrder.status,
        createdAt: newOrder.createdAt,
        canDownload: false,
        hasPaymentProof: false,
      },
      accessKey,
      bankAccount: bankOption,
    });
  });

  // Public Order Status Lookup (returns strictly masked non-PII status; unlocks download if verified + valid accessKey)
  app.get('/api/public/document-orders/:orderCode', (req, res) => {
    const clientKey = `ordlook:${getClientKey(req)}`;
    const rate = orderRateLimiter.check(clientKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Terlalu banyak permintaan pengecekan. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      });
      return;
    }

    const orderCode = sanitizeText(req.params.orderCode, 24).toUpperCase();
    if (!/^ORD-\d{4}-[A-Z0-9]{4}$/.test(orderCode)) {
      res.status(400).json({
        error: 'Format kode pesanan tidak valid. Gunakan format seperti ORD-2026-1A2B.',
      });
      return;
    }

    const db = getDb();
    const order = db.documentOrders.find((o) => o.orderCode.toUpperCase() === orderCode);
    if (!order) {
      orderRateLimiter.recordAttempt(clientKey);
      res.status(404).json({ error: `Kode pesanan ${orderCode} tidak ditemukan.` });
      return;
    }

    const providedKey =
      typeof req.query.accessKey === 'string'
        ? req.query.accessKey.trim()
        : typeof req.headers['x-order-access-key'] === 'string'
        ? req.headers['x-order-access-key'].trim()
        : '';

    const keyValid = Boolean(providedKey && timingSafeEqualString(providedKey, order.accessKey));
    const canDownload = order.status === 'Terverifikasi / Lunas' && keyValid;

    res.json({
      orderCode: order.orderCode,
      documentId: order.documentId,
      documentTitle: order.documentTitle,
      priceIdr: order.priceIdr,
      destinationType: order.destinationType,
      destinationSummary: order.destinationSummary,
      status: order.status,
      adminNote: order.adminNote,
      createdAt: order.createdAt,
      verifiedAt: order.verifiedAt,
      canDownload,
      hasPaymentProof: Boolean(order.proofFileName || order.hasPaymentProof),
    });
  });

  // Public Payment Proof Image Upload (requires matching accessKey from order creation)
  app.post(
    '/api/public/document-orders/:orderCode/proof',
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp'],
      limit: '2mb',
    }),
    (req, res) => {
      const clientKey = `proof:${getClientKey(req)}`;
      const rate = orderRateLimiter.check(clientKey);
      if (!rate.allowed) {
        res.status(429).json({
          error: `Terlalu banyak percobaan unggah bukti. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        });
        return;
      }

      const orderCode = sanitizeText(req.params.orderCode, 24).toUpperCase();
      const accessKey =
        typeof req.headers['x-order-access-key'] === 'string'
          ? req.headers['x-order-access-key'].trim()
          : '';
      const rawNoteHeader =
        typeof req.headers['x-transfer-note'] === 'string' ? req.headers['x-transfer-note'] : '';
      let decodedNote = '';
      if (rawNoteHeader) {
        try {
          decodedNote = sanitizeText(decodeURIComponent(rawNoteHeader), 160);
        } catch {
          decodedNote = sanitizeText(rawNoteHeader, 160);
        }
      }

      const db = getDb();
      const order = db.documentOrders.find((o) => o.orderCode.toUpperCase() === orderCode);
      if (!order || !accessKey || !timingSafeEqualString(accessKey, order.accessKey)) {
        orderRateLimiter.recordAttempt(clientKey);
        res.status(403).json({ error: 'Kode pesanan atau kunci akses tidak valid.' });
        return;
      }

      const contentType = req.headers['content-type'] || '';
      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const check = validateImageMagicBytes(bodyBuffer, contentType);
      if (!check.valid || !check.ext) {
        res.status(400).json({ error: check.error || 'Berkas bukti transfer tidak valid.' });
        return;
      }
      const proofExt = check.ext;

      orderRateLimiter.recordAttempt(clientKey);

      const proofFileName = `proof-${order.orderCode.toLowerCase()}-${crypto.randomBytes(4).toString('hex')}.${proofExt}`;
      const safePath = resolveSafeUploadPath(PAYMENT_PROOFS_DIR, proofFileName);
      if (!safePath) {
        res.status(400).json({ error: 'Nama berkas bukti tidak valid.' });
        return;
      }

      fs.writeFileSync(safePath, bodyBuffer, { mode: 0o600 });

      const adminNotif = createNotificationRecord({
        kind: 'update',
        category: 'Penjualan Dokumen',
        title: `Bukti Transfer Diunggah (${order.orderCode})`,
        message: `Pemesan mengunggah bukti transfer untuk "${order.documentTitle}". Silakan verifikasi mutasi rekening.`,
        targetSection: 'dokumen',
      });

      saveDb((mutableDb) => {
        const target = mutableDb.documentOrders.find((o) => o.id === order.id);
        if (target) {
          target.proofFileName = proofFileName;
          target.hasPaymentProof = true;
          if (decodedNote) target.transferNote = decodedNote;
          if (target.status !== 'Terverifikasi / Lunas') {
            target.status = 'Bukti Diunggah';
          }
          target.updatedAt = new Date().toISOString();
          pushAdminOnlyNotification(mutableDb, adminNotif);
          appendActivityLog(
            mutableDb,
            'publik',
            'UNGGAH_BUKTI_TRANSFER',
            order.orderCode,
            `Bukti transfer (${proofExt.toUpperCase()}) diunggah untuk verifikasi.`
          );
        }
      });

      broadcastAdminNotification(adminNotif);

      res.status(201).json({
        message: 'Bukti transfer berhasil diterima. Admin akan memverifikasi pembayaran Anda.',
        status: 'Bukti Diunggah',
      });
    }
  );

  // Public Manual Transfer Confirmation Note (without image)
  app.post('/api/public/document-orders/:orderCode/note', (req, res) => {
    const clientKey = `note:${getClientKey(req)}`;
    const rate = orderRateLimiter.check(clientKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Terlalu banyak permintaan. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      });
      return;
    }

    const orderCode = sanitizeText(req.params.orderCode, 24).toUpperCase();
    const accessKey = typeof req.body?.accessKey === 'string' ? req.body.accessKey.trim() : '';
    const transferNote = sanitizeText(req.body?.transferNote, 200);

    if (transferNote.length < 4) {
      res.status(400).json({ error: 'Tuliskan nomor referensi atau keterangan transfer (min. 4 karakter).' });
      return;
    }

    const pii = detectSensitivePatientData(transferNote);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const db = getDb();
    const order = db.documentOrders.find((o) => o.orderCode.toUpperCase() === orderCode);
    if (!order || !accessKey || !timingSafeEqualString(accessKey, order.accessKey)) {
      orderRateLimiter.recordAttempt(clientKey);
      res.status(403).json({ error: 'Kode pesanan atau kunci akses tidak valid.' });
      return;
    }

    orderRateLimiter.recordAttempt(clientKey);

    const adminNotif = createNotificationRecord({
      kind: 'update',
      category: 'Penjualan Dokumen',
      title: `Konfirmasi Transfer (${order.orderCode})`,
      message: `Catatan transfer diterima: "${transferNote}" untuk "${order.documentTitle}".`,
      targetSection: 'dokumen',
    });

    saveDb((mutableDb) => {
      const target = mutableDb.documentOrders.find((o) => o.id === order.id);
      if (target) {
        target.transferNote = transferNote;
        if (target.status !== 'Terverifikasi / Lunas') {
          target.status = 'Bukti Diunggah';
        }
        target.updatedAt = new Date().toISOString();
        pushAdminOnlyNotification(mutableDb, adminNotif);
        appendActivityLog(
          mutableDb,
          'publik',
          'KONFIRMASI_TRANSFER_DOKUMEN',
          order.orderCode,
          `Catatan transfer: ${transferNote}`
        );
      }
    });

    broadcastAdminNotification(adminNotif);

    res.json({
      message: 'Konfirmasi transfer berhasil dikirim ke petugas admin.',
      status: 'Bukti Diunggah',
    });
  });

  // Admin: Update Bank Account Destinations (Rekening Puskesmas & Admin)
  app.put('/api/admin/payment-accounts', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Data rekening tidak valid.' });
      return;
    }

    const current = getDb().config.paymentAccounts;
    const sanitizeAccount = (
      raw: unknown,
      fallback: typeof current.puskesmas,
      defaultLabel: string
    ) => {
      const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      return {
        enabled: obj.enabled !== undefined ? Boolean(obj.enabled) : fallback.enabled,
        label: sanitizeText(obj.label, 60) || defaultLabel,
        bankName: sanitizeText(obj.bankName, 80) || fallback.bankName,
        accountNumber: sanitizeText(obj.accountNumber, 50) || fallback.accountNumber,
        accountHolder: sanitizeText(obj.accountHolder, 100) || fallback.accountHolder,
        instructions: sanitizeText(obj.instructions, 260) || fallback.instructions,
      };
    };

    const nextAccounts = {
      puskesmas: sanitizeAccount(body.puskesmas, current.puskesmas, 'Rekening Resmi Puskesmas'),
      admin: sanitizeAccount(body.admin, current.admin, 'Rekening Admin Pengelola'),
    };

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Dokumen & Template',
      title: 'Rekening Tujuan Pembayaran Dokumen Diperbarui',
      message: 'Informasi rekening transfer Puskesmas dan/atau Admin untuk katalog dokumen telah diperbarui.',
      targetSection: '#dokumen',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.config.paymentAccounts = nextAccounts;
      pushPublicNotification(mutableDb, notif);
      appendActivityLog(
        mutableDb,
        actor,
        'UBAH_REKENING_DOKUMEN',
        'Rekening Puskesmas & Admin',
        `Puskesmas (${nextAccounts.puskesmas.bankName}) & Admin (${nextAccounts.admin.bankName}).`
      );
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ paymentAccounts: updatedDb.config.paymentAccounts });
  });

  // Admin: Upload Document File (PDF, DOCX, XLSX, PPTX, ZIP up to 10 MB)
  app.post(
    '/api/admin/documents/upload',
    requireAdmin,
    express.raw({
      type: [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/zip',
        'application/x-zip-compressed',
        'application/octet-stream',
      ],
      limit: '10mb',
    }),
    (req: AuthenticatedRequest, res) => {
      const contentType = req.headers['content-type'] || '';
      const requestedFormat =
        typeof req.headers['x-file-format'] === 'string' ? req.headers['x-file-format'] : '';
      const rawOriginalName =
        typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : '';
      let decodedOriginalName = 'dokumen-puskesmas';
      if (rawOriginalName) {
        try {
          decodedOriginalName = decodeURIComponent(rawOriginalName);
        } catch {
          decodedOriginalName = rawOriginalName;
        }
      }

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const check = validateDocumentMagicBytes(bodyBuffer, contentType, requestedFormat);
      if (!check.valid || !check.ext) {
        res.status(400).json({ error: check.error || 'Berkas dokumen ditolak.' });
        return;
      }

      const ext = check.ext;
      const storedFileName = `doc-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
      const safePath = resolveSafeDocumentPath(DOCUMENTS_DIR, storedFileName);
      if (!safePath) {
        res.status(400).json({ error: 'Nama berkas internal tidak valid.' });
        return;
      }

      fs.writeFileSync(safePath, bodyBuffer, { mode: 0o600 });

      const attachedFileName = sanitizeAttachmentName(decodedOriginalName, ext);
      const fileFormat = ext.toUpperCase() as DocumentFileFormat;
      const fileSizeLabel = formatSizeLabel(bodyBuffer.length);
      const actor = req.adminUser || 'admin';

      saveDb((mutableDb) => {
        appendActivityLog(
          mutableDb,
          actor,
          'UNGGAH_BERKAS_DOKUMEN',
          attachedFileName,
          `Mengunggah dokumen ${fileFormat} tervalidasi (${fileSizeLabel}).`
        );
      });

      res.status(201).json({
        storedFileName,
        attachedFileName,
        fileFormat,
        fileSizeLabel,
      });
    }
  );

  // Admin: Create Document Item
  app.post('/api/admin/documents', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const title = sanitizeText(req.body?.title, 160);
    const categoryRaw = sanitizeText(req.body?.category, 60) as DocumentCategory;
    const category: DocumentCategory = VALID_DOC_CATEGORIES.includes(categoryRaw)
      ? categoryRaw
      : 'Template Kerja';
    const accessType: DocumentAccessType = req.body?.accessType === 'Gratis' ? 'Gratis' : 'Berbayar';
    const parsedPrice = Number(req.body?.priceIdr);
    const priceIdr =
      accessType === 'Gratis'
        ? 0
        : Number.isFinite(parsedPrice) && parsedPrice > 0
        ? Math.min(10000000, Math.round(parsedPrice))
        : 0;

    if (accessType === 'Berbayar' && priceIdr < 1000) {
      res.status(400).json({
        error: 'Untuk dokumen berbayar, tentukan harga minimal Rp 1.000 (atau pilih Gratis).',
      });
      return;
    }

    const formatRaw = sanitizeText(req.body?.fileFormat, 10).toUpperCase() as DocumentFileFormat;
    const fileFormat: DocumentFileFormat = VALID_DOC_FORMATS.includes(formatRaw) ? formatRaw : 'PDF';
    const fileSizeLabel = sanitizeText(req.body?.fileSizeLabel, 30) || '1.0 MB';
    const pagesOrSheets = sanitizeText(req.body?.pagesOrSheets, 50) || '1 berkas lengkap';
    const version = sanitizeText(req.body?.version, 50) || 'Edisi 2026';
    const summary = sanitizeMultilineText(req.body?.summary, 400);
    const highlights = Array.isArray(req.body?.highlights)
      ? req.body.highlights
          .map((h: unknown) => sanitizeText(h, 200))
          .filter((h: string) => h.length > 0)
          .slice(0, 6)
      : [];
    const coverImageUrl = validateSafeAssetOrUrl(req.body?.coverImageUrl, true);
    const storedFileNameRaw = sanitizeText(req.body?.storedFileName, 100);
    const attachedFileNameRaw = sanitizeText(req.body?.attachedFileName, 120);

    if (!title || summary.length < 15) {
      res.status(400).json({ error: 'Judul dan ringkasan dokumen (min. 15 karakter) wajib diisi.' });
      return;
    }

    if (!storedFileNameRaw || !resolveSafeDocumentPath(DOCUMENTS_DIR, storedFileNameRaw)) {
      res.status(400).json({
        error: 'Unggah berkas dokumen asli (PDF/DOCX/XLSX/PPTX/ZIP) terlebih dahulu.',
      });
      return;
    }

    const pii = detectSensitivePatientData(`${title} ${summary} ${highlights.join(' ')}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const newDoc: StoredDigitalDocument = {
      id: `doc-${crypto.randomBytes(4).toString('hex')}`,
      title,
      category,
      accessType: priceIdr === 0 ? 'Gratis' : accessType,
      priceIdr,
      fileFormat,
      fileSizeLabel,
      pagesOrSheets,
      version,
      summary,
      highlights,
      coverImageUrl,
      hasAttachedFile: true,
      attachedFileName: sanitizeAttachmentName(attachedFileNameRaw || title, fileFormat.toLowerCase()),
      storedFileName: storedFileNameRaw,
      downloadCount: 0,
      isActive: req.body?.isActive !== false,
      createdAt: new Date().toISOString(),
    };

    const notif = createNotificationRecord({
      kind: 'create',
      category: 'Dokumen & Template',
      title: `Dokumen Baru: ${title}`,
      message: `${category} (${newDoc.accessType === 'Gratis' ? 'Gratis' : `Rp ${priceIdr.toLocaleString('id-ID')}`}) tersedia di katalog.`,
      targetSection: '#dokumen',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.documents.unshift(newDoc);
      if (newDoc.isActive) {
        pushPublicNotification(mutableDb, notif);
      } else {
        pushAdminOnlyNotification(mutableDb, notif);
      }
      appendActivityLog(
        mutableDb,
        actor,
        'TAMBAH_DOKUMEN',
        title,
        `${category} · ${newDoc.accessType} (Rp ${priceIdr.toLocaleString('id-ID')})`
      );
    });

    if (newDoc.isActive) {
      broadcastPublicNotification(notif);
    }
    broadcastAdminNotification(notif);

    res.status(201).json({ documents: toAdminPayload(updatedDb).documents });
  });

  // Admin: Update Document Item
  app.put('/api/admin/documents/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const db = getDb();
    const existing = db.documents.find((d) => d.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      return;
    }

    const title = sanitizeText(req.body?.title, 160) || existing.title;
    const categoryRaw = sanitizeText(req.body?.category, 60) as DocumentCategory;
    const category = VALID_DOC_CATEGORIES.includes(categoryRaw) ? categoryRaw : existing.category;
    const accessType: DocumentAccessType =
      req.body?.accessType === 'Gratis'
        ? 'Gratis'
        : req.body?.accessType === 'Berbayar'
        ? 'Berbayar'
        : existing.accessType;
    const parsedPrice = Number(req.body?.priceIdr);
    const priceIdr =
      accessType === 'Gratis'
        ? 0
        : Number.isFinite(parsedPrice) && parsedPrice > 0
        ? Math.min(10000000, Math.round(parsedPrice))
        : existing.priceIdr;

    if (accessType === 'Berbayar' && priceIdr < 1000) {
      res.status(400).json({ error: 'Harga dokumen berbayar minimal Rp 1.000.' });
      return;
    }

    const summary = sanitizeMultilineText(req.body?.summary, 400) || existing.summary;
    const pagesOrSheets = sanitizeText(req.body?.pagesOrSheets, 50) || existing.pagesOrSheets;
    const version = sanitizeText(req.body?.version, 50) || existing.version;
    const highlights = Array.isArray(req.body?.highlights)
      ? req.body.highlights
          .map((h: unknown) => sanitizeText(h, 200))
          .filter((h: string) => h.length > 0)
          .slice(0, 6)
      : existing.highlights;
    const coverImageUrl =
      req.body?.coverImageUrl !== undefined
        ? validateSafeAssetOrUrl(req.body.coverImageUrl, true)
        : existing.coverImageUrl;

    let storedFileName = existing.storedFileName;
    let attachedFileName = existing.attachedFileName;
    let fileFormat = existing.fileFormat;
    let fileSizeLabel = existing.fileSizeLabel;

    const incomingStored = sanitizeText(req.body?.storedFileName, 100);
    if (incomingStored && incomingStored !== existing.storedFileName) {
      if (!resolveSafeDocumentPath(DOCUMENTS_DIR, incomingStored)) {
        res.status(400).json({ error: 'Referensi berkas dokumen tidak valid.' });
        return;
      }
      storedFileName = incomingStored;
      const fmtRaw = sanitizeText(req.body?.fileFormat, 10).toUpperCase() as DocumentFileFormat;
      fileFormat = VALID_DOC_FORMATS.includes(fmtRaw) ? fmtRaw : existing.fileFormat;
      fileSizeLabel = sanitizeText(req.body?.fileSizeLabel, 30) || existing.fileSizeLabel;
      attachedFileName = sanitizeAttachmentName(
        sanitizeText(req.body?.attachedFileName, 120) || title,
        fileFormat.toLowerCase()
      );
    }

    const isActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive;

    const pii = detectSensitivePatientData(`${title} ${summary} ${highlights.join(' ')}`);
    if (pii.flagged) {
      res.status(400).json({ error: pii.reason });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Dokumen & Template',
      title: `Pembaruan Dokumen: ${title}`,
      message: `${category} (${priceIdr === 0 ? 'Gratis' : `Rp ${priceIdr.toLocaleString('id-ID')}`}) diperbarui.`,
      targetSection: '#dokumen',
    });

    const updatedDb = saveDb((mutableDb) => {
      const idx = mutableDb.documents.findIndex((d) => d.id === id);
      if (idx !== -1) {
        mutableDb.documents[idx] = {
          ...mutableDb.documents[idx],
          title,
          category,
          accessType: priceIdr === 0 ? 'Gratis' : accessType,
          priceIdr,
          fileFormat,
          fileSizeLabel,
          pagesOrSheets,
          version,
          summary,
          highlights,
          coverImageUrl,
          hasAttachedFile: Boolean(storedFileName),
          attachedFileName,
          storedFileName,
          isActive,
        };
        pushPublicNotification(mutableDb, notif);
        appendActivityLog(mutableDb, actor, 'EDIT_DOKUMEN', title, `${category} · Rp ${priceIdr}`);
      }
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ documents: toAdminPayload(updatedDb).documents });
  });

  // Admin: Delete Document Item
  app.delete('/api/admin/documents/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const id = sanitizeText(req.params.id, 40);
    const existing = getDb().documents.find((d) => d.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'delete',
      category: 'Dokumen & Template',
      title: 'Item Dokumen Dihapus dari Katalog',
      message: `Dokumen "${existing.title}" telah dihapus dari katalog.`,
      targetSection: '#dokumen',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.documents = mutableDb.documents.filter((d) => d.id !== id);
      pushPublicNotification(mutableDb, notif);
      appendActivityLog(mutableDb, actor, 'HAPUS_DOKUMEN', existing.title, 'Dihapus dari katalog.');
    });

    broadcastPublicNotification(notif);
    broadcastAdminNotification(notif);

    res.json({ documents: toAdminPayload(updatedDb).documents });
  });

  // Admin: Preview/Download any document directly
  app.get('/api/admin/documents/:id/download', requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    const doc = getDb().documents.find((d) => d.id === id);
    if (!doc || !doc.storedFileName) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      return;
    }
    const filePath = resolveSafeDocumentPath(DOCUMENTS_DIR, doc.storedFileName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Berkas fisik tidak ditemukan.' });
      return;
    }
    const downloadName = sanitizeAttachmentName(
      doc.attachedFileName || doc.title,
      doc.fileFormat.toLowerCase()
    );
    res.download(filePath, downloadName);
  });

  // Admin: View uploaded payment proof image safely (never exposed publicly)
  app.get('/api/admin/document-orders/:orderId/proof', requireAdmin, (req: AuthenticatedRequest, res) => {
    const orderId = sanitizeText(req.params.orderId, 40);
    const order = getDb().documentOrders.find((o) => o.id === orderId);
    if (!order || !order.proofFileName) {
      res.status(404).json({ error: 'Bukti transfer tidak tersedia.' });
      return;
    }
    const safePath = resolveSafeUploadPath(PAYMENT_PROOFS_DIR, order.proofFileName);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Berkas bukti transfer tidak ditemukan.' });
      return;
    }
    res.sendFile(safePath);
  });

  // Admin: Verify or Reject Document Payment Order
  app.patch('/api/admin/document-orders/:orderId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const orderId = sanitizeText(req.params.orderId, 40);
    const statusRaw = sanitizeText(req.body?.status, 40) as DocumentOrderStatus;
    const validStatuses: DocumentOrderStatus[] = [
      'Menunggu Pembayaran',
      'Bukti Diunggah',
      'Terverifikasi / Lunas',
      'Ditolak',
    ];
    if (!validStatuses.includes(statusRaw)) {
      res.status(400).json({ error: 'Status verifikasi pesanan tidak valid.' });
      return;
    }

    const adminNote = sanitizeMultilineText(req.body?.adminNote, 300);
    const existing = getDb().documentOrders.find((o) => o.id === orderId);
    if (!existing) {
      res.status(404).json({ error: 'Pesanan dokumen tidak ditemukan.' });
      return;
    }

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Penjualan Dokumen',
      title: `Status Pesanan ${existing.orderCode}: ${statusRaw}`,
      message: `Pesanan "${existing.documentTitle}" oleh ${existing.buyerName} diperbarui menjadi ${statusRaw}.`,
      targetSection: 'dokumen',
    });

    const updatedDb = saveDb((mutableDb) => {
      const target = mutableDb.documentOrders.find((o) => o.id === orderId);
      if (target) {
        target.status = statusRaw;
        if (adminNote) target.adminNote = adminNote;
        target.updatedAt = new Date().toISOString();
        if (statusRaw === 'Terverifikasi / Lunas') {
          target.verifiedAt = new Date().toISOString();
          target.verifiedBy = actor;
        }
        pushAdminOnlyNotification(mutableDb, notif);
        appendActivityLog(
          mutableDb,
          actor,
          'VERIFIKASI_PESANAN_DOKUMEN',
          `${existing.orderCode} (${statusRaw})`,
          `Dokumen: ${existing.documentTitle}`
        );
      }
    });

    broadcastAdminNotification(notif);

    res.json({ documentOrders: toAdminPayload(updatedDb).documentOrders });
  });

  // Admin: Delete Order
  app.delete('/api/admin/document-orders/:orderId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const orderId = sanitizeText(req.params.orderId, 40);
    const existing = getDb().documentOrders.find((o) => o.id === orderId);
    if (!existing) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }

    if (existing.proofFileName) {
      const safePath = resolveSafeUploadPath(PAYMENT_PROOFS_DIR, existing.proofFileName);
      if (safePath && fs.existsSync(safePath)) {
        fs.unlinkSync(safePath);
      }
    }

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.documentOrders = mutableDb.documentOrders.filter((o) => o.id !== orderId);
      appendActivityLog(
        mutableDb,
        actor,
        'HAPUS_PESANAN_DOKUMEN',
        existing.orderCode,
        `Menghapus catatan pesanan ${existing.documentTitle}.`
      );
    });

    res.json({ documentOrders: toAdminPayload(updatedDb).documentOrders });
  });

  // ---------------------------------------------------------------------------
  // 6-MONTH API KEY SYNC & GOOGLE SHEETS BACKUP COMPLIANCE ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/admin/sync/status', requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({ syncStatus: computeSyncStatusPayload(db) });
  });

  app.post('/api/admin/sync/api-key', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const acknowledgeRotation = req.body?.acknowledgeRotation === true;
    const operatorNote = sanitizeText(req.body?.operatorNote, 200);

    if (!acknowledgeRotation) {
      res.status(400).json({
        error:
          'Harap centang konfirmasi pemeriksaan & kesiapan API Key pada Secrets server sebelum menyinkronkan siklus 6 bulan.',
      });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const nextDueIso = addSixMonthsIso(now);
    const combinedFingerprint = computeCombinedServerKeysFingerprint();

    const notif = createNotificationRecord({
      kind: 'update',
      category: 'Sinkronisasi & Backup',
      title: 'Sinkronisasi API Key Siklus 6 Bulan Tercatat',
      message: `Petugas (${actor}) mengonfirmasi kesiapan API Key server. Jadwal peninjauan berikutnya berlaku hingga ${nextDueIso.slice(0, 10)}.`,
      targetSection: 'sinkronisasi',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.syncCompliance = {
        ...(mutableDb.syncCompliance || { cycleDays: 180 }),
        cycleDays: 180,
        apiKeyLastSyncedAt: nowIso,
        apiKeyNextDueAt: nextDueIso,
        apiKeySyncedBy: actor,
        apiKeyFingerprintPrefix: combinedFingerprint,
        lastReminderNotifiedDate: nowIso.slice(0, 10),
      };
      pushAdminOnlyNotification(mutableDb, notif);
      appendActivityLog(
        mutableDb,
        actor,
        'SINKRONISASI_API_KEY_6_BULAN',
        'Secrets Server Puskesmas',
        operatorNote
          ? `Verifikasi siklus 6 bulan selesai (${operatorNote}). Jatuh tempo berikutnya: ${nextDueIso.slice(0, 10)}.`
          : `Verifikasi kesiapan API Key server selesai. Jatuh tempo berikutnya: ${nextDueIso.slice(0, 10)}.`
      );
    });

    broadcastAdminNotification(notif);

    const adminPayload = toAdminPayload(updatedDb);
    res.json({
      syncStatus: adminPayload.syncStatus,
      adminNotifications: adminPayload.adminNotifications,
      logs: adminPayload.logs,
    });
  });

  app.post('/api/admin/sync/sheets-backup', requireAdmin, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser || 'admin';
    const spreadsheetId = sanitizeText(req.body?.spreadsheetId, 120);
    const spreadsheetTitle = sanitizeText(req.body?.spreadsheetTitle, 160);
    const rawUrl = typeof req.body?.spreadsheetUrl === 'string' ? req.body.spreadsheetUrl.trim() : '';
    const googleEmail = sanitizeText(req.body?.googleEmail, 120);
    const totalRows = Number(req.body?.totalRows) || 0;
    const totalSheets = Number(req.body?.totalSheets) || 0;

    if (!/^[a-zA-Z0-9_-]{10,120}$/.test(spreadsheetId)) {
      res.status(400).json({ error: 'ID Spreadsheet Google Sheets tidak valid.' });
      return;
    }
    if (!spreadsheetTitle) {
      res.status(400).json({ error: 'Judul Spreadsheet Google Sheets wajib disertakan.' });
      return;
    }

    let validSpreadsheetUrl = '';
    try {
      const parsed = new URL(rawUrl);
      if (
        parsed.protocol === 'https:' &&
        parsed.hostname === 'docs.google.com' &&
        parsed.pathname.startsWith('/spreadsheets/')
      ) {
        validSpreadsheetUrl = parsed.toString();
      }
    } catch {
      validSpreadsheetUrl = '';
    }

    if (!validSpreadsheetUrl) {
      res.status(400).json({ error: 'Tautan Google Sheets resmi tidak valid.' });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const nextDueIso = addSixMonthsIso(now);

    const notif = createNotificationRecord({
      kind: 'create',
      category: 'Sinkronisasi & Backup',
      title: 'Backup Google Sheets 6 Bulan Berhasil',
      message: `Data portal UPTD Puskesmas Ranteuma berhasil dicadangkan ke "${spreadsheetTitle}" (${totalSheets} tab, ${totalRows} baris).`,
      targetSection: 'sinkronisasi',
    });

    const updatedDb = saveDb((mutableDb) => {
      mutableDb.syncCompliance = {
        ...(mutableDb.syncCompliance || { cycleDays: 180 }),
        cycleDays: 180,
        sheetsLastBackupAt: nowIso,
        sheetsNextDueAt: nextDueIso,
        sheetsBackedUpBy: actor,
        sheetsSpreadsheetId: spreadsheetId,
        sheetsSpreadsheetTitle: spreadsheetTitle,
        sheetsSpreadsheetUrl: validSpreadsheetUrl,
        sheetsGoogleAccountEmail: googleEmail || undefined,
        lastReminderNotifiedDate: nowIso.slice(0, 10),
      };
      pushAdminOnlyNotification(mutableDb, notif);
      appendActivityLog(
        mutableDb,
        actor,
        'BACKUP_GOOGLE_SHEETS_6_BULAN',
        spreadsheetTitle,
        `Backup ke Google Sheets (${totalSheets} sheet, ${totalRows} baris) oleh ${googleEmail || actor}. Jatuh tempo berikutnya: ${nextDueIso.slice(0, 10)}.`
      );
    });

    broadcastAdminNotification(notif);

    const adminPayload = toAdminPayload(updatedDb);
    res.json({
      syncStatus: adminPayload.syncStatus,
      adminNotifications: adminPayload.adminNotifications,
      logs: adminPayload.logs,
    });
  });

  // ---------------------------------------------------------------------------
  // VITE / STATIC SERVING
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server Puskesmas berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
