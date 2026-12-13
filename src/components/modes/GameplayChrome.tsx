import React from 'react';
import { UserProfile } from '../../types';
import { toArabicIndicDigits } from '../../utils/arabicTokenizer';
import { PlayerAvatar } from '../PlayerAvatar';

/**
 * Shared visual tokens for HafidzQu interactive gameplay screens
 * (Sunlit Sky Canvas + Warm Double-Bordered Mushaf Parchment + 3D Ivory Word Tiles)
 */
export const GAMEPLAY_CANVAS_BG =
  'min-h-dvh flex flex-col bg-gradient-to-b from-[#B9E2FA] via-[#DAF0FD] to-[#EBF7FE] text-slate-900';

export const HUD_GLASS_CARD =
  'bg-white/88 backdrop-blur-md border border-white/95 rounded-2xl shadow-[0_3px_10px_rgba(24,84,132,0.10)]';

export const IVORY_TILE_CLASS =
  'bg-gradient-to-b from-[#FFFDF7] via-[#FCF6E8] to-[#F3E7CC] hover:from-[#FFFFFF] hover:to-[#F7ECD4] text-[#15181C] border-2 border-[#D9C69F] border-b-[4px] border-b-[#C1A97C] rounded-2xl shadow-[0_3px_8px_rgba(120,96,52,0.12)] active:translate-y-0.5 active:border-b-2 transition-all';

export const GREEN_TILE_CLASS =
  'bg-gradient-to-b from-[#7EE2A0] via-[#51CE7F] to-[#34B865] text-[#0E2E1D] border-2 border-[#2E98C7] border-b-[4px] border-b-[#1E79A3] rounded-2xl shadow-[0_0_14px_rgba(52,199,123,0.45)] transition-all';

export const WRONG_TILE_CLASS =
  'animate-gentle-shake bg-amber-50 text-amber-950 border-2 border-amber-500 border-b-[4px] border-b-amber-600 rounded-2xl transition-all';

export const GLOSSY_GREEN_CTA =
  'bg-gradient-to-b from-[#55D684] via-[#34B865] to-[#21964C] border-2 border-[#94F3B5]/70 border-b-4 border-b-[#156C35] text-white font-black rounded-2xl shadow-[0_4px_12px_rgba(21,108,53,0.26)] active:translate-y-0.5 active:border-b-2 transition-all';

interface AyahRosetteProps {
  ayahNumber: number;
  variant?: 'completed' | 'muted' | 'emerald';
  size?: 'sm' | 'md';
}

/**
 * Ornate Islamic Mushaf end-of-ayah rosette medallion with Arabic-Indic numeral
 */
export const AyahRosette: React.FC<AyahRosetteProps> = ({
  ayahNumber,
  variant = 'emerald',
  size = 'md',
}) => {
  const strokeColor =
    variant === 'muted' ? '#94A3B8' : variant === 'completed' ? '#1E7E4E' : '#1E8E5A';
  const fillBg =
    variant === 'muted' ? '#F8FAFC' : variant === 'completed' ? '#ECFDF5' : '#F2FBF6';
  const textColor =
    variant === 'muted' ? 'text-slate-500' : 'text-[#16653E]';
  const dim = size === 'sm' ? 'w-7 h-7 text-[13px]' : 'w-9 h-9 text-[15px]';

  return (
    <span
      className={`relative inline-flex items-center justify-center align-middle select-none shrink-0 mx-1 ${dim}`}
      aria-label={`Ayat ${ayahNumber}`}
    >
      <svg
        viewBox="0 0 40 40"
        className="absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        <path
          d="M20 2.5 L24.2 6.8 L30.2 6.2 L31.2 12.1 L36.5 15 L34.2 20 L36.5 25 L31.2 27.9 L30.2 33.8 L24.2 33.2 L20 37.5 L15.8 33.2 L9.8 33.8 L8.8 27.9 L3.5 25 L5.8 20 L3.5 15 L8.8 12.1 L9.8 6.2 L15.8 6.8 Z"
          fill={fillBg}
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle
          cx="20"
          cy="20"
          r="11.5"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.2"
          strokeOpacity="0.45"
        />
      </svg>
      <span
        className={`relative z-10 font-arabic-amiri font-bold leading-none pt-0.5 ${textColor}`}
      >
        {toArabicIndicDigits(ayahNumber)}
      </span>
    </span>
  );
};

