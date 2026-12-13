import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  GitCompareArrows,
  Lightbulb,
} from 'lucide-react';
import { MutasyabihatChallenge, UserProfile } from '../../types';
import { MUTASYABIHAT_BANK } from '../../data/mutasyabihatBank';
import { buildAyahAudioUrl } from '../../data/surahCatalog';
import { getArabicFontClass, getThemeClasses } from '../../utils/themeTokens';
import { tokenizeArabicAyah } from '../../utils/arabicTokenizer';
import { playAyahComplete, playSoftHint } from '../../utils/soundEffects';
import { AudioPlayButton } from '../AudioPlayButton';
import {
  AyahRosette,
  GLOSSY_GREEN_CTA,
  GREEN_TILE_CLASS,
  HUD_GLASS_CARD,
  IVORY_TILE_CLASS,
  MushafFrame,
  WRONG_TILE_CLASS,
} from './GameplayChrome';

interface MutasyabihatViewProps {
  challenges: MutasyabihatChallenge[];
  solvedIds: string[];
  profile: UserProfile;
  onSolveChallenge: (challengeId: string, isCorrect: boolean) => void;
}

type CategoryFilter = 'Semua' | 'Juz 30' | 'Juz 29' | 'Ayat Mirip';

function isValidChallenge(item: MutasyabihatChallenge | undefined | null): item is MutasyabihatChallenge {
  return Boolean(
    item &&
      typeof item.id === 'string' &&
      Array.isArray(item.verses) &&
      item.verses.length >= 2 &&
      typeof item.verses[0]?.arabic === 'string' &&
      typeof item.verses[1]?.arabic === 'string'
  );
}

