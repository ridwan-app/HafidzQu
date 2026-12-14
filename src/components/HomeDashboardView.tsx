import React, { useMemo, useState } from 'react';
import { Bell, BookOpen, Calendar, Check, Lock, Pencil, Play, Target, X } from 'lucide-react';
import {
  AccountApprovalStatus,
  LearningModeType,
  LevelProgressRecord,
  SurahMeta,
  SusunDifficulty,
  UserProfile,
} from '../types';
import { SURAH_CATALOG } from '../data/surahCatalog';
import { getNormalizedDailyStats } from '../services/supabaseClient';
import {
  buildChunksForSurah,
  getMaxUnlockedChunkIndex,
  getSusunCompletedAyahSet,
} from '../utils/ayahChunks';
import { PlayerAvatar } from './PlayerAvatar';
import islamicHeroBanner from '../assets/images/islamic_hero_clean_1797170905608.jpg';

interface HomeDashboardViewProps {
  profile: UserProfile;
  progressRecords: LevelProgressRecord[];
  dueMurajaahCount: number;
  mutasyabihatCount: number;
  solvedMutasyabihatCount: number;
  dailyMissionsDoneCount: number;
  liveLeagueRank?: number | null;
  isApprovedAccount: boolean;
  accountStatus: AccountApprovalStatus;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onQuickPlay: (config: {
    surah: SurahMeta;
    mode: LearningModeType;
    difficulty: SusunDifficulty;
    rangeStart: number;
    rangeEnd: number;
    initialTasmiMode?: boolean;
  }) => void;
  onOpenMutasyabihat: () => void;
  onOpenMisiHarian: () => void;
  onOpenLigaMurajaah: () => void;
  onOpenProfil?: () => void;
  onOpenNotifications: () => void;
}

function getLevelInfo(xp: number): { level: number; xpInLevel: number; title: string } {
  const level = Math.floor(xp / 1000) + 1;
  const xpInLevel = xp % 1000;
  const title =
    level >= 5
      ? 'Hafidz Mutqin'
      : level >= 3
      ? 'Penjaga Juz Amma'
      : 'Al-Hafidz Pemula';
  return { level, xpInLevel, title };
}

/* Crisp domain-native SVG icons matching the unified HafidzQu visual identity */
const PuzzleCardIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
    <path d="M8 10h14v7a3.5 3.5 0 1 1 0 7v6H8V10Z" fill="#FACC15" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M22 10h14v14h-7a3.5 3.5 0 1 1-7 0V10Z" fill="#FB7185" stroke="#BE123C" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M8 24h14v14H8V24Z" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M22 24h14v14H22V24Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="22" cy="17" r="3.4" fill="#FB7185" stroke="#BE123C" strokeWidth="1.5" />
    <circle cx="15" cy="24" r="3.4" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.5" />
  </svg>
);

const ScrollCardIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
    <path d="M12 10h22a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V12a2 2 0 0 1 2-2Z" fill="#FDE68A" stroke="#92400E" strokeWidth="1.8" />
    <rect x="8" y="8" width="24" height="6" rx="3" fill="#F59E0B" stroke="#92400E" strokeWidth="1.8" />
    <rect x="14" y="34" width="24" height="6" rx="3" fill="#F59E0B" stroke="#92400E" strokeWidth="1.8" />
    <path d="M16 19h14M16 24h14M16 29h9" stroke="#92400E" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

const SambungCardIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
    <rect x="7" y="16" width="17" height="16" rx="5" fill="#38BDF8" stroke="#0369A1" strokeWidth="2" />
    <rect x="24" y="16" width="17" height="16" rx="5" fill="#7DD3FC" stroke="#0369A1" strokeWidth="2" />
    <path d="M12 24h6M30 24h6" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="24" cy="24" r="5" fill="#FEF08A" stroke="#B45309" strokeWidth="1.8" />
    <path d="M22.5 24l2-2.2v1.5h1.5l-2 2.2V24h-1.5Z" fill="#B45309" />
  </svg>
);

const MicCardIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
    <rect x="18" y="8" width="12" height="20" rx="6" fill="#C4B5FD" stroke="#5B21B6" strokeWidth="2" />
    <path d="M20 14h8M20 18h8M20 22h8" stroke="#5B21B6" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M13 22a11 11 0 0 0 22 0" fill="none" stroke="#5B21B6" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M24 33v7M18 40h12" stroke="#5B21B6" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M9 17c-2 3-2 7 0 10M39 17c2 3 2 7 0 10" fill="none" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const FULL_DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatLocalDateYmd(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface StripDayItem {
  offset: number;
  dateStr: string;
  dayLabel: string;
  fullDateLabel: string;
  dayNumber: number;
  isToday: boolean;
}

