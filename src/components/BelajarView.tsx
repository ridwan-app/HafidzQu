import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  HelpCircle,
  Layers,
  Lock,
  Mic,
  Play,
  Search,
  Sparkles,
  Star,
  Unlock,
  X,
} from 'lucide-react';
import {
  AccountApprovalStatus,
  LearningModeType,
  LevelProgressRecord,
  SurahMeta,
  SusunDifficulty,
  UserProfile,
} from '../types';
import { SURAH_CATALOG, isSurahUnlocked } from '../data/surahCatalog';
import { getArabicFontClass, getThemeClasses } from '../utils/themeTokens';
import {
  buildChunksForSurah,
  getMaxUnlockedChunkIndex,
  getSusunCompletedAyahSet,
  isChunkCompleted,
} from '../utils/ayahChunks';
import { PlayerAvatar } from './PlayerAvatar';

interface BelajarViewProps {
  profile: UserProfile;
  progressRecords: LevelProgressRecord[];
  cachedSurahs: number[];
  isApprovedAccount: boolean;
  accountStatus: AccountApprovalStatus;
  onUnlockAllJuz: () => void;
  onGoToProfil: () => void;
  onLaunchSession: (config: {
    surah: SurahMeta;
    mode: LearningModeType;
    difficulty: SusunDifficulty;
    rangeStart: number;
    rangeEnd: number;
    initialTasmiMode?: boolean;
  }) => void;
}

type JuzFilter = 'juz30' | 'juz29' | 'all';
type CardVariant = 'done' | 'progress' | 'open' | 'locked';

const MiniTrophyIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0 drop-shadow-xs" aria-hidden="true">
    <path d="M10 7h16v8a8 8 0 0 1-16 0V7Z" fill="#FACC15" stroke="#B45309" strokeWidth="1.8" />
    <path d="M10 10H6a3 3 0 0 0 3 6h1M26 10h4a3 3 0 0 1-3 6h-1" fill="none" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M18 23v5M13 28h10" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
    <rect x="11" y="28" width="14" height="3.5" rx="1.5" fill="#F59E0B" stroke="#B45309" strokeWidth="1.4" />
  </svg>
);