interface MushafFrameProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
}

/**
 * Warm cream double-bordered Mushaf parchment card matching classic Qur'an page framing
 */
export const MushafFrame: React.FC<MushafFrameProps> = ({
  children,
  className = '',
  innerClassName = '',
}) => {
  return (
    <div
      className={`rounded-[28px] bg-[#F4E7C9] p-2 border-2 border-[#DEC89D] shadow-[0_6px_0_0_#D5BC8F,0_12px_24px_rgba(78,58,24,0.12)] ${className}`}
    >
      <div
        className={`rounded-[21px] bg-gradient-to-b from-[#FFFDF5] to-[#FDF6E4] border-2 border-[#EAD9B6] px-4 py-5 sm:px-5 sm:py-6 ${innerClassName}`}
      >
        {children}
      </div>
    </div>
  );
};

interface GameplayProgressTrackProps {
  profile: UserProfile;
  progressPercent: number;
  label: string;
}

/**
 * Slim emerald progress track with the player's own avatar gliding across
 */
export const GameplayProgressTrack: React.FC<GameplayProgressTrackProps> = ({
  profile,
  progressPercent,
  label,
}) => {
  const clamped = Math.max(4, Math.min(100, progressPercent));
  const avatarLeft = Math.min(92, Math.max(8, clamped));

  return (
    <div className="flex-1 min-w-0 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold text-slate-700 truncate">
          {label}
        </span>
        <span className="text-[10.5px] font-extrabold tabular-nums text-[#1A8854]">
          {progressPercent}%
        </span>
      </div>

      <div className="relative h-2.5 rounded-full bg-[#DCEBF5] border border-[#C6DFEE] overflow-visible">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#2DB972] to-[#1E9E63] transition-all duration-300"
          style={{ width: `${clamped}%` }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-300 z-10"
          style={{ left: `${avatarLeft}%` }}
        >
          <PlayerAvatar
            profile={profile}
            size={24}
            shape="circle"
            className="ring-2 ring-white shadow-sm"
          />
        </div>
      </div>
    </div>
  );
};

interface SessionExitModalProps {
  open: boolean;
  completedCount: number;
  onCancel: () => void;
  onExitWithoutSave: () => void;
  onSaveAndExit?: () => void;
}

/**
 * Confirmation dialog preventing accidental mid-session progress loss
 */
export const SessionExitModal: React.FC<SessionExitModalProps> = ({
  open,
  completedCount,
  onCancel,
  onExitWithoutSave,
  onSaveAndExit,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-exit-title"
        className="w-full max-w-sm rounded-3xl bg-white border-2 border-[#DCEBE8] p-5 space-y-4 text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1.5 text-center">
          <h3 id="session-exit-title" className="text-base font-black text-slate-900">
            Keluar dari Sesi?
          </h3>
          <p className="text-xs sm:text-sm font-semibold text-slate-600 leading-relaxed">
            {completedCount > 0 && onSaveAndExit
              ? `Kamu sudah menyelesaikan ${completedCount} ayat pada sesi ini. Simpan progres sebelum keluar?`
              : 'Latihan pada ayat ini belum selesai. Yakin ingin keluar sekarang?'}
          </p>
        </div>

        {completedCount > 0 && onSaveAndExit ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onSaveAndExit}
              className={`w-full min-h-[46px] px-4 py-2.5 text-xs sm:text-sm ${GLOSSY_GREEN_CTA}`}
            >
              Simpan {completedCount} Ayat &amp; Keluar
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-[#EEF6FB] hover:bg-[#E1F0F9] border-2 border-[#CBE2F2] text-slate-800 text-xs sm:text-sm font-extrabold transition-colors"
            >
              Lanjutkan Main
            </button>
            <button
              type="button"
              onClick={onExitWithoutSave}
              className="w-full min-h-[36px] text-xs font-bold text-slate-500 hover:text-rose-600 transition-colors"
            >
              Keluar Tanpa Simpan
            </button>
          </div>
        ) : (
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className={`flex-1 min-h-[44px] px-4 py-2 text-xs sm:text-sm ${GLOSSY_GREEN_CTA}`}
            >
              Lanjutkan
            </button>
            <button
              type="button"
              onClick={onExitWithoutSave}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 border-2 border-slate-200 text-slate-700 text-xs sm:text-sm font-extrabold transition-colors"
            >
              Keluar
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
