export type SectionId =
  | 'announcement'
  | 'visimisi'
  | 'profil'
  | 'pimpinan'
  | 'jadwal'
  | 'kegiatan'
  | 'edukasi'
  | 'dokumen'
  | 'kontak';

export interface SectionConfig {
  id: SectionId;
  label: string;
  visible: boolean;
}

export interface AnnouncementBanner {
  enabled: boolean;
  title: string;
  text: string;
  linkLabel: string;
  linkTarget: string;
}

export type SurfaceTheme = 'clean-alabaster' | 'clinical-white' | 'warm-stone';

export type SiteLayoutModel =
  | 'modern-berwarna'
  | 'editorial-instansi'
  | 'sorotan-baliho'
  | 'ringkas-seluler';

export type HeadingStyle = 'jakarta-modern' | 'serif-resmi' | 'outfit-dinamis';

export type PaymentDestinationType = 'puskesmas' | 'admin';

export interface BankAccountOption {
  enabled: boolean;
  label: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  instructions: string;
}

export interface PaymentAccountsConfig {
  puskesmas: BankAccountOption;
  admin: BankAccountOption;
}

export interface FacilityLocation {
  latitude: number | null;
  longitude: number | null;
  zoom: number;
  landmarkNote: string;
  updatedAt?: string;
}

export interface SiteConfig {
  name: string;
  tagline: string;
  district: string;
  address: string;
  phone: string;
  emergencyPhone: string;
  email: string;
  operatingHoursSummary: string;
  pemdaName: string;
  pemdaLogoUrl: string;
  logoUrl: string;
  ownerBrandName?: string;
  ownerBrandTagline?: string;
  ownerWhatsapp?: string;
  ownerBrandLogoUrl?: string;
  suggestionBoxImageUrl: string;
  facilityLocation?: FacilityLocation;
  vision: string;
  missions: string[];
  motto: string;
  primaryColor: string;
  accentColor: string;
  surfaceTheme: SurfaceTheme;
  layoutModel?: SiteLayoutModel;
  headingStyle?: HeadingStyle;
  announcement: AnnouncementBanner;
  paymentAccounts: PaymentAccountsConfig;
  sections: SectionConfig[];
  ilpClusters: {
    code: string;
    name: string;
    focus: string;
  }[];
  networkUnits: {
    type: string;
    count: number;
    details: string;
  }[];
}

export interface ServiceSchedule {
  id: string;
  poliName: string;
  cluster: string;
  days: string;
  hours: string;
  location: string;
  status: 'Buka' | 'Jadwal Khusus' | 'Siaga 24 Jam';
  notes: string;
}

export interface ActivityNews {
  id: string;
  title: string;
  category: 'Posyandu' | 'Imunisasi' | 'Promkes' | 'Lintas Sektor';
  publishedDate: string;
  location: string;
  summary: string;
  content: string;
  imageUrl: string;
  imageCaption: string;
  privacyVerified: boolean;
}

export type VideoPlatform = 'none' | 'youtube' | 'drive';

export interface HealthEducation {
  id: string;
  title: string;
  topic: 'Gizi' | 'PHBS' | 'Penyakit Tidak Menular' | 'Kesehatan Ibu & Anak';
  readTime: string;
  summary: string;
  keyPoints: string[];
  imageUrl: string;
  mediaType?: 'artikel' | 'video';
  videoPlatform?: VideoPlatform;
  videoUrl?: string;
  videoEmbedUrl?: string;
  durationMinutes?: number;
}

export type DocumentCategory =
  | 'PTP (Perencanaan Tingkat Puskesmas)'
  | 'Modul & Panduan'
  | 'Template Kerja'
  | 'Artikel Ilmiah & Kajian';

export type DocumentAccessType = 'Berbayar' | 'Gratis';
export type DocumentFileFormat = 'PDF' | 'DOCX' | 'XLSX' | 'PPTX' | 'ZIP';

export interface DigitalDocumentItem {
  id: string;
  title: string;
  category: DocumentCategory;
  accessType: DocumentAccessType;
  priceIdr: number;
  fileFormat: DocumentFileFormat;
  fileSizeLabel: string;
  pagesOrSheets: string;
  version: string;
  summary: string;
  highlights: string[];
  coverImageUrl: string;
  hasAttachedFile: boolean;
  attachedFileName: string;
  downloadCount: number;
  isActive: boolean;
  createdAt: string;
}

export type DocumentOrderStatus =
  | 'Menunggu Pembayaran'
  | 'Bukti Diunggah'
  | 'Terverifikasi / Lunas'
  | 'Ditolak';