export const BelajarView: React.FC<BelajarViewProps> = ({
  profile,
  progressRecords,
  cachedSurahs,
  isApprovedAccount,
  accountStatus,
  onUnlockAllJuz,
  onGoToProfil,
  onLaunchSession,
}) => {
  const theme = getThemeClasses();
  const arabicFontClass = getArabicFontClass(profile.arabicFontFamily);

  const [juzFilter, setJuzFilter] = useState<JuzFilter>('juz30');
  const [searchQuery, setSearchQuery] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [selectedSurah, setSelectedSurah] = useState<SurahMeta | null>(null);
  const [chosenMode, setChosenMode] = useState<LearningModeType>('susun_ayat');
  const [launchWithTasmi, setLaunchWithTasmi] = useState(false);
  const [selectedChunkIdx, setSelectedChunkIdx] = useState(0);
  const [chunkLockHint, setChunkLockHint] = useState<string | null>(null);

  const cachedSet = useMemo(() => new Set(cachedSurahs), [cachedSurahs]);

  const surahProgressMap = useMemo(() => {
    const map = new Map<
      number,
      {
        bestStars: number;
        bestAcc: number;
        completedAyahs: number;
        completedSet: Set<number>;
        completed: boolean;
      }
    >();
    for (const r of progressRecords) {
      const prev = map.get(r.surahNumber);
      const mergedSet = new Set<number>(prev ? prev.completedSet : []);
      if (Array.isArray(r.completedAyahNumbers) && r.completedAyahNumbers.length > 0) {
        for (const n of r.completedAyahNumbers) mergedSet.add(n);
      } else {
        for (let i = 1; i <= r.completedAyahs; i++) mergedSet.add(i);
      }

      const surahTotal =
        SURAH_CATALOG.find((s) => s.number === r.surahNumber)?.ayahCount || r.totalAyahs;
      const completedAyahs = Math.min(surahTotal, mergedSet.size);
      const isFullyCompleted = completedAyahs >= surahTotal;

      if (!prev) {
        map.set(r.surahNumber, {
          bestStars: r.starsEarned,
          bestAcc: r.bestAccuracy,
          completedAyahs,
          completedSet: mergedSet,
          completed: isFullyCompleted,
        });
      } else {
        map.set(r.surahNumber, {
          bestStars: Math.max(prev.bestStars, r.starsEarned),
          bestAcc: Math.max(prev.bestAcc, r.bestAccuracy),
          completedAyahs,
          completedSet: mergedSet,
          completed: isFullyCompleted,
        });
      }
    }
    return map;
  }, [progressRecords]);

  // Base surah pool for the active Juz tab (used for both list & Juz progress tracker)
  const activeJuzPool = useMemo(() => {
    if (juzFilter === 'juz30') {
      return SURAH_CATALOG.filter((s) => s.juz === 30).sort((a, b) => a.number - b.number);
    }
    if (juzFilter === 'juz29') {
      return SURAH_CATALOG.filter((s) => s.juz === 29).sort((a, b) => a.number - b.number);
    }
    return SURAH_CATALOG;
  }, [juzFilter]);

  const surahList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return SURAH_CATALOG.filter(
        (s) =>
          s.nameLatin.toLowerCase().includes(q) ||
          s.meaningId.toLowerCase().includes(q) ||
          s.nameArabic.includes(q) ||
          String(s.number) === q
      );
    }
    return activeJuzPool;
  }, [activeJuzPool, searchQuery]);

  // Progress journey banner math
  const juzCompletedCount = useMemo(() => {
    let count = 0;
    for (const s of activeJuzPool) {
      if (surahProgressMap.get(s.number)?.completed) count++;
    }
    return count;
  }, [activeJuzPool, surahProgressMap]);

  const juzPercent =
    activeJuzPool.length > 0
      ? Math.round((juzCompletedCount / activeJuzPool.length) * 100)
      : 0;
  const xpInLevel = profile.xp % 1000;
  const trackProgressPct = Math.min(92, Math.max(10, juzPercent));

  const juzTitleLabel =
    juzFilter === 'juz30' ? 'Juz 30' : juzFilter === 'juz29' ? 'Juz 29' : 'Semua 30 Juz';

  const ayahChunks = useMemo(() => {
    if (!selectedSurah) return [];
    return buildChunksForSurah(selectedSurah);
  }, [selectedSurah]);

  const selectedSusunDoneSet = useMemo(() => {
    if (!selectedSurah) return new Set<number>();
    return getSusunCompletedAyahSet(progressRecords, selectedSurah.number);
  }, [selectedSurah, progressRecords]);

  const maxUnlockedSusunChunkIdx = useMemo(
    () => getMaxUnlockedChunkIndex(ayahChunks, selectedSusunDoneSet),
    [ayahChunks, selectedSusunDoneSet]
  );

  const isSelectedModeLocked =
    !isApprovedAccount && (chosenMode !== 'susun_ayat' || launchWithTasmi);

  const FULL_SURAH_CHUNK_IDX = -1;

  const handleOpenSurah = (surah: SurahMeta) => {
    const chunks = buildChunksForSurah(surah);
    const susunDoneSet = getSusunCompletedAyahSet(progressRecords, surah.number);
    const maxUnlockedIdx = getMaxUnlockedChunkIndex(chunks, susunDoneSet);
    let initialChunk = 0;
    if (chunks.length > 1 && susunDoneSet.size >= surah.ayahCount) {
      initialChunk = FULL_SURAH_CHUNK_IDX;
    } else if (susunDoneSet.size > 0 && susunDoneSet.size < surah.ayahCount) {
      const firstIncompleteIdx = chunks.findIndex((c) => !isChunkCompleted(c, susunDoneSet));
      if (firstIncompleteIdx >= 0) {
        initialChunk = Math.min(firstIncompleteIdx, maxUnlockedIdx);
      }
    }
    setSelectedSurah(surah);
    setSelectedChunkIdx(initialChunk);
    setChosenMode('susun_ayat');
    setLaunchWithTasmi(false);
    setChunkLockHint(null);
  };

  const handleConfirmLaunch = () => {
    if (!selectedSurah) return;
    if (isSelectedModeLocked) {
      setSelectedSurah(null);
      onGoToProfil();
      return;
    }
    const isFullSurah = selectedChunkIdx === FULL_SURAH_CHUNK_IDX;
    const isSequentialSusun = chosenMode === 'susun_ayat' && !launchWithTasmi;
    const safeChunkIdx = isSequentialSusun
      ? Math.min(selectedChunkIdx, maxUnlockedSusunChunkIdx)
      : selectedChunkIdx;
    const chunk = isFullSurah
      ? { start: 1, end: selectedSurah.ayahCount }
      : ayahChunks[safeChunkIdx] || {
          start: 1,
          end: selectedSurah.ayahCount,
        };
    const surahToRun = selectedSurah;
    setSelectedSurah(null);
    onLaunchSession({
      surah: surahToRun,
      mode: chosenMode,
      difficulty: launchWithTasmi ? 2 : 1,
      rangeStart: chunk.start,
      rangeEnd: chunk.end,
      initialTasmiMode: chosenMode === 'susun_ayat' && launchWithTasmi,
    });
  };

  return (
    <div className="space-y-3.5">
      {/* Responsive Header: Full brand+stats on mobile, clean section title + help on desktop */}
      <header className="flex items-center justify-between gap-2 pt-0.5">
        <div>
          <div className="inline-flex md:hidden items-center gap-1">
            <span className="text-[24px] font-black tracking-tight leading-none text-[#1E9E63]">
              HafidzQu
            </span>
            <span aria-hidden="true" className="text-amber-400 text-sm leading-none -mt-2">
              ✦
            </span>
          </div>
          <h1 className="hidden md:block text-2xl font-black tracking-tight text-[#1E8E5A]">
            Pilih Surah • {juzTitleLabel}
          </h1>
          <p className="md:hidden text-xs font-bold text-slate-500 mt-0.5">
            Pilih Surah • {juzTitleLabel}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="md:hidden min-h-[34px] px-2.5 py-1 rounded-full inline-flex items-center gap-1 text-xs font-extrabold tabular-nums bg-[#FFF3E6] border border-[#F8C99B] text-orange-800 shadow-xs">
            <span aria-hidden="true">🔥</span>
            <span>{profile.streakDays} Hari</span>
          </span>

          <span className="md:hidden min-h-[34px] px-2.5 py-1 rounded-full inline-flex items-center gap-1 text-xs font-extrabold tabular-nums bg-[#FFF8DB] border border-[#F2D57E] text-amber-800 shadow-xs">
            <span aria-hidden="true">⭐</span>
            <span>{profile.stars}</span>
          </span>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="min-h-[36px] min-w-[36px] px-2.5 rounded-full inline-flex items-center justify-center gap-1.5 text-slate-600 hover:bg-[#E6F2F0] active:scale-95 transition-transform"
            aria-label="Panduan latihan surah"
          >
            <HelpCircle className="w-5 h-5" />
            <span className="hidden md:inline text-xs font-extrabold">Panduan</span>
          </button>
        </div>
      </header>

      {/* 3-Tab Rounded Pill Switcher matching Reference */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#E9F2F2] border border-[#D4E4E2]">
        <button
          type="button"
          onClick={() => setJuzFilter('juz30')}
          className={`min-h-[36px] px-2 py-1 text-[11.5px] font-extrabold rounded-full whitespace-nowrap transition-all ${
            juzFilter === 'juz30'
              ? 'bg-[#22A868] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Juz 30 (Amma)
        </button>
        <button
          type="button"
          onClick={() => setJuzFilter('juz29')}
          className={`min-h-[36px] px-2 py-1 text-[11.5px] font-extrabold rounded-full whitespace-nowrap transition-all ${
            juzFilter === 'juz29'
              ? 'bg-[#22A868] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Juz 29 (Tabarak)
        </button>
        <button
          type="button"
          onClick={() => setJuzFilter('all')}
          className={`min-h-[36px] px-2 py-1 text-[11.5px] font-extrabold rounded-full whitespace-nowrap transition-all ${
            juzFilter === 'all'
              ? 'bg-[#22A868] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Semua 30 Juz
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari surah (An-Naba, An-Nas...)"
          aria-label="Cari surah"
          className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm font-bold bg-white border-2 border-[#DCEBE8] focus:border-[#22A868] rounded-2xl text-slate-900 placeholder:text-slate-400 outline-none shadow-xs"
        />
      </div>

      {/* Juz Progress Journey Banner with PixelBot & Trophy */}
      {!searchQuery.trim() && (
        <section className="rounded-3xl p-4 bg-gradient-to-r from-[#E4FAEE] via-[#EEF9F7] to-[#E5F4FF] border-2 border-[#C8E9DF] shadow-[0_2px_0_0_#C5E4DA] space-y-2.5">
          <p className="text-[13.5px] font-black text-slate-900 tabular-nums">
            Progres {juzTitleLabel} • {juzCompletedCount} dari {activeJuzPool.length} Surah Selesai
          </p>

          {/* Animated Journey Track */}
          <div className="relative flex items-center gap-2 pt-3 pb-1">
            <div className="relative flex-1 h-2.5 rounded-full bg-white/80 border border-[#CFE4DF]">
              {/* Dashed remaining guide */}
              <div className="absolute inset-y-0 right-1 left-2 border-t-2 border-dashed border-slate-300/80 top-1/2 -translate-y-1/2" />
              {/* Filled green bar */}
              <div
                className="relative h-full rounded-full bg-gradient-to-r from-[#34C77B] to-[#1E9E63] transition-all duration-300"
                style={{ width: `${trackProgressPct}%` }}
              />
              {/* Player Avatar Marker riding the progress tip */}
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-300 pointer-events-none"
                style={{ left: `${trackProgressPct}%` }}
              >
                <PlayerAvatar profile={profile} size={32} shape="circle" />
              </div>
            </div>
            <MiniTrophyIcon />
          </div>

          <p className="text-xs font-extrabold text-slate-600 tabular-nums">
            {juzPercent}% Selesai • {xpInLevel} / 1000 XP
          </p>
        </section>
      )}

      {/* Unlock All 30 Juz or Account Approval Gate banner when viewing Juz 29 / All */}
      {!isApprovedAccount && (juzFilter === 'juz29' || juzFilter === 'all') && !searchQuery.trim() && (
        <div className="rounded-2xl p-3.5 bg-amber-50 border-2 border-amber-300 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-amber-950">
              {accountStatus === 'pending'
                ? 'Menunggu Persetujuan Admin'
                : 'Akses Tamu: Hanya Juz 30 Terbuka'}
            </p>
            <p className="text-[11px] font-semibold text-amber-900/90 mt-0.5">
              {accountStatus === 'pending'
                ? 'Setelah akun disetujui Admin, Juz 29 & seluruh 30 Juz otomatis dapat dibuka.'
                : 'Daftar akun & tunggu persetujuan Admin untuk membuka Juz 29 dan seluruh 30 Juz.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToProfil}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#1E9E63] hover:bg-[#168452] text-white text-xs font-black shrink-0"
          >
            {accountStatus === 'pending' ? 'Cek Status' : 'Daftar / Masuk'}
          </button>
        </div>
      )}

      {isApprovedAccount && !profile.allJuzUnlocked && juzFilter === 'all' && !searchQuery.trim() && (
        <button
          type="button"
          onClick={onUnlockAllJuz}
          className={`w-full min-h-[44px] px-4 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-2 ${theme.secondaryBtn}`}
        >
          <Unlock className="w-4 h-4 text-[#1E9E63]" />
          <span>Buka Semua 114 Surah (30 Juz)</span>
        </button>
      )}

      {/* Elegant 2-Column Compact Mushaf Tile Grid */}
      {surahList.length === 0 ? (
        <div className={`p-8 text-center space-y-1.5 ${theme.card}`}>
          <p className="text-sm font-black text-slate-900">
            Surah &ldquo;{searchQuery}&rdquo; tidak ditemukan.
          </p>
          <p className="text-xs font-semibold text-slate-500">
            Coba nama Latin, arti, atau nomor surah 1–114.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {surahList.map((surah) => {
            const unlocked = isApprovedAccount
              ? isSurahUnlocked(surah, profile.allJuzUnlocked)
              : surah.juz === 30;
            const prog = surahProgressMap.get(surah.number);
            const isCached = cachedSet.has(surah.number);

            const variant: CardVariant = !unlocked
              ? 'locked'
              : prog?.completed
              ? 'done'
              : prog && prog.completedAyahs > 0
              ? 'progress'
              : 'open';

            const completedCount = prog?.completedAyahs || 0;
            const completionPct = Math.round((completedCount / surah.ayahCount) * 100);
            const starsFilled = prog ? prog.bestStars : 0;

            const tileStyles: Record<CardVariant, string> = {
              done: 'bg-gradient-to-br from-[#EEFCF4] to-white border-[#5CC991] border-b-[#34A86D] hover:border-[#249B5F] shadow-[0_6px_16px_rgba(30,158,99,0.14)] hover:shadow-[0_8px_20px_rgba(30,158,99,0.18)]',
              progress:
                'bg-gradient-to-br from-[#FFFBF0] to-white border-[#EBB94E] border-b-[#D59A22] hover:border-[#C98B14] shadow-[0_6px_16px_rgba(213,154,34,0.15)] hover:shadow-[0_8px_20px_rgba(213,154,34,0.2)]',
              open: 'bg-white border-[#B9DDD6] border-b-[#92C8BE] hover:border-[#49B282] hover:bg-[#FAFDFC] shadow-[0_5px_14px_rgba(15,23,42,0.08)] hover:shadow-[0_8px_18px_rgba(30,158,99,0.13)]',
              locked:
                'bg-[#F4F7F9] border-[#CBD7DF] border-b-[#B4C4CE] shadow-[0_4px_10px_rgba(15,23,42,0.06)] opacity-85',
            };

            const numStyles: Record<CardVariant, string> = {
              done: 'bg-[#DFF8EB] text-[#146D41]',
              progress: 'bg-[#FEF3CE] text-[#9A6008]',
              open: 'bg-[#E6F5F0] text-[#1E6B52]',
              locked: 'bg-[#E6ECEF] text-slate-500',
            };

            const barFillStyles: Record<CardVariant, string> = {
              done: 'bg-[#1E9E63]',
              progress: 'bg-[#E89D1E]',
              open: 'bg-transparent',
              locked: 'bg-transparent',
            };

            const showJuzMeta = juzFilter === 'all' || Boolean(searchQuery.trim());

            return (
              <button
                key={surah.number}
                type="button"
                onClick={() => {
                  if (unlocked) {
                    handleOpenSurah(surah);
                  } else if (isApprovedAccount) {
                    onUnlockAllJuz();
                  } else {
                    onGoToProfil();
                  }
                }}
                className={`group w-full min-h-[116px] p-3.5 rounded-2xl border-2 border-b-[3.5px] text-left flex flex-col justify-between gap-2.5 active:translate-y-0.5 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E9E63] ${tileStyles[variant]}`}
              >
                {/* Top Row: Quiet Number Index + Elegant Arabic Calligraphy */}
                <div className="flex items-start justify-between gap-1.5 w-full">
                  <span
                    className={`min-w-[26px] h-[24px] px-1.5 rounded-lg inline-flex items-center justify-center text-[11px] font-black tabular-nums leading-none shrink-0 ${numStyles[variant]}`}
                  >
                    {surah.number}
                  </span>

                  <div className="flex items-center gap-1 min-w-0">
                    {variant === 'locked' && (
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span
                      dir="rtl"
                      className={`${arabicFontClass} text-[21px] leading-none truncate ${
                        variant === 'locked' ? 'text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      {surah.nameArabic}
                    </span>
                  </div>
                </div>

                {/* Middle: Crisp Latin Title + Quiet Ayah Count */}
                <div className="min-w-0 space-y-0.5">
                  <h2
                    className={`text-[13.5px] font-black leading-tight truncate ${
                      variant === 'locked' ? 'text-slate-500' : 'text-slate-900'
                    }`}
                  >
                    {surah.nameLatin}
                  </h2>
                  <p className="text-[11px] font-bold text-slate-500 truncate tabular-nums">
                    {surah.ayahCount} ayat
                    {showJuzMeta ? ` · Juz ${surah.juz}` : ''}
                    {isCached && unlocked ? ' · Offline' : ''}
                  </p>
                </div>

                {/* Bottom: Slim Progress Bar + Concise Status */}
                <div className="space-y-1.5 w-full pt-0.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-200/75 overflow-hidden">
                    {variant !== 'locked' && completedCount > 0 && (
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barFillStyles[variant]}`}
                        style={{ width: `${Math.max(8, completionPct)}%` }}
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1 text-[10.5px] leading-none tabular-nums">
                    {variant === 'locked' ? (
                      <span className="font-bold text-slate-400 truncate">
                        {isApprovedAccount ? 'Ketuk untuk buka' : 'Khusus akun'}
                      </span>
                    ) : variant === 'done' ? (
                      <>
                        <span className="font-extrabold text-[#15804D] inline-flex items-center gap-0.5">
                          <Check className="w-3 h-3 stroke-[3]" />
                          <span>Hafal</span>
                        </span>
                        <span className="inline-flex items-center gap-0.5 shrink-0">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className={`w-2.5 h-2.5 ${
                                s <= starsFilled
                                  ? 'text-amber-400 fill-amber-400'
                                  : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </span>
                      </>
                    ) : variant === 'progress' ? (
                      <>
                        <span className="font-extrabold text-amber-700">
                          {completedCount}/{surah.ayahCount} ayat
                        </span>
                        <span className="font-black text-amber-700">{completionPct}%</span>
                      </>
                    ) : (
                      <span className="font-bold text-slate-400">
                        0/{surah.ayahCount} ayat
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Quick Help Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl p-5 space-y-3 bg-white border-2 border-[#DCEBE8] text-slate-900 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">Alur Latihan Surah</h3>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center hover:bg-slate-100"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs font-bold text-slate-600">
              <li>• <strong className="text-slate-900">Susun Ayat:</strong> hafalan urutan kata per ayat.</li>
              <li>• <strong className="text-slate-900">Sambung Ayat:</strong> melatih urutan antar-ayat.</li>
              <li>• <strong className="text-slate-900">Susun Arti:</strong> memahami makna &amp; kosakata.</li>
              <li>• <strong className="text-slate-900">Tasmi&apos; AI:</strong> setor bacaan langsung via suara.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Surah Launch Bottom Sheet (Mobile) / Centered Dialog (Tablet & Desktop) */}
      {selectedSurah && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-xs md:p-4"
          onClick={() => setSelectedSurah(null)}
        >
          <div
            className={`w-full max-w-md md:max-w-lg rounded-t-3xl md:rounded-3xl p-5 space-y-4 max-h-[88dvh] overflow-y-auto ${theme.card}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[#188652]">
                  QS. {selectedSurah.number} · Juz {selectedSurah.juz} · {selectedSurah.ayahCount} Ayat
                </p>
                <h2 className="text-lg font-black mt-0.5 text-slate-900">
                  {selectedSurah.nameLatin}{' '}
                  <span className={`${arabicFontClass} text-xl font-normal ml-1`}>
                    ({selectedSurah.nameArabic})
                  </span>
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  {selectedSurah.meaningId} · {selectedSurah.revelationType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSurah(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100"
                aria-label="Tutup pilihan mode"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 4 Core Modes */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-slate-500">Pilih Mode Latihan</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  {
                    id: 'susun_ayat' as LearningModeType,
                    tasmi: false,
                    title: 'Susun Ayat',
                    desc: 'Hafalan per kata',
                    icon: Layers,
                  },
                  {
                    id: 'sambung_ayat' as LearningModeType,
                    tasmi: false,
                    title: 'Sambung Ayat',
                    desc: 'Urutan antar-ayat',
                    icon: Sparkles,
                  },
                  {
                    id: 'tadabbur' as LearningModeType,
                    tasmi: false,
                    title: 'Susun Arti',
                    desc: 'Makna & mufradat',
                    icon: BookOpen,
                  },
                  {
                    id: 'susun_ayat' as LearningModeType,
                    tasmi: true,
                    title: "Tasmi' AI",
                    desc: 'Setor suara',
                    icon: Mic,
                  },
                ].map((m) => {
                  const Icon = m.icon;
                  const lockedMode = !isApprovedAccount && (m.id !== 'susun_ayat' || m.tasmi);
                  const active = chosenMode === m.id && launchWithTasmi === m.tasmi;
                  return (
                    <button
                      key={`${m.id}-${m.tasmi}`}
                      type="button"
                      onClick={() => {
                        setChosenMode(m.id);
                        setLaunchWithTasmi(m.tasmi);
                        setChunkLockHint(null);
                        if (
                          m.id === 'susun_ayat' &&
                          !m.tasmi &&
                          selectedChunkIdx > maxUnlockedSusunChunkIdx
                        ) {
                          setSelectedChunkIdx(maxUnlockedSusunChunkIdx);
                        }
                      }}
                      className={`p-3 text-left flex items-center gap-2.5 transition-all ${
                        active ? theme.tileSelected : theme.tileBtn
                      } ${lockedMode ? 'opacity-80' : ''}`}
                    >
                      {lockedMode ? (
                        <Lock className="w-4 h-4 shrink-0 text-amber-600" />
                      ) : (
                        <Icon className="w-4 h-4 shrink-0 text-[#188652]" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{m.title}</p>
                        <p className="text-[11px] truncate text-slate-500">
                          {lockedMode
                            ? accountStatus === 'pending'
                              ? 'Menunggu admin'
                              : 'Daftar untuk buka'
                            : m.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {isSelectedModeLocked && (
                <p className="text-[11.5px] font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2">
                  {accountStatus === 'pending'
                    ? 'Mode ini akan terbuka otomatis setelah pendaftaran Anda disetujui Admin.'
                    : 'Mode tamu hanya dapat mencoba Susun Ayat. Daftar akun untuk membuka Sambung Ayat, Susun Arti, dan Tasmi\' AI.'}
                </p>
              )}
            </div>

            {/* Range Chunk Selector (Full Surah + Sequential Chunks) */}
            {ayahChunks.length > 1 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-slate-500">Rentang Ayat</p>
                  {chosenMode === 'susun_ayat' &&
                    !launchWithTasmi &&
                    maxUnlockedSusunChunkIdx < ayahChunks.length - 1 && (
                      <span className="text-[10.5px] font-bold text-slate-400">
                        Bertahap atau Full Surah
                      </span>
                    )}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-[168px] overflow-y-auto pr-0.5">
                  {(() => {
                    const isSequentialSusun = chosenMode === 'susun_ayat' && !launchWithTasmi;
                    const doneSet = isSequentialSusun
                      ? selectedSusunDoneSet
                      : surahProgressMap.get(selectedSurah.number)?.completedSet || new Set<number>();
                    const fullSurahDone =
                      doneSet.size >= selectedSurah.ayahCount && selectedSurah.ayahCount > 0;
                    const isFullSelected = selectedChunkIdx === FULL_SURAH_CHUNK_IDX;

                    return (
                      <button
                        type="button"
                        onClick={() => {
                          setChunkLockHint(null);
                          setSelectedChunkIdx(FULL_SURAH_CHUNK_IDX);
                        }}
                        className={`min-h-[36px] px-3 py-1 text-xs font-extrabold rounded-xl whitespace-nowrap inline-flex items-center gap-1 transition-colors ${
                          isFullSelected
                            ? theme.tileSelected
                            : 'bg-[#ECF9F2] hover:bg-[#DFF4E9] text-[#146D40] border-2 border-[#A8E2C3]'
                        }`}
                      >
                        {fullSurahDone ? (
                          <Check className="w-3.5 h-3.5 text-[#1E9E63] shrink-0" />
                        ) : (
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>Full Surah (1–{selectedSurah.ayahCount})</span>
                      </button>
                    );
                  })()}

                  {ayahChunks.map((chunk, idx) => {
                    const isSequentialSusun = chosenMode === 'susun_ayat' && !launchWithTasmi;
                    const isLockedChunk =
                      isSequentialSusun && idx > maxUnlockedSusunChunkIdx;
                    const doneSet = isSequentialSusun
                      ? selectedSusunDoneSet
                      : surahProgressMap.get(selectedSurah.number)?.completedSet || new Set<number>();
                    const chunkDone = isChunkCompleted(chunk, doneSet);
                    const isSelected = selectedChunkIdx === idx && !isLockedChunk;

                    return (
                      <button
                        key={chunk.label}
                        type="button"
                        onClick={() => {
                          if (isLockedChunk) {
                            const reqChunk = ayahChunks[maxUnlockedSusunChunkIdx];
                            setChunkLockHint(
                              `Tuntaskan ${reqChunk?.label || 'rentang sebelumnya'} terlebih dahulu untuk membuka ${chunk.label}, atau pilih Full Surah jika sudah hafal.`
                            );
                            return;
                          }
                          setChunkLockHint(null);
                          setSelectedChunkIdx(idx);
                        }}
                        aria-disabled={isLockedChunk}
                        className={`min-h-[36px] px-2.5 py-1 text-xs font-bold rounded-xl whitespace-nowrap inline-flex items-center gap-1 transition-colors ${
                          isLockedChunk
                            ? 'bg-slate-100 text-slate-400 border-2 border-slate-200 cursor-not-allowed'
                            : isSelected
                            ? theme.tileSelected
                            : theme.tileBtn
                        }`}
                      >
                        {isLockedChunk ? (
                          <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                        ) : chunkDone ? (
                          <Check className="w-3.5 h-3.5 text-[#1E9E63] shrink-0" />
                        ) : null}
                        <span>{chunk.label}</span>
                      </button>
                    );
                  })}
                </div>
                {chunkLockHint && (
                  <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                    {chunkLockHint}
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmLaunch}
              className={`w-full min-h-[52px] text-sm font-black inline-flex items-center justify-center gap-2 ${theme.primaryBtn}`}
            >
              {isSelectedModeLocked ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>
                    {accountStatus === 'pending'
                      ? 'Cek Status Persetujuan di Profil'
                      : 'Daftar / Masuk di Profil'}
                  </span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Mulai Latihan</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
