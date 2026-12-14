import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  AccountApprovalStatus,
  AccountRole,
  AdminUserRecord,
  AvatarPresetId,
  CloudAuthUser,
  DailyStats,
  LeaderboardEntry,
  LearningModeType,
  LevelProgressRecord,
  MabarChallengeEntry,
  MabarChallengeRoom,
  MutasyabihatChallenge,
  SrsIntervalDays,
  SrsMurajaahItem,
  SusunDifficulty,
  UserProfile,
} from '../types';
import { MUTASYABIHAT_BANK } from '../data/mutasyabihatBank';
import { buildAyahAudioUrl } from '../data/surahCatalog';

/**
 * HafidzQu Supabase 2-Way Sync, Auth, Liga Safir & Mabar Room Service
 * -------------------------------------------------------------------
 * - Initializes from Vite env vars OR runtime /api/supabase-config (public URL + anon key).
 * - Works offline/guest seamlessly via localStorage when signed out.
 * - When signed in via Supabase Auth, syncs profiles (including avatar preset/photo),
 *   level_progress (with per-ayah arrays), srs_murajaah, leaderboard_entries, and
 *   multiplayer mabar_challenges + mabar_entries.
 */

const BUILD_SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const BUILD_SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

let clientInstance: SupabaseClient | null =
  BUILD_SUPABASE_URL && BUILD_SUPABASE_ANON_KEY
    ? createClient(BUILD_SUPABASE_URL, BUILD_SUPABASE_ANON_KEY)
    : null;

let initPromise: Promise<SupabaseClient | null> | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  return clientInstance;
}

export function isSupabaseReady(): boolean {
  return clientInstance !== null;
}

export async function initSupabaseClient(): Promise<SupabaseClient | null> {
  if (clientInstance) return clientInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch('/api/supabase-config', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        configured?: boolean;
        url?: string;
        anonKey?: string;
      };
      if (data.configured && data.url && data.anonKey) {
        clientInstance = createClient(data.url, data.anonKey);
        return clientInstance;
      }
      return null;
    } catch {
      return null;
    } finally {
      if (!clientInstance) {
        initPromise = null;
      }
    }
  })();

  return initPromise;
}

const LEGACY_STORAGE_KEYS = {
  profile: 'hafidzqu_profile_v1',
  progress: 'hafidzqu_level_progress_v1',
  srs: 'hafidzqu_srs_murajaah_v1',
  mutasyabihatSolved: 'hafidzqu_mutasyabihat_solved_v1',
  claimedMissions: 'hafidzqu_claimed_missions_v1',
};

const STORAGE_MIGRATED_KEY = 'hafidzqu_scoped_storage_v2';
const GUEST_LAST_ACTIVE_KEY = 'hafidzqu_guest_last_active_v2';
const GUEST_TTL_MS = 3 * 24 * 60 * 60 * 1000;

const SRS_LADDER: SrsIntervalDays[] = [1, 3, 7, 14];
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const VALID_AVATAR_PRESETS = new Set<AvatarPresetId>([
  'ikhwan_peci',
  'akhwat_mint',
  'ikhwan_songkok',
  'akhwat_peach',
]);

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

let activeStorageScope = 'guest';

function resolveScopeName(scopeUserId?: string | null): string {
  if (scopeUserId === undefined) return activeStorageScope;
  return scopeUserId && isUuid(scopeUserId) ? `user_${scopeUserId}` : 'guest';
}

function getScopedKeys(scopeUserId?: string | null) {
  const scope = resolveScopeName(scopeUserId);
  return {
    profile: `hafidzqu_${scope}_profile_v2`,
    progress: `hafidzqu_${scope}_progress_v2`,
    srs: `hafidzqu_${scope}_srs_v2`,
    mutasyabihatSolved: `hafidzqu_${scope}_mutasyabihat_v2`,
    claimedMissions: `hafidzqu_${scope}_claimed_missions_v2`,
  };
}

