import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import { AgeMode, ColorScheme, QariId } from '../types';
import { getThemeClasses } from '../utils/themeTokens';

interface AudioPlayButtonProps {
  audioUrl: string;
  qari: QariId;
  ageMode: AgeMode;
  colorScheme: ColorScheme;
  label?: string;
  autoPlaySignal?: number;
  toggleSignal?: number;
  shortcutHint?: string;
  compact?: boolean;
  variant?: 'default' | 'dock' | 'hud';
}

export const AudioPlayButton: React.FC<AudioPlayButtonProps> = ({
  audioUrl,
  qari,
  ageMode,
  colorScheme,
  label,
  autoPlaySignal = 0,
  toggleSignal = 0,
  shortcutHint,
  compact = false,
  variant = 'default',
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const theme = getThemeClasses(ageMode, colorScheme);
  const qariLabel = qari === 'ar.husary' ? 'Al-Husary' : 'Al-Afasy';

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, []);

  // Stop previous audio cleanly whenever the active ayah URL changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setStatus('idle');
  }, [audioUrl]);

  useEffect(() => {
    if (autoPlaySignal > 0 && audioUrl) {
      handleTogglePlay(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlaySignal]);

  useEffect(() => {
    if (toggleSignal > 0 && audioUrl) {
      handleTogglePlay(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toggleSignal]);

  const handleTogglePlay = async (forcePlay = false) => {
    if (!audioUrl) return;

    if (status === 'playing' && !forcePlay) {
      audioRef.current?.pause();
      setStatus('idle');
      return;
    }

    try {
      setStatus('loading');
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.src = audioUrl;
      audio.onended = () => setStatus('idle');
      audio.onerror = () => setStatus('error');
      await audio.play();
      setStatus('playing');
    } catch {
      setStatus('error');
    }
  };

  if (variant === 'hud') {
    return (
      <button
        type="button"
        onClick={() => handleTogglePlay(false)}
        aria-label={status === 'playing' ? 'Hentikan murottal' : `Putar murottal ${qariLabel}`}
        title={
          status === 'playing'
            ? 'Hentikan murottal'
            : `Dengar Murottal (${qariLabel})${shortcutHint ? ` · ${shortcutHint}` : ''}`
        }
        className={`min-w-[50px] px-2.5 py-1.5 rounded-2xl backdrop-blur-md border shadow-[0_4px_14px_rgba(24,84,132,0.1)] flex flex-col items-center justify-center gap-0.5 shrink-0 active:scale-95 transition-all ${
          status === 'playing'
            ? 'bg-[#E6F7EE]/95 border-[#59CA90] text-[#146D40]'
            : 'bg-white/92 border-white/95 hover:bg-[#EAF6FD] text-[#1D5C85]'
        }`}
      >
        {status === 'loading' ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : status === 'playing' ? (
          <Square className="w-3.5 h-3.5 fill-current shrink-0" />
        ) : (
          <Volume2 className="w-4 h-4 shrink-0" />
        )}
        <span className="text-[10px] font-black leading-none whitespace-nowrap">
          {status === 'playing'
            ? 'Stop'
            : status === 'error'
            ? 'Ulang'
            : label || 'Dengar'}
        </span>
      </button>
    );
  }

  if (variant === 'dock') {
    return (
      <button
        type="button"
        onClick={() => handleTogglePlay(false)}
        aria-label={status === 'playing' ? 'Hentikan murottal' : `Putar murottal ${qariLabel}`}
        className="inline-flex items-center gap-2 min-h-[44px] text-left group shrink-0 active:scale-95 transition-transform"
      >
        <span
          className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 transition-colors ${
            status === 'playing'
              ? 'bg-[#E6F7EE] border-[#27B36E] text-[#167C49]'
              : 'bg-[#F0F7FC] border-[#C8DFEE] text-[#356384] group-hover:border-[#6EB5DC]'
          }`}
        >
          {status === 'loading' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : status === 'playing' ? (
            <Square className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </span>
        <span className="leading-tight">
          <span className="block text-[11.5px] font-black text-slate-800 whitespace-nowrap">
            {status === 'playing'
              ? 'Berhenti'
              : status === 'error'
              ? 'Coba Lagi'
              : label || 'Dengar Ayat'}
          </span>
          <span className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 whitespace-nowrap">
            <span>{qariLabel}</span>
            {shortcutHint && (
              <kbd className="hidden md:inline-block px-1.5 py-0.25 text-[9.5px] font-extrabold rounded bg-slate-100 border border-slate-200 text-slate-500 leading-tight">
                {shortcutHint}
              </kbd>
            )}
          </span>
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => handleTogglePlay(false)}
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
      } whitespace-nowrap shrink-0 ${
        status === 'playing' ? theme.primaryBtn : theme.secondaryBtn
      }`}
      aria-label={status === 'playing' ? 'Hentikan murottal' : `Putar murottal ${qariLabel}`}
    >
      {status === 'loading' ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : status === 'playing' ? (
        <Square className="w-3.5 h-3.5 fill-current shrink-0" />
      ) : (
        <Volume2 className="w-4 h-4 shrink-0" />
      )}
      <span>
        {status === 'playing'
          ? 'Berhenti'
          : status === 'error'
          ? 'Coba Audio Lagi'
          : label || `Dengar (${qariLabel})`}
      </span>
    </button>
  );
};
