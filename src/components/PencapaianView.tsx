import React from 'react';
import { Award, CheckCircle2, Flame, Gift, Star, Target } from 'lucide-react';
import { LevelProgressRecord, UserProfile } from '../types';

export interface DailyMissionItem {
  id: string;
  title: string;
  rewardStars: number;
  current: number;
  target: number;
  claimed: boolean;
}

interface PencapaianViewProps {
  profile: UserProfile;
  progressRecords: LevelProgressRecord[];
  solvedMutasyabihatCount: number;
  missions: DailyMissionItem[];
  onClaimMission: (missionId: string, rewardStars: number) => void;
}

export const PencapaianView: React.FC<PencapaianViewProps> = ({
  profile,
  progressRecords,
  solvedMutasyabihatCount,
  missions,
  onClaimMission,
}) => {
  const accuracyLabel =
    profile.totalAttempts > 0
      ? `${Math.round((profile.correctAttempts / profile.totalAttempts) * 100)}%`
      : '—';

  const badges = [
    {
      id: 'streak',
      title: 'Penjaga Streak',
      unlocked: profile.streakDays >= 1,
      progress: `${profile.streakDays} hari`,
    },
    {
      id: 'words',
      title: 'Pengumpul Kata',
      unlocked: profile.wordsMastered >= 25,
      progress: `${Math.min(25, profile.wordsMastered)}/25 kata`,
    },
    {
      id: 'mutasyabihat',
      title: 'Anti Ketuker',
      unlocked: solvedMutasyabihatCount >= 3,
      progress: `${Math.min(3, solvedMutasyabihatCount)}/3 level`,
    },
    {
      id: 'surah',
      title: 'Penakluk Surah',
      unlocked: progressRecords.length >= 3,
      progress: `${Math.min(3, progressRecords.length)}/3 sesi`,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="pt-1">
        <h1 className="text-2xl font-black tracking-tight text-[#1E8E5A]">
          Pencapaian
        </h1>
      </div>

      {/* Compact Pastel KPI Strip matching Beranda ornaments */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 rounded-2xl text-center bg-gradient-to-b from-[#FFF6EE] to-[#FFE7D4] border-2 border-[#F5AF79] border-b-4 border-b-[#DE894B]">
          <Flame className="w-5 h-5 text-orange-500 mx-auto mb-1" />
          <p className="text-lg font-black tabular-nums text-slate-900">
            {profile.streakDays} hr
          </p>
          <p className="text-[11px] font-extrabold text-orange-900/75">Streak</p>
        </div>

        <div className="p-3 rounded-2xl text-center bg-gradient-to-b from-[#EEFCF4] to-[#D5F5E4] border-2 border-[#59C992] border-b-4 border-b-[#2B9F69]">
          <Target className="w-5 h-5 text-[#1E9E63] mx-auto mb-1" />
          <p className="text-lg font-black tabular-nums text-[#147A4B]">
            {accuracyLabel}
          </p>
          <p className="text-[11px] font-extrabold text-emerald-900/75">Akurasi</p>
        </div>

        <div className="p-3 rounded-2xl text-center bg-gradient-to-b from-[#FFF9E6] to-[#FFEDC0] border-2 border-[#E9B545] border-b-4 border-b-[#CC911A]">
          <Star className="w-5 h-5 text-amber-500 fill-amber-400 mx-auto mb-1" />
          <p className="text-lg font-black tabular-nums text-slate-900">
            {profile.stars}
          </p>
          <p className="text-[11px] font-extrabold text-amber-900/75">Bintang</p>
        </div>
      </div>

      {/* Misi Harian */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-slate-900">Misi Harian</h2>
          <span className="px-2.5 py-0.5 rounded-full bg-[#E6F6EE] text-xs font-extrabold text-[#157A4B] tabular-nums">
            {missions.filter((m) => m.current >= m.target).length}/{missions.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {missions.map((m) => {
            const pct = Math.min(100, Math.round((m.current / Math.max(1, m.target)) * 100));
            const canClaim = m.current >= m.target && !m.claimed;
            return (
              <div
                key={m.id}
                className={`p-3.5 sm:p-4 rounded-2xl space-y-2.5 transition-colors ${
                  canClaim
                    ? 'bg-gradient-to-b from-[#FFFDF4] to-[#FFF6DC] border-2 border-[#E9B545] shadow-[0_3px_0_0_#DFBD67]'
                    : 'bg-white border-2 border-[#DCEBE8] shadow-[0_2px_0_0_#D2E4E0]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold truncate text-slate-900">
                      {m.title}
                    </p>
                    <p className="text-xs font-bold tabular-nums text-slate-500">
                      {Math.min(m.current, m.target)}/{m.target} · +{m.rewardStars}⭐
                    </p>
                  </div>

                  {m.claimed ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F6EE] text-xs font-extrabold text-[#157A4B] shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Diklaim</span>
                    </span>
                  ) : canClaim ? (
                    <button
                      type="button"
                      onClick={() => onClaimMission(m.id, m.rewardStars)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-gradient-to-b from-[#FFCE4B] to-[#F59E0B] hover:brightness-105 border-b-[3px] border-[#C47705] active:translate-y-0.5 text-amber-950 text-xs font-black inline-flex items-center gap-1 shrink-0 transition-all shadow-xs"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Klaim</span>
                    </button>
                  ) : (
                    <span className="text-xs font-extrabold text-amber-600 shrink-0">
                      +{m.rewardStars}⭐
                    </span>
                  )}
                </div>

                <div className="h-2.5 w-full rounded-full bg-[#E9F3F1] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      canClaim
                        ? 'bg-gradient-to-r from-[#FBBF24] to-[#F59E0B]'
                        : 'bg-gradient-to-r from-[#34C77B] to-[#1A9354]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Lencana Hafidz */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-slate-900">Lencana Hafidz</h2>
          <span className="px-2.5 py-0.5 rounded-full bg-[#FFF7DF] text-xs font-extrabold text-amber-800 tabular-nums">
            {badges.filter((b) => b.unlocked).length}/{badges.length} terbuka
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`relative p-3.5 rounded-2xl space-y-1.5 ${
                b.unlocked
                  ? 'bg-gradient-to-b from-[#EEFCF4] to-[#D5F5E4] border-2 border-[#59C992] border-b-4 border-b-[#2B9F69]'
                  : 'bg-white border-2 border-[#DCEBE8] shadow-[0_2px_0_0_#D2E4E0] opacity-80'
              }`}
            >
              {b.unlocked && (
                <span
                  aria-label="Terbuka"
                  className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[#1E9E63] text-white flex items-center justify-center"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
              )}
              <Award
                className={`w-6 h-6 ${
                  b.unlocked ? 'text-amber-500' : 'text-slate-400'
                }`}
              />
              <p className="text-sm font-black leading-tight text-slate-900 pr-5">
                {b.title}
              </p>
              <p className="text-xs font-extrabold tabular-nums text-[#188652]">
                {b.progress}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
