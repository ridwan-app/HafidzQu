import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Home,
  Loader2,
  Swords,
  Trophy,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  AccountApprovalStatus,
  AccountRole,
  AyahData,
  CloudAuthUser,
  LearningModeType,
  LevelProgressRecord,
  MabarChallengeRoom,
  MutasyabihatChallenge,
  NavTab,
  SrsMurajaahItem,
  SurahContent,
  SurahMeta,
  SusunDifficulty,
  UserProfile,
} from './types';
import {
  advanceSrsItem,
  computeNextStreak,
  fetchLiveLeaderboard,
  fetchMutasyabihatBank,
  formatAccountLabel,
  getCurrentAuthUser,
  getNormalizedDailyStats,
  getTodayDateString,
  hasLocalProfileBucket,
  initSupabaseClient,
  loadClaimedMissionsLocal,
  loadLevelProgressLocal,
  loadProfileLocal,
  loadSolvedMutasyabihatLocal,
  loadSrsQueueLocal,
  recordSrsMistake,
  resetAllUserProgress,
  saveClaimedMissionsLocal,
  saveProfile,
  saveSolvedMutasyabihatLocal,
  saveSrsQueue,
  setActiveStorageScope,
  submitMabarChallengeScore,
  subscribeAuthUser,
  syncTwoWayWithCloud,
  upsertLevelProgress,
} from './services/supabaseClient';
import { fetchSurahContent, getCachedSurahNumbers } from './services/quranApi';
import { buildAyahAudioUrl, getGlobalAyahNumber, SURAH_CATALOG } from './data/surahCatalog';
import { MUTASYABIHAT_BANK } from './data/mutasyabihatBank';
import { getThemeClasses } from './utils/themeTokens';
import { buildChunksForSurah, isSusunAyahUnlocked } from './utils/ayahChunks';
import { HomeDashboardView } from './components/HomeDashboardView';
import { BelajarView } from './components/BelajarView';
import { MabarSubTab, MabarView } from './components/MabarView';
import { DailyMissionItem, PencapaianView } from './components/PencapaianView';
import { StatistikView } from './components/StatistikView';
import { SusunAyahItem, SusunAyatSession } from './components/modes/SusunAyatSession';
import { SambungAyatSession } from './components/modes/SambungAyatSession';
import { TadabburSession } from './components/modes/TadabburSession';
import { OfflineIndicator } from './components/PWAInstallButton';
import { WelcomeAuthModal } from './components/WelcomeAuthModal';

interface LaunchConfig {
  surah: SurahMeta;
  mode: LearningModeType;
  difficulty: SusunDifficulty;
  rangeStart: number;
  rangeEnd: number;
  initialTasmiMode?: boolean;
  mabarChallengeCode?: string;
}

interface ActiveSurahSession extends LaunchConfig {
  kind: 'surah';
  content: SurahContent;
  startedAtMs: number;
}

interface ActiveMurajaahSession {
  kind: 'murajaah';
  items: SrsMurajaahItem[];
}

type ActiveSession = ActiveSurahSession | ActiveMurajaahSession | null;

const WELCOME_SEEN_KEY = 'hafidzqu_welcome_seen_v1';

