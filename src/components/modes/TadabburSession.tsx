import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Star,
} from 'lucide-react';
import { AyahData, MufradatPair, SurahMeta, UserProfile } from '../../types';
import { getArabicFontClass, getThemeClasses } from '../../utils/themeTokens';
import {
  shuffleArray,
  tokenizeIndonesianTranslation,
} from '../../utils/arabicTokenizer';
import { getMufradatForSurah } from '../../data/mufradatBank';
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

interface TadabburSessionProps {
  surahMeta: SurahMeta;
  ayahs: AyahData[];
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

type TadabburTab = 'susun_arti' | 'mufradat';

export const TadabburSession: React.FC<TadabburSessionProps> = ({
  surahMeta,
  ayahs,
  profile,
  onRecordMistake,
  onCompleteSession,
  onExit,
}) => {
  const theme = getThemeClasses();
  const arabicFontClass = getArabicFontClass(profile.arabicFontFamily);

  const [tab, setTab] = useState<TadabburTab>('susun_arti');
  const [ayahIdx, setAyahIdx] = useState(0);

  // Susun Arti state
  const [placedIdx, setPlacedIdx] = useState(0);
  const [chunkTiles, setChunkTiles] = useState<Array<{ id: string; text: string }>>([]);
  const [usedIds, setUsedIds] = useState<Set<string>>(new Set());
  const [justMatchedId, setJustMatchedId] = useState<string | null>(null);
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [ayahSolved, setAyahSolved] = useState(false);

  // Mufradat Matching state
  const mufradatList = useMemo<MufradatPair[]>(
    () => getMufradatForSurah(surahMeta.number),
    [surahMeta.number]
  );
  const [shuffledMeanings, setShuffledMeanings] = useState<MufradatPair[]>([]);
  const [selectedArabic, setSelectedArabic] = useState<string | null>(null);
  const [matchedArabics, setMatchedArabics] = useState<Set<string>>(new Set());
  const [wrongMeaning, setWrongMeaning] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [wordsMastered, setWordsMastered] = useState(0);
  const [completedAyahNums, setCompletedAyahNums] = useState<number[]>([]);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const [audioToggleSignal, setAudioToggleSignal] = useState(0);

  const currentAyah = ayahs[ayahIdx];
  const expectedChunks = useMemo(
    () => (currentAyah ? tokenizeIndonesianTranslation(currentAyah.translationId) : []),
    [currentAyah]
  );

  useEffect(() => {
    setChunkTiles(
      shuffleArray(
        expectedChunks.map((text, idx) => ({
          id: `tr-${ayahIdx}-${idx}`,
          text,
        }))
      )
    );
    setPlacedIdx(0);
    setUsedIds(new Set());
    setJustMatchedId(null);
    setWrongId(null);
    setAyahSolved(false);
    setFeedback(null);
  }, [ayahIdx, expectedChunks]);

  useEffect(() => {
    setShuffledMeanings(shuffleArray(mufradatList));
    setSelectedArabic(null);
    setMatchedArabics(new Set());
    setWrongMeaning(null);
  }, [mufradatList]);

  // Desktop keyboard shortcuts: Space toggles Qari audio, Enter advances completed ayah/mufradat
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
      } else if (e.key === 'Enter') {
        if (tab === 'susun_arti' && ayahSolved) {
          e.preventDefault();
          handleNextAyah();
        } else if (tab === 'mufradat' && matchedArabics.size === mufradatList.length) {
          e.preventDefault();
          finishSession();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exitConfirmOpen, finished, tab, ayahSolved, matchedArabics.size, mufradatList.length, ayahIdx, ayahs.length]);

  const handleChunkTap = (tile: { id: string; text: string }) => {
    if (ayahSolved || usedIds.has(tile.id)) return;
    const expected = expectedChunks[placedIdx];
    setTotalAttempts((n) => n + 1);

    if (tile.text === expected) {
      const nextUsed = new Set(usedIds);
      nextUsed.add(tile.id);
      setUsedIds(nextUsed);
      setJustMatchedId(tile.id);
      window.setTimeout(() => {
        setJustMatchedId((prev) => (prev === tile.id ? null : prev));
      }, 260);

      const nextPlaced = placedIdx + 1;
      setPlacedIdx(nextPlaced);
      setCorrectAttempts((n) => n + 1);
      setWordsMastered((n) => n + 1);
      setFeedback(null);

      if (nextPlaced >= expectedChunks.length) {
        setAyahSolved(true);
        if (currentAyah) {
          setCompletedAyahNums((prev) =>
            prev.includes(currentAyah.numberInSurah)
              ? prev
              : [...prev, currentAyah.numberInSurah]
          );
        }
        playAyahComplete(profile.soundEnabled);
      } else {
        playGentleTap(profile.soundEnabled);
      }
    } else {
      setWrongId(tile.id);
      setFeedback('Susunan terjemahan belum pas — perhatikan makna ayat di atas.');
      playSoftHint(profile.soundEnabled);
      if (currentAyah) onRecordMistake(currentAyah);
      window.setTimeout(() => setWrongId(null), 450);
    }
  };

