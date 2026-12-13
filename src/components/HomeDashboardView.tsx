import React, { useMemo } from 'react';
import { Bell, ChevronRight, Lock, Play } from 'lucide-react';
import {
  AccountApprovalStatus,
  LearningModeType,
  LevelProgressRecord,
  SurahMeta,
  SusunDifficulty,
  UserProfile,
} from '../types';
import { SURAH_CATALOG } from '../data/surahCatalog';
import { PlayerAvatar } from './PlayerAvatar';
import islamicHeroBanner from '../assets/images/islamic_hero_banner_1797086420465.jpg';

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

const CalendarCheckIcon: React.FC = () => (
  <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" aria-hidden="true">
    <rect x="5" y="7" width="26" height="26" rx="6" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.8" />
    <path d="M5 14h26" stroke="#D97706" strokeWidth="1.8" />
    <path d="M12 5v5M24 5v5" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M12 22l4 4 8-8" fill="none" stroke="#B45309" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="31" cy="31" r="7" fill="#16A34A" stroke="#FFFFFF" strokeWidth="2" />
    <path d="M28 31l2 2 4-4" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const SapphireGemIcon: React.FC = () => (
  <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" aria-hidden="true">
    <polygon points="20,4 34,12 34,28 20,36 6,28 6,12" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="1.8" strokeLinejoin="round" />
    <polygon points="20,9 29,14.5 29,25.5 20,31 11,25.5 11,14.5" fill="#93C5FD" />
    <polygon points="20,13 26,16.5 26,23.5 20,27 14,23.5 14,16.5" fill="#1D4ED8" />
  </svg>
);

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  profile,
  progressRecords,
  dueMurajaahCount,
  dailyMissionsDoneCount,
  liveLeagueRank,
  isApprovedAccount,
  accountStatus,
  onQuickPlay,
  onOpenMisiHarian,
  onOpenLigaMurajaah,
  onOpenProfil,
  onOpenNotifications,
}) => {
  const { level, xpInLevel, title: levelTitle } = getLevelInfo(profile.xp);

  // Per-mode dynamic completed Juz 30 surah counts (strictly capped to Juz 30 so X/37 never exceeds 37/37)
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

  // Smart "Lanjut Main" planner: continues from the first uncompleted ayah of the latest active surah,
  // or automatically advances to the next uncompleted Juz 30 surah once 100% done!
  const nextPlayPlan = useMemo(() => {
    const juz30Surahs = SURAH_CATALOG.filter((s) => s.juz === 30).sort(
      (a, b) => a.number - b.number
    );
    const anNaba = juz30Surahs[0]!;

    const getCompletedSetForSurah = (surahNumber: number): Set<number> => {
      const doneSet = new Set<number>();
      for (const rec of progressRecords) {
        if (rec.surahNumber !== surahNumber) continue;
        if (Array.isArray(rec.completedAyahNumbers) && rec.completedAyahNumbers.length > 0) {
          for (const n of rec.completedAyahNumbers) doneSet.add(n);
        } else {
          for (let i = 1; i <= rec.completedAyahs; i++) doneSet.add(i);
        }
      }
      return doneSet;
    };

    const pickNextRange = (surah: SurahMeta, doneSet: Set<number>) => {
      let start = 1;
      for (let n = 1; n <= surah.ayahCount; n++) {
        if (!doneSet.has(n)) {
          start = n;
          break;
        }
      }
      let end = Math.min(surah.ayahCount, start + 4);
      // Avoid leaving a tiny 1-ayah tail at the very end of the surah
      if (surah.ayahCount - end === 1) {
        end = surah.ayahCount;
      }
      return {
        surah,
        rangeStart: start,
        rangeEnd: end,
        completedCount: doneSet.size,
      };
    };

    if (progressRecords.length > 0) {
      const sorted = [...progressRecords].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      const latestSurah = SURAH_CATALOG.find((s) => s.number === sorted[0].surahNumber);
      if (latestSurah) {
        const latestDone = getCompletedSetForSurah(latestSurah.number);
        if (latestDone.size < latestSurah.ayahCount) {
          return pickNextRange(latestSurah, latestDone);
        }
      }

      // Latest surah is 100% done -> advance to next uncompleted Juz 30 surah
      for (const candidate of juz30Surahs) {
        const candDone = getCompletedSetForSurah(candidate.number);
        if (candDone.size < candidate.ayahCount) {
          return pickNextRange(candidate, candDone);
        }
      }
    }

    return pickNextRange(anNaba, getCompletedSetForSurah(anNaba.number));
  }, [progressRecords]);

  const activeSurah = nextPlayPlan.surah;
  const activeRangeStart = nextPlayPlan.rangeStart;
  const activeRangeEnd = nextPlayPlan.rangeEnd;
  const sambungRangeStart =
    activeRangeEnd - activeRangeStart < 1
      ? Math.max(1, activeRangeEnd - 1)
      : activeRangeStart;
  const sambungRangeEnd = Math.max(sambungRangeStart + 1, activeRangeEnd);

  return (
    <div className="space-y-4">
      {/* Mobile-Only Compact Top Header (Desktop/Tablet uses the sticky Top Bar) */}
      <header className="flex md:hidden items-center justify-between gap-2 pt-0.5">
        <div className="inline-flex items-center gap-1 select-none">
          <span className="text-[25px] font-black tracking-tight leading-none text-[#1E9E63]">
            HafidzQu
          </span>
          <span aria-hidden="true" className="text-amber-400 text-sm leading-none -mt-2">
            ✦
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMisiHarian}
            className="min-h-[34px] px-2.5 py-1 rounded-full inline-flex items-center gap-1 text-xs font-extrabold tabular-nums bg-[#FFF3E6] border border-[#F8C99B] text-orange-800 shadow-xs active:scale-95 transition-transform"
            aria-label={`Streak ${profile.streakDays} hari`}
          >
            <span aria-hidden="true">🔥</span>
            <span>{profile.streakDays} Hari</span>
          </button>

          <button
            type="button"
            onClick={onOpenMisiHarian}
            className="min-h-[34px] px-2.5 py-1 rounded-full inline-flex items-center gap-1 text-xs font-extrabold tabular-nums bg-[#FFF8DB] border border-[#F2D57E] text-amber-800 shadow-xs active:scale-95 transition-transform"
            aria-label={`Total ${profile.stars} bintang`}
          >
            <span aria-hidden="true">⭐</span>
            <span>{profile.stars}</span>
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative min-h-[34px] min-w-[34px] rounded-full flex items-center justify-center text-slate-600 hover:bg-[#E6F2F0] active:scale-95 transition-transform"
            aria-label="Notifikasi"
          >
            <Bell className="w-[20px] h-[20px]" />
            {dueMurajaahCount > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-[#F4F9F9]" />
            )}
          </button>
        </div>
      </header>

      {/* JOYFUL ISLAMIC SUNLIT HERO CARD (Responsive across Mobile, Tablet & Desktop) */}
      <section className="relative overflow-hidden rounded-3xl p-4 sm:p-5 md:p-6 min-h-[210px] md:min-h-[245px] flex flex-col justify-end shadow-[0_10px_28px_rgba(14,116,144,0.16)] border-2 border-[#BFE6DE] bg-gradient-to-b from-[#6ED0EC] to-[#8AD8A7]">
        {/* Illustrated Sunlit Mosque & Fanous Panorama Backdrop */}
        <img
          src={islamicHeroBanner}
          alt="Ilustrasi masjid pagi cerah dengan lentera Islami"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
        />

        {/* Soft contrast scrim preserving mosque domes above & crisp readability below */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0E4A39]/60 via-[#0E4A39]/18 to-transparent pointer-events-none"
        />

        {/* Responsive Hero Foreground: Stacked on Mobile, Side-by-Side on Tablet/Desktop */}
        <div className="relative z-10 mt-10 md:mt-16 flex flex-col md:flex-row md:items-end justify-between gap-3.5 md:gap-5">
          {/* Player Portrait + Frosted Identity & Progress Card */}
          <div className="flex items-center gap-3 flex-1 min-w-0 max-w-xl">
            <button
              type="button"
              onClick={onOpenProfil}
              className="shrink-0 rounded-full active:scale-95 transition-transform focus:outline-none focus:ring-2 focus:ring-white shadow-md"
              aria-label="Atur foto dan nama profil"
              title="Ubah foto & nama di Profil"
            >
              <PlayerAvatar profile={profile} size={74} shape="circle" />
            </button>

            <div className="flex-1 min-w-0 backdrop-blur-md rounded-2xl p-3 bg-white/90 border border-white shadow-sm space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[15px] sm:text-base font-black text-slate-900 leading-tight truncate">
                  {profile.displayName}
                </p>
                <span className="px-2 py-0.5 rounded-full bg-[#1E9E63] text-white text-[10px] font-extrabold leading-none shrink-0">
                  Lv. {level}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-slate-600 tabular-nums leading-none">
                <span className="truncate">{levelTitle}</span>
                <span className="text-[#188652] shrink-0">
                  Juz 30 · {modeProgress.juz30CompletedCount}/37 ({juz30Percent}%)
                </span>
              </div>

              {/* Compact Orange-Gold XP Bar */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 h-4 rounded-full bg-slate-200/90 overflow-hidden">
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

          {/* 3D Glossy Green Primary CTA */}
          <button
            type="button"
            onClick={() =>
              onQuickPlay({
                surah: activeSurah,
                mode: 'susun_ayat',
                difficulty: 1,
                rangeStart: activeRangeStart,
                rangeEnd: activeRangeEnd,
              })
            }
            className="w-full md:w-auto md:min-w-[248px] min-h-[54px] rounded-2xl bg-gradient-to-b from-[#34C77B] via-[#24B068] to-[#1A9354] border-2 border-[#7CEFB3]/65 border-b-4 border-b-[#116E3D] shadow-[0_6px_16px_rgba(17,110,61,0.34)] active:translate-y-1 active:border-b-2 transition-all px-4 py-2 flex items-center justify-center gap-2.5 text-white shrink-0"
          >
            <Play className="w-5 h-5 fill-white text-white shrink-0" />
            <div className="text-left leading-tight">
              <p className="text-[15.5px] font-black tracking-tight whitespace-nowrap">
                Lanjut Main: {activeSurah.nameLatin}
              </p>
              <p className="text-[11px] font-bold text-emerald-50/95 whitespace-nowrap">
                Ayat {activeRangeStart}–{activeRangeEnd} •{' '}
                {nextPlayPlan.completedCount > 0
                  ? `${nextPlayPlan.completedCount}/${activeSurah.ayahCount} Ayat`
                  : 'Level 1'}
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* RESPONSIVE 4-MODE GAME GRID (2x2 on Mobile, 4 Columns on Desktop) — 100% Dynamic Progress */}
      <section aria-label="Menu mode permainan" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() =>
            onQuickPlay({
              surah: activeSurah,
              mode: 'susun_ayat',
              difficulty: 1,
              rangeStart: activeRangeStart,
              rangeEnd: activeRangeEnd,
            })
          }
          className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-b from-[#FFF3F0] to-[#FFE1DA] border-2 border-[#EE7B6D] border-b-4 border-b-[#D9594A] shadow-[0_4px_10px_rgba(217,89,74,0.12)] active:translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-between gap-2.5 min-h-[118px]"
        >
          <div className="flex items-center gap-2.5 w-full">
            <PuzzleCardIcon />
            <div className="text-left min-w-0">
              <h2 className="text-[15px] font-black text-slate-900 leading-tight">
                Susun Ayat
              </h2>
              <p className="text-[10.5px] font-bold text-rose-900/70 truncate">
                Urutan per kata
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#E85C4A] text-white text-[11px] font-extrabold tabular-nums whitespace-nowrap shadow-xs">
            {modeProgress.susunCount}/37 Juz 30
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            onQuickPlay({
              surah: activeSurah,
              mode: 'sambung_ayat',
              difficulty: 1,
              rangeStart: sambungRangeStart,
              rangeEnd: Math.min(activeSurah.ayahCount, sambungRangeEnd),
            })
          }
          className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-b from-[#ECFAFF] to-[#D4EFFB] border-2 border-[#4EB7DF] border-b-4 border-b-[#2B94BE] shadow-[0_4px_10px_rgba(43,148,190,0.12)] active:translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-between gap-2.5 min-h-[118px]"
        >
          <div className="flex items-center gap-2.5 w-full">
            <SambungCardIcon />
            <div className="text-left min-w-0">
              <h2 className="text-[15px] font-black text-slate-900 leading-tight">
                Sambung Ayat
              </h2>
              <p className="text-[10.5px] font-bold text-sky-900/70 truncate">
                Lanjutan ayat
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#369EC7] text-white text-[11px] font-extrabold tabular-nums whitespace-nowrap shadow-xs">
            {modeProgress.sambungCount}/37 Juz 30
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            onQuickPlay({
              surah: activeSurah,
              mode: 'tadabbur',
              difficulty: 1,
              rangeStart: activeRangeStart,
              rangeEnd: activeRangeEnd,
            })
          }
          className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-b from-[#FFF9E6] to-[#FFEDC0] border-2 border-[#E9B545] border-b-4 border-b-[#CC911A] shadow-[0_4px_10px_rgba(204,145,26,0.12)] active:translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-between gap-2.5 min-h-[118px]"
        >
          <div className="flex items-center gap-2.5 w-full">
            <ScrollCardIcon />
            <div className="text-left min-w-0">
              <h2 className="text-[15px] font-black text-slate-900 leading-tight">
                Susun Arti
              </h2>
              <p className="text-[10.5px] font-bold text-amber-900/70 truncate">
                Makna &amp; mufradat
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#DA9924] text-white text-[11px] font-extrabold tabular-nums whitespace-nowrap shadow-xs">
            {modeProgress.tadabburCount}/37 Juz 30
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
              surah: activeSurah,
              mode: 'susun_ayat',
              difficulty: 2,
              rangeStart: activeRangeStart,
              rangeEnd: activeRangeEnd,
              initialTasmiMode: true,
            });
          }}
          className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-b from-[#F5EEFF] to-[#E8DBFC] border-2 border-[#9B72DF] border-b-4 border-b-[#784EC2] shadow-[0_4px_10px_rgba(120,78,194,0.12)] active:translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-between gap-2.5 min-h-[118px]"
        >
          <div className="flex items-center gap-2.5 w-full">
            <MicCardIcon />
            <div className="text-left min-w-0">
              <h2 className="text-[15px] font-black text-slate-900 leading-tight">
                Tasmi&apos; AI
              </h2>
              <p className="text-[10.5px] font-bold text-purple-900/70 truncate">
                {isApprovedAccount ? 'Setor suara' : 'Akun disetujui'}
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#7F54C7] text-white text-[11px] font-extrabold tabular-nums whitespace-nowrap shadow-xs inline-flex items-center gap-1">
            {!isApprovedAccount ? (
              <>
                <Lock className="w-3 h-3" />
                <span>{accountStatus === 'pending' ? 'Menunggu' : 'Terkunci'}</span>
              </>
            ) : profile.wordsMastered > 0 ? (
              `${profile.wordsMastered} Kata`
            ) : (
              `QS. ${activeSurah.nameLatin}`
            )}
          </span>
        </button>
      </section>

      {/* 2 KARTU RINGKAS BAWAH: Misi Harian & Rank Liga (Stacked on Mobile, 2 Columns on Tablet/Desktop) */}
      <section aria-label="Misi dan liga" className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenMisiHarian}
          className="w-full rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 bg-white border-2 border-[#DCEBE8] shadow-[0_2px_0_0_#D2E4E0] hover:border-[#34C77B] active:translate-y-0.5 transition-all text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <CalendarCheckIcon />
            <div className="min-w-0">
              <p className="text-[15px] font-black leading-tight text-slate-900">
                Misi Harian
              </p>
              <p className="text-xs font-bold truncate mt-0.5 text-slate-600">
                <span className="text-[#1E9E63] font-extrabold">{dailyMissionsDoneCount}/3 Selesai</span>
                {' · '}Klaim +50⭐
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenLigaMurajaah}
          className="w-full rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 bg-white border-2 border-[#DCEBE8] shadow-[0_2px_0_0_#D2E4E0] hover:border-[#369EC7] active:translate-y-0.5 transition-all text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <SapphireGemIcon />
            <div className="min-w-0">
              <p className="text-[15px] font-black leading-tight text-slate-900">
                Mabar &amp; Liga
              </p>
              <p className="text-xs font-bold truncate mt-0.5 text-slate-600">
                {dueMurajaahCount > 0 ? (
                  <span className="text-rose-600 font-extrabold">
                    {dueMurajaahCount} Ayat Siap Muraja&apos;ah
                  </span>
                ) : liveLeagueRank && liveLeagueRank > 0 ? (
                  <>
                    <span className="text-[#2563EB] font-extrabold">Liga Safir</span>
                    {' · '}Peringkat #{liveLeagueRank}
                  </>
                ) : (
                  <>
                    <span className="text-[#2563EB] font-extrabold">Liga Safir</span>
                    {' · '}Tantangan Teman
                  </>
                )}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
        </button>
      </section>
    </div>
  );
};