function hasSeenWelcomeModal(): boolean {
  try {
    return localStorage.getItem(WELCOME_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markWelcomeModalSeen(): void {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
  } catch {
    // Ignore storage quota errors
  }
}

const TAB_ORDER: NavTab[] = ['beranda', 'surah', 'mabar', 'pencapaian', 'profil'];

function shouldIgnoreTabSwipeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (
    target.closest(
      'input, textarea, select, [role="dialog"], [aria-modal="true"], [data-no-swipe="true"]'
    )
  ) {
    return true;
  }
  let el: HTMLElement | null = target;
  while (el && el !== document.body) {
    const style = window.getComputedStyle(el);
    if (style.position === 'fixed') {
      return true;
    }
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 4
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadProfileLocal(null));
  const [progressRecords, setProgressRecords] = useState<LevelProgressRecord[]>(() =>
    loadLevelProgressLocal(null)
  );
  const [srsQueue, setSrsQueue] = useState<SrsMurajaahItem[]>(() => loadSrsQueueLocal(null));
  const [mutasyabihatBank, setMutasyabihatBank] =
    useState<MutasyabihatChallenge[]>(MUTASYABIHAT_BANK);
  const [solvedMutasyabihat, setSolvedMutasyabihat] = useState<string[]>(() =>
    loadSolvedMutasyabihatLocal(null)
  );
  const [cachedSurahs, setCachedSurahs] = useState<number[]>([]);
  const [claimedMissions, setClaimedMissions] = useState<string[]>(() =>
    loadClaimedMissionsLocal(null)
  );

  const [activeTab, setActiveTab] = useState<NavTab>('beranda');
  const [prevTabIndex, setPrevTabIndex] = useState<number>(0);
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);
  const [isDraggingTab, setIsDraggingTab] = useState<boolean>(false);
  const [isSlidingTab, setIsSlidingTab] = useState<boolean>(false);
  const pagerViewportRef = useRef<HTMLElement | null>(null);
  const slideTimerRef = useRef<number | null>(null);
  const swipeTouchRef = useRef<{
    x: number;
    y: number;
    lastX: number;
    startedAt: number;
    axis: 'horizontal' | 'vertical' | null;
  } | null>(null);
  const [mabarSubTab, setMabarSubTab] = useState<MabarSubTab>('murajaah');
  const [notifOpen, setNotifOpen] = useState(false);
  const [supabaseAvailable, setSupabaseAvailable] = useState(false);
  const [authCheckReady, setAuthCheckReady] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState<boolean>(() => hasSeenWelcomeModal());
  const [authUser, setAuthUser] = useState<CloudAuthUser | null>(null);
  const [accountStatus, setAccountStatus] = useState<AccountApprovalStatus>('guest');
  const [accountRole, setAccountRole] = useState<AccountRole>('member');
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudSchemaMissing, setCloudSchemaMissing] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [liveLeagueRank, setLiveLeagueRank] = useState<number | null>(null);
  const [pendingChallengeCode, setPendingChallengeCode] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<ActiveSession>(null);
  const [loadingSurah, setLoadingSurah] = useState<SurahMeta | null>(null);
  const [loadError, setLoadError] = useState<{
    message: string;
    retryConfig: LaunchConfig;
  } | null>(null);
  const profileSyncTimerRef = useRef<number | null>(null);

  const isApprovedAccount = Boolean(authUser && accountStatus === 'approved');
  const isAdminAccount = Boolean(
    authUser && accountStatus === 'approved' && accountRole === 'admin'
  );

  const theme = getThemeClasses();

  // Keep consistent light theme & PWA theme-color matching unified HafidzQu canvas
  useEffect(() => {
    document.documentElement.classList.remove('dark');

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#F4F9F9');
    }
  }, []);

  // Detect shareable ?mabar=CODE room invite links on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('mabar')?.trim().toUpperCase();
    if (code && /^[A-Z0-9]{4,12}$/.test(code)) {
      setPendingChallengeCode(code);
      setMabarSubTab('liga');
      setActiveTab('mabar');
      params.delete('mabar');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const switchLocalScopeState = useCallback((user: CloudAuthUser | null) => {
    if (profileSyncTimerRef.current !== null) {
      window.clearTimeout(profileSyncTimerRef.current);
      profileSyncTimerRef.current = null;
    }
    const scopeId = user ? user.id : null;
    setActiveStorageScope(scopeId);
    const fallbackName = user
      ? user.displayName || formatAccountLabel(user.email) || 'Hafidz'
      : undefined;
    setProfile(loadProfileLocal(scopeId, fallbackName));
    setProgressRecords(loadLevelProgressLocal(scopeId));
    setSrsQueue(loadSrsQueueLocal(scopeId));
    setSolvedMutasyabihat(loadSolvedMutasyabihatLocal(scopeId));
    setClaimedMissions(loadClaimedMissionsLocal(scopeId));
  }, []);

  const runTwoWayCloudSync = useCallback(async (user: CloudAuthUser) => {
    setIsSyncingCloud(true);
    try {
      setActiveStorageScope(user.id);
      const hasBucket = hasLocalProfileBucket(user.id);
      const fallbackName = user.displayName || formatAccountLabel(user.email) || 'Hafidz';
      const localSnapshot = {
        profile: loadProfileLocal(user.id, fallbackName),
        progressRecords: loadLevelProgressLocal(user.id),
        srsQueue: loadSrsQueueLocal(user.id),
        solvedMutasyabihat: loadSolvedMutasyabihatLocal(user.id),
      };
      const result = await syncTwoWayWithCloud(user.id, user.email, localSnapshot, {
        authDisplayName: user.displayName,
        hasExistingLocalBucket: hasBucket,
      });
      setCloudSchemaMissing(Boolean(result.schemaMissing));
      setCloudSyncError(result.syncError || null);
      setAccountStatus(result.approvalStatus);
      setAccountRole(result.role);

      setProfile(result.profile);
      setProgressRecords(result.progressRecords);
      setSrsQueue(result.srsQueue);
      setSolvedMutasyabihat(result.solvedMutasyabihat);

      if (result.approvalStatus === 'approved') {
        const syncedClaimed = result.profile.dailyStats?.claimedMissionIds;
        if (Array.isArray(syncedClaimed)) {
          const localClaimed = hasBucket ? loadClaimedMissionsLocal(user.id) : [];
          const merged = Array.from(new Set([...localClaimed, ...syncedClaimed]));
          setClaimedMissions(merged);
          saveClaimedMissionsLocal(merged, user.id);
        }
        const lb = await fetchLiveLeaderboard(50);
        const rankIdx = lb.entries.findIndex((e) => e.userId === user.id);
        setLiveLeagueRank(rankIdx >= 0 ? rankIdx + 1 : null);
      } else {
        setClaimedMissions(loadClaimedMissionsLocal(user.id));
        setLiveLeagueRank(null);
      }
      return {
        approvalStatus: result.approvalStatus,
        role: result.role,
        syncError: result.syncError,
      };
    } finally {
      setIsSyncingCloud(false);
    }
  }, []);

  // Initial background load of cached surah list, Supabase client, and Auth session
  useEffect(() => {
    getCachedSurahNumbers().then(setCachedSurahs).catch(() => {});
    fetchMutasyabihatBank().then(setMutasyabihatBank).catch(() => {});

    let unsubscribe = () => {};
    initSupabaseClient()
      .then(async (sb) => {
        if (!sb) {
          setSupabaseAvailable(false);
          return;
        }
        setSupabaseAvailable(true);
        const currentUser = await getCurrentAuthUser();
        setAuthUser(currentUser);
        if (currentUser) {
          markWelcomeModalSeen();
          setWelcomeDismissed(true);
          switchLocalScopeState(currentUser);
          await runTwoWayCloudSync(currentUser);
        } else {
          setAccountStatus('guest');
          setAccountRole('member');
          switchLocalScopeState(null);
        }
        unsubscribe = subscribeAuthUser((nextUser) => {
          setAuthUser(nextUser);
          if (nextUser) {
            markWelcomeModalSeen();
            setWelcomeDismissed(true);
            switchLocalScopeState(nextUser);
            runTwoWayCloudSync(nextUser).catch(() => {});
          } else {
            setAccountStatus('guest');
            setAccountRole('member');
            setCloudSyncError(null);
            setLiveLeagueRank(null);
            // Restore Guest's own saved localStorage bucket (or clean default if Guest never played)
            switchLocalScopeState(null);
          }
        });
      })
      .catch(() => {})
      .finally(() => {
        setAuthCheckReady(true);
      });

    return () => unsubscribe();
  }, [runTwoWayCloudSync, switchLocalScopeState]);

  const handleCloudWriteOutcome = useCallback(
    (res: { ok: boolean; error?: string; schemaMissing?: boolean }) => {
      if (res.ok) {
        setCloudSyncError(null);
        setCloudSchemaMissing(false);
      } else {
        if (res.schemaMissing) setCloudSchemaMissing(true);
        if (res.error) setCloudSyncError(res.error);
      }
    },
    []
  );

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>, immediate = false) => {
      setProfile((prev) => {
        const next: UserProfile = {
          ...prev,
          ...patch,
          id: isApprovedAccount && authUser?.id ? authUser.id : prev.id,
          updatedAt: new Date().toISOString(),
        };
        // Save locally right away so UI & offline state are instant
        saveProfile(next, undefined, false);

        if (isApprovedAccount && authUser?.id) {
          if (profileSyncTimerRef.current !== null) {
            window.clearTimeout(profileSyncTimerRef.current);
            profileSyncTimerRef.current = null;
          }
          // Immediate flush for blur/avatar/settings changes; short debounce while typing displayName
          const isTypingOnly =
            !immediate &&
            Object.keys(patch).length === 1 &&
            Object.prototype.hasOwnProperty.call(patch, 'displayName');

          if (!isTypingOnly) {
            saveProfile(next, undefined, true)
              .then(handleCloudWriteOutcome)
              .catch(() => {});
          } else {
            profileSyncTimerRef.current = window.setTimeout(() => {
              profileSyncTimerRef.current = null;
              saveProfile(next, undefined, true)
                .then(handleCloudWriteOutcome)
                .catch(() => {});
            }, 350);
          }
        }
        return next;
      });
    },
    [isApprovedAccount, authUser?.id, handleCloudWriteOutcome]
  );

  const [slideTransitionEnabled, setSlideTransitionEnabled] = useState<boolean>(false);

  const navigateToTab = useCallback(
    (nextTab: NavTab) => {
      if (nextTab === activeTab) return;
      const fromIdx = TAB_ORDER.indexOf(activeTab);
      setPrevTabIndex(fromIdx >= 0 ? fromIdx : 0);
      setIsDraggingTab(false);
      setDragOffsetX(0);
      // Step 1: Mount connected strip at old position without transition
      setSlideTransitionEnabled(false);
      setIsSlidingTab(true);
      if (slideTimerRef.current !== null) {
        window.clearTimeout(slideTimerRef.current);
      }
      // Step 2: On next frame, enable smooth CSS glide to destination tab
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setSlideTransitionEnabled(true);
          setActiveTab(nextTab);
        });
      });
      slideTimerRef.current = window.setTimeout(() => {
        slideTimerRef.current = null;
        setIsSlidingTab(false);
        setSlideTransitionEnabled(false);
        window.scrollTo({ top: 0, behavior: 'auto' });
      }, 340);
    },
    [activeTab]
  );

  useEffect(() => {
    return () => {
      if (profileSyncTimerRef.current !== null) {
        window.clearTimeout(profileSyncTimerRef.current);
      }
      if (slideTimerRef.current !== null) {
        window.clearTimeout(slideTimerRef.current);
      }
    };
  }, []);

  const dueMurajaahCount = useMemo(() => {
    const now = Date.now();
    return srsQueue.filter((item) => item.nextReviewAt <= now).length;
  }, [srsQueue]);

  // Compute interactive Daily Missions strictly from today's date-keyed dailyStats
  const dailyMissions = useMemo<DailyMissionItem[]>(() => {
    const daily = getNormalizedDailyStats(profile);

    return [
      {
        id: 'mission_susun_1',
        title: 'Selesaikan 1 Sesi Latihan',
        rewardStars: 50,
        current: Math.min(1, daily.sessionsCompleted),
        target: 1,
        claimed: claimedMissions.includes('mission_susun_1'),
      },
      {
        id: 'mission_words_10',
        title: "Kuasai 10 Kata Al-Qur'an",
        rewardStars: 30,
        current: Math.min(10, daily.wordsMastered),
        target: 10,
        claimed: claimedMissions.includes('mission_words_10'),
      },
      {
        id: 'mission_mutasyabihat_1',
        title: 'Tuntaskan 1 Tantangan Mutasyabihat',
        rewardStars: 40,
        current: Math.min(1, daily.mutasyabihatSolved),
        target: 1,
        claimed: claimedMissions.includes('mission_mutasyabihat_1'),
      },
    ];
  }, [profile, claimedMissions]);

  const dailyMissionsDoneCount = useMemo(
    () => dailyMissions.filter((m) => m.current >= m.target).length,
    [dailyMissions]
  );

  const handleClaimMission = useCallback(
    (missionId: string, rewardStars: number) => {
      const mission = dailyMissions.find((m) => m.id === missionId);
      if (!mission || mission.current < mission.target || mission.claimed) return;
      if (claimedMissions.includes(missionId)) return;
      const nextClaimed = [...claimedMissions, missionId];
      setClaimedMissions(nextClaimed);
      saveClaimedMissionsLocal(nextClaimed, authUser?.id ?? null);
      const daily = getNormalizedDailyStats(profile);
      updateProfile({
        stars: profile.stars + rewardStars,
        xp: profile.xp + 50,
        dailyStats: {
          ...daily,
          claimedMissionIds: nextClaimed,
        },
      });
    },
    [dailyMissions, claimedMissions, profile, authUser?.id, updateProfile]
  );

  const handleResetAllProgress = useCallback(async () => {
    if (profileSyncTimerRef.current !== null) {
      window.clearTimeout(profileSyncTimerRef.current);
      profileSyncTimerRef.current = null;
    }
    const activeProfile =
      authUser?.id && profile.id !== authUser.id ? { ...profile, id: authUser.id } : profile;
    const res = await resetAllUserProgress(activeProfile, isApprovedAccount);
    setProfile(res.resetProfile);
    setProgressRecords([]);
    setSrsQueue([]);
    setSolvedMutasyabihat([]);
    setClaimedMissions([]);
    if (!res.ok && res.error) {
      setCloudSyncError(res.error);
    } else {
      setCloudSyncError(null);
    }
    return { ok: res.ok, error: res.error };
  }, [profile, authUser?.id, isApprovedAccount]);

  // Launch a Surah learning session (fetching from AlQuran.cloud or cache)
  const handleLaunchSurahSession = async (config: LaunchConfig) => {
    if (!isApprovedAccount) {
      const allowedForGuest =
        config.mode === 'susun_ayat' &&
        !config.initialTasmiMode &&
        !config.mabarChallengeCode &&
        config.surah.juz === 30;
      if (!allowedForGuest) {
        setActiveTab('profil');
        return;
      }
    }
    if (
      config.mode === 'susun_ayat' &&
      !config.initialTasmiMode &&
      !config.mabarChallengeCode &&
      !isSusunAyahUnlocked(config.surah, config.rangeStart, progressRecords)
    ) {
      return;
    }
    setLoadError(null);
    setLoadingSurah(config.surah);
    try {
      const content = await fetchSurahContent(config.surah.number, profile.qari);
      setCachedSurahs((prev) =>
        prev.includes(config.surah.number) ? prev : [...prev, config.surah.number]
      );
      const currentDaily = getNormalizedDailyStats(profile);
      updateProfile({
        dailyStats: {
          ...currentDaily,
          lastSession: {
            surahNumber: config.surah.number,
            mode: config.mode,
            difficulty: config.difficulty,
            initialTasmiMode: Boolean(config.initialTasmiMode),
            updatedAt: new Date().toISOString(),
          },
        },
      });
      setActiveSession({
        kind: 'surah',
        ...config,
        content,
        startedAtMs: Date.now(),
      });
    } catch (err) {
      setLoadError({
        message:
          err instanceof Error
            ? err.message
            : 'Gagal memuat data surah dari AlQuran.cloud.',
        retryConfig: config,
      });
    } finally {
      setLoadingSurah(null);
    }
  };

  // Log a mistaken ayah automatically to Smart Muraja'ah (SRS)
  const handleRecordMistakeAyah = useCallback(
    (payload: {
      surahNumber: number;
      surahNameLatin: string;
      ayah: AyahData;
    }) => {
      const targetUserId = isApprovedAccount && authUser?.id ? authUser.id : profile.id;
      setSrsQueue((prev) => {
        const { nextQueue, changedItem } = recordSrsMistake(prev, {
          surahNumber: payload.surahNumber,
          surahNameLatin: payload.surahNameLatin,
          ayahNumber: payload.ayah.numberInSurah,
          arabic: payload.ayah.arabic,
          translationId: payload.ayah.translationId,
          audioUrl: payload.ayah.audioUrl,
        });
        saveSrsQueue(targetUserId, nextQueue, changedItem, undefined, isApprovedAccount)
          .then(handleCloudWriteOutcome)
          .catch(() => {});
        return nextQueue;
      });
    },
    [profile.id, authUser?.id, isApprovedAccount, handleCloudWriteOutcome]
  );

  // Advance SRS interval (1d -> 3d -> 7d -> 14d) after Muraja'ah drill ayah outcome
  const handleSrsDrillOutcome = useCallback(
    (srsItemId: string, hadMistake: boolean) => {
      const targetUserId = isApprovedAccount && authUser?.id ? authUser.id : profile.id;
      setSrsQueue((prev) => {
        const { nextQueue, changedItem } = advanceSrsItem(prev, srsItemId, hadMistake);
        saveSrsQueue(targetUserId, nextQueue, changedItem, undefined, isApprovedAccount)
          .then(handleCloudWriteOutcome)
          .catch(() => {});
        return nextQueue;
      });
    },
    [profile.id, authUser?.id, isApprovedAccount, handleCloudWriteOutcome]
  );

  const handleRemoveSrsItem = useCallback(
    (id: string) => {
      const targetUserId = isApprovedAccount && authUser?.id ? authUser.id : profile.id;
      setSrsQueue((prev) => {
        const nextQueue = prev.filter((item) => item.id !== id);
        saveSrsQueue(targetUserId, nextQueue, undefined, id, isApprovedAccount)
          .then(handleCloudWriteOutcome)
          .catch(() => {});
        return nextQueue;
      });
    },
    [profile.id, authUser?.id, isApprovedAccount, handleCloudWriteOutcome]
  );

  // Record completed (or partial-exit saved) session stats & per-ayah level progress
  const handleCompleteSession = useCallback(
    (
      summary: {
        accuracy: number;
        wordsMastered: number;
        xpEarned: number;
        starsEarned: number;
        totalAttempts: number;
        correctAttempts: number;
        completedAyahs: number;
        completedAyahNumbers?: number[];
        isPartialExit?: boolean;
      },
      meta?: {
        surahNumber: number;
        mode: LearningModeType;
        difficulty: SusunDifficulty;
        totalAyahs: number;
        rangeStart?: number;
        initialTasmiMode?: boolean;
        mabarChallengeCode?: string;
        startedAtMs?: number;
      }
    ) => {
      const targetUserId = isApprovedAccount && authUser?.id ? authUser.id : profile.id;
      const earnedAyahs = Math.max(
        0,
        Array.isArray(summary.completedAyahNumbers) && summary.completedAyahNumbers.length > 0
          ? summary.completedAyahNumbers.length
          : summary.completedAyahs || 0
      );
      setProfile((prev) => {
        const streak = computeNextStreak(prev);
        const daily = getNormalizedDailyStats(prev);
        const nextActiveDates =
          earnedAyahs > 0 || !summary.isPartialExit
            ? Array.from(new Set([...(daily.activeDates || []), streak.lastActiveDate]))
                .sort()
                .slice(-45)
            : daily.activeDates || [];
        const next: UserProfile = {
          ...prev,
          id: targetUserId,
          updatedAt: new Date().toISOString(),
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
          xp: prev.xp + summary.xpEarned,
          stars: prev.stars + summary.starsEarned,
          wordsMastered: prev.wordsMastered + summary.wordsMastered,
          totalAttempts: prev.totalAttempts + summary.totalAttempts,
          correctAttempts: prev.correctAttempts + summary.correctAttempts,
          dailyStats: {
            ...daily,
            sessionsCompleted:
              daily.sessionsCompleted + (!summary.isPartialExit ? 1 : 0),
            ayahsCompleted: (daily.ayahsCompleted || 0) + earnedAyahs,
            wordsMastered: daily.wordsMastered + summary.wordsMastered,
            activeDates: nextActiveDates,
            lastSession: meta
              ? {
                  surahNumber: meta.surahNumber,
                  mode: meta.mode,
                  difficulty: meta.difficulty,
                  initialTasmiMode: Boolean(meta.initialTasmiMode),
                  updatedAt: new Date().toISOString(),
                }
              : daily.lastSession,
          },
        };
        saveProfile(next, undefined, isApprovedAccount)
          .then(handleCloudWriteOutcome)
          .catch(() => {});
        return next;
      });

      if (meta) {
        setProgressRecords((prev) => {
          const existing = prev.find(
            (r) =>
              r.surahNumber === meta.surahNumber &&
              r.mode === meta.mode &&
              r.difficulty === meta.difficulty
          );

          const existingNumbers = Array.isArray(existing?.completedAyahNumbers)
            ? existing.completedAyahNumbers
            : Array.from(
                { length: existing?.completedAyahs || 0 },
                (_, idx) => idx + 1
              );

          const newNumbers =
            Array.isArray(summary.completedAyahNumbers) &&
            summary.completedAyahNumbers.length > 0
              ? summary.completedAyahNumbers
              : Array.from(
                  { length: Math.max(0, summary.completedAyahs) },
                  (_, idx) => (meta.rangeStart ?? 1) + idx
                );

          const mergedNumbers = Array.from(
            new Set([...existingNumbers, ...newNumbers])
          )
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= meta.totalAyahs)
            .sort((a, b) => a - b);

          const isFullyCompleted = mergedNumbers.length >= meta.totalAyahs;

          const updated: LevelProgressRecord = {
            surahNumber: meta.surahNumber,
            mode: meta.mode,
            difficulty: meta.difficulty,
            completed: isFullyCompleted,
            bestAccuracy: Math.max(existing?.bestAccuracy || 0, summary.accuracy),
            starsEarned: Math.max(existing?.starsEarned || 0, summary.starsEarned),
            completedAyahs: mergedNumbers.length,
            completedAyahNumbers: mergedNumbers,
            totalAyahs: meta.totalAyahs,
            updatedAt: new Date().toISOString(),
          };
          const nextRecords = existing
            ? prev.map((r) => (r === existing ? updated : r))
            : [...prev, updated];
          upsertLevelProgress(targetUserId, nextRecords, updated, isApprovedAccount)
            .then(handleCloudWriteOutcome)
            .catch(() => {});
          return nextRecords;
        });

        // If launched from a Mabar Challenge Room, submit official score & elapsed time (approved accounts only)
        if (meta.mabarChallengeCode && !summary.isPartialExit && isApprovedAccount && authUser) {
          const elapsedSec = meta.startedAtMs
            ? Math.max(1, Math.round((Date.now() - meta.startedAtMs) / 1000))
            : 1;
          submitMabarChallengeScore({
            challengeCode: meta.mabarChallengeCode,
            userId: authUser.id,
            displayName: profile.displayName || 'Peserta',
            avatarPresetId: profile.avatarPresetId,
            accuracy: summary.accuracy,
            durationSec: elapsedSec,
            xpEarned: summary.xpEarned,
            starsEarned: summary.starsEarned,
          }).catch(() => {});
        }
      }
    },
    [
      profile.id,
      profile.displayName,
      profile.avatarPresetId,
      authUser,
      isApprovedAccount,
      handleCloudWriteOutcome,
    ]
  );

  const handleSolveMutasyabihat = useCallback(
    (challengeId: string, isCorrect: boolean) => {
      const targetUserId = isApprovedAccount && authUser?.id ? authUser.id : profile.id;
      const scopeId = authUser?.id ?? null;
      let nextSolvedForCloud: string[] | undefined;

      if (isCorrect && !solvedMutasyabihat.includes(challengeId)) {
        nextSolvedForCloud = [...solvedMutasyabihat, challengeId];
        setSolvedMutasyabihat(nextSolvedForCloud);
        saveSolvedMutasyabihatLocal(nextSolvedForCloud, scopeId);
      }

      setProfile((prev) => {
        const streak = computeNextStreak(prev);
        const daily = getNormalizedDailyStats(prev);
        const next: UserProfile = {
          ...prev,
          id: targetUserId,
          updatedAt: new Date().toISOString(),
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
          xp: prev.xp + (isCorrect ? 25 : 5),
          stars: prev.stars + (isCorrect ? 5 : 0),
          totalAttempts: prev.totalAttempts + 1,
          correctAttempts: prev.correctAttempts + (isCorrect ? 1 : 0),
          dailyStats: {
            ...daily,
            mutasyabihatSolved: daily.mutasyabihatSolved + (isCorrect ? 1 : 0),
            activeDates: Array.from(new Set([...(daily.activeDates || []), streak.lastActiveDate]))
              .sort()
              .slice(-45),
          },
        };
        saveProfile(next, nextSolvedForCloud, isApprovedAccount)
          .then(handleCloudWriteOutcome)
          .catch(() => {});
        return next;
      });
    },
    [profile.id, authUser?.id, isApprovedAccount, solvedMutasyabihat, handleCloudWriteOutcome]
  );

  // Full-focus Learning Session (responsive full viewport for mobile, tablet & desktop)
  if (activeSession) {
    if (activeSession.kind === 'murajaah') {
      const drillItems: SusunAyahItem[] = activeSession.items.map((item) => ({
        surahNumber: item.surahNumber,
        surahNameLatin: item.surahNameLatin,
        srsItemId: item.id,
        ayah: {
          numberInSurah: item.ayahNumber,
          globalNumber: getGlobalAyahNumber(item.surahNumber, item.ayahNumber),
          arabic: item.arabic,
          translationId: item.translationId,
          audioUrl: buildAyahAudioUrl(item.surahNumber, item.ayahNumber, profile.qari),
        },
      }));

      return (
        <div className="min-h-dvh w-full">
          <SusunAyatSession
            title="Smart Muraja'ah (SRS)"
            subtitle="Latihan penguatan ayat"
            items={drillItems}
            allContextArabic={activeSession.items.map((i) => i.arabic)}
            difficulty={2}
            profile={profile}
            isMurajaahDrill
            canUseTasmi={isApprovedAccount}
            onRecordMistake={(item) =>
              handleRecordMistakeAyah({
                surahNumber: item.surahNumber,
                surahNameLatin: item.surahNameLatin,
                ayah: item.ayah,
              })
            }
            onAyahDrillOutcome={handleSrsDrillOutcome}
            onCompleteSession={(summary) => handleCompleteSession(summary)}
            onExit={() => setActiveSession(null)}
          />
          <OfflineIndicator />
        </div>
      );
    }

    const slicedAyahs = activeSession.content.ayahs.filter(
      (a) =>
        a.numberInSurah >= activeSession.rangeStart &&
        a.numberInSurah <= activeSession.rangeEnd
    );

    const surahChunks =
      activeSession.mode === 'susun_ayat' &&
      !activeSession.mabarChallengeCode &&
      !activeSession.initialTasmiMode
        ? buildChunksForSurah(activeSession.surah)
        : [];
    const nextSusunChunk = activeSession.initialTasmiMode
      ? activeSession.mode === 'susun_ayat' &&
        !activeSession.mabarChallengeCode &&
        activeSession.rangeEnd < activeSession.surah.ayahCount
        ? (() => {
            const span = Math.max(1, activeSession.rangeEnd - activeSession.rangeStart + 1);
            const nextStart = activeSession.rangeEnd + 1;
            const nextEnd = Math.min(activeSession.surah.ayahCount, nextStart + span - 1);
            return {
              label: nextStart === nextEnd ? `Ayat ${nextStart}` : `Ayat ${nextStart}–${nextEnd}`,
              start: nextStart,
              end: nextEnd,
            };
          })()
        : undefined
      : surahChunks.find((c) => c.start > activeSession.rangeEnd);

    return (
      <div className="min-h-dvh w-full">
        {activeSession.mode === 'susun_ayat' ? (
          <SusunAyatSession
            key={`${activeSession.surah.number}-${activeSession.rangeStart}-${activeSession.rangeEnd}`}
            title={`QS. ${activeSession.surah.nameLatin}`}
            subtitle={`Juz ${activeSession.surah.juz}`}
            items={slicedAyahs.map((ayah) => ({
              surahNumber: activeSession.surah.number,
              surahNameLatin: activeSession.surah.nameLatin,
              ayah,
            }))}
            allContextArabic={activeSession.content.ayahs.map((a) => a.arabic)}
            difficulty={activeSession.difficulty}
            initialTasmiMode={activeSession.initialTasmiMode}
            canUseTasmi={isApprovedAccount}
            onRequireApproval={() => {
              setActiveSession(null);
              setActiveTab('profil');
            }}
            onChangeDifficulty={(nextDiff) =>
              setActiveSession((prev) =>
                prev && prev.kind === 'surah' ? { ...prev, difficulty: nextDiff } : prev
              )
            }
            profile={profile}
            onRecordMistake={(item) =>
              handleRecordMistakeAyah({
                surahNumber: item.surahNumber,
                surahNameLatin: item.surahNameLatin,
                ayah: item.ayah,
              })
            }
            onCompleteSession={(summary) =>
              handleCompleteSession(summary, {
                surahNumber: activeSession.surah.number,
                mode: 'susun_ayat',
                difficulty: activeSession.difficulty,
                totalAyahs: activeSession.surah.ayahCount,
                rangeStart: activeSession.rangeStart,
                initialTasmiMode: activeSession.initialTasmiMode,
                mabarChallengeCode: activeSession.mabarChallengeCode,
                startedAtMs: activeSession.startedAtMs,
              })
            }
            nextChunkLabel={nextSusunChunk?.label}
            onContinueNextChunk={
              nextSusunChunk
                ? () =>
                    setActiveSession((prev) =>
                      prev && prev.kind === 'surah'
                        ? {
                            ...prev,
                            rangeStart: nextSusunChunk.start,
                            rangeEnd: nextSusunChunk.end,
                            startedAtMs: Date.now(),
                          }
                        : prev
                    )
                : undefined
            }
            onExit={() => {
              if (activeSession.mabarChallengeCode) {
                setPendingChallengeCode(activeSession.mabarChallengeCode);
                setMabarSubTab('liga');
                setActiveTab('mabar');
              }
              setActiveSession(null);
            }}
          />
        ) : activeSession.mode === 'sambung_ayat' ? (
          <SambungAyatSession
            surahMeta={activeSession.surah}
            ayahs={slicedAyahs}
            allSurahAyahs={activeSession.content.ayahs}
            profile={profile}
            onRecordMistake={(ayah) =>
              handleRecordMistakeAyah({
                surahNumber: activeSession.surah.number,
                surahNameLatin: activeSession.surah.nameLatin,
                ayah,
              })
            }
            onCompleteSession={(summary) =>
              handleCompleteSession(summary, {
                surahNumber: activeSession.surah.number,
                mode: 'sambung_ayat',
                difficulty: 2,
                totalAyahs: activeSession.surah.ayahCount,
                rangeStart: activeSession.rangeStart,
                mabarChallengeCode: activeSession.mabarChallengeCode,
                startedAtMs: activeSession.startedAtMs,
              })
            }
            onExit={() => {
              if (activeSession.mabarChallengeCode) {
                setPendingChallengeCode(activeSession.mabarChallengeCode);
                setMabarSubTab('liga');
                setActiveTab('mabar');
              }
              setActiveSession(null);
            }}
          />
        ) : (
          <TadabburSession
            surahMeta={activeSession.surah}
            ayahs={slicedAyahs}
            profile={profile}
            onRecordMistake={(ayah) =>
              handleRecordMistakeAyah({
                surahNumber: activeSession.surah.number,
                surahNameLatin: activeSession.surah.nameLatin,
                ayah,
              })
            }
            onCompleteSession={(summary) =>
              handleCompleteSession(summary, {
                surahNumber: activeSession.surah.number,
                mode: 'tadabbur',
                difficulty: 1,
                totalAyahs: activeSession.surah.ayahCount,
                rangeStart: activeSession.rangeStart,
                mabarChallengeCode: activeSession.mabarChallengeCode,
                startedAtMs: activeSession.startedAtMs,
              })
            }
            onExit={() => {
              if (activeSession.mabarChallengeCode) {
                setPendingChallengeCode(activeSession.mabarChallengeCode);
                setMabarSubTab('liga');
                setActiveTab('mabar');
              }
              setActiveSession(null);
            }}
          />
        )}
        <OfflineIndicator />
      </div>
    );
  }

  // 5-Tab Adaptive Navigation (Bottom Tab Bar on Mobile, Top Navigation Bar on Tablet & Desktop)
  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'surah', label: 'Surah', icon: BookOpen },
    { id: 'mabar', label: 'Mabar', icon: Swords, badge: dueMurajaahCount },
    { id: 'pencapaian', label: 'Pencapaian', icon: Trophy },
    { id: 'profil', label: 'Profil', icon: UserCircle2 },
  ];

  return (
    <div className={`min-h-dvh flex flex-col ${theme.pageBg}`}>
      {/* Sticky Tablet & Desktop Top Navigation Bar */}
      <header className="hidden md:block sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#DCEBE8] shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateToTab('beranda')}
            className="flex flex-col items-start select-none whitespace-nowrap shrink-0 leading-none"
          >
            <span className="inline-flex items-center gap-1">
              <span className="text-[22px] font-black tracking-tight leading-none text-[#1E9E63]">
                HafidzQu
              </span>
              <span aria-hidden="true" className="text-amber-400 text-sm leading-none -mt-2">
                ✦
              </span>
            </span>
            <span className="text-[10.5px] font-bold tracking-tight text-slate-500 mt-0.5">
              Kunci Hafal Qur&apos;an
            </span>
          </button>

          {/* 5 Clean Single-Line Navigation Links */}
          <nav aria-label="Navigasi desktop" className="flex items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id)}
                  className={`relative min-h-[40px] px-3.5 py-2 rounded-xl text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#E6F6EE] text-[#15804D] font-black'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-bold'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums flex items-center justify-center">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Live Streak, Stars & Notifications Summary */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('pencapaian')}
              className="min-h-[36px] px-3 py-1 rounded-full inline-flex items-center gap-1.5 text-xs font-extrabold tabular-nums bg-[#FFF3E6] border border-[#F8C99B] text-orange-800 whitespace-nowrap hover:brightness-98 transition-all"
            >
              <span aria-hidden="true">🔥</span>
              <span>{profile.streakDays} Hari</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pencapaian')}
              className="min-h-[36px] px-3 py-1 rounded-full inline-flex items-center gap-1.5 text-xs font-extrabold tabular-nums bg-[#FFF8DB] border border-[#F2D57E] text-amber-800 whitespace-nowrap hover:brightness-98 transition-all"
            >
              <span aria-hidden="true">⭐</span>
              <span>{profile.stars}</span>
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-slate-600 bg-[#F2F8F7] border border-[#D8E9E6] hover:bg-[#E4F3F0] active:scale-95 transition-all"
              aria-label="Pengingat hafalan"
              title="Pengingat hafalan"
            >
              <Bell className="w-[18px] h-[18px]" />
              {dueMurajaahCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Fluid Main Content Canvas — Continuous Connected 5-Pane Swipe Pager */}
      {(() => {
        const activeTabIndex = Math.max(0, TAB_ORDER.indexOf(activeTab));
        const pagerActive = isDraggingTab || isSlidingTab;
        const minVisible = Math.min(prevTabIndex, activeTabIndex);
        const maxVisible = Math.max(prevTabIndex, activeTabIndex);

        const getPaneClass = (idx: number) => {
          const isCurrent = idx === activeTabIndex;
          if (!pagerActive) {
            // When idle, hide inactive panes and avoid CSS transform on ancestor so position:fixed modals cover the full viewport
            return isCurrent ? 'w-full' : 'hidden';
          }
          const isVisibleNeighbor =
            (idx >= minVisible && idx <= maxVisible) || Math.abs(idx - activeTabIndex) <= 1;

          if (isCurrent) {
            return 'w-full shrink-0 min-w-full';
          }
          if (isVisibleNeighbor) {
            return 'w-full shrink-0 min-w-full max-h-[100dvh] overflow-hidden pointer-events-none select-none';
          }
          return 'w-full shrink-0 min-w-full h-0 overflow-hidden pointer-events-none select-none';
        };

        const finishSwipe = (cancelled = false) => {
          const start = swipeTouchRef.current;
          swipeTouchRef.current = null;
          if (!start || start.axis !== 'horizontal') {
            setIsDraggingTab(false);
            setDragOffsetX(0);
            return;
          }
          const dx = cancelled ? 0 : start.lastX - start.x;
          const elapsed = Math.max(1, Date.now() - start.startedAt);
          const velocity = Math.abs(dx) / elapsed;
          const vw = pagerViewportRef.current?.clientWidth || window.innerWidth || 375;
          const passedThreshold =
            !cancelled && (Math.abs(dx) > vw * 0.2 || (velocity > 0.32 && Math.abs(dx) > 24));

          let targetIndex = activeTabIndex;
          if (passedThreshold) {
            if (dx < 0 && activeTabIndex < TAB_ORDER.length - 1) {
              targetIndex = activeTabIndex + 1;
            } else if (dx > 0 && activeTabIndex > 0) {
              targetIndex = activeTabIndex - 1;
            }
          }

          setPrevTabIndex(activeTabIndex);
          setIsDraggingTab(false);
          setDragOffsetX(0);
          setSlideTransitionEnabled(true);
          setIsSlidingTab(true);
          if (targetIndex !== activeTabIndex) {
            setActiveTab(TAB_ORDER[targetIndex]);
          }
          if (slideTimerRef.current !== null) {
            window.clearTimeout(slideTimerRef.current);
          }
          slideTimerRef.current = window.setTimeout(() => {
            slideTimerRef.current = null;
            setIsSlidingTab(false);
            setSlideTransitionEnabled(false);
            if (targetIndex !== activeTabIndex) {
              window.scrollTo({ top: 0, behavior: 'auto' });
            }
          }, 310);
        };

        return (
          <main
            ref={pagerViewportRef}
            style={{ touchAction: 'pan-y' }}
            onTouchStart={(e) => {
              if (
                e.touches.length !== 1 ||
                activeSession !== null ||
                notifOpen ||
                loadingSurah !== null ||
                loadError !== null ||
                (authCheckReady && !authUser && !welcomeDismissed)
              ) {
                swipeTouchRef.current = null;
                return;
              }
              if (shouldIgnoreTabSwipeTarget(e.target)) {
                swipeTouchRef.current = null;
                return;
              }
              const touch = e.touches[0];
              swipeTouchRef.current = {
                x: touch.clientX,
                y: touch.clientY,
                lastX: touch.clientX,
                startedAt: Date.now(),
                axis: null,
              };
            }}
            onTouchMove={(e) => {
              const start = swipeTouchRef.current;
              if (!start || e.touches.length !== 1) return;
              const touch = e.touches[0];
              const dx = touch.clientX - start.x;
              const dy = touch.clientY - start.y;
              start.lastX = touch.clientX;

              if (start.axis === null) {
                if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                if (Math.abs(dx) > Math.abs(dy) * 1.15) {
                  start.axis = 'horizontal';
                  setPrevTabIndex(activeTabIndex);
                  setSlideTransitionEnabled(false);
                  setIsDraggingTab(true);
                } else {
                  start.axis = 'vertical';
                  return;
                }
              }

              if (start.axis === 'horizontal') {
                const isPullingPastLeftEdge = activeTabIndex === 0 && dx > 0;
                const isPullingPastRightEdge =
                  activeTabIndex === TAB_ORDER.length - 1 && dx < 0;
                const resistedDx =
                  isPullingPastLeftEdge || isPullingPastRightEdge ? dx * 0.22 : dx;
                setDragOffsetX(resistedDx);
              }
            }}
            onTouchEnd={() => finishSwipe(false)}
            onTouchCancel={() => finishSwipe(true)}
            className="flex-1 w-full overflow-x-hidden"
          >
            <div
              style={
                pagerActive
                  ? {
                      transform: `translate3d(calc(${-activeTabIndex * 100}% + ${dragOffsetX}px), 0, 0)`,
                      transition:
                        isDraggingTab || !slideTransitionEnabled
                          ? 'none'
                          : 'transform 290ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }
                  : undefined
              }
              className={
                pagerActive
                  ? 'flex w-full items-start will-change-transform'
                  : 'w-full'
              }
            >
              {/* Pane 0: Beranda */}
              <div className={getPaneClass(0)} aria-hidden={activeTabIndex !== 0}>
                <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3.5 md:pt-6 pb-24 md:pb-12">
                  <HomeDashboardView
                    profile={profile}
                    progressRecords={progressRecords}
                    dueMurajaahCount={dueMurajaahCount}
                    mutasyabihatCount={mutasyabihatBank.length}
                    solvedMutasyabihatCount={solvedMutasyabihat.length}
                    dailyMissionsDoneCount={dailyMissionsDoneCount}
                    liveLeagueRank={liveLeagueRank}
                    isApprovedAccount={isApprovedAccount}
                    accountStatus={accountStatus}
                    onUpdateProfile={updateProfile}
                    onQuickPlay={handleLaunchSurahSession}
                    onOpenMutasyabihat={() => {
                      setMabarSubTab('mutasyabihat');
                      navigateToTab('mabar');
                    }}
                    onOpenMisiHarian={() => navigateToTab('pencapaian')}
                    onOpenLigaMurajaah={() => {
                      setMabarSubTab(dueMurajaahCount > 0 ? 'murajaah' : 'liga');
                      navigateToTab('mabar');
                    }}
                    onOpenProfil={() => navigateToTab('profil')}
                    onOpenNotifications={() => setNotifOpen(true)}
                  />
                </div>
              </div>

              {/* Pane 1: Surah */}
              <div className={getPaneClass(1)} aria-hidden={activeTabIndex !== 1}>
                <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3.5 md:pt-6 pb-24 md:pb-12">
                  <BelajarView
                    profile={profile}
                    progressRecords={progressRecords}
                    cachedSurahs={cachedSurahs}
                    isApprovedAccount={isApprovedAccount}
                    accountStatus={accountStatus}
                    onUnlockAllJuz={() => {
                      if (isApprovedAccount) {
                        updateProfile({ allJuzUnlocked: true });
                      } else {
                        navigateToTab('profil');
                      }
                    }}
                    onGoToProfil={() => navigateToTab('profil')}
                    onLaunchSession={handleLaunchSurahSession}
                  />
                </div>
              </div>

              {/* Pane 2: Mabar */}
              <div className={getPaneClass(2)} aria-hidden={activeTabIndex !== 2}>
                <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3.5 md:pt-6 pb-24 md:pb-12">
                  <MabarView
                    subTab={mabarSubTab}
                    onChangeSubTab={setMabarSubTab}
                    profile={profile}
                    authUser={authUser}
                    isApprovedAccount={isApprovedAccount}
                    accountStatus={accountStatus}
                    supabaseAvailable={supabaseAvailable}
                    srsQueue={srsQueue}
                    dueMurajaahCount={dueMurajaahCount}
                    mutasyabihatBank={mutasyabihatBank}
                    solvedMutasyabihat={solvedMutasyabihat}
                    initialChallengeCode={pendingChallengeCode}
                    onClearInitialChallengeCode={() => setPendingChallengeCode(null)}
                    onStartMurajaahDrill={(items) => {
                      if (!isApprovedAccount) {
                        navigateToTab('profil');
                        return;
                      }
                      setActiveSession({ kind: 'murajaah', items });
                    }}
                    onRemoveSrsItem={handleRemoveSrsItem}
                    onSolveMutasyabihat={handleSolveMutasyabihat}
                    onStartMabarChallenge={(room: MabarChallengeRoom) => {
                      const surah = SURAH_CATALOG.find((s) => s.number === room.surahNumber);
                      if (!surah) return;
                      handleLaunchSurahSession({
                        surah,
                        mode: room.mode,
                        difficulty: room.difficulty,
                        rangeStart: room.rangeStart,
                        rangeEnd: room.rangeEnd,
                        mabarChallengeCode: room.code,
                      });
                    }}
                    onGoToSurah={() => navigateToTab('surah')}
                    onGoToProfil={() => navigateToTab('profil')}
                  />
                </div>
              </div>

              {/* Pane 3: Pencapaian */}
              <div className={getPaneClass(3)} aria-hidden={activeTabIndex !== 3}>
                <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3.5 md:pt-6 pb-24 md:pb-12">
                  <PencapaianView
                    profile={profile}
                    progressRecords={progressRecords}
                    solvedMutasyabihatCount={solvedMutasyabihat.length}
                    missions={dailyMissions}
                    onClaimMission={handleClaimMission}
                  />
                </div>
              </div>

              {/* Pane 4: Profil */}
              <div className={getPaneClass(4)} aria-hidden={activeTabIndex !== 4}>
                <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3.5 md:pt-6 pb-24 md:pb-12">
                  <StatistikView
                    profile={profile}
                    authUser={authUser}
                    accountStatus={accountStatus}
                    isApprovedAccount={isApprovedAccount}
                    isAdminAccount={isAdminAccount}
                    supabaseAvailable={supabaseAvailable}
                    isSyncingCloud={isSyncingCloud}
                    cloudSchemaMissing={cloudSchemaMissing}
                    cloudSyncError={cloudSyncError}
                    onUpdateProfile={updateProfile}
                    onManualSyncCloud={async () => {
                      if (!authUser) return null;
                      return runTwoWayCloudSync(authUser);
                    }}
                    onResetAllProgress={handleResetAllProgress}
                  />
                </div>
              </div>
            </div>
          </main>
        );
      })()}

      {/* Mobile-Only 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi utama"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 border-t border-[#DCEBE8] shadow-[0_-4px_16px_rgba(15,23,42,0.05)] backdrop-blur-md"
      >
        <div className="grid grid-cols-5 items-center h-[68px] pb-safe px-1 max-w-lg mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 active:scale-95 transition-all ${
                  active ? 'text-[#1E9E63]' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <div className="relative">
                  <Icon
                    className={`w-[22px] h-[22px] ${
                      active ? 'stroke-[2.5]' : 'stroke-[1.9]'
                    }`}
                  />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black tabular-nums flex items-center justify-center">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10.5px] leading-none whitespace-nowrap ${
                    active ? 'font-black' : 'font-bold'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Surah Loading Overlay */}
      {loadingSurah && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className={`w-full max-w-xs p-6 text-center space-y-3 ${theme.card}`}>
            <Loader2 className={`w-8 h-8 animate-spin mx-auto ${theme.accentText}`} />
            <div>
              <p className={`text-sm font-black ${theme.textPrimary}`}>
                Memuat QS. {loadingSurah.nameLatin}
              </p>
              <p className={`text-xs font-semibold mt-1 ${theme.textMuted}`}>
                Mengambil teks Utsmani, terjemahan, &amp; audio Qari...
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Surah Load Error Modal */}
      {loadError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className={`w-full max-w-sm p-6 space-y-4 ${theme.card}`}>
            <h3 className={`text-base font-black ${theme.textPrimary}`}>
              Gagal Memuat Surah
            </h3>
            <p className={`text-sm ${theme.textSecondary}`}>{loadError.message}</p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setLoadError(null)}
                className={`flex-1 min-h-[44px] text-xs ${theme.secondaryBtn}`}
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => handleLaunchSurahSession(loadError.retryConfig)}
                className={`flex-1 min-h-[44px] text-xs ${theme.primaryBtn}`}
              >
                Coba Lagi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pengingat Hafalan Modal (accessible from desktop navbar & mobile header) */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl p-5 space-y-4 bg-white border-2 border-[#DCEBE8] text-slate-900 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">Pengingat Hafalan</h3>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center hover:bg-slate-100"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dueMurajaahCount > 0 ? (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-2.5">
                <p className="text-sm font-extrabold text-rose-800">
                  {dueMurajaahCount} ayat siap muraja&apos;ah hari ini.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    setMabarSubTab('murajaah');
                    setActiveTab('mabar');
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold transition-colors"
                >
                  Buka Muraja&apos;ah
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <p className="text-sm font-extrabold text-emerald-800">
                  Antrean muraja&apos;ah bersih!
                </p>
                <p className="text-xs text-emerald-700 mt-1">
                  Streak aktif: {profile.streakDays} hari · Misi hari ini: {dailyMissionsDoneCount}/3.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {authCheckReady && !authUser && !welcomeDismissed && !activeSession && (
        <WelcomeAuthModal
          supabaseAvailable={supabaseAvailable}
          defaultDisplayName=""
          onContinueAsGuest={() => {
            markWelcomeModalSeen();
            setWelcomeDismissed(true);
          }}
          onAuthComplete={() => {
            markWelcomeModalSeen();
            setWelcomeDismissed(true);
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