// Starts from TODAY (index 0) and projects the next 6 upcoming days cleanly
function buildUpcomingSevenDays(): StripDayItem[] {
  const today = new Date();
  return Array.from({ length: 7 }, (_, offset) => {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const dow = dt.getDay();
    return {
      offset,
      dateStr: formatLocalDateYmd(dt),
      dayLabel: SHORT_DAYS_ID[dow],
      fullDateLabel: `${FULL_DAYS_ID[dow]}, ${dt.getDate()} ${SHORT_MONTHS_ID[dt.getMonth()]}`,
      dayNumber: dt.getDate(),
      isToday: offset === 0,
    };
  });
}

function formatAyahRange(start: number, end: number): string {
  return start === end ? `Ayat ${start}` : `Ayat ${start}–${end}`;
}

function getCompletedAyahSet(
  progressRecords: LevelProgressRecord[],
  surahNumber: number,
  mode?: LearningModeType
): Set<number> {
  const doneSet = new Set<number>();
  for (const rec of progressRecords) {
    if (rec.surahNumber !== surahNumber) continue;
    if (mode && rec.mode !== mode) continue;
    if (Array.isArray(rec.completedAyahNumbers) && rec.completedAyahNumbers.length > 0) {
      for (const n of rec.completedAyahNumbers) doneSet.add(n);
    } else {
      for (let i = 1; i <= rec.completedAyahs; i++) doneSet.add(i);
    }
  }
  return doneSet;
}

function pickNextUncompletedRange(
  surah: SurahMeta,
  doneSet: Set<number>,
  chunkSize: number,
  minSpan = 1
): { rangeStart: number; rangeEnd: number; completedCount: number } {
  let start = 1;
  for (let n = 1; n <= surah.ayahCount; n++) {
    if (!doneSet.has(n)) {
      start = n;
      break;
    }
  }
  let end = Math.min(surah.ayahCount, start + Math.max(1, chunkSize) - 1);
  if (minSpan > 1 && end - start + 1 < minSpan) {
    start = Math.max(1, end - minSpan + 1);
    end = Math.min(surah.ayahCount, Math.max(start + minSpan - 1, end));
  }
  return {
    rangeStart: start,
    rangeEnd: end,
    completedCount: doneSet.size,
  };
}

