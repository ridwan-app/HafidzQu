import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Flame,
  Heart,
  Keyboard,
  Lightbulb,
  Lock,
  Mic,
  Star,
} from 'lucide-react';
import {
  AyahData,
  SusunDifficulty,
  UserProfile,
} from '../../types';
import { getArabicFontClass, getThemeClasses } from '../../utils/themeTokens';
import {
  pickSmartDistractors,
  shuffleArray,
  tokenizeArabicAyah,
} from '../../utils/arabicTokenizer';
import { AudioPlayButton } from '../AudioPlayButton';
import {
  playAyahComplete,
  playGentleTap,
  playSessionCelebration,
  playSoftHint,
} from '../../utils/soundEffects';
import { TasmiEvaluationResponse } from '../../services/tasmiService';
import { FlaggedLiveWord } from '../../utils/arabicSpeechMatcher';
import { TasmiVoicePanel } from './TasmiVoicePanel';
import { SessionCelebration } from './SessionCelebration';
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

interface WordTile {
  id: string;
  text: string;
  isDistractor: boolean;
}

export interface SusunAyahItem {
  surahNumber: number;
  surahNameLatin: string;
  ayah: AyahData;
  srsItemId?: string;
}

interface SusunAyatSessionProps {
  title: string;
  subtitle: string;
  items: SusunAyahItem[];
  allContextArabic: string[];
  difficulty: SusunDifficulty;
  onChangeDifficulty?: (diff: SusunDifficulty) => void;
  profile: UserProfile;
  isMurajaahDrill?: boolean;
  initialTasmiMode?: boolean;
  canUseTasmi?: boolean;
  onRequireApproval?: () => void;
  onRecordMistake: (item: SusunAyahItem) => void;
  onAyahDrillOutcome?: (srsItemId: string, hadMistake: boolean) => void;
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
  nextChunkLabel?: string;
  onContinueNextChunk?: () => void;
  onExit: () => void;
}