  const handleMeaningMatch = (pair: MufradatPair) => {
    if (!selectedArabic || matchedArabics.has(pair.arabic)) return;
    setTotalAttempts((n) => n + 1);
    if (selectedArabic === pair.arabic) {
      const nextMatched = new Set(matchedArabics);
      nextMatched.add(pair.arabic);
      setMatchedArabics(nextMatched);
      setSelectedArabic(null);
      setCorrectAttempts((n) => n + 1);
      setWordsMastered((n) => n + 1);
      setFeedback(null);

      if (nextMatched.size === mufradatList.length) {
        playAyahComplete(profile.soundEnabled);
      } else {
        playGentleTap(profile.soundEnabled);
      }
    } else {
      setWrongMeaning(pair.arabic);
      setFeedback('Pasangan arti mufradat belum cocok — coba cocokkan lagi.');
      playSoftHint(profile.soundEnabled);
      window.setTimeout(() => setWrongMeaning(null), 450);
    }
  };

  const handleNextAyah = () => {
    if (ayahIdx + 1 < ayahs.length) {
      setAyahIdx((i) => i + 1);
    } else {
      finishSession();
    }
  };

  const finishSession = () => {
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
  };

  const handleRequestExit = () => {
    if (completedAyahNums.length > 0 || placedIdx > 0 || matchedArabics.size > 0 || totalAttempts > 0) {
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
              Susun Arti Selesai!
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
                setAyahIdx(0);
                setMatchedArabics(new Set());
                setSelectedArabic(null);
                setTotalAttempts(0);
                setCorrectAttempts(0);
                setWordsMastered(0);
                setCompletedAyahNums([]);
                setFinished(false);
              }}
              className={`flex-1 min-h-[48px] px-4 py-3 text-sm inline-flex items-center justify-center gap-2 ${theme.secondaryBtn}`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Ulangi</span>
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

  const allMufradatMatched = matchedArabics.size === mufradatList.length;
  const progressPercent =
    tab === 'susun_arti'
      ? Math.round(((ayahIdx + (ayahSolved ? 1 : 0)) / Math.max(1, ayahs.length)) * 100)
      : Math.round((matchedArabics.size / Math.max(1, mufradatList.length)) * 100);

  return (
    <div className={GAMEPLAY_CANVAS_BG}>
      <div className="flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-6 pt-3 sm:pt-5 pb-6 space-y-3.5 sm:space-y-4">
        {/* ROW 1: Floating Frosted Top HUD */}
        <div className="flex items-stretch gap-2">
          <div className={`flex-1 min-w-0 p-1.5 flex items-center gap-1.5 ${HUD_GLASS_CARD}`}>
            <button
              type="button"
              onClick={handleRequestExit}
              aria-label="Keluar dari Susun Arti"
              className="w-9 h-9 rounded-xl bg-white/90 hover:bg-[#EAF6FD] border border-[#D4E7F4] flex items-center justify-center text-slate-700 shrink-0 active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0 rounded-xl bg-[#E3F5EB] px-2.5 py-1">
              <p className="text-[12px] font-black text-slate-900 truncate leading-tight">
                QS. {surahMeta.nameLatin}
                {tab === 'susun_arti' && currentAyah ? ` · Ayat ${currentAyah.numberInSurah}` : ''}
              </p>
              <p className="text-[10.5px] font-bold text-[#226B48] truncate leading-tight mt-0.5">
                Tadabbur &amp; Mufradat · Juz {surahMeta.juz}
              </p>
            </div>
          </div>

          <div className={`px-3 py-1.5 flex items-center gap-1 shrink-0 ${HUD_GLASS_CARD}`}>
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            <span className="text-xs font-black tabular-nums text-amber-600">
              +{wordsMastered * 4}
            </span>
          </div>
        </div>

        {/* ROW 2: Progress Track with Player Avatar */}
        <div className={`px-3 py-2 flex items-center gap-3 ${HUD_GLASS_CARD}`}>
          <GameplayProgressTrack
            profile={profile}
            progressPercent={progressPercent}
            label={
              tab === 'susun_arti'
                ? `Ayat ${ayahIdx + 1} dari ${ayahs.length}`
                : `Kosakata ${matchedArabics.size} dari ${mufradatList.length}`
            }
          />
        </div>

        {/* ROW 3: Crisp Instruction & Sub-Mode Toggle */}
        <div className="flex items-center justify-between gap-2 bg-white/92 backdrop-blur-sm border border-white rounded-2xl px-3 py-1.5 shadow-[0_2px_8px_rgba(24,84,132,0.08)]">
          <p className="text-[11px] font-extrabold text-slate-700 leading-snug">
            {tab === 'susun_arti'
              ? 'Susun penggalan arti sesuai urutan!'
              : 'Pilih kata Arab, lalu ketuk artinya!'}
          </p>
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#E7F3FA] shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('susun_arti');
                setFeedback(null);
              }}
              className={`min-h-[26px] px-2 text-[10.5px] font-black rounded-lg transition-colors whitespace-nowrap ${
                tab === 'susun_arti' ? 'bg-[#22A96B] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              Susun Arti
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('mufradat');
                setFeedback(null);
              }}
              className={`min-h-[26px] px-2 text-[10.5px] font-black rounded-lg transition-colors whitespace-nowrap ${
                tab === 'mufradat' ? 'bg-[#22A96B] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              Mufradat
            </button>
          </div>
        </div>

        {tab === 'susun_arti' && currentAyah ? (
          <>
            {/* HERO MUSHAF PARCHMENT: Arabic Ayah + Built Indonesian Sentence */}
            <MushafFrame innerClassName="space-y-4">
              <div
                dir="rtl"
                className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 pb-3 border-b border-[#EFE3C8]"
              >
                <span
                  style={{ fontSize: `${profile.arabicFontSize}px`, lineHeight: 1.95 }}
                  className={`${arabicFontClass} text-[#14171A]`}
                >
                  {currentAyah.arabic}
                </span>
                <AyahRosette
                  ayahNumber={currentAyah.numberInSurah}
                  variant={ayahSolved ? 'completed' : 'emerald'}
                  size="md"
                />
              </div>

              {/* Indonesian Assembly Slots inside Mushaf */}
              <div className="min-h-[72px] flex flex-wrap items-center justify-center gap-2">
                {expectedChunks.map((chunk, idx) => {
                  const filled = idx < placedIdx;
                  const isCurrent = idx === placedIdx && !ayahSolved;
                  return (
                    <span
                      key={`tr-slot-${idx}`}
                      className={`px-2.5 py-1.5 text-xs font-extrabold rounded-xl transition-all ${
                        filled
                          ? 'bg-[#E5F7EE] border border-[#96DFB9] text-[#115E38]'
                          : isCurrent
                          ? 'bg-amber-100/85 border-2 border-amber-400 text-amber-800 shadow-[0_0_10px_rgba(251,191,36,0.4)]'
                          : 'bg-white/60 border border-dashed border-[#D6C198] text-[#B39B6D]'
                      }`}
                    >
                      {filled ? chunk : `${idx + 1}`}
                    </span>
                  );
                })}
              </div>

              {feedback && !ayahSolved && (
                <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300/80 rounded-xl px-3 py-2 text-center">
                  {feedback}
                </p>
              )}

              {ayahSolved && (
                <div className="flex items-center justify-center gap-1.5 text-xs font-black text-[#1A8854]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Terjemahan tersusun tepat!</span>
                </div>
              )}
            </MushafFrame>

            {/* 3D Ivory Translation Chunk Tiles */}
            {!ayahSolved && (
              <div className="space-y-3">
                <div className="flex items-center gap-3 px-1">
                  <div className="flex-1 h-px bg-[#B2D8EE]" />
                  <span className="text-xs font-black text-slate-800 whitespace-nowrap">
                    Ketuk penggalan arti berikutnya:
                  </span>
                  <div className="flex-1 h-px bg-[#B2D8EE]" />
                </div>

                <div
                  className={`flex flex-wrap items-center justify-center gap-2.5 ${
                    chunkTiles.length > 10
                      ? 'max-h-[34dvh] overflow-y-auto p-2 rounded-2xl bg-white/45 border border-white/80'
                      : ''
                  }`}
                >
                  {chunkTiles.map((tile) => {
                    const used = usedIds.has(tile.id);
                    const isJustMatched = justMatchedId === tile.id;
                    const isWrong = wrongId === tile.id;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        disabled={used && !isJustMatched}
                        onClick={() => handleChunkTap(tile)}
                        className={`min-h-[48px] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-center ${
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
              </div>
            )}
          </>
        ) : (
          /* MUFRADAT MATCHING INSIDE MUSHAF PARCHMENT */
          <div className="space-y-3.5">
            {feedback && (
              <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300/80 rounded-xl px-3 py-2 text-center">
                {feedback}
              </p>
            )}

            <MushafFrame innerClassName="space-y-3">
              <p className="text-xs font-black text-[#1A6B45] text-center">
                1. Pilih Kosakata Arab
              </p>
              <div dir="rtl" className="grid grid-cols-2 gap-2.5">
                {mufradatList.map((pair) => {
                  const matched = matchedArabics.has(pair.arabic);
                  const selected = selectedArabic === pair.arabic;
                  return (
                    <button
                      key={pair.arabic}
                      type="button"
                      disabled={matched}
                      onClick={() => {
                        setSelectedArabic(pair.arabic);
                        setFeedback(null);
                      }}
                      className={`min-h-[58px] px-3 py-2 flex flex-col items-center justify-center gap-0.5 ${
                        matched
                          ? 'opacity-45 bg-[#E6F6EE] border-2 border-[#9ADBB8] rounded-2xl'
                          : selected
                          ? GREEN_TILE_CLASS
                          : IVORY_TILE_CLASS
                      }`}
                    >
                      <span
                        style={{ fontSize: `${Math.min(26, Math.max(20, profile.arabicFontSize - 4))}px` }}
                        className={`${arabicFontClass} font-bold leading-snug`}
                      >
                        {pair.arabic}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">
                        {pair.surahHint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </MushafFrame>

            <div className="space-y-2.5">
              <div className="flex items-center gap-3 px-1">
                <div className="flex-1 h-px bg-[#B2D8EE]" />
                <span className="text-xs font-black text-slate-800 whitespace-nowrap">
                  2. Cocokkan Artinya:
                </span>
                <div className="flex-1 h-px bg-[#B2D8EE]" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {shuffledMeanings.map((pair) => {
                  const matched = matchedArabics.has(pair.arabic);
                  const isWrong = wrongMeaning === pair.arabic;
                  return (
                    <button
                      key={`meaning-${pair.arabic}`}
                      type="button"
                      disabled={matched || !selectedArabic}
                      onClick={() => handleMeaningMatch(pair)}
                      className={`w-full min-h-[50px] px-4 py-2.5 text-left flex items-center justify-between gap-2 text-xs sm:text-sm font-extrabold ${
                        matched
                          ? 'opacity-55 bg-[#E6F6EE] border-2 border-[#9ADBB8] rounded-2xl text-[#14653D]'
                          : isWrong
                          ? WRONG_TILE_CLASS
                          : !selectedArabic
                          ? 'bg-white/75 border-2 border-[#D4E6F0] rounded-2xl text-slate-500 cursor-not-allowed'
                          : IVORY_TILE_CLASS
                      }`}
                    >
                      <span>{pair.meaningId}</span>
                      {matched && <CheckCircle2 className="w-4 h-4 text-[#1E9E63] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* STICKY BOTTOM ACTION DOCK */}
      <div className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#C8E2F2] px-3 sm:px-6 py-2.5 pb-safe shadow-[0_-4px_16px_rgba(24,84,132,0.08)]">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2.5 sm:gap-4">
          {currentAyah ? (
            <AudioPlayButton
              audioUrl={currentAyah.audioUrl}
              qari={profile.qari}
              ageMode={profile.ageMode}
              colorScheme={profile.colorScheme}
              toggleSignal={audioToggleSignal}
              shortcutHint="Spasi"
              variant="dock"
            />
          ) : (
            <div />
          )}

          {tab === 'susun_arti' && ayahSolved ? (
            <button
              type="button"
              onClick={handleNextAyah}
              className={`flex-1 max-w-[225px] min-h-[46px] px-4 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
            >
              <span>
                {ayahIdx + 1 < ayahs.length ? 'Benar! Lanjutkan...' : 'Selesai'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
              <kbd className="hidden md:inline-block ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded bg-white/20 text-white leading-none">
                ↵
              </kbd>
            </button>
          ) : tab === 'mufradat' && allMufradatMatched ? (
            <button
              type="button"
              onClick={finishSession}
              className={`flex-1 max-w-[225px] min-h-[46px] px-4 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
            >
              <span>Simpan Progres</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
              <kbd className="hidden md:inline-block ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded bg-white/20 text-white leading-none">
                ↵
              </kbd>
            </button>
          ) : (
            <span className="text-[11px] font-extrabold text-slate-500 text-right">
              {tab === 'susun_arti'
                ? `${placedIdx}/${expectedChunks.length} bagian`
                : `${matchedArabics.size}/${mufradatList.length} cocok`}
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