function computePlanForDayOffset(
  dayOffset: number,
  focusSurah: SurahMeta,
  selectableSurahs: SurahMeta[],
  progressRecords: LevelProgressRecord[],
  dailyTargetAyahs: number
): {
  surah: SurahMeta;
  rangeStart: number;
  rangeEnd: number;
  completedCount: number;
  estDaysLeft: number;
} {
  const startIdx = Math.max(
    0,
    selectableSurahs.findIndex((s) => s.number === focusSurah.number)
  );
  const ordered: SurahMeta[] = [
    ...selectableSurahs.slice(startIdx),
    ...selectableSurahs.slice(0, startIdx),
  ];

  let remainingSkip = Math.max(0, dayOffset) * dailyTargetAyahs;

  for (const cand of ordered) {
    const doneSet = getCompletedAyahSet(progressRecords, cand.number, 'susun_ayat');
    const uncompletedAyahs: number[] = [];
    for (let n = 1; n <= cand.ayahCount; n++) {
      if (!doneSet.has(n)) uncompletedAyahs.push(n);
    }
    const pool =
      uncompletedAyahs.length > 0
        ? uncompletedAyahs
        : Array.from({ length: cand.ayahCount }, (_, idx) => idx + 1);

    if (remainingSkip < pool.length) {
      const sliceStart = pool[remainingSkip];
      const sliceEnd = Math.min(cand.ayahCount, sliceStart + dailyTargetAyahs - 1);
      const remainingAfter = Math.max(1, pool.length - remainingSkip);
      return {
        surah: cand,
        rangeStart: sliceStart,
        rangeEnd: sliceEnd,
        completedCount: doneSet.size,
        estDaysLeft: Math.max(1, Math.ceil(remainingAfter / dailyTargetAyahs)),
      };
    }
    remainingSkip -= pool.length;
  }

  const fallbackDone = getCompletedAyahSet(progressRecords, focusSurah.number, 'susun_ayat');
  const fallbackRange = pickNextUncompletedRange(focusSurah, fallbackDone, dailyTargetAyahs, 1);
  return {
    surah: focusSurah,
    rangeStart: fallbackRange.rangeStart,
    rangeEnd: fallbackRange.rangeEnd,
    completedCount: fallbackDone.size,
    estDaysLeft: Math.max(
      1,
      Math.ceil(Math.max(1, focusSurah.ayahCount - fallbackDone.size) / dailyTargetAyahs)
    ),
  };
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  profile,
  progressRecords,
  dueMurajaahCount,
  isApprovedAccount,
  accountStatus,
  onUpdateProfile,
  onQuickPlay,
  onOpenMisiHarian,
  onOpenProfil,
  onOpenNotifications,
}) => {
  const [selectedDayOffset, setSelectedDayOffset] = useState<number | null>(null);
  const [pickingTargetSurah, setPickingTargetSurah] = useState(false);
  const [editingWeeklyTarget, setEditingWeeklyTarget] = useState(false);

  const { level, xpInLevel, title: levelTitle } = getLevelInfo(profile.xp);
  const dailyStats = useMemo(() => getNormalizedDailyStats(profile), [profile]);

  const juz30Surahs = useMemo(
    () => SURAH_CATALOG.filter((s) => s.juz === 30).sort((a, b) => a.number - b.number),
    []
  );

  const selectableSurahs = useMemo(() => {
    if (isApprovedAccount && profile.allJuzUnlocked) {
      return [...SURAH_CATALOG].sort((a, b) => a.number - b.number);
    }
    return juz30Surahs;
  }, [isApprovedAccount, profile.allJuzUnlocked, juz30Surahs]);

  // Per-mode dynamic completed Juz 30 surah counts
  const modeProgress = useMemo(() => {
    const allCompletedJuz30 = new Set<number>();
    const susunJuz30 = new Set<number>();
    const sambungJuz30 = new Set<number>();
    const tadabburJuz30 = new Set<number>();

    for (const rec of progressRecords) {
      if (!rec.completed) continue;
      if (rec.surahNumber < 78 || rec.surahNumber > 114) continue;
      allCompletedJuz30.add(rec.surahNumber);
      if (rec.mode === 'susun_ayat') susunJuz30.add(rec.surahNumber);
      if (rec.mode === 'sambung_ayat') sambungJuz30.add(rec.surahNumber);
      if (rec.mode === 'tadabbur') tadabburJuz30.add(rec.surahNumber);
    }

    return {
      juz30CompletedCount: allCompletedJuz30.size,
      susunCount: susunJuz30.size,
      sambungCount: sambungJuz30.size,
      tadabburCount: tadabburJuz30.size,
    };
  }, [progressRecords]);

  const juz30Percent = Math.round((modeProgress.juz30CompletedCount / 37) * 100);
  const xpPercent = Math.min(100, Math.max(8, Math.round((xpInLevel / 1000) * 100)));

  // Daily & weekly target data
  const dailyTargetAyahs = dailyStats.dailyTargetAyahs || 5;
  const weeklyTargetDays = dailyStats.weeklyTargetDays || 7;
  const ayahsToday = dailyStats.ayahsCompleted || 0;
  const dailyTargetReached = ayahsToday >= dailyTargetAyahs;

  const focusSurah = useMemo((): SurahMeta => {
    const anNaba = juz30Surahs[0]!;
    if (dailyStats.targetSurahNumber) {
      const chosen = selectableSurahs.find((s) => s.number === dailyStats.targetSurahNumber);
      if (chosen) {
        const done = getCompletedAyahSet(progressRecords, chosen.number, 'susun_ayat');
        if (done.size < chosen.ayahCount) return chosen;
      }
    }

    const sorted = [...progressRecords].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    if (sorted[0]) {
      const latest = selectableSurahs.find((s) => s.number === sorted[0].surahNumber);
      if (latest) {
        const done = getCompletedAyahSet(progressRecords, latest.number, 'susun_ayat');
        if (done.size < latest.ayahCount) return latest;
      }
    }

    for (const cand of juz30Surahs) {
      const done = getCompletedAyahSet(progressRecords, cand.number, 'susun_ayat');
      if (done.size < cand.ayahCount) return cand;
    }
    return anNaba;
  }, [dailyStats.targetSurahNumber, selectableSurahs, progressRecords, juz30Surahs]);

  // 7-day strip starting TODAY on the left
  const upcomingDays = useMemo(() => buildUpcomingSevenDays(), []);
  const activeDateSet = useMemo(() => {
    const set = new Set<string>(dailyStats.activeDates || []);
    if (ayahsToday > 0 || dailyStats.sessionsCompleted > 0 || dailyStats.mutasyabihatSolved > 0) {
      set.add(dailyStats.date);
    }
    return set;
  }, [dailyStats, ayahsToday]);

  // Count how many days in the last 7 days (including today) have completed practice
  const activeDaysLast7 = useMemo(() => {
    const today = new Date();
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      if (activeDateSet.has(formatLocalDateYmd(dt))) count += 1;
    }
    return count;
  }, [activeDateSet]);

  const selectedDayItem =
    selectedDayOffset !== null ? upcomingDays[selectedDayOffset] ?? upcomingDays[0] : null;

  const selectedDayPlan = useMemo(() => {
    if (selectedDayOffset === null) return null;
    return computePlanForDayOffset(
      selectedDayOffset,
      focusSurah,
      selectableSurahs,
      progressRecords,
      dailyTargetAyahs
    );
  }, [selectedDayOffset, focusSurah, selectableSurahs, progressRecords, dailyTargetAyahs]);

  const selectedDayPlanLock = useMemo(() => {
    if (!selectedDayPlan) return { locked: false, requiredLabel: '' };
    const chunks = buildChunksForSurah(selectedDayPlan.surah);
    const doneSet = getSusunCompletedAyahSet(progressRecords, selectedDayPlan.surah.number);
    const maxIdx = getMaxUnlockedChunkIndex(chunks, doneSet);
    const maxUnlockedAyah = chunks[maxIdx]?.end ?? selectedDayPlan.surah.ayahCount;
    if (selectedDayPlan.rangeStart > maxUnlockedAyah) {
      return {
        locked: true,
        requiredLabel: chunks[maxIdx]?.label || 'Ayat 1–10',
      };
    }
    return { locked: false, requiredLabel: '' };
  }, [selectedDayPlan, progressRecords]);

  // Independent resume planner for each of the 4 mode cards
  const modeResumePlans = useMemo(() => {
    const anNaba = juz30Surahs[0]!;

    const buildForMode = (mode: LearningModeType, minSpan = 1) => {
      const modeRecords = progressRecords
        .filter((r) => r.mode === mode)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      let targetSurah: SurahMeta | undefined;
      let difficulty: SusunDifficulty = 1;

      if (modeRecords[0]) {
        const cand = SURAH_CATALOG.find((s) => s.number === modeRecords[0].surahNumber);
        if (cand) {
          const done = getCompletedAyahSet(progressRecords, cand.number, mode);
          if (done.size < cand.ayahCount) {
            targetSurah = cand;
            difficulty = modeRecords[0].difficulty;
          }
        }
      }

      if (!targetSurah) {
        for (const cand of juz30Surahs) {
          const done = getCompletedAyahSet(progressRecords, cand.number, mode);
          if (done.size < cand.ayahCount) {
            targetSurah = cand;
            break;
          }
        }
      }

      const finalSurah = targetSurah || anNaba;
      const doneSet = getCompletedAyahSet(progressRecords, finalSurah.number, mode);
      const range = pickNextUncompletedRange(finalSurah, doneSet, 5, minSpan);
      return {
        surah: finalSurah,
        difficulty,
        rangeStart: range.rangeStart,
        rangeEnd: range.rangeEnd,
      };
    };

    const susun = buildForMode('susun_ayat', 1);
    const sambung = buildForMode('sambung_ayat', 2);
    const tadabbur = buildForMode('tadabbur', 1);

    let tasmi = { ...susun, difficulty: 2 as SusunDifficulty };
    if (dailyStats.lastSession?.initialTasmiMode) {
      const tasmiSurah = SURAH_CATALOG.find(
        (s) => s.number === dailyStats.lastSession!.surahNumber
      );
      if (tasmiSurah) {
        const done = getCompletedAyahSet(progressRecords, tasmiSurah.number, 'susun_ayat');
        const range = pickNextUncompletedRange(tasmiSurah, done, 5, 1);
        tasmi = {
          surah: tasmiSurah,
          difficulty: dailyStats.lastSession.difficulty,
          rangeStart: range.rangeStart,
          rangeEnd: range.rangeEnd,
        };
      }
    }

    return { susun, sambung, tadabbur, tasmi };
  }, [progressRecords, juz30Surahs, dailyStats.lastSession]);

  const handleSelectDailyTarget = (target: 3 | 5 | 10) => {
    onUpdateProfile({
      dailyStats: {
        ...dailyStats,
        dailyTargetAyahs: target,
      },
    });
  };

  const handleSelectWeeklyTargetDays = (days: number) => {
    onUpdateProfile({
      dailyStats: {
        ...dailyStats,
        weeklyTargetDays: days,
      },
    });
    setEditingWeeklyTarget(false);
  };

  const handleSelectTargetSurah = (surahNumber: number) => {
    onUpdateProfile({
      dailyStats: {
        ...dailyStats,
        targetSurahNumber: surahNumber,
      },
    });
    setPickingTargetSurah(false);
  };

  const closeTargetModal = () => {
    setSelectedDayOffset(null);
    setPickingTargetSurah(false);
  };

  return (
    <div className="space-y-3">
      {/* Mobile-Only Compact Top Header */}
      <header className="flex md:hidden items-center justify-between gap-2">
        <div className="flex flex-col select-none leading-none">
          <div className="inline-flex items-center gap-1">
            <span className="text-[22px] font-black tracking-tight leading-none text-[#1E9E63]">
              HafidzQu
            </span>
            <span aria-hidden="true" className="text-amber-400 text-sm leading-none -mt-2">
              ✦
            </span>
          </div>
          <span className="text-[10.5px] font-bold tracking-tight text-slate-500 mt-0.5">
            Kunci Hafal Qur&apos;an
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMisiHarian}
            className="min-h-[32px] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 text-xs font-extrabold tabular-nums bg-[#FFF3E6] border border-[#F8C99B] text-orange-800 shadow-xs active:scale-95 transition-transform"
            aria-label={`Streak ${profile.streakDays} hari`}
          >
            <span aria-hidden="true">🔥</span>
            <span>{profile.streakDays} Hari</span>
          </button>

          <button
            type="button"
            onClick={onOpenMisiHarian}
            className="min-h-[32px] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 text-xs font-extrabold tabular-nums bg-[#FFF8DB] border border-[#F2D57E] text-amber-800 shadow-xs active:scale-95 transition-transform"
            aria-label={`Total ${profile.stars} bintang`}
          >
            <span aria-hidden="true">⭐</span>
            <span>{profile.stars}</span>
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative min-h-[32px] min-w-[32px] rounded-full flex items-center justify-center text-slate-600 hover:bg-[#E6F2F0] active:scale-95 transition-transform"
            aria-label="Notifikasi"
          >
            <Bell className="w-[19px] h-[19px]" />
            {dueMurajaahCount > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-[#F4F9F9]" />
            )}
          </button>
        </div>
      </header>

      {/* CLEAN SUNLIT ISLAMIC HERO BANNER — Side-by-Side Avatar + Translucent Glass Card at Bottom */}
      <section className="relative overflow-hidden rounded-3xl px-3.5 py-3 sm:px-5 sm:py-4 min-h-[146px] sm:min-h-[176px] flex flex-col justify-end shadow-[0_8px_24px_rgba(14,116,144,0.15)] border-2 border-[#BFE6DE] bg-gradient-to-b from-[#6ED0EC] to-[#8AD8A7]">
        <img
          src={islamicHeroBanner}
          alt="Ilustrasi masjid pagi cerah dengan lentera Islami"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
        />

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0E4A39]/42 via-[#0E4A39]/10 to-transparent pointer-events-none"
        />

        <div className="relative z-10 w-full flex items-center gap-2.5 sm:gap-3.5 pt-10 sm:pt-14">
          <button
            type="button"
            onClick={onOpenProfil}
            className="shrink-0 rounded-full active:scale-95 transition-transform focus:outline-none focus:ring-2 focus:ring-white shadow-md"
            aria-label="Atur foto dan nama profil"
            title="Ubah foto & nama di Profil"
          >
            <PlayerAvatar profile={profile} size={62} shape="circle" />
          </button>

          <div className="flex-1 min-w-0 backdrop-blur-sm rounded-2xl px-3 py-2 sm:px-3.5 sm:py-2.5 bg-white/45 border border-white/65 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[14.5px] sm:text-base font-black text-slate-900 leading-tight truncate drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)]">
                {profile.displayName}
              </p>
              <span className="px-2 py-0.5 rounded-full bg-[#1E9E63] text-white text-[10px] font-extrabold leading-none shrink-0 shadow-xs">
                Lv. {level}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10.5px] sm:text-[11px] font-extrabold text-slate-900 tabular-nums leading-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)]">
              <span className="truncate">{levelTitle}</span>
              <span className="text-[#0E5C37] shrink-0">
                Juz 30 · {modeProgress.juz30CompletedCount}/37 ({juz30Percent}%)
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 h-3.5 rounded-full bg-white/55 border border-white/65 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F97316] via-[#F59E0B] to-[#FACC15] transition-all duration-300"
                  style={{ width: `${xpPercent}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-slate-900 tabular-nums">
                  {xpInLevel} / 1000 XP
                </span>
              </div>
              <span aria-hidden="true" className="text-xs leading-none shrink-0">⭐</span>
            </div>
          </div>
        </div>
      </section>

      {/* ULTRA-SLIM TARGET HARIAN — Icon + Title + X/7 (pencil) + 7 date numbers only */}
      <section
        aria-label="Target harian"
        className="rounded-3xl px-3.5 py-2.5 bg-white border-2 border-[#DCEBE8] shadow-[0_2px_0_0_#D2E4E0] space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-[#E8F8F0] border border-[#BFEAD3] flex items-center justify-center shrink-0">
              <Target className="w-3.5 h-3.5 text-[#1E9E63]" />
            </div>
            <h2 className="text-[13.5px] font-black text-slate-900 leading-none truncate">
              Target Harian
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setEditingWeeklyTarget((v) => !v)}
            aria-label="Atur target hari per minggu"
            className="min-h-[26px] px-2.5 py-0.5 rounded-full bg-[#F2FAF7] hover:bg-[#E4F5EE] border border-[#CDE7DF] inline-flex items-center gap-1.5 text-[11.5px] font-black text-[#147A4B] tabular-nums transition-colors shrink-0"
          >
            <span>
              {Math.min(activeDaysLast7, weeklyTargetDays)}/{weeklyTargetDays}
            </span>
            <Pencil className="w-3 h-3 text-[#1E9E63]" />
          </button>
        </div>

        {/* Inline compact weekly frequency picker (opens only when pencil is clicked) */}
        {editingWeeklyTarget && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-2xl bg-[#F4FBF8] border border-[#D4ECE2]">
            <span className="text-[11px] font-extrabold text-slate-600 shrink-0">
              Hari/minggu:
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                const active = weeklyTargetDays === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleSelectWeeklyTargetDays(d)}
                    className={`w-7 h-7 rounded-full text-[11px] font-black tabular-nums transition-colors ${
                      active
                        ? 'bg-[#1E9E63] text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-[#D8EAE4] hover:border-[#1E9E63]'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Ultra-Compact 7-Date Strip (Date Numbers Only, Today First on the Left) */}
        <div className="grid grid-cols-7 gap-1.5">
          {upcomingDays.map((day) => {
            const done = activeDateSet.has(day.dateStr);
            const isSelected = selectedDayOffset === day.offset;
            return (
              <button
                key={day.dateStr}
                type="button"
                onClick={() => {
                  setPickingTargetSurah(false);
                  setSelectedDayOffset(day.offset);
                }}
                aria-label={`Buka panduan target ${day.fullDateLabel}`}
                className={`h-8 rounded-xl border flex items-center justify-center text-xs font-black tabular-nums transition-all active:scale-95 ${
                  done
                    ? 'bg-[#1E9E63] border-[#15804E] text-white shadow-xs'
                    : day.isToday
                    ? 'bg-[#EBFBF3] border-[#22A96B] text-[#147A4B] ring-1 ring-[#34C77B]/30'
                    : isSelected
                    ? 'bg-[#F0FBF5] border-[#78D8A8] text-[#147A4B]'
                    : 'bg-[#F8FCFB] border-[#E7F2EF] text-slate-600 hover:border-[#B6DFCD]'
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : day.dayNumber}
              </button>
            );
          })}
        </div>
      </section>

      {/* 4-MODE GAME GRID — Compact on mobile so all 4 fit without scrolling */}
      <section aria-label="Menu mode permainan" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() =>
            onQuickPlay({
              surah: modeResumePlans.susun.surah,
              mode: 'susun_ayat',
              difficulty: modeResumePlans.susun.difficulty,
              rangeStart: modeResumePlans.susun.rangeStart,
              rangeEnd: modeResumePlans.susun.rangeEnd,
            })
          }
          className="rounded-2xl p-3 sm:p-4 bg-gradient-to-b from-[#FFF3F0] to-[#FFE1DA] border-2 border-[#EE7B6D] border-b-4 border-b-[#D9594A] shadow-[0_4px_10px_rgba(217,89,74,0.12)] active:translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-between gap-2 min-h-[100px] sm:min-h-[114px]"
        >
          <div className="flex items-center gap-2 w-full">
            <PuzzleCardIcon />
            <div className="text-left min-w-0">
              <h2 className="text-[14.5px] font-black text-slate-900 leading-tight">
                Susun Ayat
              </h2>
              <p className="text-[10.5px] font-bold text-rose-900/75 truncate">
                {modeResumePlans.susun.surah.nameLatin} ·{' '}
                {modeResumePlans.susun.rangeStart}–{modeResumePlans.susun.rangeEnd}
              </p>
            </div>
          </div>
          <span className="px-3 py-0.5 rounded-full bg-[#E85C4A] text-white text-[10.5px] font-extrabold tabular-nums whitespace-nowrap shadow-xs">
            {modeProgress.susunCount}/37 Juz 30
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isApprovedAccount) {
              onOpenProfil?.();
              return;
            }
            onQuickPlay({
              surah: modeResumePlans.sambung.surah,
              mode: 'sambung_ayat',
              difficulty: modeResumePlans.sambung.difficulty,
              rangeStart: modeResumePlans.sambung.rangeStart,
              rangeEnd: modeResumePlans.sambung.rangeEnd,
            });
          }}
          className="rounded-2xl p-3 sm:p-4 bg-gradient-to-b from-[#ECFAFF] to-[#D4EFFB] border-2 border-[#4EB7DF] border-b-4 border-b-[#2B94BE] shadow-[0_4px_10px_rgba(43,148,190,0.12)] active:translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-between gap-2 min-h-[100px] sm:min-h-[114px]"
        >
          <div className="flex items-center gap-2 w-full">
            <SambungCardIcon />
            <div className="text-left min-w-0">
              <h2 className="text-[14.5px] font-black text-slate-900 leading-tight">
                Sambung Ayat
              </h2>
              <p className="text-[10.5px] font-bold text-sky-900/75 truncate">
                {isApprovedAccount
                  ? `${modeResumePlans.sambung.surah.nameLatin} · ${modeResumePlans.sambung.rangeStart}–${modeResumePlans.sambung.rangeEnd}`
                  : accountStatus === 'pending'
                  ? 'Menunggu admin'
                  : 'Akun terdaftar'}
              </p>
            </div>
          </div>
          <span className="px-3 py-0.5 rounded-full bg-[#369EC7] text-white text-[10.5px] font-extrabold tabular-nums whitespace-nowrap shadow-xs inline-flex items-center gap-1">
            {!isApprovedAccount ? (
              <>
                <Lock className="w-3 h-3" />
                <span>{accountStatus === 'pending' ? 'Menunggu' : 'Terkunci'}</span>
              </>
            ) : (
              `${modeProgress.sambungCount}/37 Juz 30`
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isApprovedAccount) {
              onOpenProfil?.();
              return;
            }
            onQuickPlay({
              surah: modeResumePlans.tadabbur.surah,
              mode: 'tadabbur',
              difficulty: modeResumePlans.tadabbur.difficulty,
              rangeStart: modeResumePlans.tadabbur.rangeStart,
              rangeEnd: modeResumePlans.tadabbur.rangeEnd,
            });
          }}
          className="rounded-2xl p-3 sm:p-4 bg-gradient-to-b from-[#FFF9E6] to-[#FFEDC0] border-2 border-[#E9B545] border-b-4 border-b-[#CC911A] shadow-[0_4px_10px_rgba(204,145,26,0.12)] active:translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-between gap-2 min-h-[100px] sm:min-h-[114px]"
        >
          <div className="flex items-center gap-2 w-full">
            <ScrollCardIcon />
            <div className="text-left min-w-0">
              <h2 className="text-[14.5px] font-black text-slate-900 leading-tight">
                Susun Arti
              </h2>
              <p className="text-[10.5px] font-bold text-amber-900/75 truncate">
                {isApprovedAccount
                  ? `${modeResumePlans.tadabbur.surah.nameLatin} · ${modeResumePlans.tadabbur.rangeStart}–${modeResumePlans.tadabbur.rangeEnd}`
                  : accountStatus === 'pending'
                  ? 'Menunggu admin'
                  : 'Akun terdaftar'}
              </p>
            </div>
          </div>
          <span className="px-3 py-0.5 rounded-full bg-[#DA9924] text-white text-[10.5px] font-extrabold tabular-nums whitespace-nowrap shadow-xs inline-flex items-center gap-1">
            {!isApprovedAccount ? (
              <>
                <Lock className="w-3 h-3" />
                <span>{accountStatus === 'pending' ? 'Menunggu' : 'Terkunci'}</span>
              </>
            ) : (
              `${modeProgress.tadabburCount}/37 Juz 30`
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isApprovedAccount) {
              onOpenProfil?.();
              return;
            }
            onQuickPlay({
              surah: modeResumePlans.tasmi.surah,
              mode: 'susun_ayat',
              difficulty: modeResumePlans.tasmi.difficulty,
              rangeStart: modeResumePlans.tasmi.rangeStart,
              rangeEnd: modeResumePlans.tasmi.rangeEnd,
              initialTasmiMode: true,
            });
          }}
          className="rounded-2xl p-3 sm:p-4 bg-gradient-to-b from-[#F5EEFF] to-[#E8DBFC] border-2 border-[#9B72DF] border-b-4 border-b-[#784EC2] shadow-[0_4px_10px_rgba(120,78,194,0.12)] active:translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-between gap-2 min-h-[100px] sm:min-h-[114px]"
        >
          <div className="flex items-center gap-2 w-full">
            <MicCardIcon />
            <div className="text-left min-w-0">
              <h2 className="text-[14.5px] font-black text-slate-900 leading-tight">
                Tasmi&apos; AI
              </h2>
              <p className="text-[10.5px] font-bold text-purple-900/75 truncate">
                {isApprovedAccount
                  ? `${modeResumePlans.tasmi.surah.nameLatin} · ${modeResumePlans.tasmi.rangeStart}–${modeResumePlans.tasmi.rangeEnd}`
                  : 'Akun disetujui'}
              </p>
            </div>
          </div>
          <span className="px-3 py-0.5 rounded-full bg-[#7F54C7] text-white text-[10.5px] font-extrabold tabular-nums whitespace-nowrap shadow-xs inline-flex items-center gap-1">
            {!isApprovedAccount ? (
              <>
                <Lock className="w-3 h-3" />
                <span>{accountStatus === 'pending' ? 'Menunggu' : 'Terkunci'}</span>
              </>
            ) : profile.wordsMastered > 0 ? (
              `${profile.wordsMastered} Kata`
            ) : (
              `QS. ${modeResumePlans.tasmi.surah.nameLatin}`
            )}
          </span>
        </button>
      </section>

      {/* FLOATING DAILY TARGET GUIDE CARD (Opens when tapping a date tile) */}
      {selectedDayItem && selectedDayPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Panduan target hafalan"
          onClick={closeTargetModal}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white border-2 border-[#CDE7DF] shadow-[0_20px_48px_rgba(15,23,42,0.22)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[#E8F8F0] border border-[#BFEAD3] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4 text-[#1E9E63]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#16794B] leading-none">
                    {selectedDayItem.isToday
                      ? 'Hari Ini'
                      : selectedDayItem.offset === 1
                      ? 'Besok'
                      : `${selectedDayItem.offset} Hari Lagi`}
                  </p>
                  <h3 className="text-base font-black text-slate-900 leading-tight truncate mt-0.5">
                    {selectedDayItem.fullDateLabel}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={closeTargetModal}
                aria-label="Tutup panduan target"
                className="w-9 h-9 rounded-full bg-[#F1F7F6] hover:bg-[#E2EFEA] text-slate-600 flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Target Amount Switcher */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-600">Target per hari</span>
              <div
                className="inline-flex items-center gap-1 p-1 rounded-full bg-[#EFF7F5] border border-[#D8EAE6]"
                role="group"
                aria-label="Pilih target ayat harian"
              >
                {([3, 5, 10] as const).map((val) => {
                  const active = dailyTargetAyahs === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleSelectDailyTarget(val)}
                      className={`min-h-[30px] px-3 rounded-full text-[11.5px] font-extrabold tabular-nums transition-colors ${
                        active
                          ? 'bg-[#1E9E63] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {val} Ayat
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Guided Plan Content Box */}
            <div className="rounded-2xl p-4 bg-[#F2FBF7] border border-[#CBEAD9] space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold text-[#16794B]">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {selectedDayItem.isToday
                        ? dailyTargetReached
                          ? 'Target Hari Ini Selesai'
                          : 'Panduan Hari Ini'
                        : 'Rencana Hafalan'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickingTargetSurah((v) => !v)}
                    className="text-[11.5px] text-[#188652] hover:text-[#126B40] font-extrabold underline underline-offset-2"
                  >
                    {pickingTargetSurah ? 'Tutup' : 'Ganti Surah'}
                  </button>
                </div>

                <p className="text-base font-black text-slate-900 leading-snug">
                  QS. {selectedDayPlan.surah.nameLatin} ·{' '}
                  {formatAyahRange(selectedDayPlan.rangeStart, selectedDayPlan.rangeEnd)}
                </p>

                <p className="text-xs font-bold text-slate-600 tabular-nums">
                  {selectedDayPlan.completedCount}/{selectedDayPlan.surah.ayahCount} ayat selesai ·
                  Estimasi {selectedDayPlan.estDaysLeft} hari lagi
                </p>
              </div>

              {pickingTargetSurah && (
                <select
                  aria-label="Pilih surah fokus target harian"
                  value={focusSurah.number}
                  onChange={(e) => handleSelectTargetSurah(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white border-2 border-[#C8E4DC] text-xs font-bold text-slate-800 focus:outline-none focus:border-[#1E9E63]"
                >
                  {selectableSurahs.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.nameLatin} ({s.ayahCount} ayat · Juz {s.juz})
                    </option>
                  ))}
                </select>
              )}

              {selectedDayPlanLock.locked ? (
                <div className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-100 border-2 border-slate-200 text-slate-600 text-xs font-extrabold inline-flex items-center justify-center gap-2 text-center">
                  <Lock className="w-4 h-4 shrink-0 text-slate-500" />
                  <span>Tuntaskan {selectedDayPlanLock.requiredLabel} dulu untuk membuka bagian ini</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const plan = selectedDayPlan;
                    closeTargetModal();
                    onQuickPlay({
                      surah: plan.surah,
                      mode: 'susun_ayat',
                      difficulty: 1,
                      rangeStart: plan.rangeStart,
                      rangeEnd: plan.rangeEnd,
                    });
                  }}
                  className="w-full min-h-[46px] px-4 py-2 rounded-2xl bg-gradient-to-b from-[#34C77B] via-[#24B068] to-[#1A9354] border-2 border-[#7CEFB3]/60 border-b-4 border-b-[#116E3D] text-white text-sm font-black inline-flex items-center justify-center gap-2 active:translate-y-0.5 transition-all"
                >
                  <Play className="w-4 h-4 fill-white text-white shrink-0" />
                  <span>
                    {selectedDayItem.isToday
                      ? dailyTargetReached
                        ? 'Lanjut Latihan'
                        : ayahsToday > 0
                        ? 'Lanjut Target'
                        : 'Mulai Target'
                      : 'Mulai Lebih Awal'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
