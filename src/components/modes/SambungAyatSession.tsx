import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  RotateCcw,
  Star,
} from 'lucide-react';
import { AyahData, SurahMeta, UserProfile } from '../../types';
import { getArabicFontClass, getThemeClasses } from '../../utils/themeTokens';
import {
  shuffleArray,
  tokenizeArabicAyah,
} from '../../utils/arabicTokenizer';
import { AudioPlayButton } from '../AudioPlayButton';
import { PlayerAvatar } from '../PlayerAvatar';
import { playAyahComplete, playGentleTap, playSoftHint } from '../../utils/soundEffects';
import {
  AyahRosette,
  GAMEPLAY_CANVAS_BG,
  GameplayProgressTrack,
  GLOSSY_GREEN_CTA,
  GREEN_TILE_CLASS,
  HUD_GLASS_CARD,
  IVORY_TILE_CLASS,
  MushafFrame,
  SessionExitModal,
  WRONG_TILE_CLASS,
} from './GameplayChrome';

interface SambungAyatSessionProps {
  surahMeta: SurahMeta;
  ayahs: AyahData[];
  allSurahAyahs?: AyahData[];
  profile: UserProfile;
  onRecordMistake: (ayah: AyahData) => void;
  onCompleteSession: (summary: {
    accuracy: number;
    wordsMastered: number;
    xpEarned: number;
    starsEarned: number;
    totalAttempts: number;
    correctAttempts: number;
    completedAyahs: number;
    completedAyahNumbers?: number[];
    isPartialExit?: boolean;
  }) => void;
  onExit: () => void;
}

type SambungStyle = 'pick' | 'arrange';

function getOpeningSnippet(arabic: string, maxWords = 4): string {
  const tokens = tokenizeArabicAyah(arabic);
  return tokens.slice(0, Math.min(maxWords, tokens.length)).join(' ');
}