export const SusunAyatSession: React.FC<SusunAyatSessionProps> = ({
  title,
  subtitle,
  items,
  allContextArabic,
  difficulty,
  onChangeDifficulty,
  profile,
  isMurajaahDrill = false,
  initialTasmiMode = false,
  canUseTasmi = false,
  onRequireApproval,
  onRecordMistake,
  onAyahDrillOutcome,
  onCompleteSession,
  nextChunkLabel,
  onContinueNextChunk,
  onExit,
}) => {
  const theme = getThemeClasses();
  const arabicFontClass = getArabicFontClass(profile.arabicFontFamily);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [placedCount, setPlacedCount] = useState(0);
  const [tiles, setTiles] = useState<WordTile[]>([]);
  const [usedTileIds, setUsedTileIds] = useState<Set<string>>(new Set());
  const [justMatchedTileId, setJustMatchedTileId] = useState<string | null>(null);
  const [wrongTileId, setWrongTileId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [ayahCompleted, setAyahCompleted] = useState(false);

  const [hearts, setHearts] = useState(5);
  const [hintsLeft, setHintsLeft] = useState(3);
  const [combo, setCombo] = useState(0);
  const [tasmiMode, setTasmiMode] = useState(Boolean(initialTasmiMode && canUseTasmi));
  const [tasmiResult, setTasmiResult] = useState<TasmiEvaluationResponse | null>(null);

  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [wordsMastered, setWordsMastered] = useState(0);
  const [ayahHadMistake, setAyahHadMistake] = useState(false);
  const [completedAyahNums, setCompletedAyahNums] = useState<number[]>([]);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [runNonce, setRunNonce] = useState(0);
  const [audioToggleSignal, setAudioToggleSignal] = useState(0);
  const [flaggedWordsMap, setFlaggedWordsMap] = useState<Record<number, FlaggedLiveWord>>({});

  const flaggedWordsList = useMemo(
    () =>
      Object.values(flaggedWordsMap).sort((a, b) => a.wordIndex - b.wordIndex),
    [flaggedWordsMap]
  );

  const hasAutoFinishedRef = useRef(false);
  const pendingPlacedForIndexRef = useRef<{ index: number; placed: number } | null>(null);
  const mushafViewportRef = useRef<HTMLDivElement | null>(null);
  const currentSlotRef = useRef<HTMLSpanElement | null>(null);

  const currentItem = items[currentIndex];

  // Pre-tokenize every ayah in the selected range for continuous multi-line Mushaf rendering
  const tokenizedItems = useMemo(
    () => items.map((item) => tokenizeArabicAyah(item.ayah.arabic)),
    [items]
  );

  // Flattened full-range words + offsets for continuous multi-ayah Live Tasmi'
  const { allRangeWords, rangeWordOffsets, rangeArabicCombined } = useMemo(() => {
    const flat: string[] = [];
    const offsets: number[] = [];
    for (const tokens of tokenizedItems) {
      offsets.push(flat.length);
      for (const t of tokens) flat.push(t);
    }
    const combined = items.map((it) => it.ayah.arabic).join(' ۝ ');
    return {
      allRangeWords: flat,
      rangeWordOffsets: offsets,
      rangeArabicCombined: combined,
    };
  }, [tokenizedItems, items]);

  const expectedTokens = useMemo(
    () => tokenizedItems[currentIndex] || [],
    [tokenizedItems, currentIndex]
  );

  const currentAyahIdentityKey = currentItem
    ? `${currentItem.surahNumber}:${currentItem.ayah.numberInSurah}`
    : '';

  const expectedTokensRef = useRef<string[]>(expectedTokens);
  const allContextArabicRef = useRef<string[]>(allContextArabic);
  const sessionFinishedRef = useRef<boolean>(sessionFinished);

  expectedTokensRef.current = expectedTokens;
  allContextArabicRef.current = allContextArabic;
  sessionFinishedRef.current = sessionFinished;

  const globalPlacedCount = sessionFinished
    ? allRangeWords.length
    : (rangeWordOffsets[currentIndex] ?? 0) + placedCount;

  // Build word bank ONLY when the active ayah identity, difficulty, or manual repeat changes.
  // Never depend on unstable array references from parent re-renders (e.g. when onCompleteSession updates App state),
  // otherwise the final ayah gets wiped back to placedCount = 0 right as the session completes!
  useEffect(() => {
    if (!currentAyahIdentityKey || sessionFinishedRef.current) return;
    const tokensForAyah = expectedTokensRef.current;
    const baseTiles: WordTile[] = tokensForAyah.map((word, idx) => ({
      id: `w-${currentIndex}-${idx}`,
      text: word,
      isDistractor: false,
    }));

    let fullTiles = [...baseTiles];
    if (difficulty === 3) {
      const distractors = pickSmartDistractors(tokensForAyah, allContextArabicRef.current, 2);
      const distractorTiles: WordTile[] = distractors.map((word, idx) => ({
        id: `d-${currentIndex}-${idx}`,
        text: word,
        isDistractor: true,
      }));
      fullTiles = [...baseTiles, ...distractorTiles];
    }

    const pending =
      pendingPlacedForIndexRef.current && pendingPlacedForIndexRef.current.index === currentIndex
        ? pendingPlacedForIndexRef.current.placed
        : 0;
    pendingPlacedForIndexRef.current = null;

    const clampedInitialPlaced = Math.max(0, Math.min(tokensForAyah.length, pending));
    const initialUsed = new Set<string>();
    for (let i = 0; i < clampedInitialPlaced; i++) {
      const targetWord = tokensForAyah[i];
      const match = baseTiles.find((t) => !initialUsed.has(t.id) && t.text === targetWord);
      if (match) initialUsed.add(match.id);
    }

    setTiles(shuffleArray(fullTiles));
    setPlacedCount(clampedInitialPlaced);
    setUsedTileIds(initialUsed);
    setJustMatchedTileId(null);
    setWrongTileId(null);
    setFeedbackMessage(null);
    setTasmiResult(null);
    setAyahCompleted(clampedInitialPlaced >= tokensForAyah.length && tokensForAyah.length > 0);
    setAyahHadMistake(false);
  }, [currentIndex, currentAyahIdentityKey, difficulty, runNonce]);

  // Natural Mushaf reading auto-scroll:
  // Stay completely still while the active slot is in the upper/middle area so completed ayahs
  // stay visible above it, and NEVER jump to the bottom when a mid-range ayah finishes.
  useEffect(() => {
    const viewport = mushafViewportRef.current;
    if (!viewport) return;

    const frame = window.requestAnimationFrame(() => {
      const vpHeight = viewport.clientHeight;
      if (vpHeight <= 0) return;

      const maxScroll = Math.max(0, viewport.scrollHeight - vpHeight);
      const activeSlot = currentSlotRef.current;
      const isFinalAyah = currentIndex >= items.length - 1;

      if (!activeSlot) {
        // Only gently reveal the bottom once the VERY LAST ayah of the range is finished
        if ((sessionFinished || (ayahCompleted && isFinalAyah)) && maxScroll > 0) {
          const gentleBottom = Math.max(0, maxScroll - 12);
          if (viewport.scrollTop < gentleBottom - 6) {
            viewport.scrollTo({
              top: gentleBottom,
              behavior: 'smooth',
            });
          }
        }
        return;
      }

      const vpRect = viewport.getBoundingClientRect();
      const slotRect = activeSlot.getBoundingClientRect();
      const slotTopInVp = slotRect.top - vpRect.top;
      const slotBottomInVp = slotRect.bottom - vpRect.top;
      const relativeTop = slotTopInVp + viewport.scrollTop;
      const relativeBottom = slotBottomInVp + viewport.scrollTop;

      // Case 1: Active slot is above the visible top edge (e.g. session reset or manual scroll down)
      if (slotTopInVp < 8) {
        const targetTop =
          relativeBottom <= vpHeight - 24 ? 0 : Math.max(0, relativeTop - Math.round(vpHeight * 0.4));
        viewport.scrollTo({
          top: targetTop,
          behavior: 'smooth',
        });
        return;
      }

      // Case 2: Only begin scrolling once the active slot actually reaches the lower edge
      // of the Mushaf box, shifting upward minimally so the slot rests comfortably in the lower half
      // while keeping all previous completed lines visible above it.
      const bottomTriggerY = vpHeight - 24;
      if (slotBottomInVp > bottomTriggerY) {
        const slotHeight = slotRect.height || 40;
        const desiredBottomInVp = Math.max(slotHeight + 24, Math.round(vpHeight * 0.72));
        const delta = slotBottomInVp - desiredBottomInVp;
        const targetScrollTop = Math.max(
          0,
          Math.min(maxScroll, viewport.scrollTop + delta)
        );
        if (Math.abs(targetScrollTop - viewport.scrollTop) > 6) {
          viewport.scrollTo({
            top: targetScrollTop,
            behavior: 'smooth',
          });
        }
      }
      // Otherwise: keep Mushaf completely steady so completed ayahs above stay undisturbed!
    });

    return () => window.cancelAnimationFrame(frame);
  }, [currentIndex, items.length, placedCount, difficulty, ayahCompleted, sessionFinished]);

  const handleNextAyah = useCallback(() => {
    if (currentIndex + 1 < items.length) {
      setCurrentIndex((i) => i + 1);
    } else {
      if (hasAutoFinishedRef.current) return;
      hasAutoFinishedRef.current = true;
      const accuracy =
        totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
      const starsEarned = accuracy >= 90 ? 3 : accuracy >= 70 ? 2 : 1;
      const xpEarned = Math.max(15, wordsMastered * 4 + (difficulty - 1) * 15);
      const allDoneNumbers = items.map((it) => it.ayah.numberInSurah);
      sessionFinishedRef.current = true;
      setSessionFinished(true);
      if (tasmiMode) {
        playSessionCelebration(profile.soundEnabled);
      }
      onCompleteSession({
        accuracy,
        wordsMastered,
        xpEarned,
        starsEarned,
        totalAttempts,
        correctAttempts,
        completedAyahs: allDoneNumbers.length,
        completedAyahNumbers: allDoneNumbers,
      });
    }
  }, [
    currentIndex,
    items,
    totalAttempts,
    correctAttempts,
    wordsMastered,
    difficulty,
    tasmiMode,
    profile.soundEnabled,
    onCompleteSession,
  ]);

  // Smoothly auto-advance to next ayah in Tap mode, and auto-open celebration immediately upon finishing the last ayah
  useEffect(() => {
    if (!ayahCompleted || sessionFinished) return;
    if (currentIndex + 1 < items.length) {
      if (tasmiMode) return;
      const timer = window.setTimeout(() => {
        setCurrentIndex((i) => (i + 1 < items.length ? i + 1 : i));
      }, 520);
      return () => window.clearTimeout(timer);
    }
    const finishTimer = window.setTimeout(() => {
      handleNextAyah();
    }, 480);
    return () => window.clearTimeout(finishTimer);
  }, [ayahCompleted, sessionFinished, tasmiMode, currentIndex, items.length, handleNextAyah]);

  // Desktop keyboard shortcuts: Space toggles Qari audio, Enter advances completed ayah
  useEffect(() => {
    if (exitConfirmOpen || sessionFinished) return;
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
      } else if (e.key === 'Enter' && ayahCompleted) {
        e.preventDefault();
        handleNextAyah();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exitConfirmOpen, sessionFinished, ayahCompleted, handleNextAyah]);

  const comboMultiplier = combo >= 8 ? 4 : combo >= 5 ? 3 : combo >= 3 ? 2 : 1;
  const liveScorePreview = wordsMastered * 4;

  const markAyahMistake = () => {
    if (!ayahHadMistake && currentItem) {
      setAyahHadMistake(true);
      onRecordMistake(currentItem);
    }
  };

  const handleTileTap = (tile: WordTile) => {
    if (ayahCompleted || usedTileIds.has(tile.id) || hearts <= 0) return;

    const targetWord = expectedTokens[placedCount];
    setTotalAttempts((n) => n + 1);

    if (!tile.isDistractor && tile.text === targetWord) {
      const nextUsed = new Set(usedTileIds);
      nextUsed.add(tile.id);
      setUsedTileIds(nextUsed);
      setJustMatchedTileId(tile.id);
      window.setTimeout(() => {
        setJustMatchedTileId((prev) => (prev === tile.id ? null : prev));
      }, 280);

      const nextPlaced = placedCount + 1;
      setPlacedCount(nextPlaced);
      setCorrectAttempts((n) => n + 1);
      setWordsMastered((n) => n + 1);
      setCombo((c) => c + 1);
      setWrongTileId(null);
      setFeedbackMessage(null);

      if (nextPlaced >= expectedTokens.length) {
        setAyahCompleted(true);
        setCompletedAyahNums((prev) =>
          prev.includes(currentItem.ayah.numberInSurah)
            ? prev
            : [...prev, currentItem.ayah.numberInSurah]
        );
        playAyahComplete(profile.soundEnabled);
        if (isMurajaahDrill && currentItem.srsItemId && onAyahDrillOutcome) {
          onAyahDrillOutcome(currentItem.srsItemId, ayahHadMistake);
        }
      } else {
        playGentleTap(profile.soundEnabled);
      }
    } else {
      playSoftHint(profile.soundEnabled);
      setWrongTileId(tile.id);
      setCombo(0);
      setHearts((h) => Math.max(0, h - 1));
      markAyahMistake();
      setFeedbackMessage(
        tile.isDistractor
          ? 'Kata pengecoh (Mutqin) — kata ini bukan bagian dari ayat ini.'
          : 'Belum tepat urutannya — dengarkan murottal atau coba kata lain.'
      );
      window.setTimeout(() => {
        setWrongTileId((prev) => (prev === tile.id ? null : prev));
      }, 450);
    }
  };

  const handleUseHint = () => {
    if (hintsLeft <= 0 || ayahCompleted || hearts <= 0) return;
    const targetWord = expectedTokens[placedCount];
    const matchingTile = tiles.find(
      (t) => !t.isDistractor && !usedTileIds.has(t.id) && t.text === targetWord
    );
    if (!matchingTile) return;

    setHintsLeft((h) => h - 1);
    const nextUsed = new Set(usedTileIds);
    nextUsed.add(matchingTile.id);
    setUsedTileIds(nextUsed);
    setJustMatchedTileId(matchingTile.id);
    window.setTimeout(() => {
      setJustMatchedTileId((prev) => (prev === matchingTile.id ? null : prev));
    }, 280);

    const nextPlaced = placedCount + 1;
    setPlacedCount(nextPlaced);
    setWordsMastered((n) => n + 1);
    setFeedbackMessage('Petunjuk digunakan: satu kata berikutnya telah diletakkan.');
    playGentleTap(profile.soundEnabled);

    if (nextPlaced >= expectedTokens.length) {
      setAyahCompleted(true);
      setCompletedAyahNums((prev) =>
        prev.includes(currentItem.ayah.numberInSurah)
          ? prev
          : [...prev, currentItem.ayah.numberInSurah]
      );
      playAyahComplete(profile.soundEnabled);
      if (isMurajaahDrill && currentItem.srsItemId && onAyahDrillOutcome) {
        onAyahDrillOutcome(currentItem.srsItemId, true);
      }
    }
  };

  const handleRequestExit = () => {
    const hasProgress = completedAyahNums.length > 0 || placedCount > 0 || totalAttempts > 0;
    if (hasProgress) {
      setExitConfirmOpen(true);
    } else {
      onExit();
    }
  };

  const handleSaveAndExit = () => {
    if (completedAyahNums.length > 0 && !isMurajaahDrill) {
      const accuracy =
        totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
      const xpEarned = Math.max(8, wordsMastered * 4);
      onCompleteSession({
        accuracy,
        wordsMastered,
        xpEarned,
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

  const handleRecoverHearts = () => {
    setHearts(3);
    setFeedbackMessage('Hati dipulihkan. Tenangkan bacaan dan lanjutkan perlahan.');
  };

  const handleTasmiRangeLiveProgress = (
    globalMatchedWords: number,
    runFlaggedWords: FlaggedLiveWord[] = [],
    runStartWordIndex = 0
  ) => {
    if (!currentItem || sessionFinished) return;
    const totalRangeWords = allRangeWords.length;
    const clampedGlobal = Math.max(0, Math.min(totalRangeWords, globalMatchedWords));
    const prevGlobal = (rangeWordOffsets[currentIndex] ?? 0) + placedCount;

    // Reconcile amber soft-warning flags for the active listening run [runStartWordIndex, clampedGlobal)
    if (clampedGlobal > runStartWordIndex) {
      setFlaggedWordsMap((prev) => {
        const next: Record<number, FlaggedLiveWord> = { ...prev };
        let changed = false;

        for (let idx = runStartWordIndex; idx < clampedGlobal; idx++) {
          if (idx in next) {
            delete next[idx];
            changed = true;
          }
        }
        for (const fw of runFlaggedWords) {
          if (fw.wordIndex >= runStartWordIndex && fw.wordIndex < clampedGlobal) {
            const existing = prev[fw.wordIndex];
            if (
              !existing ||
              existing.reason !== fw.reason ||
              existing.heardText !== fw.heardText
            ) {
              changed = true;
            }
            next[fw.wordIndex] = fw;
          }
        }
        return changed ? next : prev;
      });
    }

    if (clampedGlobal <= prevGlobal) return;

    const newlyMatched = clampedGlobal - prevGlobal;
    setFeedbackMessage(null);
    setTotalAttempts((n) => n + newlyMatched);
    setCorrectAttempts((n) => n + newlyMatched);
    setWordsMastered((n) => n + newlyMatched);
    setCombo((c) => c + newlyMatched);

    // Determine which ayah and word offset this global position maps to
    let targetAyahIdx = currentIndex;
    let remaining = clampedGlobal;
    for (let i = 0; i < tokenizedItems.length; i++) {
      const len = tokenizedItems[i].length;
      if (remaining < len) {
        targetAyahIdx = i;
        break;
      }
      remaining -= len;
      targetAyahIdx = i;
    }

    // Whole range completed: immediately reveal the final word in full inside the Mushaf,
    // then let the smooth 480ms auto-finish timer transition to the completion & AI Tahsin card.
    if (clampedGlobal >= totalRangeWords) {
      const lastIdx = items.length - 1;
      const lastLen = tokenizedItems[lastIdx]?.length ?? 0;
      const allDoneNumbers = items.map((it) => it.ayah.numberInSurah);

      if (isMurajaahDrill && onAyahDrillOutcome) {
        for (let i = currentIndex; i < items.length; i++) {
          const srsId = items[i]?.srsItemId;
          if (srsId) onAyahDrillOutcome(srsId, i === currentIndex ? ayahHadMistake : false);
        }
      }

      if (lastIdx !== currentIndex) {
        pendingPlacedForIndexRef.current = { index: lastIdx, placed: lastLen };
        setCurrentIndex(lastIdx);
      } else {
        setPlacedCount(lastLen);
        setAyahCompleted(true);
      }

      setCompletedAyahNums(allDoneNumbers);
      playAyahComplete(profile.soundEnabled);
      return;
    }

    // Still inside the same ayah
    if (targetAyahIdx === currentIndex) {
      const nextPlaced = remaining;
      const nextUsed = new Set(usedTileIds);
      for (let i = placedCount; i < nextPlaced; i++) {
        const expectedWord = expectedTokens[i];
        const matchingTile = tiles.find(
          (t) => !t.isDistractor && !nextUsed.has(t.id) && t.text === expectedWord
        );
        if (matchingTile) nextUsed.add(matchingTile.id);
      }
      setUsedTileIds(nextUsed);
      setPlacedCount(nextPlaced);
      playGentleTap(profile.soundEnabled);
      return;
    }

    // Crossed one or more ayah boundaries seamlessly without stopping the mic!
    const newlyCompletedNums: number[] = [];
    for (let i = currentIndex; i < targetAyahIdx; i++) {
      const itemDone = items[i];
      if (itemDone) {
        newlyCompletedNums.push(itemDone.ayah.numberInSurah);
        if (isMurajaahDrill && itemDone.srsItemId && onAyahDrillOutcome) {
          onAyahDrillOutcome(itemDone.srsItemId, i === currentIndex ? ayahHadMistake : false);
        }
      }
    }

    if (newlyCompletedNums.length > 0) {
      setCompletedAyahNums((prev) => {
        const merged = new Set(prev);
        newlyCompletedNums.forEach((n) => merged.add(n));
        return Array.from(merged);
      });
    }

    pendingPlacedForIndexRef.current = { index: targetAyahIdx, placed: remaining };
    setCurrentIndex(targetAyahIdx);
    playAyahComplete(profile.soundEnabled);
  };

  const handleTasmiResult = (result: TasmiEvaluationResponse) => {
    if (!currentItem || ayahCompleted) return;
    setTasmiResult(result);
    setFeedbackMessage(null);

    const targetTotal = expectedTokens.length;
    const clampedMatched = Math.max(0, Math.min(targetTotal, result.matched_words_count));
    const nextPlaced = Math.max(placedCount, clampedMatched);
    const newlyMatched = Math.max(0, nextPlaced - placedCount);

    setTotalAttempts((n) => n + Math.max(1, targetTotal - placedCount));

    if (newlyMatched > 0) {
      const nextUsed = new Set(usedTileIds);
      for (let i = placedCount; i < nextPlaced; i++) {
        const expectedWord = expectedTokens[i];
        const matchingTile = tiles.find(
          (t) => !t.isDistractor && !nextUsed.has(t.id) && t.text === expectedWord
        );
        if (matchingTile) {
          nextUsed.add(matchingTile.id);
        }
      }
      setUsedTileIds(nextUsed);
      setPlacedCount(nextPlaced);
      setCorrectAttempts((n) => n + newlyMatched);
      setWordsMastered((n) => n + newlyMatched);
      setCombo((c) => c + newlyMatched);
    }

    if (nextPlaced >= targetTotal) {
      setAyahCompleted(true);
      setCompletedAyahNums((prev) =>
        prev.includes(currentItem.ayah.numberInSurah)
          ? prev
          : [...prev, currentItem.ayah.numberInSurah]
      );
      playAyahComplete(profile.soundEnabled);
      if (isMurajaahDrill && currentItem.srsItemId && onAyahDrillOutcome) {
        onAyahDrillOutcome(currentItem.srsItemId, ayahHadMistake);
      }
    } else if (newlyMatched > 0) {
      playGentleTap(profile.soundEnabled);
      if (result.mispronounced_hint) {
        markAyahMistake();
      }
    } else {
      playSoftHint(profile.soundEnabled);
      setCombo(0);
      setHearts((h) => Math.max(0, h - 1));
      markAyahMistake();
    }
  };

  if (!currentItem) {
    return null;
  }

  const progressPercent = Math.round(
    ((currentIndex + (ayahCompleted ? 1 : 0)) / Math.max(1, items.length)) * 100
  );

  const finalAccuracy =
    totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
  const finalStarsEarned = finalAccuracy >= 90 ? 3 : finalAccuracy >= 70 ? 2 : 1;
  const finalXpEarned = Math.max(15, wordsMastered * 4 + (difficulty - 1) * 15);
  const firstAyahNum = items[0]?.ayah.numberInSurah;
  const lastAyahNum = items[items.length - 1]?.ayah.numberInSurah;
  const maxDifficulty: SusunDifficulty = tasmiMode ? 2 : 3;
  const effectiveDifficulty: SusunDifficulty =
    tasmiMode && difficulty === 3 ? 2 : difficulty;
  const rangeSummary =
    isMurajaahDrill || firstAyahNum === undefined || lastAyahNum === undefined
      ? `${items.length} ayat selesai`
      : firstAyahNum === lastAyahNum
      ? `Ayat ${firstAyahNum} · Lv ${effectiveDifficulty}`
      : `Ayat ${firstAyahNum}–${lastAyahNum} · Lv ${effectiveDifficulty}`;
  const canAdvanceLevel =
    !isMurajaahDrill &&
    !onContinueNextChunk &&
    Boolean(onChangeDifficulty) &&
    effectiveDifficulty < maxDifficulty;
  const nextLevel = (effectiveDifficulty + 1) as SusunDifficulty;

  const resetSessionState = () => {
    hasAutoFinishedRef.current = false;
    sessionFinishedRef.current = false;
    setCurrentIndex(0);
    setHearts(5);
    setHintsLeft(3);
    setCombo(0);
    setTotalAttempts(0);
    setCorrectAttempts(0);
    setWordsMastered(0);
    setCompletedAyahNums([]);
    setFlaggedWordsMap({});
    setSessionFinished(false);
    setRunNonce((n) => n + 1);
  };

  return (
    <div className={GAMEPLAY_CANVAS_BG}>
      {/* Main Scrollable Playfield (responsive mobile -> tablet -> desktop) */}
      <div className="flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-6 pt-3 sm:pt-4 pb-5 space-y-3">
        {/* ROW 1: Floating Frosted Top HUD */}
        <div className="flex items-stretch gap-2">
          {/* Left: Back + Surah & Ayah Info */}
          <div className={`flex-1 min-w-0 p-1.5 flex items-center gap-1.5 ${HUD_GLASS_CARD}`}>
            <button
              type="button"
              onClick={handleRequestExit}
              aria-label="Keluar dari sesi"
              className="w-9 h-9 rounded-xl bg-white/90 hover:bg-[#EAF6FD] border border-[#D4E7F4] flex items-center justify-center text-slate-700 shrink-0 active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0 rounded-xl bg-[#E3F5EB] px-2.5 py-1">
              <p className="text-[12px] font-black text-slate-900 truncate leading-tight">
                {title} · Ayat {currentItem.ayah.numberInSurah}
              </p>
              <p className="text-[10.5px] font-bold text-[#226B48] truncate leading-tight mt-0.5">
                {subtitle}
                {items.length > 1
                  ? ` · Rentang ${items[0].ayah.numberInSurah}–${items[items.length - 1].ayah.numberInSurah}`
                  : ''}
              </p>
            </div>
          </div>

          {/* Right: 5 Hearts + Live Earned Stars */}
          <div
            className={`px-2.5 py-1.5 flex flex-col items-center justify-center gap-0.5 shrink-0 ${HUD_GLASS_CARD}`}
            aria-label={`Sisa ${hearts} dari 5 hati`}
          >
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Heart
                  key={n}
                  className={`w-3.5 h-3.5 transition-transform ${
                    n <= hearts
                      ? 'text-rose-500 fill-rose-500'
                      : 'text-slate-300 fill-slate-200'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1 text-[11px] font-black tabular-nums text-amber-600 leading-none">
              <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
              <span>+{liveScorePreview}</span>
            </div>
          </div>
        </div>

        {/* ROW 2: Progress Track + Level Switcher (Aligned Sejajar!) + Hint Button */}
        <div className="flex items-stretch gap-2">
          <div className={`flex-1 min-w-0 px-3 py-2 flex items-center gap-2.5 ${HUD_GLASS_CARD}`}>
            <GameplayProgressTrack
              profile={profile}
              progressPercent={progressPercent}
              label={`Ayat ${currentIndex + 1}/${items.length}`}
            />
          </div>

          {onChangeDifficulty && !isMurajaahDrill && (
            <div
              className={`px-1.5 py-1.5 flex items-center gap-0.5 shrink-0 ${HUD_GLASS_CARD}`}
              role="group"
              aria-label="Pilih tingkat kesulitan"
            >
              {(tasmiMode
                ? ([1, 2] as SusunDifficulty[])
                : ([1, 2, 3] as SusunDifficulty[])
              ).map((lv) => {
                const active = effectiveDifficulty === lv;
                return (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => onChangeDifficulty(lv)}
                    title={
                      lv === 1
                        ? 'Level 1: Panduan bayangan huruf'
                        : lv === 2
                        ? 'Level 2: Hafalan murni'
                        : 'Level 3: Mutqin +2 pengecoh'
                    }
                    className={`min-h-[34px] px-2 sm:px-2.5 text-[11px] font-black rounded-xl transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#22A96B] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-[#EAF5FB]'
                    }`}
                  >
                    Lv {lv}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={handleUseHint}
            disabled={hintsLeft <= 0 || ayahCompleted || hearts <= 0}
            aria-label={`Gunakan petunjuk, tersisa ${hintsLeft}`}
            className={`min-h-[48px] px-2.5 sm:px-3 flex items-center gap-1 shrink-0 disabled:opacity-45 active:scale-95 transition-transform ${HUD_GLASS_CARD}`}
          >
            <Lightbulb className="w-4 h-4 text-amber-500 fill-amber-300" />
            <span className="text-sm font-black tabular-nums text-slate-800">
              {hintsLeft}
            </span>
          </button>
        </div>

        {/* HERO CONTINUOUS MULTI-LINE MUSHAF PARCHMENT FRAME (~3+ lines, shifts up smoothly as lines complete) */}
        <MushafFrame innerClassName="px-3.5 py-4 sm:px-5 sm:py-5">
          <div
            ref={mushafViewportRef}
            dir="rtl"
            className="h-[196px] sm:h-[232px] overflow-y-auto scroll-smooth px-1 text-right select-none"
            style={{ lineHeight: 2.05 }}
          >
            <div className="pb-6">
              {items.map((item, itemIdx) => {
                const tokens = tokenizedItems[itemIdx] || [];
                const isCompletedAyah =
                  sessionFinished ||
                  itemIdx < currentIndex ||
                  (itemIdx === currentIndex && ayahCompleted);
                const isActiveAyah = itemIdx === currentIndex && !sessionFinished;

                return (
                  <React.Fragment key={`mushaf-ayah-${item.surahNumber}-${item.ayah.numberInSurah}-${itemIdx}`}>
                    {tokens.map((word, wordIdx) => {
                      const globalWordIdx = (rangeWordOffsets[itemIdx] ?? 0) + wordIdx;
                      const isFlaggedAmber = Boolean(flaggedWordsMap[globalWordIdx]);

                      // 1. Previous completed ayahs (or all ayahs once session finishes) -> serene emerald ink (or warm amber if soft-flagged)
                      if (sessionFinished || itemIdx < currentIndex) {
                        return (
                          <span
                            key={`w-${itemIdx}-${wordIdx}`}
                            style={{ fontSize: `${profile.arabicFontSize}px` }}
                            className={`${arabicFontClass} inline-block mx-1 ${
                              isFlaggedAmber
                                ? 'text-amber-700 bg-amber-100/85 rounded-lg px-1 underline decoration-amber-400 decoration-2 underline-offset-4'
                                : 'text-[#1A6B45]'
                            }`}
                          >
                            {word}
                          </span>
                        );
                      }

                      // 2. Active ayah words
                      if (isActiveAyah) {
                        const isPlaced = wordIdx < placedCount;
                        const isCurrentSlot = wordIdx === placedCount && !ayahCompleted;

                        if (isPlaced) {
                          return (
                            <span
                              key={`w-${itemIdx}-${wordIdx}`}
                              style={{ fontSize: `${profile.arabicFontSize}px` }}
                              className={`${arabicFontClass} inline-block mx-1 transition-colors duration-200 ${
                                isFlaggedAmber
                                  ? 'text-amber-800 bg-amber-100/90 rounded-lg px-1 underline decoration-amber-400 decoration-2 underline-offset-4'
                                  : 'text-[#14171A]'
                              }`}
                            >
                              {word}
                            </span>
                          );
                        }

                        if (isCurrentSlot) {
                          return difficulty === 1 ? (
                            <span
                              ref={currentSlotRef}
                              key={`w-${itemIdx}-${wordIdx}`}
                              style={{ fontSize: `${profile.arabicFontSize}px` }}
                              className={`${arabicFontClass} inline-block mx-1 px-2 py-0.5 rounded-xl bg-amber-200/60 ring-2 ring-amber-300/90 text-[#14171A] shadow-[0_0_14px_rgba(251,191,36,0.5)] transition-all duration-200`}
                            >
                              {word}
                            </span>
                          ) : (
                            <span
                              ref={currentSlotRef}
                              key={`w-${itemIdx}-${wordIdx}`}
                              className="inline-flex items-center justify-center align-middle min-w-[56px] h-[38px] mx-1 px-2.5 rounded-xl bg-amber-100/90 border-2 border-amber-400 text-amber-800 font-sans text-xs font-black shadow-[0_0_12px_rgba(251,191,36,0.45)]"
                            >
                              {wordIdx + 1}
                            </span>
                          );
                        }

                        // Remaining words inside active ayah
                        return difficulty === 1 ? (
                          <span
                            key={`w-${itemIdx}-${wordIdx}`}
                            style={{ fontSize: `${profile.arabicFontSize}px` }}
                            className={`${arabicFontClass} text-slate-400/70 inline-block mx-1`}
                          >
                            {word}
                          </span>
                        ) : (
                          <span
                            key={`w-${itemIdx}-${wordIdx}`}
                            className="inline-flex items-center justify-center align-middle min-w-[44px] h-[32px] mx-1 px-1.5 border-b-2 border-dashed border-[#D6C198] text-[#B39B6D] font-sans text-[11px] font-bold"
                          >
                            {wordIdx + 1}
                          </span>
                        );
                      }

                      // 3. Upcoming ayahs in the selected range (fills 3+ visible Mushaf lines naturally!)
                      return difficulty === 1 ? (
                        <span
                          key={`w-${itemIdx}-${wordIdx}`}
                          style={{ fontSize: `${profile.arabicFontSize}px` }}
                          className={`${arabicFontClass} text-slate-400/40 inline-block mx-1`}
                        >
                          {word}
                        </span>
                      ) : (
                        <span
                          key={`w-${itemIdx}-${wordIdx}`}
                          className="inline-flex items-center justify-center align-middle min-w-[38px] h-[28px] mx-1 border-b-2 border-dashed border-[#E4D5B4] text-transparent font-sans text-[10px]"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                      );
                    })}

                    <AyahRosette
                      ayahNumber={item.ayah.numberInSurah}
                      variant={isCompletedAyah ? 'completed' : 'muted'}
                      size="sm"
                    />
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Respectful Feedback or Hearts Recovery (No translation clutter here) */}
          {(feedbackMessage && !ayahCompleted) || (hearts <= 0 && !ayahCompleted) ? (
            <div className="space-y-2 mt-3 pt-2.5 border-t border-[#ECE0C4]">
              {feedbackMessage && !ayahCompleted && (
                <div
                  role="status"
                  className="flex items-center gap-2 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300/80 rounded-xl px-3 py-2"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>{feedbackMessage}</span>
                </div>
              )}

              {hearts <= 0 && !ayahCompleted && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-2.5">
                  <p className="text-xs font-bold text-amber-900 leading-snug">
                    Hati habis. Ayat dicatat ke Muraja&apos;ah agar bisa diulang.
                  </p>
                  <button
                    type="button"
                    onClick={handleRecoverHearts}
                    className={`min-h-[36px] px-3 py-1 text-xs whitespace-nowrap shrink-0 ${GLOSSY_GREEN_CTA}`}
                  >
                    Pulihkan
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </MushafFrame>

        {/* MODE TASMI' AI PANEL OR 3-COLUMN IVORY WORD TILES */}
        {tasmiMode && canUseTasmi ? (
          <TasmiVoicePanel
            sessionKey={`${currentItem.surahNumber}:${firstAyahNum ?? 1}-${lastAyahNum ?? 1}:${runNonce}`}
            surahName={currentItem.surahNameLatin}
            rangeLabel={rangeSummary}
            currentAyahNumber={currentItem.ayah.numberInSurah}
            currentAyahIndex={currentIndex}
            totalAyahs={items.length}
            rangeArabicCombined={rangeArabicCombined}
            allRangeWords={allRangeWords}
            globalPlacedCount={globalPlacedCount}
            currentAyahArabic={currentItem.ayah.arabic}
            currentAyahWords={expectedTokens}
            currentAyahPlacedCount={placedCount}
            rangeCompleted={sessionFinished}
            disabled={hearts <= 0}
            profile={profile}
            lastResult={tasmiResult}
            completionSummary={
              sessionFinished
                ? {
                    accuracy: finalAccuracy,
                    starsEarned: finalStarsEarned,
                    xpEarned: finalXpEarned,
                    unlockedHint: nextChunkLabel
                      ? `${nextChunkLabel} kini terbuka!`
                      : canAdvanceLevel
                      ? `Siap coba Level ${nextLevel}?`
                      : undefined,
                    nextActionLabel:
                      nextChunkLabel && onContinueNextChunk
                        ? `Lanjut ${nextChunkLabel}`
                        : canAdvanceLevel
                        ? `Coba Level ${nextLevel}`
                        : undefined,
                    onNextAction:
                      nextChunkLabel && onContinueNextChunk
                        ? onContinueNextChunk
                        : canAdvanceLevel && onChangeDifficulty
                        ? () => {
                            onChangeDifficulty(nextLevel);
                            resetSessionState();
                          }
                        : undefined,
                    onRepeat: resetSessionState,
                    onExit,
                    flaggedWords: flaggedWordsList,
                  }
                : undefined
            }
            onLiveRangeProgress={handleTasmiRangeLiveProgress}
            onSingleAyahAiResult={handleTasmiResult}
          />
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-3 px-1">
              <div className="flex-1 h-px bg-[#B2D8EE]" />
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-800 whitespace-nowrap">
                <span>
                  {ayahCompleted
                    ? currentIndex + 1 < items.length
                      ? 'Ayat selesai! Lanjut ayat berikutnya...'
                      : 'Seluruh rentang ayat tersusun sempurna!'
                    : 'Ketuk kata berikutnya:'}
                </span>
                {!ayahCompleted && expectedTokens.length > 8 && (
                  <span className="px-2 py-0.5 rounded-full bg-white/90 border border-[#C6E1F0] text-[10.5px] font-black tabular-nums text-[#1A794C]">
                    {placedCount}/{expectedTokens.length}
                  </span>
                )}
              </span>
              <div className="flex-1 h-px bg-[#B2D8EE]" />
            </div>

            {!ayahCompleted && (
              <div
                dir="rtl"
                className={`grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3 ${
                  tiles.length > 12
                    ? 'max-h-[34dvh] overflow-y-auto p-2 rounded-2xl bg-white/45 border border-white/80'
                    : ''
                }`}
              >
                {tiles.map((tile) => {
                  const isUsed = usedTileIds.has(tile.id);
                  const isJustMatched = justMatchedTileId === tile.id;
                  const isWrong = wrongTileId === tile.id;

                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={(isUsed && !isJustMatched) || hearts <= 0}
                      onClick={() => handleTileTap(tile)}
                      style={{
                        fontSize: `${Math.min(26, Math.max(20, profile.arabicFontSize - 4))}px`,
                        lineHeight: 1.7,
                      }}
                      className={`${arabicFontClass} min-h-[58px] px-2 py-2 text-center select-none flex items-center justify-center ${
                        isJustMatched
                          ? GREEN_TILE_CLASS
                          : isUsed
                          ? 'opacity-20 pointer-events-none border-2 border-transparent rounded-2xl'
                          : isWrong
                          ? WRONG_TILE_CLASS
                          : IVORY_TILE_CLASS
                      }`}
                    >
                      <span className="break-words">{tile.text}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {combo >= 2 && (
              <div className="flex justify-end pt-0.5">
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-gradient-to-b from-[#FFF3C4] to-[#FBD578] border-2 border-[#E9B33F] shadow-[0_3px_10px_rgba(234,179,8,0.28)] text-xs font-black text-[#8A4F08] tabular-nums">
                  <span>Combo x{comboMultiplier}</span>
                  <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-400" />
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CLEAN STICKY BOTTOM ACTION DOCK (Audio Qari + Tasmi'/Lanjutkan — No Arti Switch) */}
      <div className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#C8E2F2] px-3 sm:px-6 py-2.5 pb-safe shadow-[0_-4px_16px_rgba(24,84,132,0.08)]">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          {/* Left: Audio Qari Dock Button */}
          <AudioPlayButton
            audioUrl={currentItem.ayah.audioUrl}
            qari={profile.qari}
            ageMode={profile.ageMode}
            colorScheme={profile.colorScheme}
            toggleSignal={audioToggleSignal}
            shortcutHint="Spasi"
            variant="dock"
          />

          {/* Right: Functional Next/Continue CTA when finished, Ayat Berikutnya mid-session, or Tasmi' AI Toggle */}
          {sessionFinished ? (
            nextChunkLabel && onContinueNextChunk ? (
              <button
                type="button"
                onClick={onContinueNextChunk}
                className={`min-h-[46px] px-5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
              >
                <span>Lanjut {nextChunkLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : canAdvanceLevel && onChangeDifficulty ? (
              <button
                type="button"
                onClick={() => {
                  onChangeDifficulty(nextLevel);
                  resetSessionState();
                }}
                className={`min-h-[46px] px-5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
              >
                <span>Coba Level {nextLevel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onExit}
                className={`min-h-[46px] px-5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
              >
                <span>Selesai</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )
          ) : ayahCompleted ? (
            <button
              type="button"
              onClick={handleNextAyah}
              className={`min-h-[46px] px-5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
            >
              <span>
                {currentIndex + 1 < items.length ? 'Ayat Berikutnya' : 'Selesai'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
              <kbd className="hidden md:inline-block ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded bg-white/20 text-white leading-none">
                ↵
              </kbd>
            </button>
          ) : hearts <= 0 ? (
            <button
              type="button"
              onClick={handleRecoverHearts}
              className={`min-h-[46px] px-5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
            >
              <span>Pulihkan Hati</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!canUseTasmi) {
                  setFeedbackMessage(
                    'Mode Tasmi\' AI (Setor Suara) tersedia setelah akun Anda terdaftar dan disetujui Admin di menu Profil.'
                  );
                  if (onRequireApproval && tasmiMode) {
                    onRequireApproval();
                  }
                  return;
                }
                const nextTasmi = !tasmiMode;
                if (nextTasmi && difficulty === 3 && onChangeDifficulty) {
                  onChangeDifficulty(2);
                }
                setTasmiMode(nextTasmi);
              }}
              aria-pressed={tasmiMode}
              className={`min-h-[44px] px-4 py-2 text-xs font-black rounded-2xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:translate-y-0.5 ${
                !canUseTasmi
                  ? 'bg-slate-100 text-slate-600 border-2 border-slate-200'
                  : tasmiMode
                  ? 'bg-[#EEF6FB] text-[#1D5C85] border-2 border-[#BBD9EC] border-b-4 border-b-[#98C5E2]'
                  : GLOSSY_GREEN_CTA
              }`}
            >
              {!canUseTasmi ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Tasmi&apos; AI</span>
                </>
              ) : tasmiMode ? (
                <>
                  <Keyboard className="w-4 h-4 shrink-0" />
                  <span>Mode Ketuk</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Tasmi&apos; AI</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <SessionExitModal
        open={exitConfirmOpen}
        completedCount={isMurajaahDrill ? 0 : completedAyahNums.length}
        onCancel={() => setExitConfirmOpen(false)}
        onExitWithoutSave={() => {
          setExitConfirmOpen(false);
          onExit();
        }}
        onSaveAndExit={!isMurajaahDrill ? handleSaveAndExit : undefined}
      />

      {sessionFinished && !tasmiMode && (
        <SessionCelebration
          profile={profile}
          title={title}
          subtitle={rangeSummary}
          accuracy={finalAccuracy}
          starsEarned={finalStarsEarned}
          xpEarned={finalXpEarned}
          unlockedHint={
            nextChunkLabel
              ? `${nextChunkLabel} kini terbuka!`
              : canAdvanceLevel
              ? `Siap coba Level ${nextLevel}?`
              : undefined
          }
          nextActionLabel={
            nextChunkLabel && onContinueNextChunk
              ? `Lanjut ${nextChunkLabel}`
              : canAdvanceLevel
              ? `Coba Level ${nextLevel}`
              : undefined
          }
          onNextAction={
            nextChunkLabel && onContinueNextChunk
              ? onContinueNextChunk
              : canAdvanceLevel && onChangeDifficulty
              ? () => {
                  onChangeDifficulty(nextLevel);
                  resetSessionState();
                }
              : undefined
          }
          repeatLabel="Ulangi"
          onRepeat={resetSessionState}
          onExit={onExit}
        />
      )}
    </div>
  );
};
