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

/* Ornate scalloped Islamic Surah emblem (#78) matching the reference Surah cards */
const SurahNumberEmblem: React.FC<{ number: number; variant: CardVariant }> = ({
  number,
  variant,
}) => {
  const palette =
    variant === 'done'
      ? { bg: '#E3FAED', outer: '#32B771', inner: '#7CE0AA', text: '#136B3F' }
      : variant === 'progress'
      ? { bg: '#FFF5DB', outer: '#E5A122', inner: '#F7D27B', text: '#9A6208' }
      : variant === 'open'
      ? { bg: '#E4F4FF', outer: '#439EE0', inner: '#89C8F5', text: '#1A639B' }
      : { bg: '#EFF3F6', outer: '#9AA8B4', inner: '#C4CFD8', text: '#5B6874' };

  return (
    <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 56 56" className="w-12 h-12" aria-hidden="true">
        <path
          d="M28 4 L34 8 L42 8 L45 15 L51 20 L49 28 L51 36 L45 41 L42 48 L34 48 L28 52 L22 48 L14 48 L11 41 L5 36 L7 28 L5 20 L11 15 L14 8 L22 8 Z"
          fill={palette.bg}
          stroke={palette.outer}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M28 9 L33 12 L39 12 L41.5 17.5 L46 21.5 L44.5 28 L46 34.5 L41.5 38.5 L39 44 L33 44 L28 47 L23 44 L17 44 L14.5 38.5 L10 34.5 L11.5 28 L10 21.5 L14.5 17.5 L17 12 L23 12 Z"
          fill="none"
          stroke={palette.inner}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="absolute text-[12px] font-black tabular-nums leading-none"
        style={{ color: palette.text }}
      >
        #{number}
      </span>
    </div>
  );
};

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

  const buildChunksForSurah = (surah: SurahMeta) => {
    if (surah.ayahCount <= 12) {
      return [
        {
          label: `Semua Ayat (1–${surah.ayahCount})`,
          start: 1,
          end: surah.ayahCount,
        },
      ];
    }
    const chunks: Array<{ label: string; start: number; end: number }> = [];
    let start = 1;
    while (start <= surah.ayahCount) {
      let end = Math.min(surah.ayahCount, start + 9);
      // Merge trailing 1-ayah remainder (e.g. 21 -> 11..21, 111 -> 101..111) so Sambung Ayat always has >= 2 ayahs
      if (surah.ayahCount - end === 1) {
        end = surah.ayahCount;
      }
      chunks.push({ label: `Ayat ${start}–${end}`, start, end });
      start = end + 1;
    }
    return chunks;
  };

  const ayahChunks = useMemo(() => {
    if (!selectedSurah) return [];
    return buildChunksForSurah(selectedSurah);
  }, [selectedSurah]);

  const handleOpenSurah = (surah: SurahMeta) => {
    const chunks = buildChunksForSurah(surah);
    const doneSet = surahProgressMap.get(surah.number)?.completedSet;
    let initialChunk = 0;
    if (doneSet && doneSet.size > 0 && doneSet.size < surah.ayahCount) {
      const firstIncompleteIdx = chunks.findIndex((c) => {
        for (let n = c.start; n <= c.end; n++) {
          if (!doneSet.has(n)) return true;
        }
        return false;
      });
      if (firstIncompleteIdx >= 0) initialChunk = firstIncompleteIdx;
    }
    setSelectedSurah(surah);
    setSelectedChunkIdx(initialChunk);
    setChosenMode('susun_ayat');
    setLaunchWithTasmi(false);
  };

  const handleConfirmLaunch = () => {
    if (!selectedSurah) return;
    if (launchWithTasmi && !isApprovedAccount) {
      setSelectedSurah(null);
      onGoToProfil();
      return;
    }
    const chunk = ayahChunks[selectedChunkIdx] || {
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

      {/* Color-Coded Surah Cards */}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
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
            let nextAyahNumber = 1;
            if (prog?.completedSet && completedCount < surah.ayahCount) {
              for (let n = 1; n <= surah.ayahCount; n++) {
                if (!prog.completedSet.has(n)) {
                  nextAyahNumber = n;
                  break;
                }
              }
            }

            const cardStyles: Record<CardVariant, string> = {
              done: 'bg-gradient-to-r from-[#F2FDF6] to-[#FFFFFF] border-2 border-[#6ED4A0] border-b-4 border-b-[#46B87E]',
              progress:
                'bg-gradient-to-r from-[#FFFDF2] to-[#FFFFFF] border-2 border-[#F4C462] border-b-4 border-b-[#DFA02E]',
              open: 'bg-gradient-to-r from-[#F3FAFF] to-[#FFFFFF] border-2 border-[#7CC6F2] border-b-4 border-b-[#4CA6DF]',
              locked:
                'bg-gradient-to-r from-[#F4F7F9] to-[#FBFCFD] border-2 border-[#D2DCE2] border-b-4 border-b-[#B9C7D0] opacity-90',
            };

            const starsFilled = prog ? prog.bestStars : 0;

            return (
              <div
                key={surah.number}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (unlocked) {
                    handleOpenSurah(surah);
                  } else if (isApprovedAccount) {
                    onUnlockAllJuz();
                  } else {
                    onGoToProfil();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (unlocked) handleOpenSurah(surah);
                    else if (isApprovedAccount) onUnlockAllJuz();
                    else onGoToProfil();
                  }
                }}
                className={`w-full p-3.5 rounded-3xl cursor-pointer active:translate-y-0.5 transition-all ${cardStyles[variant]}`}
              >
                <div className="flex items-start gap-3">
                  {/* Ornate Scalloped Number Emblem */}
                  <SurahNumberEmblem number={surah.number} variant={variant} />

                  {/* Center Info + Right Arabic Calligraphy */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="text-[14.5px] font-black text-slate-900 leading-tight truncate">
                          {surah.number}. {surah.nameLatin}{' '}
                          <span className="font-bold text-slate-600">
                            ({surah.meaningId})
                          </span>
                        </h2>
                        <p className="text-[11.5px] font-bold text-slate-500 mt-0.5">
                          {surah.ayahCount} Ayat • Juz {surah.juz}
                          {isCached && unlocked ? ' • Offline' : ''}
                        </p>
                      </div>

                      <span
                        dir="rtl"
                        className={`${arabicFontClass} text-[24px] leading-none text-slate-900 shrink-0 pl-1`}
                      >
                        {surah.nameArabic}
                      </span>
                    </div>

                    {/* Bottom Status Row + Action Pill */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      {variant === 'locked' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-200/80 text-slate-600 text-[11px] font-extrabold">
                          <Lock className="w-3 h-3" />
                          <span>
                            {isApprovedAccount
                              ? 'Terkunci • Ketuk untuk buka'
                              : 'Khusus akun disetujui'}
                          </span>
                        </span>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            {/* 3 Stars */}
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              {[1, 2, 3].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= starsFilled
                                      ? 'text-amber-400 fill-amber-400'
                                      : 'text-slate-300'
                                  }`}
                                />
                              ))}
                            </span>

                            {variant === 'done' && (
                              <span className="text-[11px] font-extrabold text-[#15804D] tabular-nums">
                                100%
                              </span>
                            )}
                            {variant === 'progress' && (
                              <span className="text-[11px] font-extrabold text-amber-700 tabular-nums">
                                {completionPct}%
                              </span>
                            )}
                            {variant === 'open' && (
                              <span className="text-[11px] font-bold text-slate-500">
                                Belum Mulai
                              </span>
                            )}

                            {/* Concise Status Chip showing real X/Y Ayah progress */}
                            {variant === 'done' && (
                              <span className="px-2 py-0.5 rounded-full bg-[#DCF7E8] text-[#137444] text-[10.5px] font-extrabold whitespace-nowrap tabular-nums">
                                🎉 {surah.ayahCount}/{surah.ayahCount} Ayat
                              </span>
                            )}
                            {variant === 'progress' && (
                              <span className="px-2 py-0.5 rounded-full bg-[#FEF0C7] text-amber-800 text-[10.5px] font-extrabold whitespace-nowrap tabular-nums">
                                {completedCount}/{surah.ayahCount} Ayat
                              </span>
                            )}
                          </div>

                          {/* Tactile Action Button on Right */}
                          {variant === 'done' ? (
                            <span className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-[#2EBF73] to-[#1A9455] border-b-2 border-[#126C3D] text-white text-[11px] font-black whitespace-nowrap shrink-0 shadow-xs">
                              Latihan Lagi
                            </span>
                          ) : variant === 'progress' ? (
                            <span className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-[#FBBF24] to-[#E59315] border-b-2 border-[#B96F0A] text-white text-[11px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-xs">
                              <Play className="w-3 h-3 fill-white" />
                              <span>Lanjut (Ayat {nextAyahNumber})</span>
                            </span>
                          ) : (
                            <span className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-[#49AEEB] to-[#2989CC] border-b-2 border-[#1C679E] text-white text-[11px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-xs">
                              <Play className="w-3 h-3 fill-white" />
                              <span>Mulai • 0/{surah.ayahCount}</span>
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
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
                  const lockedTasmi = m.tasmi && !isApprovedAccount;
                  const active = chosenMode === m.id && launchWithTasmi === m.tasmi;
                  return (
                    <button
                      key={`${m.id}-${m.tasmi}`}
                      type="button"
                      onClick={() => {
                        setChosenMode(m.id);
                        setLaunchWithTasmi(m.tasmi);
                      }}
                      className={`p-3 text-left flex items-center gap-2.5 transition-all ${
                        active ? theme.tileSelected : theme.tileBtn
                      } ${lockedTasmi ? 'opacity-80' : ''}`}
                    >
                      {lockedTasmi ? (
                        <Lock className="w-4 h-4 shrink-0 text-amber-600" />
                      ) : (
                        <Icon className="w-4 h-4 shrink-0 text-[#188652]" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{m.title}</p>
                        <p className="text-[11px] truncate text-slate-500">
                          {lockedTasmi ? 'Khusus akun disetujui' : m.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {launchWithTasmi && !isApprovedAccount && (
                <p className="text-[11.5px] font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2">
                  {accountStatus === 'pending'
                    ? 'Tasmi\' AI akan aktif otomatis setelah pendaftaran Anda disetujui Admin.'
                    : 'Fitur Tasmi\' AI (Setor Suara) hanya tersedia untuk akun terdaftar yang sudah disetujui Admin.'}
                </p>
              )}
            </div>

            {/* Range Chunk Selector */}
            {ayahChunks.length > 1 && (
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-slate-500">Rentang Ayat</p>
                <div className="flex flex-wrap gap-1.5">
                  {ayahChunks.map((chunk, idx) => {
                    const doneSet = surahProgressMap.get(selectedSurah.number)?.completedSet;
                    let chunkDone = Boolean(doneSet && doneSet.size > 0);
                    if (chunkDone && doneSet) {
                      for (let n = chunk.start; n <= chunk.end; n++) {
                        if (!doneSet.has(n)) {
                          chunkDone = false;
                          break;
                        }
                      }
                    }
                    return (
                      <button
                        key={chunk.label}
                        type="button"
                        onClick={() => setSelectedChunkIdx(idx)}
                        className={`min-h-[36px] px-2.5 py-1 text-xs font-bold rounded-xl whitespace-nowrap inline-flex items-center gap-1 ${
                          selectedChunkIdx === idx ? theme.tileSelected : theme.tileBtn
                        }`}
                      >
                        {chunkDone && <Check className="w-3.5 h-3.5 text-[#1E9E63] shrink-0" />}
                        <span>{chunk.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmLaunch}
              className={`w-full min-h-[52px] text-sm font-black inline-flex items-center justify-center gap-2 ${theme.primaryBtn}`}
            >
              {launchWithTasmi && !isApprovedAccount ? (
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