export const SambungAyatSession: React.FC<SambungAyatSessionProps> = ({
  surahMeta,
  ayahs,
  allSurahAyahs,
  profile,
  onRecordMistake,
  onCompleteSession,
  onExit,
}) => {
  const theme = getThemeClasses();
  const arabicFontClass = getArabicFontClass(profile.arabicFontFamily);

  // Pairs of (Ayah N -> Ayah N+1)
  const totalPairs = Math.max(1, ayahs.length - 1);
  const [pairIndex, setPairIndex] = useState(0);
  const [style, setStyle] = useState<SambungStyle>('pick');
  const [audioOnlyMode, setAudioOnlyMode] = useState(false);

  // Pick mode state
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [wrongOption, setWrongOption] = useState<string | null>(null);

  // Arrange mode state
  const [arrangedCount, setArrangedCount] = useState(0);
  const [arrangeTiles, setArrangeTiles] = useState<Array<{ id: string; text: string }>>([]);
  const [usedTileIds, setUsedTileIds] = useState<Set<string>>(new Set());
  const [justMatchedTileId, setJustMatchedTileId] = useState<string | null>(null);
  const [wrongTileId, setWrongTileId] = useState<string | null>(null);

  const [isSolved, setIsSolved] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [wordsMastered, setWordsMastered] = useState(0);
  const [completedAyahNums, setCompletedAyahNums] = useState<number[]>([]);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const [audioToggleSignal, setAudioToggleSignal] = useState(0);

  const promptAyah = ayahs[pairIndex];
  const nextAyah = ayahs[Math.min(pairIndex + 1, ayahs.length - 1)];

  const targetOpeningTokens = useMemo(() => {
    if (!nextAyah) return [];
    const tokens = tokenizeArabicAyah(nextAyah.arabic);
    return tokens.slice(0, Math.min(4, tokens.length));
  }, [nextAyah]);

  const correctSnippet = useMemo(
    () => targetOpeningTokens.join(' '),
    [targetOpeningTokens]
  );

  // Build 4 multiple-choice options drawing distractors from the ENTIRE surah (shuffled for variety)
  const pickOptions = useMemo(() => {
    if (!nextAyah) return [];
    const pool = allSurahAyahs && allSurahAyahs.length > 0 ? allSurahAyahs : ayahs;
    const candidateSnippets: string[] = [];

    for (const a of pool) {
      if (a.numberInSurah === nextAyah.numberInSurah) continue;
      if (a.numberInSurah === promptAyah?.numberInSurah) continue;
      const snip = getOpeningSnippet(a.arabic, 4);
      if (snip !== correctSnippet && !candidateSnippets.includes(snip)) {
        candidateSnippets.push(snip);
      }
    }

    const distractorSnippets = shuffleArray(candidateSnippets).slice(0, 3);

    const fallbackSnippets = [
      'إِنَّ ٱلَّذِينَ ءَامَنُوا۟',
      'قُلْ أَعُوذُ بِرَبِّ',
      'فَإِنَّ مَعَ ٱلْعُسْرِ',
      'وَمَآ أَدْرَىٰكَ مَا',
      'أَلَمْ نَشْرَحْ لَكَ',
    ];
    for (const fb of fallbackSnippets) {
      if (distractorSnippets.length >= 3) break;
      if (fb !== correctSnippet && !distractorSnippets.includes(fb)) {
        distractorSnippets.push(fb);
      }
    }

    return shuffleArray([correctSnippet, ...distractorSnippets.slice(0, 3)]);
  }, [allSurahAyahs, ayahs, nextAyah, promptAyah, correctSnippet]);

  // Reset per question
  useEffect(() => {
    setSelectedOption(null);
    setWrongOption(null);
    setArrangedCount(0);
    setUsedTileIds(new Set());
    setJustMatchedTileId(null);
    setWrongTileId(null);
    setIsSolved(false);
    setFeedback(null);

    setArrangeTiles(
      shuffleArray(
        targetOpeningTokens.map((t, idx) => ({
          id: `sa-${pairIndex}-${idx}`,
          text: t,
        }))
      )
    );
  }, [pairIndex, style, targetOpeningTokens]);

  // Desktop keyboard shortcuts: Space toggles Qari audio, Enter advances solved pair
  useEffect(() => {
    if (exitConfirmOpen || finished) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'BUTTON' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setAudioToggleSignal((n) => n + 1);
      } else if (e.key === 'Enter' && isSolved) {
        e.preventDefault();
        handleContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exitConfirmOpen, finished, isSolved, pairIndex, totalPairs]);

  const markPairCompleted = () => {
    if (!promptAyah || !nextAyah) return;
    setCompletedAyahNums((prev) =>
      Array.from(new Set([...prev, promptAyah.numberInSurah, nextAyah.numberInSurah]))
    );
  };

  const handlePickOption = (option: string) => {
    if (isSolved) return;
    setTotalAttempts((n) => n + 1);
    if (option === correctSnippet) {
      setSelectedOption(option);
      setCorrectAttempts((n) => n + 1);
      setWordsMastered((n) => n + targetOpeningTokens.length);
      setIsSolved(true);
      markPairCompleted();
      setFeedback(null);
      playAyahComplete(profile.soundEnabled);
    } else {
      setWrongOption(option);
      setFeedback('Belum tepat — perhatikan ujung ayat sebelumnya dan coba lagi.');
      playSoftHint(profile.soundEnabled);
      if (nextAyah) onRecordMistake(nextAyah);
      window.setTimeout(() => setWrongOption(null), 450);
    }
  };

  const handleArrangeTile = (tile: { id: string; text: string }) => {
    if (isSolved || usedTileIds.has(tile.id)) return;
    const expected = targetOpeningTokens[arrangedCount];
    setTotalAttempts((n) => n + 1);

    if (tile.text === expected) {
      const nextUsed = new Set(usedTileIds);
      nextUsed.add(tile.id);
      setUsedTileIds(nextUsed);
      setJustMatchedTileId(tile.id);
      window.setTimeout(() => {
        setJustMatchedTileId((prev) => (prev === tile.id ? null : prev));
      }, 280);

      const nextCount = arrangedCount + 1;
      setArrangedCount(nextCount);
      setCorrectAttempts((n) => n + 1);
      setWordsMastered((n) => n + 1);
      setFeedback(null);

      if (nextCount >= targetOpeningTokens.length) {
        setIsSolved(true);
        markPairCompleted();
        playAyahComplete(profile.soundEnabled);
      } else {
        playGentleTap(profile.soundEnabled);
      }
    } else {
      setWrongTileId(tile.id);
      setFeedback('Urutan kata pembuka belum tepat.');
      playSoftHint(profile.soundEnabled);
      if (nextAyah) onRecordMistake(nextAyah);
      window.setTimeout(() => setWrongTileId(null), 450);
    }
  };

  const handleContinue = () => {
    if (pairIndex + 1 < totalPairs) {
      setPairIndex((i) => i + 1);
    } else {
      const accuracy =
        totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
      const starsEarned = accuracy >= 90 ? 3 : accuracy >= 70 ? 2 : 1;
      const xpEarned = Math.max(20, wordsMastered * 4);
      const allNumbers = ayahs.map((a) => a.numberInSurah);
      setFinished(true);
      onCompleteSession({
        accuracy,
        wordsMastered,
        xpEarned,
        starsEarned,
        totalAttempts,
        correctAttempts,
        completedAyahs: allNumbers.length,
        completedAyahNumbers: allNumbers,
      });
    }
  };

  const handleRequestExit = () => {
    if (completedAyahNums.length > 0 || totalAttempts > 0) {
      setExitConfirmOpen(true);
    } else {
      onExit();
    }
  };

  const handleSaveAndExit = () => {
    if (completedAyahNums.length > 0) {
      const accuracy =
        totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
      onCompleteSession({
        accuracy,
        wordsMastered,
        xpEarned: Math.max(8, wordsMastered * 4),
        starsEarned: accuracy >= 70 ? 1 : 0,
        totalAttempts,
        correctAttempts,
        completedAyahs: completedAyahNums.length,
        completedAyahNumbers: completedAyahNums,
        isPartialExit: true,
      });
    }
    setExitConfirmOpen(false);
    onExit();
  };

  if (ayahs.length < 2) {
    return (
      <div className={`${GAMEPLAY_CANVAS_BG} justify-center items-center p-4`}>
        <MushafFrame className="w-full max-w-lg" innerClassName="text-center space-y-4">
          <p className="text-sm font-bold text-slate-600">
            Surah ini terlalu pendek untuk mode Sambung Ayat.
          </p>
          <button
            type="button"
            onClick={onExit}
            className={`px-5 py-2.5 text-sm ${GLOSSY_GREEN_CTA}`}
          >
            Kembali
          </button>
        </MushafFrame>
      </div>
    );
  }

  if (finished) {
    const accuracy =
      totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
    const starsEarned = accuracy >= 90 ? 3 : accuracy >= 70 ? 2 : 1;
    const xpEarned = Math.max(20, wordsMastered * 4);

    return (
      <div className={`${GAMEPLAY_CANVAS_BG} justify-center items-center p-4`}>
        <MushafFrame className="w-full max-w-lg" innerClassName="text-center space-y-6">
          <div className="flex flex-col items-center gap-3">
            <PlayerAvatar profile={profile} size={86} shape="circle" />
            <div className="flex items-center gap-2">
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  className={`w-8 h-8 ${
                    s <= starsEarned
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-slate-300'
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-black text-slate-900">
              Sambung Ayat Selesai!
            </h2>
            <p className="text-sm font-bold text-slate-500">
              QS. {surahMeta.nameLatin} · Akurasi{' '}
              <span className="tabular-nums text-[#188652]">{accuracy}%</span> · +{xpEarned} XP
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => {
                setPairIndex(0);
                setTotalAttempts(0);
                setCorrectAttempts(0);
                setWordsMastered(0);
                setCompletedAyahNums([]);
                setFinished(false);
              }}
              className={`flex-1 min-h-[48px] px-4 py-3 text-sm inline-flex items-center justify-center gap-2 ${theme.secondaryBtn}`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Latih Lagi</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className={`flex-1 min-h-[48px] px-4 py-3 text-sm ${GLOSSY_GREEN_CTA}`}
            >
              Kembali
            </button>
          </div>
        </MushafFrame>
      </div>
    );
  }

  const progressPercent = Math.round(
    ((pairIndex + (isSolved ? 1 : 0)) / Math.max(1, totalPairs)) * 100
  );

  return (
    <div className={GAMEPLAY_CANVAS_BG}>
      <div className="flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-6 pt-3 sm:pt-5 pb-6 space-y-3.5 sm:space-y-4">
        {/* ROW 1: Floating Frosted Top HUD */}
        <div className="flex items-stretch gap-2">
          <div className={`flex-1 min-w-0 p-1.5 flex items-center gap-1.5 ${HUD_GLASS_CARD}`}>
            <button
              type="button"
              onClick={handleRequestExit}
              aria-label="Keluar dari Sambung Ayat"
              className="w-9 h-9 rounded-xl bg-white/90 hover:bg-[#EAF6FD] border border-[#D4E7F4] flex items-center justify-center text-slate-700 shrink-0 active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0 rounded-xl bg-[#E3F5EB] px-2.5 py-1">
              <p className="text-[12px] font-black text-slate-900 truncate leading-tight">
                QS. {surahMeta.nameLatin} · Ayat {promptAyah.numberInSurah} → {nextAyah.numberInSurah}
              </p>
              <p className="text-[10.5px] font-bold text-[#226B48] truncate leading-tight mt-0.5">
                Sambung Ayat · Juz {surahMeta.juz}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAudioOnlyMode((v) => !v)}
            aria-label={audioOnlyMode ? 'Tampilkan teks ayat' : 'Aktifkan mode dengar saja'}
            className={`px-2.5 py-1.5 flex flex-col items-center justify-center gap-0.5 shrink-0 active:scale-95 transition-transform ${HUD_GLASS_CARD}`}
          >
            {audioOnlyMode ? (
              <Eye className="w-4 h-4 text-[#1E9E63]" />
            ) : (
              <EyeOff className="w-4 h-4 text-slate-600" />
            )}
            <span className="text-[10px] font-black text-slate-700 whitespace-nowrap">
              {audioOnlyMode ? 'Lihat' : 'Audio'}
            </span>
          </button>
        </div>

        {/* ROW 2: Progress Track with Player Avatar + Earned XP */}
        <div className="flex items-center gap-2">
          <div className={`flex-1 min-w-0 px-3 py-2 flex items-center gap-3 ${HUD_GLASS_CARD}`}>
            <GameplayProgressTrack
              profile={profile}
              progressPercent={progressPercent}
              label={`Sambungan ${pairIndex + 1} dari ${totalPairs}`}
            />
          </div>

          <div className={`min-h-[48px] px-3 flex items-center gap-1 shrink-0 ${HUD_GLASS_CARD}`}>
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            <span className="text-xs font-black tabular-nums text-amber-600">
              +{wordsMastered * 4}
            </span>
          </div>
        </div>

        {/* ROW 3: Crisp Instruction & Mode Pill */}
        <div className="flex items-center justify-between gap-2 bg-white/92 backdrop-blur-sm border border-white rounded-2xl px-3 py-1.5 shadow-[0_2px_8px_rgba(24,84,132,0.08)]">
          <p className="text-[11px] font-extrabold text-slate-700 leading-snug">
            {style === 'pick'
              ? `Pilih pembuka Ayat ${nextAyah.numberInSurah} yang tepat!`
              : `Susun kata pembuka Ayat ${nextAyah.numberInSurah}!`}
          </p>
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#E7F3FA] shrink-0">
            <button
              type="button"
              onClick={() => setStyle('pick')}
              className={`min-h-[26px] px-2 text-[10.5px] font-black rounded-lg transition-colors whitespace-nowrap ${
                style === 'pick' ? 'bg-[#22A96B] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              Pilih
            </button>
            <button
              type="button"
              onClick={() => setStyle('arrange')}
              className={`min-h-[26px] px-2 text-[10.5px] font-black rounded-lg transition-colors whitespace-nowrap ${
                style === 'arrange' ? 'bg-[#22A96B] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              Susun
            </button>
          </div>
        </div>

        {/* HERO MUSHAF PARCHMENT: Ayah N Prompt + Next Ayah Preview */}
        <MushafFrame innerClassName="space-y-4 min-h-[195px] flex flex-col justify-center">
          {/* Prompt Ayah N */}
          {audioOnlyMode ? (
            <div className="py-5 px-4 text-center space-y-2 rounded-2xl bg-white/70 border border-[#EAE0C8]">
              <Headphones className="w-7 h-7 mx-auto text-[#1E9E63]" />
              <p className="text-xs font-bold text-slate-700">
                Mode Dengar Aktif — Putar murottal Ayat {promptAyah.numberInSurah} di bawah, lalu sambung ke Ayat {nextAyah.numberInSurah}.
              </p>
            </div>
          ) : (
            <div
              dir="rtl"
              className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 pb-3 border-b border-[#EFE3C8]"
            >
              <span
                className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#E3F7EC] text-[#1A8854] shrink-0 ml-1"
                aria-hidden="true"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span
                style={{ fontSize: `${Math.max(22, profile.arabicFontSize - 2)}px`, lineHeight: 1.9 }}
                className={`${arabicFontClass} text-[#1A6B45]`}
              >
                {promptAyah.arabic}
              </span>
              <AyahRosette
                ayahNumber={promptAyah.numberInSurah}
                variant="completed"
                size="sm"
              />
            </div>
          )}

          {/* Target Ayah N+1 Slot Area */}
          {isSolved ? (
            <div className="space-y-2 text-center">
              <div
                dir="rtl"
                className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2"
              >
                <span
                  style={{ fontSize: `${profile.arabicFontSize}px`, lineHeight: 1.9 }}
                  className={`${arabicFontClass} text-[#14171A]`}
                >
                  {nextAyah.arabic}
                </span>
                <AyahRosette
                  ayahNumber={nextAyah.numberInSurah}
                  variant="completed"
                  size="md"
                />
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#1A8854]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Sambungan Ayat {nextAyah.numberInSurah} tepat!</span>
              </div>
            </div>
          ) : style === 'arrange' ? (
            <div dir="rtl" className="flex flex-wrap items-center justify-center gap-2 py-1">
              {targetOpeningTokens.map((word, idx) => {
                const filled = idx < arrangedCount;
                const isCurrent = idx === arrangedCount;
                return (
                  <span
                    key={`sa-slot-${idx}`}
                    style={{
                      fontSize: filled ? `${profile.arabicFontSize}px` : undefined,
                      lineHeight: 1.8,
                    }}
                    className={
                      filled
                        ? `${arabicFontClass} text-[#14171A] px-1.5`
                        : isCurrent
                        ? 'inline-flex items-center justify-center min-w-[64px] h-[42px] rounded-xl bg-amber-100/85 border-2 border-amber-400 text-amber-800 font-sans text-xs font-black shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                        : 'inline-flex items-center justify-center min-w-[52px] h-[36px] border-b-2 border-dashed border-[#D6C198] text-[#B39B6D] font-sans text-[11px] font-bold'
                    }
                  >
                    {filled ? word : idx + 1}
                  </span>
                );
              })}
              <span className="text-slate-400 font-bold text-sm px-1">...</span>
              <AyahRosette
                ayahNumber={nextAyah.numberInSurah}
                variant="muted"
                size="sm"
              />
            </div>
          ) : (
            <div dir="rtl" className="flex items-center justify-center gap-2 py-2">
              <span className="inline-flex items-center justify-center px-5 h-[44px] rounded-2xl bg-amber-100/80 border-2 border-amber-400 text-amber-800 font-sans text-xs font-black shadow-[0_0_12px_rgba(251,191,36,0.45)]">
                Lanjutan Ayat {nextAyah.numberInSurah} ...
              </span>
              <AyahRosette
                ayahNumber={nextAyah.numberInSurah}
                variant="muted"
                size="sm"
              />
            </div>
          )}

          {feedback && !isSolved && (
            <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300/80 rounded-xl px-3 py-2 text-center">
              {feedback}
            </p>
          )}
        </MushafFrame>

        {/* ANSWER CHOICES OR 3-COLUMN ARRANGE TILES */}
        {!isSolved && (
          <div className="space-y-3">
            <div className="flex items-center gap-3 px-1">
              <div className="flex-1 h-px bg-[#B2D8EE]" />
              <span className="text-xs font-black text-slate-800 whitespace-nowrap">
                {style === 'pick'
                  ? `Pilih lanjutan Ayat ${nextAyah.numberInSurah}:`
                  : 'Ketuk kata pembuka berurutan:'}
              </span>
              <div className="flex-1 h-px bg-[#B2D8EE]" />
            </div>

            {style === 'pick' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
                {pickOptions.map((option) => {
                  const isCorrectChoice = selectedOption === option;
                  const isWrongChoice = wrongOption === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={isSolved}
                      onClick={() => handlePickOption(option)}
                      dir="rtl"
                      style={{
                        fontSize: `${Math.min(26, Math.max(21, profile.arabicFontSize - 4))}px`,
                        lineHeight: 1.8,
                      }}
                      className={`${arabicFontClass} min-h-[60px] px-4 py-2.5 text-center select-none ${
                        isCorrectChoice
                          ? GREEN_TILE_CLASS
                          : isWrongChoice
                          ? WRONG_TILE_CLASS
                          : IVORY_TILE_CLASS
                      }`}
                    >
                      {option} ...
                    </button>
                  );
                })}
              </div>
            ) : (
              <div dir="rtl" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {arrangeTiles.map((tile) => {
                  const used = usedTileIds.has(tile.id);
                  const isJustMatched = justMatchedTileId === tile.id;
                  const isWrong = wrongTileId === tile.id;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={used && !isJustMatched}
                      onClick={() => handleArrangeTile(tile)}
                      style={{
                        fontSize: `${Math.min(26, Math.max(20, profile.arabicFontSize - 4))}px`,
                        lineHeight: 1.75,
                      }}
                      className={`${arabicFontClass} min-h-[58px] px-3 py-2 text-center select-none flex items-center justify-center ${
                        isJustMatched
                          ? GREEN_TILE_CLASS
                          : used
                          ? 'opacity-20 pointer-events-none border-2 border-transparent rounded-2xl'
                          : isWrong
                          ? WRONG_TILE_CLASS
                          : IVORY_TILE_CLASS
                      }`}
                    >
                      {tile.text}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* STICKY BOTTOM ACTION DOCK */}
      <div className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#C8E2F2] px-3 sm:px-6 py-2.5 pb-safe shadow-[0_-4px_16px_rgba(24,84,132,0.08)]">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <AudioPlayButton
            audioUrl={isSolved ? nextAyah.audioUrl : promptAyah.audioUrl}
            qari={profile.qari}
            ageMode={profile.ageMode}
            colorScheme={profile.colorScheme}
            label={isSolved ? `Ayat ${nextAyah.numberInSurah}` : `Ayat ${promptAyah.numberInSurah}`}
            toggleSignal={audioToggleSignal}
            shortcutHint="Spasi"
            variant="dock"
          />

          {isSolved ? (
            <button
              type="button"
              onClick={handleContinue}
              className={`min-h-[46px] px-5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
            >
              <span>
                {pairIndex + 1 < totalPairs ? 'Benar! Lanjutkan...' : 'Selesai'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
              <kbd className="hidden md:inline-block ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded bg-white/20 text-white leading-none">
                ↵
              </kbd>
            </button>
          ) : (
            <span className="text-xs font-extrabold text-slate-600 text-right px-1 tabular-nums">
              Ayat {promptAyah.numberInSurah} → {nextAyah.numberInSurah}
            </span>
          )}
        </div>
      </div>
      <SessionExitModal
        open={exitConfirmOpen}
        completedCount={completedAyahNums.length}
        onCancel={() => setExitConfirmOpen(false)}
        onExitWithoutSave={() => {
          setExitConfirmOpen(false);
          onExit();
        }}
        onSaveAndExit={handleSaveAndExit}
      />
    </div>
  );
};
