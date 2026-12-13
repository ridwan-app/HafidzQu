import React from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { SrsMurajaahItem, UserProfile } from '../types';
import { buildAyahAudioUrl } from '../data/surahCatalog';
import { getArabicFontClass, getThemeClasses } from '../utils/themeTokens';
import { AudioPlayButton } from './AudioPlayButton';
import { PlayerAvatar } from './PlayerAvatar';

import { AyahRosette } from './modes/GameplayChrome';

interface MurajaahViewProps {
  srsQueue: SrsMurajaahItem[];
  profile: UserProfile;
  onStartDrill: (items: SrsMurajaahItem[]) => void;
  onRemoveItem: (id: string) => void;
  onGoToBelajar: () => void;
}

function formatDueRelative(nextReviewAt: number): { label: string; isDue: boolean } {
  const diff = nextReviewAt - Date.now();
  if (diff <= 0) {
    return { label: 'Jatuh tempo sekarang', isDue: true };
  }
  const hours = Math.ceil(diff / (60 * 60 * 1000));
  if (hours < 24) {
    return { label: `Dalam ${hours} jam`, isDue: false };
  }
  const days = Math.ceil(hours / 24);
  return { label: `Dalam ${days} hari`, isDue: false };
}

export const MurajaahView: React.FC<MurajaahViewProps> = ({
  srsQueue,
  profile,
  onStartDrill,
  onRemoveItem,
  onGoToBelajar,
}) => {
  const theme = getThemeClasses(profile.ageMode, profile.colorScheme);
  const arabicFontClass = getArabicFontClass(profile.arabicFontFamily);

  const now = Date.now();
  const dueItems = srsQueue.filter((item) => item.nextReviewAt <= now);
  const scheduledItems = srsQueue.filter((item) => item.nextReviewAt > now);
  const mutqinItems = srsQueue.filter((item) => item.intervalDays >= 14 && item.consecutiveCorrect >= 3);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-black tracking-tight text-[#1E8E5A]">
          Smart Muraja&apos;ah
        </h1>

        {srsQueue.length > 0 && (
          <button
            type="button"
            onClick={() => onStartDrill(dueItems.length > 0 ? dueItems : srsQueue)}
            className={`min-h-[42px] px-4 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${theme.primaryBtn}`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>
              {dueItems.length > 0
                ? `Mulai (${dueItems.length})`
                : `Latih (${srsQueue.length})`}
            </span>
          </button>
        )}
      </div>

      {/* SRS Summary Metrics matching Beranda pastel ornament accents */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 rounded-2xl text-center bg-gradient-to-b from-[#FFF3F0] to-[#FFE1DA] border-2 border-[#EE7B6D] border-b-4 border-b-[#D9594A]">
          <p className="text-xl font-black tabular-nums text-[#C94435]">
            {dueItems.length}
          </p>
          <p className="text-[11px] font-extrabold mt-0.5 text-rose-900/75">Jatuh Tempo</p>
        </div>
        <div className="p-3 rounded-2xl text-center bg-gradient-to-b from-[#ECFAFF] to-[#D4EFFB] border-2 border-[#4EB7DF] border-b-4 border-b-[#2B94BE]">
          <p className="text-xl font-black tabular-nums text-sky-900">
            {scheduledItems.length}
          </p>
          <p className="text-[11px] font-extrabold mt-0.5 text-sky-900/75">Terjadwal</p>
        </div>
        <div className="p-3 rounded-2xl text-center bg-gradient-to-b from-[#EEFCF4] to-[#D5F5E4] border-2 border-[#59C992] border-b-4 border-b-[#2B9F69]">
          <p className="text-xl font-black tabular-nums text-[#147A4B]">
            {mutqinItems.length}
          </p>
          <p className="text-[11px] font-extrabold mt-0.5 text-emerald-900/75">Mutqin</p>
        </div>
      </div>

      {/* Empty State */}
      {srsQueue.length === 0 ? (
        <div className={`p-6 sm:p-8 text-center space-y-3.5 ${theme.card}`}>
          <div className="flex justify-center">
            <PlayerAvatar profile={profile} size={74} shape="circle" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-black text-slate-900">
              Antrean Muraja&apos;ah Bersih
            </h2>
            <p className="text-xs font-semibold leading-relaxed text-slate-500 max-w-sm mx-auto">
              Ayat yang keliru saat latihan otomatis tercatat di sini untuk diulang terjadwal.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToBelajar}
            className={`min-h-[44px] px-5 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${theme.primaryBtn}`}
          >
            <span>Pilih Surah</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {srsQueue.map((item) => {
            const status = formatDueRelative(item.nextReviewAt);
            return (
              <div
                key={item.id}
                className="rounded-3xl bg-gradient-to-b from-[#FFFDF7] to-[#FDF7E8] border-2 border-[#E7D8B6] border-b-4 border-b-[#D5C094] shadow-[0_4px_14px_rgba(148,118,52,0.08)] p-4 sm:p-5 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-3">
                  {/* Top meta bar */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="font-black text-sm text-slate-900 truncate">
                        QS. {item.surahNameLatin} : {item.ayahNumber}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                            status.isDue
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-[#E5F7EE] text-[#157A4B] border-[#BEEAD2]'
                          }`}
                        >
                          {status.isDue ? (
                            <RotateCcw className="w-3 h-3" />
                          ) : (
                            <CalendarClock className="w-3 h-3" />
                          )}
                          <span>{status.label}</span>
                        </span>
                        <span className="text-slate-500">
                          Interval {item.intervalDays} hr
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                      aria-label={`Hapus ${item.surahNameLatin} ayat ${item.ayahNumber} dari antrean`}
                      title="Tandai sudah mantap & hapus dari antrean"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Mushaf Arabic verse preview */}
                  <div
                    dir="rtl"
                    className="rounded-2xl bg-white/75 border border-[#EDE1C5] px-3.5 py-3 flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1"
                  >
                    <span
                      style={{
                        fontSize: `${Math.max(22, profile.arabicFontSize - 5)}px`,
                        lineHeight: 1.9,
                      }}
                      className={`${arabicFontClass} text-right text-[#14171A]`}
                    >
                      {item.arabic}
                    </span>
                    <AyahRosette
                      ayahNumber={item.ayahNumber}
                      variant={status.isDue ? 'muted' : 'completed'}
                      size="sm"
                    />
                  </div>
                </div>

                {/* Bottom stats + actions */}
                <div className="space-y-2.5 pt-2 border-t border-[#ECE0C4]">
                  <div className="text-[11px] font-bold flex items-center justify-between gap-2 text-slate-500">
                    <span>Keliru {item.mistakeCount}x</span>
                    <span className="inline-flex items-center gap-1 text-[#177E4D]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Benar beruntun: {item.consecutiveCorrect}x</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <AudioPlayButton
                      audioUrl={buildAyahAudioUrl(
                        item.surahNumber,
                        item.ayahNumber,
                        profile.qari
                      )}
                      qari={profile.qari}
                      ageMode={profile.ageMode}
                      colorScheme={profile.colorScheme}
                      compact
                    />

                    <button
                      type="button"
                      onClick={() => onStartDrill([item])}
                      className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-gradient-to-b from-[#34C77B] to-[#1D9D5B] hover:brightness-105 border-b-[3px] border-[#137442] active:translate-y-0.5 text-white text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap transition-all shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Latih Ayat Ini</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