export const MutasyabihatView: React.FC<MutasyabihatViewProps> = ({
  challenges,
  solvedIds,
  profile,
  onSolveChallenge,
}) => {
  const theme = getThemeClasses();
  const arabicFontClass = getArabicFontClass(profile.arabicFontFamily);

  const safeChallenges = useMemo(() => {
    const valid = Array.isArray(challenges) ? challenges.filter(isValidChallenge) : [];
    return valid.length > 0 ? valid : MUTASYABIHAT_BANK;
  }, [challenges]);

  const [filter, setFilter] = useState<CategoryFilter>('Semua');
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);

  const filteredChallenges = useMemo(() => {
    if (filter === 'Semua') return safeChallenges;
    return safeChallenges.filter((c) => c.category === filter);
  }, [safeChallenges, filter]);

  const activeChallenge = useMemo(
    () => safeChallenges.find((c) => c.id === activeChallengeId) || null,
    [safeChallenges, activeChallengeId]
  );

  const handleOpenChallenge = (id: string) => {
    setActiveChallengeId(id);
    setPickedIndex(null);
  };

  const handlePickAnswer = (idx: number) => {
    if (!activeChallenge || pickedIndex !== null) return;
    setPickedIndex(idx);
    const isCorrect = idx === activeChallenge.correctIndex;
    if (isCorrect) {
      playAyahComplete(profile.soundEnabled);
    } else {
      playSoftHint(profile.soundEnabled);
    }
    onSolveChallenge(activeChallenge.id, isCorrect);
  };

  const handleNextChallenge = () => {
    if (!activeChallenge || filteredChallenges.length === 0) return;
    const currentListIdx = filteredChallenges.findIndex((c) => c.id === activeChallenge.id);
    const nextIdx = currentListIdx >= 0 ? (currentListIdx + 1) % filteredChallenges.length : 0;
    const nextItem = filteredChallenges[nextIdx];
    if (nextItem) {
      handleOpenChallenge(nextItem.id);
    }
  };

  // Active Challenge + Visual Diff View (Sunlit Sky + Warm Mushaf Parchment)
  if (activeChallenge) {
    const answered = pickedIndex !== null;
    const isCorrect = pickedIndex === activeChallenge.correctIndex;

    return (
      <div className="max-w-3xl mx-auto rounded-3xl bg-gradient-to-b from-[#BCE4FA] via-[#DDF1FD] to-[#EEF8FE] border-2 border-[#C4E2F4] p-3.5 sm:p-5 space-y-3.5">
        {/* Top Frosted HUD Bar */}
        <div className={`p-1.5 flex items-center justify-between gap-2 ${HUD_GLASS_CARD}`}>
          <button
            type="button"
            onClick={() => {
              setActiveChallengeId(null);
              setPickedIndex(null);
            }}
            className="min-h-[36px] px-3 py-1 rounded-xl bg-white hover:bg-[#EAF6FD] border border-[#D4E7F4] text-xs font-black text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali</span>
          </button>

          <span className="px-2.5 py-1 rounded-xl bg-[#E3F5EB] text-[11px] font-black text-[#1A6B45] truncate">
            {activeChallenge.anchorSurahLabel}
          </span>
        </div>

        {/* Question Strip */}
        <div className="bg-white/92 border border-white rounded-2xl px-3.5 py-2.5 shadow-xs">
          <h2 className="text-[13.5px] font-black leading-snug text-slate-900 text-center">
            {activeChallenge.promptQuestion}
          </h2>
        </div>

        {/* 2 Tactile 3D Ivory Choices */}
        <div className="grid grid-cols-1 gap-2.5">
          {activeChallenge.verses.map((verse, idx) => {
            const isPicked = pickedIndex === idx;
            const isTrueAnswer = idx === activeChallenge.correctIndex;

            let stateClasses = IVORY_TILE_CLASS;
            if (answered) {
              if (isTrueAnswer) {
                stateClasses = GREEN_TILE_CLASS;
              } else if (isPicked && !isTrueAnswer) {
                stateClasses = WRONG_TILE_CLASS;
              } else {
                stateClasses = 'bg-white/70 border-2 border-[#D4E4EE] rounded-2xl opacity-65';
              }
            }

            return (
              <button
                key={`${verse.surahNumber}-${verse.ayahNumber}-${idx}`}
                type="button"
                disabled={answered}
                onClick={() => handlePickAnswer(idx)}
                className={`p-4 text-right flex flex-col gap-1.5 ${stateClasses}`}
              >
                <div className="flex items-center justify-between w-full text-left">
                  <span className="text-[11px] font-black text-slate-600">
                    Pilihan {idx === 0 ? 'A' : 'B'}
                  </span>
                  {answered && isTrueAnswer && (
                    <span className="inline-flex items-center gap-1 text-xs font-black text-[#0F5132]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Tepat</span>
                    </span>
                  )}
                  {answered && isPicked && !isTrueAnswer && (
                    <span className="inline-flex items-center gap-1 text-xs font-black text-amber-800">
                      <AlertCircle className="w-4 h-4" />
                      <span>Pembanding</span>
                    </span>
                  )}
                </div>

                <p
                  dir="rtl"
                  style={{
                    fontSize: `${Math.min(28, Math.max(21, profile.arabicFontSize - 4))}px`,
                    lineHeight: 1.9,
                  }}
                  className={`${arabicFontClass} w-full text-[#15181C]`}
                >
                  {verse.arabic}
                </p>
              </button>
            );
          })}
        </div>

        {/* Visual Diff Comparison inside Double-Bordered Mushaf Parchment */}
        {answered && (
          <MushafFrame innerClassName="space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAE0C8]">
              <div className="flex items-center gap-1.5">
                <GitCompareArrows className="w-4 h-4 text-[#188652]" />
                <h3 className="text-sm font-black text-slate-900">
                  Perbedaan Ayat
                </h3>
              </div>
              <span
                className={`text-xs font-black ${
                  isCorrect ? 'text-[#188652]' : 'text-amber-700'
                }`}
              >
                {isCorrect ? 'Jawaban Tepat' : 'Perhatikan Pembeda'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {activeChallenge.verses.map((verse, vIdx) => {
                const tokens = tokenizeArabicAyah(verse.arabic);
                const diffIndices = Array.isArray(verse.diffIndices) ? verse.diffIndices : [];
                const isFirst = vIdx === 0;
                return (
                  <div
                    key={`diff-${verse.surahNumber}-${verse.ayahNumber}-${vIdx}`}
                    className="p-3 rounded-2xl bg-white/80 border border-[#E7D8B6] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-black text-slate-900">
                        {verse.surahName} : {verse.ayahNumber}
                      </span>
                      <span
                        className={`font-black ${
                          isFirst ? 'text-[#188652]' : 'text-amber-700'
                        }`}
                      >
                        {isFirst ? '● Pembeda A' : '▲ Pembeda B'}
                      </span>
                    </div>

                    <div
                      dir="rtl"
                      style={{
                        fontSize: `${Math.min(28, Math.max(21, profile.arabicFontSize - 4))}px`,
                        lineHeight: 2,
                      }}
                      className={`${arabicFontClass} flex flex-wrap items-center gap-x-1.5 gap-y-1`}
                    >
                      {tokens.map((word, wIdx) => {
                        const isDiff = diffIndices.includes(wIdx);
                        return (
                          <span
                            key={`w-${wIdx}`}
                            className={
                              isDiff
                                ? isFirst
                                  ? 'px-1.5 py-0.5 rounded-lg bg-[#DCF7E9] text-[#0E5132] underline decoration-2 decoration-[#1E9E63] underline-offset-4'
                                  : 'px-1.5 py-0.5 rounded-lg bg-amber-100 text-amber-950 underline decoration-2 decoration-amber-600 underline-offset-4'
                                : 'text-[#15181C]'
                            }
                          >
                            {word}
                          </span>
                        );
                      })}
                      <AyahRosette
                        ayahNumber={verse.ayahNumber}
                        variant="emerald"
                        size="sm"
                      />
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-1">
                      <p className="text-xs font-semibold leading-relaxed text-slate-600 flex-1">
                        {verse.translationId}
                      </p>
                      <AudioPlayButton
                        audioUrl={buildAyahAudioUrl(
                          verse.surahNumber,
                          verse.ayahNumber,
                          profile.qari
                        )}
                        qari={profile.qari}
                        ageMode={profile.ageMode}
                        colorScheme={profile.colorScheme}
                        compact
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Concise Kaidah Mutasyabihat */}
            <div className="p-3 rounded-2xl bg-white/75 border border-[#E7D8B6] space-y-1">
              <p className="text-xs font-black text-slate-900">
                {activeChallenge.kaidahTitle}
              </p>
              <p className="text-xs font-semibold leading-relaxed text-slate-600">
                {activeChallenge.kaidahExplanation}
              </p>
              <div className="pt-1 flex items-start gap-1.5 text-xs font-extrabold text-[#16653E]">
                <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
                <span>{activeChallenge.memoryAnchor}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextChallenge}
              className={`w-full min-h-[46px] px-4 py-2.5 text-sm inline-flex items-center justify-center gap-2 ${GLOSSY_GREEN_CTA}`}
            >
              <span>Tantangan Berikutnya</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </MushafFrame>
        )}
      </div>
    );
  }

  // Clean Single-Column Mutasyabihat List View
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black tracking-tight text-[#1E8E5A]">
            Mutasyabihat
          </h1>
          <p className="text-xs font-bold tabular-nums text-slate-500">
            {solvedIds.length}/{safeChallenges.length} pasangan tuntas
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const firstUnsolved =
              filteredChallenges.find((c) => !solvedIds.includes(c.id)) ||
              filteredChallenges[0];
            if (firstUnsolved) handleOpenChallenge(firstUnsolved.id);
          }}
          className={`min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${theme.primaryBtn}`}
        >
          <GitCompareArrows className="w-3.5 h-3.5" />
          <span>Mulai Acak</span>
        </button>
      </div>

      {/* Category Filter */}
      <div className={`grid grid-cols-4 gap-1 p-1 rounded-2xl ${theme.cardSubtle}`}>
        {(['Semua', 'Juz 30', 'Juz 29', 'Ayat Mirip'] as CategoryFilter[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`min-h-[34px] px-1.5 py-1 text-[11px] font-extrabold rounded-xl whitespace-nowrap transition-colors ${
              filter === cat ? 'bg-[#369EC7] text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            {cat === 'Ayat Mirip' ? 'Mirip' : cat}
          </button>
        ))}
      </div>

      {/* Responsive Challenge Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredChallenges.map((item) => {
          const solved = solvedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpenChallenge(item.id)}
              className="w-full p-4 rounded-2xl text-left flex items-center justify-between gap-3 bg-white border-2 border-[#DCEBE8] shadow-[0_2px_0_0_#D2E4E0] hover:border-[#4EB7DF] active:translate-y-0.5 transition-all"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold truncate text-slate-900">
                    {item.title}
                  </span>
                  {solved && (
                    <CheckCircle2 className="w-4 h-4 text-[#1E9E63] shrink-0" />
                  )}
                </div>
                <p
                  dir="rtl"
                  className={`${arabicFontClass} text-lg text-right truncate text-slate-600`}
                >
                  {item.verses[0]?.arabic || ''}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
