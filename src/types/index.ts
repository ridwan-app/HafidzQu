export type AgeMode = 'anak' | 'remaja' | 'dewasa';

export type ColorScheme = 'light' | 'dark';

export type ArabicFontFamily = 'amiri' | 'scheherazade';

export type QariId = 'ar.husary' | 'ar.alafasy';

export type NavTab = 'beranda' | 'surah' | 'mabar' | 'pencapaian' | 'profil';

export type LearningModeType = 'susun_ayat' | 'sambung_ayat' | 'tadabbur';

export type SusunDifficulty = 1 | 2 | 3;

export type BotColorId =
  | 'langit'
  | 'zamrud'
  | 'madu'
  | 'koral'
  | 'anggur'
  | 'mint'
  | 'pasir'
  | 'malam';

export type BotAccessoryId =
  | 'tanpa'
  | 'peci_putih'
  | 'hijab'
  | 'kopyah'
  | 'short_cap'
  | 'koboi'
  | 'bucket';

export interface BotAvatarConfig {
  color: BotColorId;
  accessory: BotAccessoryId;
}

export type AvatarPresetId =
  | 'ikhwan_peci'
  | 'akhwat_mint'
  | 'ikhwan_songkok'
  | 'akhwat_peach';

export interface LastPlayedSession {
  surahNumber: number;
  mode: LearningModeType;
  difficulty: SusunDifficulty;
  initialTasmiMode?: boolean;
  updatedAt: string;
}

export interface DailyStats {
  date: string; // YYYY-MM-DD
  sessionsCompleted: number;
  ayahsCompleted?: number;
  wordsMastered: number;
  mutasyabihatSolved: number;
  claimedMissionIds?: string[];
  dailyTargetAyahs?: number; // 3 | 5 | 10 (default 5)
  weeklyTargetDays?: number; // 1..7 days per week (default 7)
  targetSurahNumber?: number; // 1..114 chosen focus surah for daily target
  activeDates?: string[]; // YYYY-MM-DD dates with completed practice
  lastSession?: LastPlayedSession;
}

export interface UserProfile {
  id: string;
  displayName: string;
  ageMode: AgeMode;
  colorScheme: ColorScheme;
  qari: QariId;
  arabicFontFamily: ArabicFontFamily;
  arabicFontSize: number; // 24 - 44 px
  botAvatar: BotAvatarConfig;
  avatarPresetId?: AvatarPresetId;
  avatarPhotoUrl?: string | null;
  onboardingCompleted: boolean;
  allJuzUnlocked: boolean;
  soundEnabled: boolean;
  streakDays: number;
  lastActiveDate: string | null; // YYYY-MM-DD
  xp: number;
  stars: number;
  wordsMastered: number;
  totalAttempts: number;
  correctAttempts: number;
  dailyStats?: DailyStats;
  updatedAt?: string;
}

export interface SurahMeta {
  number: number;
  nameArabic: string;
  nameLatin: string;
  meaningId: string;
  ayahCount: number;
  juz: number;
  revelationType: 'Makkiyah' | 'Madaniyah';
}

export interface AyahData {
  numberInSurah: number;
  globalNumber: number;
  arabic: string;
  translationId: string;
  audioUrl: string;
}

export interface SurahContent {
  meta: SurahMeta;
  ayahs: AyahData[];
  qari: QariId;
  fetchedAt: number;
}

export interface LevelProgressRecord {
  surahNumber: number;
  mode: LearningModeType;
  difficulty: SusunDifficulty;
  completed: boolean;
  bestAccuracy: number; // 0 - 100
  starsEarned: number; // 0 - 3
  completedAyahs: number;
  completedAyahNumbers?: number[];
  totalAyahs: number;
  updatedAt: string;
}

export type SrsIntervalDays = 1 | 3 | 7 | 14;

export interface SrsMurajaahItem {
  id: string; // `${surahNumber}:${ayahNumber}`
  surahNumber: number;
  surahNameLatin: string;
  ayahNumber: number;
  arabic: string;
  translationId: string;
  audioUrl: string;
  intervalDays: SrsIntervalDays;
  nextReviewAt: number; // epoch ms
  mistakeCount: number;
  consecutiveCorrect: number;
  lastReviewedAt: number;
}

export interface MutasyabihatVerse {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  arabic: string;
  translationId: string;
  diffIndices: number[]; // indices in smart-tokenized Arabic array that differ
}

export interface MutasyabihatChallenge {
  id: string;
  category: 'Juz 30' | 'Juz 29' | 'Ayat Mirip';
  title: string;
  promptQuestion: string;
  anchorSurahLabel: string;
  correctIndex: number; // 0 or 1 in verses
  verses: [MutasyabihatVerse, MutasyabihatVerse];
  kaidahTitle: string;
  kaidahExplanation: string;
  memoryAnchor: string;
}

export interface MufradatPair {
  arabic: string;
  meaningId: string;
  surahHint: string;
}

export type AccountRole = 'member' | 'admin';

export type AccountApprovalStatus = 'guest' | 'pending' | 'approved' | 'rejected';

export interface CloudAuthUser {
  id: string;
  email: string;
  displayName?: string;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  xp: number;
  streakDays: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  avatarPresetId?: AvatarPresetId;
  avatarPhotoUrl?: string | null;
  xp: number;
  streakDays: number;
  wordsMastered: number;
  updatedAt: string;
}

export interface MabarChallengeRoom {
  code: string;
  creatorId: string;
  creatorName: string;
  title: string;
  surahNumber: number;
  surahNameLatin: string;
  mode: LearningModeType;
  difficulty: SusunDifficulty;
  rangeStart: number;
  rangeEnd: number;
  createdAt: string;
}

export interface MabarChallengeEntry {
  challengeCode: string;
  userId: string;
  displayName: string;
  avatarPresetId?: AvatarPresetId;
  accuracy: number;
  durationSec: number;
  xpEarned: number;
  starsEarned: number;
  completedAt: string;
}
