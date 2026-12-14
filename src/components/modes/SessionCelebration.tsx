import React, { useEffect } from 'react';
import { ArrowRight, RotateCcw, Sparkles, Star } from 'lucide-react';
import { UserProfile } from '../../types';
import { getThemeClasses } from '../../utils/themeTokens';
import { playSessionCelebration } from '../../utils/soundEffects';
import { GLOSSY_GREEN_CTA } from './GameplayChrome';

interface SessionCelebrationProps {
  profile: UserProfile;
  title: string;
  subtitle: string;
  accuracy: number;
  starsEarned: number;
  xpEarned: number;
  unlockedHint?: string;
  nextActionLabel?: string;
  onNextAction?: () => void;
  repeatLabel?: string;
  onRepeat: () => void;
  onExit: () => void;
}

interface ConfettiPiece {
  left: string;
  top: string;
  dx: string;
  dy: string;
  rot: string;
  delay: string;
  dur: string;
  color: string;
  shape: 'diamond' | 'dot' | 'ribbon';
  size: number;
}

const CONFETTI_PIECES: ConfettiPiece[] = [
  { left: '14%', top: '18%', dx: '-18px', dy: '170px', rot: '200deg', delay: '0ms', dur: '2.1s', color: '#F59E0B', shape: 'diamond', size: 8 },
  { left: '24%', top: '14%', dx: '20px', dy: '190px', rot: '-170deg', delay: '100ms', dur: '2.3s', color: '#1E9E63', shape: 'ribbon', size: 9 },
  { left: '34%', top: '16%', dx: '-12px', dy: '165px', rot: '150deg', delay: '50ms', dur: '2.0s', color: '#38BDF8', shape: 'dot', size: 7 },
  { left: '44%', top: '12%', dx: '14px', dy: '200px', rot: '240deg', delay: '140ms', dur: '2.4s', color: '#FBBF24', shape: 'diamond', size: 8 },
  { left: '54%', top: '13%', dx: '-18px', dy: '185px', rot: '-210deg', delay: '40ms', dur: '2.2s', color: '#34D399', shape: 'ribbon', size: 9 },
  { left: '64%', top: '16%', dx: '16px', dy: '195px', rot: '190deg', delay: '120ms', dur: '2.1s', color: '#F59E0B', shape: 'dot', size: 7 },
  { left: '74%', top: '14%', dx: '-14px', dy: '180px', rot: '-220deg', delay: '80ms', dur: '2.3s', color: '#1E9E63', shape: 'diamond', size: 8 },
  { left: '84%', top: '18%', dx: '22px', dy: '175px', rot: '210deg', delay: '160ms', dur: '2.1s', color: '#38BDF8', shape: 'ribbon', size: 9 },
  { left: '28%', top: '24%', dx: '-20px', dy: '160px', rot: '-180deg', delay: '220ms', dur: '2.0s', color: '#34D399', shape: 'dot', size: 6 },
  { left: '50%', top: '20%', dx: '18px', dy: '170px', rot: '200deg', delay: '200ms', dur: '2.2s', color: '#FBBF24', shape: 'diamond', size: 7 },
  { left: '70%', top: '24%', dx: '-18px', dy: '165px', rot: '-190deg', delay: '240ms', dur: '2.1s', color: '#F59E0B', shape: 'dot', size: 6 },
];