export interface DocumentOrder {
  id: string;
  orderCode: string;
  documentId: string;
  documentTitle: string;
  priceIdr: number;
  buyerName: string;
  buyerInstitution: string;
  buyerContact: string;
  destinationType: PaymentDestinationType;
  destinationSummary: string;
  transferNote?: string;
  hasPaymentProof: boolean;
  status: DocumentOrderStatus;
  adminNote?: string;
  createdAt: string;
  updatedAt?: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface PublicDocumentOrderStatus {
  orderCode: string;
  documentId: string;
  documentTitle: string;
  priceIdr: number;
  destinationType: PaymentDestinationType;
  destinationSummary: string;
  status: DocumentOrderStatus;
  adminNote?: string;
  createdAt: string;
  verifiedAt?: string;
  canDownload: boolean;
  hasPaymentProof: boolean;
}

export type SuggestionTopic =
  | 'Pelayanan Loket & Antrean'
  | 'Poli & Tenaga Kesehatan'
  | 'Kebersihan & Fasilitas'
  | 'Jadwal Layanan'
  | 'Alur Pendaftaran'
  | 'Informasi Program'
  | 'Saran Umum';

export type SuggestionStatus =
  | 'Baru'
  | 'Sedang Ditindaklanjuti'
  | 'Selesai'
  | 'Ditinjau';

export type SatisfactionLevel = 'Sangat Puas' | 'Puas' | 'Cukup' | 'Perlu Perbaikan';

export interface PublicInquiry {
  id: string;
  ticketCode: string;
  createdAt: string;
  senderAlias: string;
  topic: SuggestionTopic;
  satisfaction?: SatisfactionLevel;
  message: string;
  status: SuggestionStatus;
  officialResponse?: string;
  respondedAt?: string;
  improvementImageUrl?: string;
  isPublic?: boolean;
}

export interface PublicSuggestionFollowup {
  id: string;
  ticketCode: string;
  createdAt: string;
  topic: SuggestionTopic;
  message: string;
  status: SuggestionStatus;
  officialResponse: string;
  respondedAt?: string;
  improvementImageUrl?: string;
}

export interface LeadershipOfficial {
  id: string;
  role: string;
  name: string;
  institution: string;
  period: string;
  photoUrl: string;
}

export type NotificationKind = 'create' | 'update' | 'delete';

export type NotificationCategory =
  | 'Pengumuman & Tampilan'
  | 'Lokasi & Peta'
  | 'Visi & Misi'
  | 'Jajaran Pimpinan'
  | 'Jadwal Pelayanan'
  | 'Berita & Kegiatan'
  | 'Edukasi Kesehatan'
  | 'Dokumen & Template'
  | 'Penjualan Dokumen'
  | 'Kotak Saran'
  | 'Akun Admin'
  | 'Sinkronisasi & Backup';

export interface SiteNotification {
  id: string;
  timestamp: string;
  kind: NotificationKind;
  category: NotificationCategory;
  title: string;
  message: string;
  targetSection: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  details: string;
}

export interface PublicPortalPayload {
  config: SiteConfig;
  schedules: ServiceSchedule[];
  news: ActivityNews[];
  education: HealthEducation[];
  documents: DigitalDocumentItem[];
  leadership: LeadershipOfficial[];
  publishedSuggestions: PublicSuggestionFollowup[];
  notifications: SiteNotification[];
}

export interface AdminAccountSummary {
  id: string;
  username: string;
  fullName: string;
  roleLabel: string;
  createdAt: string;
  createdBy: string;
  isEnvPrimary?: boolean;
}

export type SyncCycleLevel =
  | 'aman'
  | 'mendekati_jatuh_tempo'
  | 'lewat_batas'
  | 'belum_sinkron'
  | 'belum_backup';

export interface ServerApiKeyItem {
  envName: string;
  label: string;
  description: string;
  configured: boolean;
  fingerprintPrefix: string | null;
}

export interface SyncComplianceState {
  cycleDays: number;
  apiKeyLastSyncedAt?: string;
  apiKeyNextDueAt?: string;
  apiKeySyncedBy?: string;
  apiKeyFingerprintPrefix?: string | null;
  sheetsLastBackupAt?: string;
  sheetsNextDueAt?: string;
  sheetsBackedUpBy?: string;
  sheetsSpreadsheetId?: string;
  sheetsSpreadsheetTitle?: string;
  sheetsSpreadsheetUrl?: string;
  sheetsGoogleAccountEmail?: string;
  lastReminderNotifiedDate?: string;
}

export interface SyncStatusWarning {
  id: string;
  severity: 'critical' | 'warning';
  title: string;
  message: string;
}

export interface SyncStatusPayload {
  cycleDays: number;
  serverKeys: ServerApiKeyItem[];
  allRecommendedKeysConfigured: boolean;
  apiKeyStatus: SyncCycleLevel;
  apiKeyLastSyncedAt: string | null;
  apiKeyNextDueAt: string | null;
  apiKeySyncedBy: string | null;
  apiKeyDaysRemaining: number | null;
  apiKeyFingerprintChanged: boolean;
  sheetsStatus: SyncCycleLevel;
  sheetsLastBackupAt: string | null;
  sheetsNextDueAt: string | null;
  sheetsBackedUpBy: string | null;
  sheetsDaysRemaining: number | null;
  sheetsSpreadsheetId: string | null;
  sheetsSpreadsheetTitle: string | null;
  sheetsSpreadsheetUrl: string | null;
  sheetsGoogleAccountEmail: string | null;
  needsUrgentAction: boolean;
  warnings: SyncStatusWarning[];
}

export interface AdminDashboardPayload extends PublicPortalPayload {
  inquiries: PublicInquiry[];
  documentOrders: DocumentOrder[];
  logs: ActivityLogEntry[];
  adminNotifications: SiteNotification[];
  adminAccounts: AdminAccountSummary[];
  maxAdmins: number;
  syncStatus?: SyncStatusPayload;
}

export interface AdminAuthStatus {
  authenticated: boolean;
  needsBootstrap: boolean;
  username?: string;
  expiresAt?: number;
  adminCount?: number;
  maxAdmins?: number;
  institutionName?: string;
}