function touchGuestStorageActivity(scopeUserId?: string | null): void {
  if (resolveScopeName(scopeUserId) !== 'guest') return;
  try {
    localStorage.setItem(GUEST_LAST_ACTIVE_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota
  }
}

export function pruneExpiredGuestStorage(): void {
  try {
    const guestKeys = getScopedKeys(null);
    const hasAnyGuestData = Object.values(guestKeys).some((k) => Boolean(localStorage.getItem(k)));
    if (!hasAnyGuestData) {
      localStorage.removeItem(GUEST_LAST_ACTIVE_KEY);
      return;
    }
    const rawTs = localStorage.getItem(GUEST_LAST_ACTIVE_KEY);
    const lastActiveMs = rawTs ? Number(rawTs) : 0;
    if (!lastActiveMs || Number.isNaN(lastActiveMs)) {
      // Seed timestamp for existing guest data so its 24h window starts cleanly
      localStorage.setItem(GUEST_LAST_ACTIVE_KEY, String(Date.now()));
      return;
    }
    if (Date.now() - lastActiveMs > GUEST_TTL_MS) {
      Object.values(guestKeys).forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {
          // Ignore storage error
        }
      });
      localStorage.removeItem(GUEST_LAST_ACTIVE_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

let legacyMigrated = false;

function ensureLegacyStorageMigrated(): void {
  if (!legacyMigrated) {
    legacyMigrated = true;
    try {
      if (localStorage.getItem(STORAGE_MIGRATED_KEY) !== '1') {
        const rawProfile = localStorage.getItem(LEGACY_STORAGE_KEYS.profile);
        if (rawProfile) {
          let parsedId = '';
          try {
            const parsed = JSON.parse(rawProfile) as { id?: unknown };
            parsedId = typeof parsed?.id === 'string' ? parsed.id : '';
          } catch {
            parsedId = '';
          }
          // Only migrate into guest bucket if the legacy data truly belonged to a guest;
          // if it belonged to a logged-in UUID account, isolate it in that user's own bucket.
          const targetUserId = isUuid(parsedId) ? parsedId : null;
          const targetKeys = getScopedKeys(targetUserId);

          if (!localStorage.getItem(targetKeys.profile)) {
            localStorage.setItem(targetKeys.profile, rawProfile);
          }
          const rawProg = localStorage.getItem(LEGACY_STORAGE_KEYS.progress);
          if (rawProg && !localStorage.getItem(targetKeys.progress)) {
            localStorage.setItem(targetKeys.progress, rawProg);
          }
          const rawSrs = localStorage.getItem(LEGACY_STORAGE_KEYS.srs);
          if (rawSrs && !localStorage.getItem(targetKeys.srs)) {
            localStorage.setItem(targetKeys.srs, rawSrs);
          }
          const rawMut = localStorage.getItem(LEGACY_STORAGE_KEYS.mutasyabihatSolved);
          if (rawMut && !localStorage.getItem(targetKeys.mutasyabihatSolved)) {
            localStorage.setItem(targetKeys.mutasyabihatSolved, rawMut);
          }
          const rawClaimed = localStorage.getItem(LEGACY_STORAGE_KEYS.claimedMissions);
          if (rawClaimed && !localStorage.getItem(targetKeys.claimedMissions)) {
            localStorage.setItem(targetKeys.claimedMissions, rawClaimed);
          }
          if (targetUserId === null) {
            localStorage.setItem(GUEST_LAST_ACTIVE_KEY, String(Date.now()));
          }
        }

        // Clear old unscoped v1 keys so previous account data never leaks across accounts
        Object.values(LEGACY_STORAGE_KEYS).forEach((k) => {
          try {
            localStorage.removeItem(k);
          } catch {
            // Ignore storage error
          }
        });
        localStorage.setItem(STORAGE_MIGRATED_KEY, '1');
      }
    } catch {
      // Ignore storage quota/access errors
    }
  }
  pruneExpiredGuestStorage();
}

export function setActiveStorageScope(userId?: string | null): void {
  ensureLegacyStorageMigrated();
  activeStorageScope = userId && isUuid(userId) ? `user_${userId}` : 'guest';
}

export function hasLocalProfileBucket(scopeUserId?: string | null): boolean {
  ensureLegacyStorageMigrated();
  try {
    return Boolean(localStorage.getItem(getScopedKeys(scopeUserId).profile));
  } catch {
    return false;
  }
}

function sanitizeAvatarPreset(value: unknown): AvatarPresetId {
  if (typeof value === 'string' && VALID_AVATAR_PRESETS.has(value as AvatarPresetId)) {
    return value as AvatarPresetId;
  }
  return 'ikhwan_peci';
}

function sanitizeAvatarPhoto(value: unknown): string | null {
  if (
    typeof value === 'string' &&
    value.length <= 220_000 &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value)
  ) {
    return value;
  }
  return null;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultProfile(overrides?: Partial<UserProfile>): UserProfile {
  const today = getTodayDateString();
  return {
    id: `guest_${Math.random().toString(36).slice(2, 10)}`,
    displayName: 'Sahabat HafidzQu',
    ageMode: 'dewasa',
    colorScheme: 'light',
    qari: 'ar.husary',
    arabicFontFamily: 'amiri',
    arabicFontSize: 32,
    botAvatar: {
      color: 'langit',
      accessory: 'kopyah',
    },
    avatarPresetId: 'ikhwan_peci',
    avatarPhotoUrl: null,
    onboardingCompleted: true,
    allJuzUnlocked: false,
    soundEnabled: true,
    streakDays: 1,
    lastActiveDate: today,
    xp: 0,
    stars: 0,
    wordsMastered: 0,
    totalAttempts: 0,
    correctAttempts: 0,
    dailyStats: {
      date: today,
      sessionsCompleted: 0,
      wordsMastered: 0,
      mutasyabihatSolved: 0,
    },
    ...overrides,
  };
}

function sanitizeActiveDates(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  return Array.from(
    new Set(raw.filter((d): d is string => typeof d === 'string' && dateRe.test(d)))
  )
    .sort()
    .slice(-45);
}

function sanitizeDailyTarget(raw: unknown): number {
  const n = Number(raw);
  if (n === 3 || n === 5 || n === 10) return n;
  return 5;
}

function sanitizeLastSession(raw: unknown): DailyStats['lastSession'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const surahNumber = Number(r.surahNumber);
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) return undefined;
  const mode =
    r.mode === 'susun_ayat' || r.mode === 'sambung_ayat' || r.mode === 'tadabbur'
      ? r.mode
      : 'susun_ayat';
  const difficulty = r.difficulty === 2 || r.difficulty === 3 ? r.difficulty : 1;
  return {
    surahNumber,
    mode,
    difficulty,
    initialTasmiMode: Boolean(r.initialTasmiMode),
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : new Date().toISOString(),
  };
}

function sanitizeTargetSurah(raw: unknown): number | undefined {
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 1 && n <= 114) return n;
  return undefined;
}

function sanitizeWeeklyTargetDays(raw: unknown): number {
  const n = Math.round(Number(raw));
  if (Number.isInteger(n) && n >= 1 && n <= 7) return n;
  return 7;
}

export function getNormalizedDailyStats(profile: UserProfile): DailyStats {
  const today = getTodayDateString();
  const raw = profile.dailyStats;
  const dailyTargetAyahs = sanitizeDailyTarget(raw?.dailyTargetAyahs);
  const weeklyTargetDays = sanitizeWeeklyTargetDays(raw?.weeklyTargetDays);
  const targetSurahNumber = sanitizeTargetSurah(raw?.targetSurahNumber);
  const activeDates = sanitizeActiveDates(raw?.activeDates);
  const lastSession = sanitizeLastSession(raw?.lastSession);

  if (raw && raw.date === today) {
    const claimed = Array.isArray(raw.claimedMissionIds)
      ? Array.from(
          new Set(
            raw.claimedMissionIds.filter((id) => typeof id === 'string' && id.trim())
          )
        )
      : [];
    return {
      date: today,
      sessionsCompleted: Math.max(0, Number(raw.sessionsCompleted) || 0),
      ayahsCompleted: Math.max(0, Number(raw.ayahsCompleted) || 0),
      wordsMastered: Math.max(0, Number(raw.wordsMastered) || 0),
      mutasyabihatSolved: Math.max(0, Number(raw.mutasyabihatSolved) || 0),
      claimedMissionIds: claimed,
      dailyTargetAyahs,
      weeklyTargetDays,
      targetSurahNumber,
      activeDates,
      lastSession,
    };
  }
  return {
    date: today,
    sessionsCompleted: 0,
    ayahsCompleted: 0,
    wordsMastered: 0,
    mutasyabihatSolved: 0,
    claimedMissionIds: [],
    dailyTargetAyahs,
    weeklyTargetDays,
    targetSurahNumber,
    activeDates,
    lastSession,
  };
}

export function computeNextStreak(profile: UserProfile): {
  streakDays: number;
  lastActiveDate: string;
} {
  const today = getTodayDateString();
  if (!profile.lastActiveDate) {
    return { streakDays: 1, lastActiveDate: today };
  }
  if (profile.lastActiveDate === today) {
    return { streakDays: Math.max(1, profile.streakDays), lastActiveDate: today };
  }
  const prev = new Date(`${profile.lastActiveDate}T00:00:00`);
  const curr = new Date(`${today}T00:00:00`);
  const diffDays = Math.round((curr.getTime() - prev.getTime()) / ONE_DAY_MS);
  if (diffDays === 1) {
    return { streakDays: profile.streakDays + 1, lastActiveDate: today };
  }
  return { streakDays: 1, lastActiveDate: today };
}

export function loadProfileLocal(
  scopeUserId?: string | null,
  fallbackDisplayName?: string
): UserProfile {
  ensureLegacyStorageMigrated();
  const keys = getScopedKeys(scopeUserId);
  const resolvedId =
    scopeUserId && isUuid(scopeUserId)
      ? scopeUserId
      : `guest_${Math.random().toString(36).slice(2, 10)}`;
  const defaults = createDefaultProfile({
    id: resolvedId,
    ...(fallbackDisplayName ? { displayName: fallbackDisplayName } : {}),
  });
  try {
    const raw = localStorage.getItem(keys.profile);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...defaults,
      ...parsed,
      id: scopeUserId && isUuid(scopeUserId) ? scopeUserId : parsed.id || defaults.id,
    };
  } catch {
    return defaults;
  }
}

export function loadClaimedMissionsLocal(scopeUserId?: string | null): string[] {
  ensureLegacyStorageMigrated();
  try {
    const raw = localStorage.getItem(getScopedKeys(scopeUserId).claimedMissions);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { date?: string; ids?: string[] };
    if (parsed.date === getTodayDateString() && Array.isArray(parsed.ids)) {
      return parsed.ids;
    }
    return [];
  } catch {
    return [];
  }
}

export function saveClaimedMissionsLocal(ids: string[], scopeUserId?: string | null): void {
  ensureLegacyStorageMigrated();
  try {
    localStorage.setItem(
      getScopedKeys(scopeUserId).claimedMissions,
      JSON.stringify({ date: getTodayDateString(), ids })
    );
    touchGuestStorageActivity(scopeUserId);
  } catch {
    // Ignore storage quota
  }
}

export interface CloudWriteResult {
  ok: boolean;
  error?: string;
  schemaMissing?: boolean;
}