export const SessionCelebration: React.FC<SessionCelebrationProps> = ({
  profile,
  title,
  subtitle,
  accuracy,
  starsEarned,
  xpEarned,
  unlockedHint,
  nextActionLabel,
  onNextAction,
  repeatLabel = 'Ulangi',
  onRepeat,
  onExit,
}) => {
  const theme = getThemeClasses();

  useEffect(() => {
    playSessionCelebration(profile.soundEnabled);
  }, [profile.soundEnabled]);

  const headline =
    starsEarned >= 3
      ? 'Masya Allah, Hebat!'
      : starsEarned === 2
      ? 'Alhamdulillah, Keren!'
      : 'Bagus, Terus Semangat!';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Perayaan selesai latihan"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-[2px]"
    >
      {/* Gentle geometric confetti burst (auto-fades, reduced-motion safe) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        {CONFETTI_PIECES.map((piece, idx) => (
          <span
            key={idx}
            className="animate-celebrate-confetti absolute block"
            style={
              {
                left: piece.left,
                top: piece.top,
                width: piece.shape === 'ribbon' ? `${piece.size * 0.55}px` : `${piece.size}px`,
                height: piece.shape === 'ribbon' ? `${piece.size * 1.4}px` : `${piece.size}px`,
                backgroundColor: piece.color,
                borderRadius:
                  piece.shape === 'dot'
                    ? '9999px'
                    : piece.shape === 'ribbon'
                    ? '3px'
                    : '2px',
                transform: piece.shape === 'diamond' ? 'rotate(45deg)' : undefined,
                '--confetti-dx': piece.dx,
                '--confetti-dy': piece.dy,
                '--confetti-rot': piece.rot,
                '--confetti-delay': piece.delay,
                '--confetti-dur': piece.dur,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Compact, Clean & Elegant Congrats Card */}
      <div className="relative w-full max-w-[310px] rounded-3xl bg-white border-2 border-[#D2E8E0] shadow-[0_20px_48px_rgba(15,23,42,0.22)] px-5 py-5 text-center space-y-3.5 animate-celebrate-card">
        {/* Staggered 3-Star Row */}
        <div
          className="flex items-end justify-center gap-1.5"
          aria-label={`Meraih ${starsEarned} dari 3 bintang`}
        >
          {[1, 2, 3].map((starNum, idx) => {
            const earned = starNum <= starsEarned;
            const isCenter = starNum === 2;
            return (
              <div
                key={starNum}
                className={earned ? 'animate-celebrate-star' : undefined}
                style={earned ? { animationDelay: `${90 + idx * 120}ms` } : undefined}
              >
                <Star
                  className={`${isCenter ? 'w-9 h-9 -mb-0.5' : 'w-7 h-7'} ${
                    earned
                      ? 'text-amber-400 fill-amber-400 drop-shadow-[0_2px_5px_rgba(245,158,11,0.35)]'
                      : 'text-slate-200 fill-slate-100'
                  }`}
                />
              </div>
            );
          })}
        </div>

        {/* Crisp Headline, Subtitle & Inline Stats */}
        <div className="space-y-1">
          <h2 className="text-lg font-black tracking-tight text-slate-900 leading-snug">
            {headline}
          </h2>
          <p className="text-xs font-bold text-slate-500">
            {title} · {subtitle}
          </p>
          <p className="text-xs font-extrabold tabular-nums pt-0.5">
            <span className="text-[#188652]">{accuracy}% Akurasi</span>
            <span className="text-slate-300 mx-1.5" aria-hidden="true">·</span>
            <span className="text-amber-600">+{xpEarned} XP</span>
          </p>
        </div>

        {/* Optional Unlocked Next Range Note */}
        {unlockedHint && (
          <p className="text-[11.5px] font-extrabold text-[#157547] bg-[#ECFBF3] border border-[#BDEBD1] rounded-2xl px-3 py-1.5 inline-flex items-center justify-center gap-1.5 w-full">
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#1E9E63]" />
            <span className="truncate">{unlockedHint}</span>
          </p>
        )}

        {/* Compact Action Buttons */}
        {onNextAction && nextActionLabel ? (
          <div className="space-y-2 pt-0.5">
            <button
              type="button"
              onClick={onNextAction}
              className={`w-full min-h-[44px] px-4 py-2 text-sm inline-flex items-center justify-center gap-1.5 ${GLOSSY_GREEN_CTA}`}
            >
              <span>{nextActionLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onRepeat}
                className={`flex-1 min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center justify-center gap-1 ${theme.secondaryBtn}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{repeatLabel}</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className={`flex-1 min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center justify-center ${theme.secondaryBtn}`}
              >
                <span>Kembali</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2 pt-0.5">
            <button
              type="button"
              onClick={onRepeat}
              className={`flex-1 min-h-[42px] px-3 py-2 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 ${theme.secondaryBtn}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{repeatLabel}</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className={`flex-1 min-h-[42px] px-3 py-2 text-xs sm:text-sm inline-flex items-center justify-center ${GLOSSY_GREEN_CTA}`}
            >
              <span>Kembali</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