export async function saveProfile(
  profile: UserProfile,
  solvedMutasyabihat?: string[],
  allowCloudWrite = false
): Promise<CloudWriteResult> {
  ensureLegacyStorageMigrated();
  const updatedAtIso = profile.updatedAt || new Date().toISOString();
  const profileWithTimestamp: UserProfile = { ...profile, updatedAt: updatedAtIso };
  const scopeUserId = isUuid(profile.id) ? profile.id : null;
  try {
    localStorage.setItem(
      getScopedKeys(scopeUserId).profile,
      JSON.stringify(profileWithTimestamp)
    );
    touchGuestStorageActivity(scopeUserId);
  } catch {
    // Ignore localStorage quota
  }

  const sb = getSupabaseClient();
  if (!allowCloudWrite || !sb || !isUuid(profile.id)) {
    return { ok: true };
  }

  try {
    const safeName = (profile.displayName || 'Hafidz').trim().slice(0, 40) || 'Hafidz';
    const safePreset = sanitizeAvatarPreset(profile.avatarPresetId);
    const safePhoto = sanitizeAvatarPhoto(profile.avatarPhotoUrl);
    const nowIso = updatedAtIso;

    const safeQari = profile.qari === 'ar.alafasy' ? 'ar.alafasy' : 'ar.husary';
    const safeFontFamily =
      profile.arabicFontFamily === 'scheherazade' ? 'scheherazade' : 'amiri';
    const safeFontSize = Math.min(44, Math.max(24, Math.round(Number(profile.arabicFontSize) || 32)));

    const profilePayload: Record<string, unknown> = {
      display_name: safeName,
      avatar_preset_id: safePreset,
      avatar_photo_url: safePhoto,
      qari: safeQari,
      arabic_font_family: safeFontFamily,
      arabic_font_size: safeFontSize,
      all_juz_unlocked: Boolean(profile.allJuzUnlocked),
      sound_enabled: Boolean(profile.soundEnabled),
      streak_days: Math.max(0, Number(profile.streakDays) || 0),
      last_active_date: profile.lastActiveDate,
      xp: Math.max(0, Number(profile.xp) || 0),
      stars: Math.max(0, Number(profile.stars) || 0),
      words_mastered: Math.max(0, Number(profile.wordsMastered) || 0),
      total_attempts: Math.max(0, Number(profile.totalAttempts) || 0),
      correct_attempts: Math.max(0, Number(profile.correctAttempts) || 0),
      daily_stats: getNormalizedDailyStats(profile),
      updated_at: nowIso,
    };

    if (Array.isArray(solvedMutasyabihat)) {
      profilePayload.solved_mutasyabihat = solvedMutasyabihat;
    }

    const [profileRes, lbRes] = await Promise.all([
      sb.from('profiles').update(profilePayload).eq('id', profile.id),
      sb.from('leaderboard_entries').upsert(
        {
          user_id: profile.id,
          display_name: safeName,
          avatar_preset_id: safePreset,
          avatar_photo_url: safePhoto,
          xp: Math.max(0, Number(profile.xp) || 0),
          streak_days: Math.max(0, Number(profile.streakDays) || 0),
          words_mastered: Math.max(0, Number(profile.wordsMastered) || 0),
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      ),
    ]);

    if (profileRes.error) {
      const missingCol = isMissingTableError(profileRes.error);
      // Best-effort fallback so display_name & avatar still save even on legacy constraints/columns
      await sb
        .from('profiles')
        .update({ display_name: safeName })
        .eq('id', profile.id);
      return {
        ok: false,
        schemaMissing: missingCol,
        error: profileRes.error.message,
      };
    }

    if (lbRes.error) {
      return {
        ok: false,
        schemaMissing: isMissingTableError(lbRes.error),
        error: lbRes.error.message,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan profil ke database.',
    };
  }
}

export function normalizeLevelProgressRecords(raw: unknown): LevelProgressRecord[] {
  if (!Array.isArray(raw)) return [];
  const validModes = new Set(['susun_ayat', 'sambung_ayat', 'tadabbur']);
  const results: LevelProgressRecord[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<LevelProgressRecord>;
    const surahNumber = Number(rec.surahNumber);
    if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) continue;
    const mode = typeof rec.mode === 'string' && validModes.has(rec.mode) ? rec.mode : 'susun_ayat';
    const rawDiff = Number(rec.difficulty);
    const difficulty = rawDiff === 1 || rawDiff === 2 || rawDiff === 3 ? rawDiff : 1;
    const total = Math.max(1, Number(rec.totalAyahs) || 1);
    const uniqueAyahs = Array.isArray(rec.completedAyahNumbers)
      ? Array.from(
          new Set(
            rec.completedAyahNumbers.filter(
              (n) => Number.isInteger(n) && n >= 1 && n <= total
            )
          )
        ).sort((a, b) => a - b)
      : Array.from(
          { length: Math.min(total, Math.max(0, Number(rec.completedAyahs) || 0)) },
          (_, idx) => idx + 1
        );

    results.push({
      surahNumber,
      mode: mode as LearningModeType,
      difficulty: difficulty as SusunDifficulty,
      completedAyahNumbers: uniqueAyahs,
      completedAyahs: uniqueAyahs.length,
      completed: uniqueAyahs.length >= total,
      bestAccuracy: Math.min(100, Math.max(0, Number(rec.bestAccuracy) || 0)),
      starsEarned: Math.min(3, Math.max(0, Number(rec.starsEarned) || 0)),
      totalAyahs: total,
      updatedAt:
        typeof rec.updatedAt === 'string' && rec.updatedAt
          ? rec.updatedAt
          : new Date().toISOString(),
    });
  }

  return results;
}

export function loadLevelProgressLocal(scopeUserId?: string | null): LevelProgressRecord[] {
  ensureLegacyStorageMigrated();
  try {
    const raw = localStorage.getItem(getScopedKeys(scopeUserId).progress);
    if (!raw) return [];
    return normalizeLevelProgressRecords(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveLevelProgressLocal(
  records: LevelProgressRecord[],
  scopeUserId?: string | null
): void {
  ensureLegacyStorageMigrated();
  try {
    localStorage.setItem(getScopedKeys(scopeUserId).progress, JSON.stringify(records));
    touchGuestStorageActivity(scopeUserId);
  } catch {
    // Ignore storage error
  }
}

export async function upsertLevelProgress(
  userId: string,
  records: LevelProgressRecord[],
  updatedRecord: LevelProgressRecord,
  allowCloudWrite = false
): Promise<CloudWriteResult> {
  const scopeUserId = isUuid(userId) ? userId : null;
  saveLevelProgressLocal(records, scopeUserId);

  const sb = getSupabaseClient();
  if (!allowCloudWrite || !sb || !isUuid(userId)) return { ok: true };

  try {
    const { error } = await sb.from('level_progress').upsert(
      {
        user_id: userId,
        surah_number: updatedRecord.surahNumber,
        mode: updatedRecord.mode,
        difficulty: updatedRecord.difficulty,
        completed: updatedRecord.completed,
        best_accuracy: updatedRecord.bestAccuracy,
        stars_earned: updatedRecord.starsEarned,
        completed_ayahs: updatedRecord.completedAyahs,
        completed_ayah_numbers: updatedRecord.completedAyahNumbers || [],
        total_ayahs: updatedRecord.totalAyahs,
        updated_at: updatedRecord.updatedAt,
      },
      { onConflict: 'user_id,surah_number,mode,difficulty' }
    );
    if (error) {
      return {
        ok: false,
        schemaMissing: isMissingTableError(error),
        error: error.message,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan progres surah.',
    };
  }
}

export function loadSrsQueueLocal(scopeUserId?: string | null): SrsMurajaahItem[] {
  ensureLegacyStorageMigrated();
  try {
    const raw = localStorage.getItem(getScopedKeys(scopeUserId).srs);
    return raw ? (JSON.parse(raw) as SrsMurajaahItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveSrsQueue(
  userId: string,
  queue: SrsMurajaahItem[],
  changedItem?: SrsMurajaahItem,
  removedItemId?: string,
  allowCloudWrite = false
): Promise<CloudWriteResult> {
  ensureLegacyStorageMigrated();
  const scopeUserId = isUuid(userId) ? userId : null;
  try {
    localStorage.setItem(getScopedKeys(scopeUserId).srs, JSON.stringify(queue));
    touchGuestStorageActivity(scopeUserId);
  } catch {
    // Ignore storage error
  }

  const sb = getSupabaseClient();
  if (!allowCloudWrite || !sb || !isUuid(userId)) return { ok: true };

  try {
    if (removedItemId) {
      const { error } = await sb
        .from('srs_murajaah')
        .delete()
        .eq('user_id', userId)
        .eq('item_id', removedItemId);
      if (error) {
        return {
          ok: false,
          schemaMissing: isMissingTableError(error),
          error: error.message,
        };
      }
    } else if (changedItem) {
      const { error } = await sb.from('srs_murajaah').upsert(
        {
          user_id: userId,
          item_id: changedItem.id,
          surah_number: changedItem.surahNumber,
          surah_name_latin: changedItem.surahNameLatin,
          ayah_number: changedItem.ayahNumber,
          arabic: changedItem.arabic,
          translation_id: changedItem.translationId,
          audio_url: changedItem.audioUrl,
          interval_days: changedItem.intervalDays,
          next_review_at: new Date(changedItem.nextReviewAt).toISOString(),
          mistake_count: changedItem.mistakeCount,
          consecutive_correct: changedItem.consecutiveCorrect,
          last_reviewed_at: new Date(changedItem.lastReviewedAt).toISOString(),
        },
        { onConflict: 'user_id,item_id' }
      );
      if (error) {
        return {
          ok: false,
          schemaMissing: isMissingTableError(error),
          error: error.message,
        };
      }
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan jadwal Muraja\'ah.',
    };
  }
}

export function recordSrsMistake(
  currentQueue: SrsMurajaahItem[],
  payload: {
    surahNumber: number;
    surahNameLatin: string;
    ayahNumber: number;
    arabic: string;
    translationId: string;
    audioUrl: string;
  }
): { nextQueue: SrsMurajaahItem[]; changedItem: SrsMurajaahItem } {
  const id = `${payload.surahNumber}:${payload.ayahNumber}`;
  const now = Date.now();
  const existing = currentQueue.find((item) => item.id === id);

  const updatedItem: SrsMurajaahItem = existing
    ? {
        ...existing,
        arabic: payload.arabic,
        translationId: payload.translationId,
        audioUrl: payload.audioUrl,
        intervalDays: 1,
        nextReviewAt: now,
        mistakeCount: existing.mistakeCount + 1,
        consecutiveCorrect: 0,
        lastReviewedAt: now,
      }
    : {
        id,
        surahNumber: payload.surahNumber,
        surahNameLatin: payload.surahNameLatin,
        ayahNumber: payload.ayahNumber,
        arabic: payload.arabic,
        translationId: payload.translationId,
        audioUrl: payload.audioUrl,
        intervalDays: 1,
        nextReviewAt: now,
        mistakeCount: 1,
        consecutiveCorrect: 0,
        lastReviewedAt: now,
      };

  const nextQueue = existing
    ? currentQueue.map((item) => (item.id === id ? updatedItem : item))
    : [updatedItem, ...currentQueue];

  return { nextQueue, changedItem: updatedItem };
}

export function advanceSrsItem(
  currentQueue: SrsMurajaahItem[],
  itemId: string,
  hadMistake: boolean
): { nextQueue: SrsMurajaahItem[]; changedItem?: SrsMurajaahItem } {
  const now = Date.now();
  let changedItem: SrsMurajaahItem | undefined;

  const nextQueue = currentQueue.map((item) => {
    if (item.id !== itemId) return item;

    if (hadMistake) {
      changedItem = {
        ...item,
        intervalDays: 1,
        nextReviewAt: now + ONE_DAY_MS,
        mistakeCount: item.mistakeCount + 1,
        consecutiveCorrect: 0,
        lastReviewedAt: now,
      };
      return changedItem;
    }

    const currentIdx = SRS_LADDER.indexOf(item.intervalDays);
    const nextInterval =
      item.consecutiveCorrect === 0
        ? SRS_LADDER[0]
        : SRS_LADDER[Math.min(SRS_LADDER.length - 1, currentIdx + 1)];

    changedItem = {
      ...item,
      intervalDays: nextInterval,
      nextReviewAt: now + nextInterval * ONE_DAY_MS,
      consecutiveCorrect: item.consecutiveCorrect + 1,
      lastReviewedAt: now,
    };
    return changedItem;
  });

  return { nextQueue, changedItem };
}

export function loadSolvedMutasyabihatLocal(scopeUserId?: string | null): string[] {
  ensureLegacyStorageMigrated();
  try {
    const raw = localStorage.getItem(getScopedKeys(scopeUserId).mutasyabihatSolved);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveSolvedMutasyabihatLocal(
  ids: string[],
  scopeUserId?: string | null
): void {
  ensureLegacyStorageMigrated();
  try {
    localStorage.setItem(getScopedKeys(scopeUserId).mutasyabihatSolved, JSON.stringify(ids));
    touchGuestStorageActivity(scopeUserId);
  } catch {
    // Ignore storage error
  }
}

export async function fetchMutasyabihatBank(): Promise<MutasyabihatChallenge[]> {
  return MUTASYABIHAT_BANK;
}

// =========================================================================
// SUPABASE AUTH HELPERS
// =========================================================================

function extractAuthDisplayName(meta: Record<string, unknown> | undefined): string | undefined {
  const raw = typeof meta?.display_name === 'string' ? meta.display_name.trim() : '';
  return raw ? raw.slice(0, 40) : undefined;
}

export async function getCurrentAuthUser(): Promise<CloudAuthUser | null> {
  const sb = await initSupabaseClient();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getUser();
    if (!data.user) return null;
    return {
      id: data.user.id,
      email: data.user.email || '',
      displayName: extractAuthDisplayName(data.user.user_metadata as Record<string, unknown>),
    };
  } catch {
    return null;
  }
}

export function subscribeAuthUser(
  callback: (user: CloudAuthUser | null) => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    const nextUser = session?.user
      ? {
          id: session.user.id,
          email: session.user.email || '',
          displayName: extractAuthDisplayName(
            session.user.user_metadata as Record<string, unknown>
          ),
        }
      : null;
    // Defer outside Supabase Auth lock callback to avoid query contention/deadlock
    window.setTimeout(() => {
      callback(nextUser);
    }, 0);
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

const USERNAME_EMAIL_DOMAIN = '@hafidzqu.app';

export function normalizeAuthIdentifier(rawInput: string): {
  email: string | null;
  error?: string;
} {
  const cleaned = rawInput.trim().toLowerCase();
  if (!cleaned) {
    return { email: null, error: 'Username atau email wajib diisi.' };
  }

  if (cleaned.includes('@')) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(cleaned)) {
      return { email: null, error: 'Format alamat email belum valid.' };
    }
    return { email: cleaned };
  }

  // Username mode (e.g. "ridwan" -> "ridwan@hafidzqu.app")
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(cleaned)) {
    return {
      email: null,
      error:
        'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
    };
  }

  return { email: `${cleaned}${USERNAME_EMAIL_DOMAIN}` };
}

export function formatAccountLabel(email?: string | null): string {
  const raw = (email || '').trim().toLowerCase();
  if (!raw) return '—';
  if (raw.endsWith(USERNAME_EMAIL_DOMAIN)) {
    return raw.slice(0, -USERNAME_EMAIL_DOMAIN.length);
  }
  return raw;
}

export async function signInWithEmail(
  identifier: string,
  password: string
): Promise<{ ok: boolean; user?: CloudAuthUser; error?: string }> {
  const sb = await initSupabaseClient();
  if (!sb) {
    return {
      ok: false,
      error: 'Koneksi Supabase belum tersedia. Periksa kunci proyek Anda.',
    };
  }
  const normalized = normalizeAuthIdentifier(identifier);
  if (!normalized.email) {
    return { ok: false, error: normalized.error || 'Username atau email wajib diisi.' };
  }
  if (!password) {
    return { ok: false, error: 'Kata sandi wajib diisi.' };
  }

  const { data, error } = await sb.auth.signInWithPassword({
    email: normalized.email,
    password,
  });

  if (error || !data.user) {
    const msg = error?.message || '';
    if (msg.toLowerCase().includes('invalid login')) {
      return { ok: false, error: 'Username/email atau kata sandi belum cocok.' };
    }
    if (msg.toLowerCase().includes('email not confirmed')) {
      return {
        ok: false,
        error:
          'Akun belum dikonfirmasi. Nonaktifkan Confirm Email di Supabase Auth atau konfirmasi email Anda.',
      };
    }
    return { ok: false, error: msg || 'Gagal masuk ke akun Supabase.' };
  }

  return {
    ok: true,
    user: {
      id: data.user.id,
      email: data.user.email || normalized.email,
      displayName: extractAuthDisplayName(data.user.user_metadata as Record<string, unknown>),
    },
  };
}

export async function signUpWithEmail(
  identifier: string,
  password: string,
  displayName: string
): Promise<{
  ok: boolean;
  user?: CloudAuthUser;
  needsEmailConfirm?: boolean;
  error?: string;
}> {
  const sb = await initSupabaseClient();
  if (!sb) {
    return {
      ok: false,
      error: 'Koneksi Supabase belum tersedia. Periksa kunci proyek Anda.',
    };
  }
  const normalized = normalizeAuthIdentifier(identifier);
  if (!normalized.email) {
    return { ok: false, error: normalized.error || 'Masukkan username atau email yang valid.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
  }

  const fallbackName = formatAccountLabel(normalized.email);
  const { data, error } = await sb.auth.signUp({
    email: normalized.email,
    password,
    options: {
      data: { display_name: displayName.trim().slice(0, 40) || fallbackName || 'Hafidz' },
    },
  });

  if (error) {
    const msg = error.message || '';
    if (msg.toLowerCase().includes('already registered')) {
      return { ok: false, error: 'Username atau email ini sudah terdaftar. Silakan masuk saja.' };
    }
    return { ok: false, error: msg || 'Gagal mendaftar akun baru.' };
  }

  if (data.user && !data.session) {
    return {
      ok: true,
      needsEmailConfirm: true,
    };
  }

  if (data.user) {
    return {
      ok: true,
      user: {
        id: data.user.id,
        email: data.user.email || normalized.email,
        displayName:
          displayName.trim().slice(0, 40) ||
          extractAuthDisplayName(data.user.user_metadata as Record<string, unknown>),
      },
    };
  }

  return { ok: false, error: 'Pendaftaran belum lengkap. Silakan coba lagi.' };
}

export async function signOutSupabase(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.auth.signOut();
  } catch {
    // Ignore sign-out errors
  }
}

// =========================================================================
// 2-WAY CLOUD SYNC (PULL + INTELLIGENT MERGE + PUSH)
// =========================================================================

export interface CloudSyncResult {
  synced: boolean;
  schemaMissing?: boolean;
  syncError?: string;
  approvalStatus: AccountApprovalStatus;
  role: AccountRole;
  profile: UserProfile;
  progressRecords: LevelProgressRecord[];
  srsQueue: SrsMurajaahItem[];
  solvedMutasyabihat: string[];
}

const inFlightSyncByUser = new Map<string, Promise<CloudSyncResult>>();

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the') ||
    msg.includes('does not exist')
  );
}

export async function syncTwoWayWithCloud(
  userId: string,
  userEmail: string,
  localState: {
    profile: UserProfile;
    progressRecords: LevelProgressRecord[];
    srsQueue: SrsMurajaahItem[];
    solvedMutasyabihat: string[];
  },
  options?: {
    authDisplayName?: string;
    hasExistingLocalBucket?: boolean;
  }
): Promise<CloudSyncResult> {
  const existing = inFlightSyncByUser.get(userId);
  if (existing) return existing;

  const task = runSyncTwoWayWithCloudInternal(userId, userEmail, localState, options).finally(() => {
    inFlightSyncByUser.delete(userId);
  });
  inFlightSyncByUser.set(userId, task);
  return task;
}

async function runSyncTwoWayWithCloudInternal(
  userId: string,
  userEmail: string,
  localState: {
    profile: UserProfile;
    progressRecords: LevelProgressRecord[];
    srsQueue: SrsMurajaahItem[];
    solvedMutasyabihat: string[];
  },
  options?: {
    authDisplayName?: string;
    hasExistingLocalBucket?: boolean;
  }
): Promise<CloudSyncResult> {
  const sb = await initSupabaseClient();
  const baseProfile: UserProfile = { ...localState.profile, id: userId };
  const hasExistingLocalBucket = Boolean(options?.hasExistingLocalBucket);
  const authDisplayName = options?.authDisplayName?.trim().slice(0, 40) || '';

  if (!sb || !isUuid(userId)) {
    return {
      synced: false,
      approvalStatus: 'guest',
      role: 'member',
      profile: localState.profile,
      progressRecords: localState.progressRecords,
      srsQueue: localState.srsQueue,
      solvedMutasyabihat: localState.solvedMutasyabihat,
    };
  }

  try {
    let profileRes = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();

    if (isMissingTableError(profileRes.error)) {
      return {
        synced: false,
        schemaMissing: true,
        approvalStatus: 'pending',
        role: 'member',
        profile: localState.profile,
        progressRecords: localState.progressRecords,
        srsQueue: localState.srsQueue,
        solvedMutasyabihat: localState.solvedMutasyabihat,
      };
    }

    if (profileRes.error) {
      return {
        synced: false,
        syncError: profileRes.error.message,
        approvalStatus: 'pending',
        role: 'member',
        profile: localState.profile,
        progressRecords: localState.progressRecords,
        srsQueue: localState.srsQueue,
        solvedMutasyabihat: localState.solvedMutasyabihat,
      };
    }

    // First-time registration: safely ensure profile row exists without duplicate-key race
    if (!profileRes.data) {
      const safeName =
        authDisplayName ||
        (hasExistingLocalBucket ? (localState.profile.displayName || '').trim() : '') ||
        formatAccountLabel(userEmail) ||
        'Hafidz';
      const upsertRes = await sb
        .from('profiles')
        .upsert(
          {
            id: userId,
            email: userEmail.trim().toLowerCase(),
            display_name: safeName.slice(0, 40),
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );

      if (isMissingTableError(upsertRes.error)) {
        return {
          synced: false,
          schemaMissing: true,
          approvalStatus: 'pending',
          role: 'member',
          profile: localState.profile,
          progressRecords: localState.progressRecords,
          srsQueue: localState.srsQueue,
          solvedMutasyabihat: localState.solvedMutasyabihat,
        };
      }

      profileRes = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (profileRes.error) {
        return {
          synced: false,
          syncError: profileRes.error.message,
          approvalStatus: 'pending',
          role: 'member',
          profile: localState.profile,
          progressRecords: localState.progressRecords,
          srsQueue: localState.srsQueue,
          solvedMutasyabihat: localState.solvedMutasyabihat,
        };
      }
    }

    // If profile is still not admin/approved, let the DB-enforced RPC verify if this auth.uid() is an owner admin
    let cloudProfileRow = profileRes.data as Record<string, unknown> | null;
    if (!cloudProfileRow || cloudProfileRow.approval_status !== 'approved') {
      try {
        const rpcRes = await sb.rpc('ensure_owner_admin_profile');
        if (!rpcRes.error && rpcRes.data === true) {
          const refreshed = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
          if (!refreshed.error && refreshed.data) {
            cloudProfileRow = refreshed.data as Record<string, unknown>;
          }
        }
      } catch {
        // RPC optional if user hasn't re-run latest SQL yet
      }
    }

    const rawRole = cloudProfileRow?.role === 'admin' ? 'admin' : 'member';
    const rawApproval: AccountApprovalStatus =
      cloudProfileRow?.approval_status === 'approved'
        ? 'approved'
        : cloudProfileRow?.approval_status === 'rejected'
        ? 'rejected'
        : 'pending';

    // If account is NOT approved yet, keep progress strictly isolated to this user's own local bucket (no cloud DB writes)
    if (rawApproval !== 'approved') {
      const cloudPendingName = String(cloudProfileRow?.display_name || '').trim();
      const pendingProfile: UserProfile = {
        ...baseProfile,
        id: userId,
        displayName:
          cloudPendingName ||
          authDisplayName ||
          baseProfile.displayName ||
          formatAccountLabel(userEmail) ||
          'Hafidz',
      };
      await saveProfile(pendingProfile, undefined, false);
      return {
        synced: false,
        approvalStatus: rawApproval,
        role: rawRole,
        profile: pendingProfile,
        progressRecords: localState.progressRecords,
        srsQueue: localState.srsQueue,
        solvedMutasyabihat: localState.solvedMutasyabihat,
      };
    }

    const [progressRes, srsRes] = await Promise.all([
      sb.from('level_progress').select('*').eq('user_id', userId),
      sb.from('srs_murajaah').select('*').eq('user_id', userId),
    ]);

    if (isMissingTableError(progressRes.error) || isMissingTableError(srsRes.error)) {
      return {
        synced: false,
        schemaMissing: true,
        approvalStatus: rawApproval,
        role: rawRole,
        profile: baseProfile,
        progressRecords: localState.progressRecords,
        srsQueue: localState.srsQueue,
        solvedMutasyabihat: localState.solvedMutasyabihat,
      };
    }

    const isSameExistingAccount = hasExistingLocalBucket && localState.profile.id === userId;
    const defaults = createDefaultProfile({ id: userId });

    const cloudUpdatedAtRaw =
      typeof cloudProfileRow?.updated_at === 'string' && cloudProfileRow.updated_at
        ? cloudProfileRow.updated_at
        : '';
    const cloudUpdatedMs = cloudUpdatedAtRaw ? Date.parse(cloudUpdatedAtRaw) || 0 : 0;
    const localUpdatedMs =
      isSameExistingAccount && typeof baseProfile.updatedAt === 'string' && baseProfile.updatedAt
        ? Date.parse(baseProfile.updatedAt) || 0
        : 0;
    // Cloud is authoritative unless this exact account has strictly newer unsynced local edits (>1.5s)
    const localIsNewer = isSameExistingAccount && localUpdatedMs > cloudUpdatedMs + 1500;
    let shouldPushToCloud = localIsNewer;

    // Merge profile strictly within THIS account's own cloud + own local bucket (never another account/guest)
    let mergedProfile: UserProfile;
    let mergedSolved: string[] = localIsNewer ? [...localState.solvedMutasyabihat] : [];

    if (cloudProfileRow) {
      const cloudXp = Math.max(0, Number(cloudProfileRow.xp) || 0);
      const cloudStars = Math.max(0, Number(cloudProfileRow.stars) || 0);
      const cloudWords = Math.max(0, Number(cloudProfileRow.words_mastered) || 0);
      const cloudStreak = Math.max(1, Number(cloudProfileRow.streak_days) || 1);
      const cloudSolved = Array.isArray(cloudProfileRow.solved_mutasyabihat)
        ? (cloudProfileRow.solved_mutasyabihat as string[]).filter((s) => typeof s === 'string')
        : [];
      mergedSolved = localIsNewer
        ? Array.from(new Set([...cloudSolved, ...localState.solvedMutasyabihat]))
        : cloudSolved;

      const localDaily = getNormalizedDailyStats(baseProfile);
      const rawCloudDaily =
        cloudProfileRow.daily_stats && typeof cloudProfileRow.daily_stats === 'object'
          ? (cloudProfileRow.daily_stats as Partial<DailyStats>)
          : undefined;
      const cloudDaily = getNormalizedDailyStats({
        ...defaults,
        dailyStats: rawCloudDaily as DailyStats | undefined,
      });

      const defaultPlaceholderNames = new Set([
        '',
        'aisyah',
        'hafidz',
        'sahabat hafidzqu',
        formatAccountLabel(userEmail).toLowerCase(),
      ]);
      const cloudName = String(cloudProfileRow.display_name || '').trim();
      const localName = String(baseProfile.displayName || '').trim();
      const cloudIsPlaceholder = defaultPlaceholderNames.has(cloudName.toLowerCase());
      const localIsPlaceholder = defaultPlaceholderNames.has(localName.toLowerCase());

      let resolvedDisplayName =
        cloudName || authDisplayName || formatAccountLabel(userEmail) || 'Hafidz';
      if (localIsNewer) {
        resolvedDisplayName = localName || cloudName || 'Hafidz';
        if (localIsPlaceholder && cloudName && !cloudIsPlaceholder) {
          resolvedDisplayName = cloudName;
        }
      } else if (cloudIsPlaceholder && authDisplayName) {
        resolvedDisplayName = authDisplayName;
        shouldPushToCloud = true;
      }

      const mergedClaimedMissions = localIsNewer
        ? Array.from(
            new Set([
              ...(cloudDaily.claimedMissionIds || []),
              ...(localDaily.claimedMissionIds || []),
            ])
          )
        : cloudDaily.claimedMissionIds || [];
      const mergedActiveDates = localIsNewer
        ? sanitizeActiveDates([
            ...(cloudDaily.activeDates || []),
            ...(localDaily.activeDates || []),
          ])
        : sanitizeActiveDates(cloudDaily.activeDates || []);
      const mergedLastSession = localIsNewer
        ? cloudDaily.lastSession && localDaily.lastSession
          ? cloudDaily.lastSession.updatedAt >= localDaily.lastSession.updatedAt
            ? cloudDaily.lastSession
            : localDaily.lastSession
          : cloudDaily.lastSession || localDaily.lastSession
        : cloudDaily.lastSession;
      const mergedDailyTarget = localIsNewer
        ? localDaily.dailyTargetAyahs ?? cloudDaily.dailyTargetAyahs ?? 5
        : cloudDaily.dailyTargetAyahs ?? 5;
      const mergedWeeklyTargetDays = localIsNewer
        ? localDaily.weeklyTargetDays ?? cloudDaily.weeklyTargetDays ?? 7
        : cloudDaily.weeklyTargetDays ?? 7;
      const mergedTargetSurah = localIsNewer
        ? localDaily.targetSurahNumber ?? cloudDaily.targetSurahNumber
        : cloudDaily.targetSurahNumber;

      const resolvedPhoto = localIsNewer
        ? sanitizeAvatarPhoto(baseProfile.avatarPhotoUrl)
        : sanitizeAvatarPhoto(cloudProfileRow.avatar_photo_url);

      const resolvedUpdatedAt = localIsNewer
        ? baseProfile.updatedAt || new Date().toISOString()
        : cloudUpdatedAtRaw || new Date().toISOString();

      mergedProfile = {
        ...defaults,
        ...(localIsNewer ? baseProfile : {}),
        id: userId,
        displayName: resolvedDisplayName,
        avatarPresetId: sanitizeAvatarPreset(
          localIsNewer
            ? baseProfile.avatarPresetId ?? cloudProfileRow.avatar_preset_id
            : cloudProfileRow.avatar_preset_id ?? 'ikhwan_peci'
        ),
        avatarPhotoUrl: resolvedPhoto,
        ageMode:
          cloudProfileRow.age_mode === 'anak' ||
          cloudProfileRow.age_mode === 'remaja' ||
          cloudProfileRow.age_mode === 'dewasa'
            ? cloudProfileRow.age_mode
            : baseProfile.ageMode,
        qari: localIsNewer
          ? baseProfile.qari
          : cloudProfileRow.qari === 'ar.husary' || cloudProfileRow.qari === 'ar.alafasy'
          ? cloudProfileRow.qari
          : 'ar.husary',
        arabicFontFamily: localIsNewer
          ? baseProfile.arabicFontFamily
          : cloudProfileRow.arabic_font_family === 'amiri' ||
            cloudProfileRow.arabic_font_family === 'scheherazade'
          ? cloudProfileRow.arabic_font_family
          : 'amiri',
        arabicFontSize: localIsNewer
          ? Math.min(44, Math.max(24, Number(baseProfile.arabicFontSize) || 32))
          : Math.min(44, Math.max(24, Number(cloudProfileRow.arabic_font_size) || 32)),
        allJuzUnlocked: localIsNewer
          ? Boolean(baseProfile.allJuzUnlocked || cloudProfileRow.all_juz_unlocked)
          : Boolean(cloudProfileRow.all_juz_unlocked),
        soundEnabled: localIsNewer
          ? Boolean(baseProfile.soundEnabled)
          : typeof cloudProfileRow.sound_enabled === 'boolean'
          ? cloudProfileRow.sound_enabled
          : true,
        streakDays: localIsNewer
          ? Math.max(cloudStreak, baseProfile.streakDays)
          : cloudStreak,
        lastActiveDate: localIsNewer
          ? String(cloudProfileRow.last_active_date || '') > (baseProfile.lastActiveDate || '')
            ? String(cloudProfileRow.last_active_date)
            : baseProfile.lastActiveDate
          : String(cloudProfileRow.last_active_date || getTodayDateString()),
        xp: localIsNewer ? Math.max(cloudXp, baseProfile.xp) : cloudXp,
        stars: localIsNewer ? Math.max(cloudStars, baseProfile.stars) : cloudStars,
        wordsMastered: localIsNewer
          ? Math.max(cloudWords, baseProfile.wordsMastered)
          : cloudWords,
        totalAttempts: localIsNewer
          ? Math.max(Number(cloudProfileRow.total_attempts) || 0, baseProfile.totalAttempts)
          : Math.max(0, Number(cloudProfileRow.total_attempts) || 0),
        correctAttempts: localIsNewer
          ? Math.max(Number(cloudProfileRow.correct_attempts) || 0, baseProfile.correctAttempts)
          : Math.max(0, Number(cloudProfileRow.correct_attempts) || 0),
        dailyStats: {
          date: getTodayDateString(),
          sessionsCompleted: localIsNewer
            ? Math.max(cloudDaily.sessionsCompleted, localDaily.sessionsCompleted)
            : cloudDaily.sessionsCompleted,
          ayahsCompleted: localIsNewer
            ? Math.max(cloudDaily.ayahsCompleted || 0, localDaily.ayahsCompleted || 0)
            : cloudDaily.ayahsCompleted || 0,
          wordsMastered: localIsNewer
            ? Math.max(cloudDaily.wordsMastered, localDaily.wordsMastered)
            : cloudDaily.wordsMastered,
          mutasyabihatSolved: localIsNewer
            ? Math.max(cloudDaily.mutasyabihatSolved, localDaily.mutasyabihatSolved)
            : cloudDaily.mutasyabihatSolved,
          claimedMissionIds: mergedClaimedMissions,
          dailyTargetAyahs: mergedDailyTarget,
          weeklyTargetDays: mergedWeeklyTargetDays,
          targetSurahNumber: mergedTargetSurah,
          activeDates: mergedActiveDates,
          lastSession: mergedLastSession,
        },
        updatedAt: resolvedUpdatedAt,
      };
    } else {
      mergedProfile = {
        ...baseProfile,
        updatedAt: baseProfile.updatedAt || new Date().toISOString(),
      };
      shouldPushToCloud = true;
    }

    // Merge level_progress by (surahNumber, mode, difficulty) taking union of completedAyahNumbers
    const cloudProgressRaw: LevelProgressRecord[] = Array.isArray(progressRes.data)
      ? progressRes.data.map((row: Record<string, unknown>) => ({
          surahNumber: Number(row.surah_number),
          mode: String(row.mode || 'susun_ayat') as LearningModeType,
          difficulty: (Number(row.difficulty) || 1) as SusunDifficulty,
          completed: Boolean(row.completed),
          bestAccuracy: Number(row.best_accuracy) || 0,
          starsEarned: Number(row.stars_earned) || 0,
          completedAyahs: Number(row.completed_ayahs) || 0,
          completedAyahNumbers: Array.isArray(row.completed_ayah_numbers)
            ? (row.completed_ayah_numbers as number[])
            : undefined,
          totalAyahs: Number(row.total_ayahs) || 1,
          updatedAt: String(row.updated_at || new Date().toISOString()),
        }))
      : [];

    const normalizedCloudProgress = normalizeLevelProgressRecords(cloudProgressRaw);
    const progressSource = localIsNewer
      ? [...normalizedCloudProgress, ...localState.progressRecords]
      : normalizedCloudProgress;
    const progressMap = new Map<string, LevelProgressRecord>();
    for (const rec of progressSource) {
      const key = `${rec.surahNumber}:${rec.mode}:${rec.difficulty}`;
      const existing = progressMap.get(key);
      if (!existing) {
        progressMap.set(key, rec);
      } else {
        const mergedAyahNums = Array.from(
          new Set([
            ...(existing.completedAyahNumbers || []),
            ...(rec.completedAyahNumbers || []),
          ])
        )
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= Math.max(existing.totalAyahs, rec.totalAyahs))
          .sort((a, b) => a - b);
        const total = Math.max(existing.totalAyahs, rec.totalAyahs);
        progressMap.set(key, {
          ...existing,
          completedAyahNumbers: mergedAyahNums,
          completedAyahs: mergedAyahNums.length,
          completed: mergedAyahNums.length >= total,
          bestAccuracy: Math.max(existing.bestAccuracy, rec.bestAccuracy),
          starsEarned: Math.max(existing.starsEarned, rec.starsEarned),
          totalAyahs: total,
          updatedAt: existing.updatedAt > rec.updatedAt ? existing.updatedAt : rec.updatedAt,
        });
      }
    }
    const mergedProgress = Array.from(progressMap.values());

    // Merge srs_murajaah by item_id keeping the most recently reviewed state
    const validIntervals = new Set([1, 3, 7, 14]);
    const cloudSrs: SrsMurajaahItem[] = Array.isArray(srsRes.data)
      ? srsRes.data.map((row: Record<string, unknown>) => {
          const surahNum = Number(row.surah_number) || 1;
          const ayahNum = Number(row.ayah_number) || 1;
          const rawInterval = Number(row.interval_days);
          return {
            id: String(row.item_id || `${surahNum}:${ayahNum}`),
            surahNumber: surahNum,
            surahNameLatin: String(row.surah_name_latin || ''),
            ayahNumber: ayahNum,
            arabic: String(row.arabic || ''),
            translationId: String(row.translation_id || ''),
            audioUrl:
              typeof row.audio_url === 'string' && row.audio_url.startsWith('https://')
                ? row.audio_url
                : buildAyahAudioUrl(surahNum, ayahNum, mergedProfile.qari),
            intervalDays: (validIntervals.has(rawInterval)
              ? rawInterval
              : 1) as SrsIntervalDays,
            nextReviewAt: row.next_review_at
              ? new Date(String(row.next_review_at)).getTime()
              : Date.now(),
            mistakeCount: Math.max(1, Number(row.mistake_count) || 1),
            consecutiveCorrect: Math.max(0, Number(row.consecutive_correct) || 0),
            lastReviewedAt: row.last_reviewed_at
              ? new Date(String(row.last_reviewed_at)).getTime()
              : Date.now(),
          };
        })
      : [];

    const srsSource = localIsNewer ? [...cloudSrs, ...localState.srsQueue] : cloudSrs;
    const srsMap = new Map<string, SrsMurajaahItem>();
    for (const item of srsSource) {
      const existing = srsMap.get(item.id);
      if (!existing || item.lastReviewedAt >= existing.lastReviewedAt) {
        srsMap.set(item.id, item);
      }
    }
    const mergedSrs = Array.from(srsMap.values());

    // Always cache the resolved state strictly inside THIS user's local bucket.
    // Only push back to cloud when local edits are strictly newer (prevents stale browsers from overwriting newer cloud edits).
    const profileWrite = await saveProfile(mergedProfile, mergedSolved, shouldPushToCloud);
    saveLevelProgressLocal(mergedProgress, userId);
    saveSolvedMutasyabihatLocal(mergedSolved, userId);
    try {
      localStorage.setItem(getScopedKeys(userId).srs, JSON.stringify(mergedSrs));
    } catch {
      // Ignore quota
    }

    const pushErrors: string[] = [];
    if (profileWrite.error) pushErrors.push(profileWrite.error);
    let pushSchemaMissing = Boolean(profileWrite.schemaMissing);

    if (shouldPushToCloud && mergedProgress.length > 0) {
      const progWrite = await sb.from('level_progress').upsert(
        mergedProgress.map((r) => ({
          user_id: userId,
          surah_number: r.surahNumber,
          mode: r.mode,
          difficulty: r.difficulty,
          completed: r.completed,
          best_accuracy: r.bestAccuracy,
          stars_earned: r.starsEarned,
          completed_ayahs: r.completedAyahs,
          completed_ayah_numbers: r.completedAyahNumbers || [],
          total_ayahs: r.totalAyahs,
          updated_at: r.updatedAt,
        })),
        { onConflict: 'user_id,surah_number,mode,difficulty' }
      );
      if (progWrite.error) {
        pushErrors.push(`level_progress: ${progWrite.error.message}`);
        pushSchemaMissing = pushSchemaMissing || isMissingTableError(progWrite.error);
      }
    }

    if (shouldPushToCloud && mergedSrs.length > 0) {
      const srsWrite = await sb.from('srs_murajaah').upsert(
        mergedSrs.map((item) => ({
          user_id: userId,
          item_id: item.id,
          surah_number: item.surahNumber,
          surah_name_latin: item.surahNameLatin,
          ayah_number: item.ayahNumber,
          arabic: item.arabic,
          translation_id: item.translationId,
          audio_url: item.audioUrl,
          interval_days: item.intervalDays,
          next_review_at: new Date(item.nextReviewAt).toISOString(),
          mistake_count: item.mistakeCount,
          consecutive_correct: item.consecutiveCorrect,
          last_reviewed_at: new Date(item.lastReviewedAt).toISOString(),
        })),
        { onConflict: 'user_id,item_id' }
      );
      if (srsWrite.error) {
        pushErrors.push(`srs_murajaah: ${srsWrite.error.message}`);
        pushSchemaMissing = pushSchemaMissing || isMissingTableError(srsWrite.error);
      }
    }

    const combinedPushError = pushErrors.length > 0 ? Array.from(new Set(pushErrors)).join(' | ') : undefined;

    return {
      synced: !combinedPushError,
      schemaMissing: pushSchemaMissing,
      syncError: combinedPushError,
      approvalStatus: 'approved',
      role: rawRole,
      profile: mergedProfile,
      progressRecords: mergedProgress,
      srsQueue: mergedSrs,
      solvedMutasyabihat: mergedSolved,
    };
  } catch {
    return {
      synced: false,
      approvalStatus: 'pending',
      role: 'member',
      profile: localState.profile,
      progressRecords: localState.progressRecords,
      srsQueue: localState.srsQueue,
      solvedMutasyabihat: localState.solvedMutasyabihat,
    };
  }
}

// =========================================================================
// ADMIN APPROVAL MANAGEMENT (RLS-PROTECTED — ONLY ADMIN CAN READ/MUTATE)
// =========================================================================

export async function fetchAdminUsersList(): Promise<{
  ok: boolean;
  users: AdminUserRecord[];
  error?: string;
}> {
  const sb = await initSupabaseClient();
  if (!sb) return { ok: false, users: [], error: 'Koneksi Supabase belum tersedia.' };

  try {
    let queryRes = await sb
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (queryRes.error && queryRes.error.message.toLowerCase().includes('created_at')) {
      queryRes = await sb.from('profiles').select('*').limit(200);
    }

    if (queryRes.error) {
      return { ok: false, users: [], error: queryRes.error.message };
    }

    const users: AdminUserRecord[] = (queryRes.data || []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      email: String(row.email || '—'),
      displayName: String(row.display_name || 'Hafidz'),
      role: row.role === 'admin' ? 'admin' : 'member',
      approvalStatus:
        row.approval_status === 'approved'
          ? 'approved'
          : row.approval_status === 'rejected'
          ? 'rejected'
          : 'pending',
      xp: Math.max(0, Number(row.xp) || 0),
      streakDays: Math.max(1, Number(row.streak_days) || 1),
      createdAt: String(row.created_at || new Date().toISOString()),
    }));

    return { ok: true, users };
  } catch {
    return { ok: false, users: [], error: 'Gagal memuat daftar pendaftar.' };
  }
}

export async function updateUserApprovalStatus(
  targetUserId: string,
  nextStatus: 'pending' | 'approved' | 'rejected'
): Promise<{ ok: boolean; error?: string }> {
  const sb = await initSupabaseClient();
  if (!sb || !isUuid(targetUserId)) {
    return { ok: false, error: 'ID pengguna tidak valid.' };
  }

  try {
    const { error } = await sb
      .from('profiles')
      .update({
        approval_status: nextStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetUserId);

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal memperbarui status pengguna.' };
  }
}

export async function updateUserRole(
  targetUserId: string,
  nextRole: AccountRole
): Promise<{ ok: boolean; error?: string }> {
  const sb = await initSupabaseClient();
  if (!sb || !isUuid(targetUserId)) {
    return { ok: false, error: 'ID pengguna tidak valid.' };
  }

  try {
    const payload: Record<string, unknown> = {
      role: nextRole,
      updated_at: new Date().toISOString(),
    };
    if (nextRole === 'admin') {
      payload.approval_status = 'approved';
    }
    const { error } = await sb
      .from('profiles')
      .update(payload)
      .eq('id', targetUserId);

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal memperbarui peran admin.' };
  }
}

// =========================================================================
// LIVE LIGA SAFIR LEADERBOARD (REAL SUPABASE USERS)
// =========================================================================

export async function fetchLiveLeaderboard(limit = 50): Promise<{
  entries: LeaderboardEntry[];
  schemaMissing?: boolean;
}> {
  const sb = await initSupabaseClient();
  if (!sb) return { entries: [] };

  try {
    const { data, error } = await sb
      .from('leaderboard_entries')
      .select(
        'user_id, display_name, avatar_preset_id, avatar_photo_url, xp, streak_days, words_mastered, updated_at'
      )
      .order('xp', { ascending: false })
      .limit(limit);

    if (error) {
      return { entries: [], schemaMissing: isMissingTableError(error) };
    }

    const entries: LeaderboardEntry[] = (data || []).map((row: Record<string, unknown>) => ({
      userId: String(row.user_id),
      displayName: String(row.display_name || 'Hafidz'),
      avatarPresetId: sanitizeAvatarPreset(row.avatar_preset_id),
      avatarPhotoUrl: sanitizeAvatarPhoto(row.avatar_photo_url),
      xp: Math.max(0, Number(row.xp) || 0),
      streakDays: Math.max(1, Number(row.streak_days) || 1),
      wordsMastered: Math.max(0, Number(row.words_mastered) || 0),
      updatedAt: String(row.updated_at || new Date().toISOString()),
    }));

    return { entries };
  } catch {
    return { entries: [] };
  }
}

// =========================================================================
// MULTIPLAYER MABAR CHALLENGE ROOMS (CREATE, JOIN, LIVE SCOREBOARD)
// =========================================================================

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function mapRoomRow(row: Record<string, unknown>): MabarChallengeRoom {
  const rawMode = String(row.mode || 'susun_ayat');
  const mode: LearningModeType =
    rawMode === 'sambung_ayat' || rawMode === 'tadabbur' ? rawMode : 'susun_ayat';
  const rawDiff = Number(row.difficulty);
  const difficulty: SusunDifficulty = rawDiff === 2 ? 2 : rawDiff === 3 ? 3 : 1;

  return {
    code: String(row.code),
    creatorId: String(row.creator_id || ''),
    creatorName: String(row.creator_name || 'Penantang'),
    title: String(row.title || 'Tantangan Hafalan'),
    surahNumber: Number(row.surah_number) || 78,
    surahNameLatin: String(row.surah_name_latin || 'An-Naba'),
    mode,
    difficulty,
    rangeStart: Math.max(1, Number(row.range_start) || 1),
    rangeEnd: Math.max(1, Number(row.range_end) || 5),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapEntryRow(row: Record<string, unknown>): MabarChallengeEntry {
  return {
    challengeCode: String(row.challenge_code),
    userId: String(row.user_id),
    displayName: String(row.display_name || 'Peserta'),
    avatarPresetId: sanitizeAvatarPreset(row.avatar_preset_id),
    accuracy: Math.min(100, Math.max(0, Number(row.accuracy) || 0)),
    durationSec: Math.max(0, Number(row.duration_sec) || 0),
    xpEarned: Math.max(0, Number(row.xp_earned) || 0),
    starsEarned: Math.min(3, Math.max(0, Number(row.stars_earned) || 0)),
    completedAt: String(row.completed_at || new Date().toISOString()),
  };
}

export async function createMabarChallengeRoom(params: {
  creatorId: string;
  creatorName: string;
  title: string;
  surahNumber: number;
  surahNameLatin: string;
  mode: LearningModeType;
  difficulty: SusunDifficulty;
  rangeStart: number;
  rangeEnd: number;
}): Promise<{ ok: boolean; room?: MabarChallengeRoom; error?: string; schemaMissing?: boolean }> {
  const sb = await initSupabaseClient();
  if (!sb || !isUuid(params.creatorId)) {
    return {
      ok: false,
      error: 'Masuk dengan akun Anda terlebih dahulu untuk membuat ruang tantangan.',
    };
  }

  const code = generateRoomCode();
  const cleanTitle =
    params.title.trim().slice(0, 72) || `Tantangan QS. ${params.surahNameLatin}`;
  const cleanName = params.creatorName.trim().slice(0, 40) || 'Penantang';

  const { data, error } = await sb
    .from('mabar_challenges')
    .insert({
      code,
      creator_id: params.creatorId,
      creator_name: cleanName,
      title: cleanTitle,
      surah_number: params.surahNumber,
      surah_name_latin: params.surahNameLatin,
      mode: params.mode,
      difficulty: params.difficulty,
      range_start: params.rangeStart,
      range_end: params.rangeEnd,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (isMissingTableError(error)) {
      return {
        ok: false,
        schemaMissing: true,
        error: 'Tabel Supabase belum dibuat. Jalankan file supabase_schema.sql di SQL Editor Supabase Anda.',
      };
    }
    return { ok: false, error: error?.message || 'Gagal membuat ruang tantangan.' };
  }

  return { ok: true, room: mapRoomRow(data as Record<string, unknown>) };
}

export async function fetchMabarChallengeByCode(rawCode: string): Promise<{
  room: MabarChallengeRoom | null;
  entries: MabarChallengeEntry[];
  schemaMissing?: boolean;
}> {
  const sb = await initSupabaseClient();
  const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!sb || cleanCode.length < 4) {
    return { room: null, entries: [] };
  }

  try {
    const [roomRes, entriesRes] = await Promise.all([
      sb.from('mabar_challenges').select('*').eq('code', cleanCode).maybeSingle(),
      sb
        .from('mabar_entries')
        .select('*')
        .eq('challenge_code', cleanCode)
        .order('accuracy', { ascending: false })
        .order('duration_sec', { ascending: true })
        .limit(50),
    ]);

    if (isMissingTableError(roomRes.error) || isMissingTableError(entriesRes.error)) {
      return { room: null, entries: [], schemaMissing: true };
    }

    if (!roomRes.data) {
      return { room: null, entries: [] };
    }

    return {
      room: mapRoomRow(roomRes.data as Record<string, unknown>),
      entries: Array.isArray(entriesRes.data)
        ? entriesRes.data.map((r) => mapEntryRow(r as Record<string, unknown>))
        : [],
    };
  } catch {
    return { room: null, entries: [] };
  }
}

export async function fetchRecentMabarChallenges(limit = 8): Promise<{
  rooms: MabarChallengeRoom[];
  schemaMissing?: boolean;
}> {
  const sb = await initSupabaseClient();
  if (!sb) return { rooms: [] };

  try {
    const { data, error } = await sb
      .from('mabar_challenges')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return { rooms: [], schemaMissing: isMissingTableError(error) };
    }

    return {
      rooms: (data || []).map((r) => mapRoomRow(r as Record<string, unknown>)),
    };
  } catch {
    return { rooms: [] };
  }
}

export async function submitMabarChallengeScore(params: {
  challengeCode: string;
  userId: string;
  displayName: string;
  avatarPresetId?: AvatarPresetId;
  accuracy: number;
  durationSec: number;
  xpEarned: number;
  starsEarned: number;
}): Promise<{ ok: boolean; error?: string }> {
  const sb = await initSupabaseClient();
  if (!sb || !isUuid(params.userId)) {
    return { ok: false, error: 'Masuk terlebih dahulu untuk mengirim skor ke papan tantangan.' };
  }

  try {
    const cleanCode = params.challengeCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4 || cleanCode.length > 12) {
      return { ok: false, error: 'Kode ruang tantangan tidak valid.' };
    }
    const { error } = await sb.from('mabar_entries').upsert(
      {
        challenge_code: cleanCode,
        user_id: params.userId,
        display_name: params.displayName.trim().slice(0, 40) || 'Peserta',
        avatar_preset_id: sanitizeAvatarPreset(params.avatarPresetId),
        accuracy: Math.min(100, Math.max(0, Math.round(params.accuracy))),
        duration_sec: Math.max(1, Math.round(params.durationSec)),
        xp_earned: Math.max(0, Math.round(params.xpEarned)),
        stars_earned: Math.min(3, Math.max(0, Math.round(params.starsEarned))),
        completed_at: new Date().toISOString(),
      },
      { onConflict: 'challenge_code,user_id' }
    );

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal mengirim skor tantangan.' };
  }
}

export async function resetAllUserProgress(
  currentProfile: UserProfile,
  allowCloudWrite = false
): Promise<{
  ok: boolean;
  resetProfile: UserProfile;
  error?: string;
}> {
  const today = getTodayDateString();
  const prevDaily = getNormalizedDailyStats(currentProfile);
  const resetProfile: UserProfile = {
    ...currentProfile,
    streakDays: 1,
    lastActiveDate: today,
    xp: 0,
    stars: 0,
    wordsMastered: 0,
    totalAttempts: 0,
    correctAttempts: 0,
    dailyStats: {
      date: today,
      sessionsCompleted: 0,
      ayahsCompleted: 0,
      wordsMastered: 0,
      mutasyabihatSolved: 0,
      claimedMissionIds: [],
      dailyTargetAyahs: prevDaily.dailyTargetAyahs ?? 5,
      weeklyTargetDays: prevDaily.weeklyTargetDays ?? 7,
      targetSurahNumber: undefined,
      activeDates: [],
      lastSession: undefined,
    },
    updatedAt: new Date().toISOString(),
  };

  const scopeUserId = isUuid(resetProfile.id) ? resetProfile.id : null;
  saveLevelProgressLocal([], scopeUserId);
  saveSolvedMutasyabihatLocal([], scopeUserId);
  saveClaimedMissionsLocal([], scopeUserId);
  try {
    localStorage.setItem(getScopedKeys(scopeUserId).srs, JSON.stringify([]));
  } catch {
    // Ignore storage error
  }

  const profileWrite = await saveProfile(resetProfile, [], allowCloudWrite);

  const sb = getSupabaseClient();
  if (!allowCloudWrite || !sb || !isUuid(resetProfile.id)) {
    return { ok: true, resetProfile };
  }

  try {
    const [progDel, srsDel] = await Promise.all([
      sb.from('level_progress').delete().eq('user_id', resetProfile.id),
      sb.from('srs_murajaah').delete().eq('user_id', resetProfile.id),
    ]);
    const errors: string[] = [];
    if (profileWrite.error) errors.push(profileWrite.error);
    if (progDel.error) errors.push(`level_progress: ${progDel.error.message}`);
    if (srsDel.error) errors.push(`srs_murajaah: ${srsDel.error.message}`);

    if (errors.length > 0) {
      return { ok: false, resetProfile, error: errors.join(' | ') };
    }
    return { ok: true, resetProfile };
  } catch (err) {
    return {
      ok: false,
      resetProfile,
      error: err instanceof Error ? err.message : 'Gagal mereset progres di cloud.',
    };
  }
}

