import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  GitCompareArrows,
  Loader2,
  Lock,
  LogIn,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Swords,
  Users,
} from 'lucide-react';
import {
  AccountApprovalStatus,
  CloudAuthUser,
  LeaderboardEntry,
  LearningModeType,
  MabarChallengeEntry,
  MabarChallengeRoom,
  SrsMurajaahItem,
  SurahMeta,
  SusunDifficulty,
  UserProfile,
} from '../types';
import { SURAH_CATALOG } from '../data/surahCatalog';
import {
  createMabarChallengeRoom,
  fetchLiveLeaderboard,
  fetchMabarChallengeByCode,
  fetchRecentMabarChallenges,
} from '../services/supabaseClient';
import { MurajaahView } from './MurajaahView';
import { MutasyabihatView } from './modes/MutasyabihatView';
import { PlayerAvatar } from './PlayerAvatar';
import { GLOSSY_GREEN_CTA } from './modes/GameplayChrome';

export type MabarSubTab = 'murajaah' | 'mutasyabihat' | 'liga';

interface MabarViewProps {
  subTab: MabarSubTab;
  onChangeSubTab: (next: MabarSubTab) => void;
  profile: UserProfile;
  authUser: CloudAuthUser | null;
  isApprovedAccount: boolean;
  accountStatus: AccountApprovalStatus;
  supabaseAvailable: boolean;
  srsQueue: SrsMurajaahItem[];
  dueMurajaahCount: number;
  mutasyabihatBank: import('../types').MutasyabihatChallenge[];
  solvedMutasyabihat: string[];
  initialChallengeCode?: string | null;
  onClearInitialChallengeCode?: () => void;
  onStartMurajaahDrill: (items: SrsMurajaahItem[]) => void;
  onRemoveSrsItem: (id: string) => void;
  onSolveMutasyabihat: (challengeId: string, isCorrect: boolean) => void;
  onStartMabarChallenge: (room: MabarChallengeRoom) => void;
  onGoToSurah: () => void;
  onGoToProfil: () => void;
}

const MODE_LABELS: Record<LearningModeType, string> = {
  susun_ayat: 'Susun Ayat',
  sambung_ayat: 'Sambung Ayat',
  tadabbur: 'Susun Arti',
};

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}d` : `${rem} dtk`;
}

export const MabarView: React.FC<MabarViewProps> = ({
  subTab,
  onChangeSubTab,
  profile,
  authUser,
  isApprovedAccount,
  accountStatus,
  supabaseAvailable,
  srsQueue,
  dueMurajaahCount,
  mutasyabihatBank,
  solvedMutasyabihat,
  initialChallengeCode,
  onClearInitialChallengeCode,
  onStartMurajaahDrill,
  onRemoveSrsItem,
  onSolveMutasyabihat,
  onStartMabarChallenge,
  onGoToSurah,
  onGoToProfil,
}) => {
  // Live Liga Safir state
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingLeague, setLoadingLeague] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);

  // Mabar Challenge Rooms state
  const [recentRooms, setRecentRooms] = useState<MabarChallengeRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<MabarChallengeRoom | null>(null);
  const [activeEntries, setActiveEntries] = useState<MabarChallengeEntry[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Create Room Form state
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSurahNumber, setNewSurahNumber] = useState(78);
  const [newMode, setNewMode] = useState<LearningModeType>('susun_ayat');
  const [newDifficulty, setNewDifficulty] = useState<SusunDifficulty>(1);
  const [newRangeStart, setNewRangeStart] = useState(1);
  const [newRangeEnd, setNewRangeEnd] = useState(5);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const selectableSurahs = useMemo<SurahMeta[]>(() => {
    return SURAH_CATALOG.filter((s) => s.juz === 30 || s.juz === 29 || s.number === 1).sort(
      (a, b) => a.number - b.number
    );
  }, []);

  const selectedSurahMeta = useMemo(
    () =>
      SURAH_CATALOG.find((s) => s.number === newSurahNumber) ||
      SURAH_CATALOG.find((s) => s.number === 78)!,
    [newSurahNumber]
  );

  // Clamp range when surah changes
  useEffect(() => {
    const max = selectedSurahMeta.ayahCount;
    setNewRangeStart(1);
    setNewRangeEnd(Math.min(max, 5));
  }, [selectedSurahMeta]);

  const loadLeagueAndRooms = useCallback(async () => {
    if (!supabaseAvailable) return;
    setLoadingLeague(true);
    try {
      const [lbRes, roomsRes] = await Promise.all([
        fetchLiveLeaderboard(50),
        fetchRecentMabarChallenges(6),
      ]);
      setLeaderboard(lbRes.entries);
      setRecentRooms(roomsRes.rooms);
      setSchemaMissing(Boolean(lbRes.schemaMissing || roomsRes.schemaMissing));
    } finally {
      setLoadingLeague(false);
    }
  }, [supabaseAvailable]);

  useEffect(() => {
    if (subTab === 'liga' && supabaseAvailable) {
      loadLeagueAndRooms();
    }
  }, [subTab, supabaseAvailable, loadLeagueAndRooms]);

  const handleOpenRoomByCode = useCallback(async (code: string) => {
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      setRoomError('Masukkan minimal 4 karakter kode ruang tantangan.');
      return;
    }
    setRoomError(null);
    setLoadingRoom(true);
    try {
      const res = await fetchMabarChallengeByCode(clean);
      if (res.schemaMissing) {
        setSchemaMissing(true);
        setRoomError(
          'Tabel tantangan belum tersedia di database Supabase. Jalankan supabase_schema.sql terlebih dahulu.'
        );
        return;
      }
      if (!res.room) {
        setRoomError(`Ruang tantangan "${clean}" tidak ditemukan. Periksa kembali kodenya.`);
        return;
      }
      setActiveRoom(res.room);
      setActiveEntries(res.entries);
      setJoinCodeInput(res.room.code);
    } finally {
      setLoadingRoom(false);
    }
  }, []);

  // Auto-open room when opened via ?mabar=CODE link
  useEffect(() => {
    if (initialChallengeCode && supabaseAvailable) {
      handleOpenRoomByCode(initialChallengeCode);
      onClearInitialChallengeCode?.();
    }
  }, [initialChallengeCode, supabaseAvailable, handleOpenRoomByCode, onClearInitialChallengeCode]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      onGoToProfil();
      return;
    }

    const maxAyah = selectedSurahMeta.ayahCount;
    const safeStart = Math.max(1, Math.min(maxAyah, newRangeStart));
    let safeEnd = Math.max(safeStart, Math.min(maxAyah, newRangeEnd));
    if (newMode === 'sambung_ayat' && safeEnd - safeStart < 1) {
      safeEnd = Math.min(maxAyah, safeStart + 1);
    }

    setCreatingRoom(true);
    setRoomError(null);
    try {
      const res = await createMabarChallengeRoom({
        creatorId: authUser.id,
        creatorName: profile.displayName || 'Hafidz',
        title: newTitle || `Adu Cepat QS. ${selectedSurahMeta.nameLatin}`,
        surahNumber: selectedSurahMeta.number,
        surahNameLatin: selectedSurahMeta.nameLatin,
        mode: newMode,
        difficulty: newDifficulty,
        rangeStart: safeStart,
        rangeEnd: safeEnd,
      });

      if (!res.ok || !res.room) {
        if (res.schemaMissing) setSchemaMissing(true);
        setRoomError(res.error || 'Gagal membuat ruang tantangan.');
        return;
      }

      setActiveRoom(res.room);
      setActiveEntries([]);
      setRecentRooms((prev) => [res.room!, ...prev.filter((r) => r.code !== res.room!.code)]);
      setNewTitle('');
      setCreateOpen(false);
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleCopyInviteLink = async (room: MabarChallengeRoom) => {
    const inviteUrl = `${window.location.origin}/?mabar=${room.code}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedCode(room.code);
      window.setTimeout(() => setCopiedCode(null), 2200);
    } catch {
      setCopiedCode(room.code);
      window.setTimeout(() => setCopiedCode(null), 2200);
    }
  };

  // Compute standings: real Supabase entries + ensure current approved user appears even before first refresh
  const standings = useMemo(() => {
    const list = [...leaderboard];
    if (isApprovedAccount && authUser && !list.some((e) => e.userId === authUser.id)) {
      list.push({
        userId: authUser.id,
        displayName: profile.displayName || 'Anda',
        avatarPresetId: profile.avatarPresetId,
        avatarPhotoUrl: profile.avatarPhotoUrl,
        xp: profile.xp,
        streakDays: profile.streakDays,
        wordsMastered: profile.wordsMastered,
        updatedAt: new Date().toISOString(),
      });
    }
    return list.sort((a, b) => b.xp - a.xp);
  }, [leaderboard, isApprovedAccount, authUser, profile]);

  const userRank =
    isApprovedAccount && authUser
      ? standings.findIndex((e) => e.userId === authUser.id) + 1
      : 0;

  return (
    <div className="space-y-4">
      {/* Unified Sub-navigation Pill Switcher matching Surah tab */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#E9F2F2] border border-[#D4E4E2]">
        <button
          type="button"
          onClick={() => onChangeSubTab('murajaah')}
          className={`min-h-[40px] px-2.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
            subTab === 'murajaah'
              ? 'bg-[#22A96B] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {!isApprovedAccount ? (
            <Lock className="w-3 h-3 shrink-0 opacity-85" />
          ) : (
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>Muraja&apos;ah</span>
          {isApprovedAccount && dueMurajaahCount > 0 && (
            <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black inline-flex items-center justify-center">
              {dueMurajaahCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onChangeSubTab('mutasyabihat')}
          className={`min-h-[40px] px-2.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
            subTab === 'mutasyabihat'
              ? 'bg-[#369EC7] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {!isApprovedAccount ? (
            <Lock className="w-3 h-3 shrink-0 opacity-85" />
          ) : (
            <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>Mutasyabihat</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeSubTab('liga')}
          className={`min-h-[40px] px-2.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
            subTab === 'liga'
              ? 'bg-[#2563EB] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {!isApprovedAccount ? (
            <Lock className="w-3 h-3 shrink-0 opacity-85" />
          ) : (
            <Swords className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>Mabar &amp; Liga</span>
        </button>
      </div>

      {!isApprovedAccount ? (
        <section className="max-w-lg mx-auto rounded-3xl p-6 bg-white border-2 border-[#DCEBE8] shadow-[0_3px_0_0_#D2E4E0] text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border-2 border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-amber-600" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-black text-slate-900">
              {subTab === 'murajaah'
                ? "Muraja'ah Pintar Terkunci"
                : subTab === 'mutasyabihat'
                ? 'Latihan Mutasyabihat Terkunci'
                : 'Mabar & Liga Terkunci'}
            </h2>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed">
              {accountStatus === 'pending'
                ? 'Pendaftaran Anda sedang menunggu persetujuan Admin. Setelah disetujui, fitur ini akan terbuka otomatis.'
                : 'Mode tamu hanya dapat mengeksplorasi Susun Ayat di Juz 30. Daftar akun untuk membuka Muraja\'ah, Mutasyabihat, dan Mabar & Liga.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToProfil}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-gradient-to-b from-[#34C77B] via-[#24B068] to-[#1A9354] border-2 border-[#7CEFB3]/60 border-b-4 border-b-[#116E3D] text-white text-sm font-black inline-flex items-center justify-center gap-2 active:translate-y-0.5 transition-all"
          >
            <LogIn className="w-4 h-4" />
            <span>
              {accountStatus === 'pending'
                ? 'Cek Status Persetujuan di Profil'
                : 'Daftar / Masuk di Profil'}
            </span>
          </button>
        </section>
      ) : (
        <>
      {subTab === 'murajaah' && (
        <MurajaahView
          srsQueue={srsQueue}
          profile={profile}
          onStartDrill={onStartMurajaahDrill}
          onRemoveItem={onRemoveSrsItem}
          onGoToBelajar={onGoToSurah}
        />
      )}

      {subTab === 'mutasyabihat' && (
        <MutasyabihatView
          challenges={mutasyabihatBank}
          solvedIds={solvedMutasyabihat}
          profile={profile}
          onSolveChallenge={onSolveMutasyabihat}
        />
      )}

      {subTab === 'liga' && (
        <div className="max-w-4xl mx-auto space-y-5">
          {schemaMissing && (
            <div className="rounded-2xl p-4 bg-amber-50 border-2 border-amber-300 text-amber-950 space-y-1">
              <p className="text-xs font-black">Skema Tabel Supabase Belum Dijalankan</p>
              <p className="text-xs font-semibold leading-relaxed">
                Koneksi Supabase Anda sudah aktif, namun tabel belum tersedia. Jalankan skrip{' '}
                <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-[11px]">
                  supabase_schema.sql
                </code>{' '}
                di Supabase Dashboard &gt; SQL Editor agar Liga Safir &amp; Ruang Mabar langsung bekerja.
              </p>
            </div>
          )}

          {/* SECTION 1: RUANG TANTANGAN MABAR BARENG TEMAN / KELAS */}
          <section className="rounded-3xl p-4 sm:p-5 bg-white border-2 border-[#DCEBE8] shadow-[0_3px_0_0_#D2E4E0] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-[#1E9E63]" />
                <span>Tantangan Bareng Teman</span>
              </h2>

              <button
                type="button"
                onClick={() => {
                  if (!isApprovedAccount) {
                    onGoToProfil();
                  } else {
                    setCreateOpen((v) => !v);
                    setRoomError(null);
                  }
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-2xl bg-[#1E9E63] hover:bg-[#168452] text-white text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {isApprovedAccount ? (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>{createOpen ? 'Tutup Form' : 'Buat Tantangan'}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>
                      {accountStatus === 'pending' ? 'Menunggu Admin' : 'Daftar / Masuk'}
                    </span>
                  </>
                )}
              </button>
            </div>

            {/* Join Room by Code Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleOpenRoomByCode(joinCodeInput);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="Masukkan kode ruang (contoh: HFZ8K2)"
                  maxLength={12}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-2xl bg-[#F4F9F9] border-2 border-[#D4E6E2] focus:border-[#1E9E63] text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-900 placeholder:normal-case placeholder:tracking-normal placeholder:font-semibold placeholder:text-slate-400 outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loadingRoom || !supabaseAvailable}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-black whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
              >
                {loadingRoom ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Buka Ruang</span>
                )}
              </button>
            </form>

            {roomError && (
              <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {roomError}
              </p>
            )}

            {/* Create Challenge Form */}
            {createOpen && authUser && (
              <form
                onSubmit={handleCreateRoom}
                className="rounded-2xl p-4 bg-[#F4FBF8] border-2 border-[#BCE5D0] space-y-3"
              >
                <p className="text-xs font-black text-[#156E42]">
                  Pengaturan Ruang Tantangan Baru
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-slate-600">
                      Nama Tantangan
                    </label>
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder={`Adu Cepat ${selectedSurahMeta.nameLatin}`}
                      maxLength={72}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#C6E4D6] text-xs font-bold text-slate-900 outline-none focus:border-[#1E9E63]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-slate-600">
                      Pilih Surah
                    </label>
                    <select
                      value={newSurahNumber}
                      onChange={(e) => setNewSurahNumber(Number(e.target.value))}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#C6E4D6] text-xs font-bold text-slate-900 outline-none focus:border-[#1E9E63]"
                    >
                      {selectableSurahs.map((s) => (
                        <option key={s.number} value={s.number}>
                          {s.number}. {s.nameLatin} ({s.ayahCount} Ayat · Juz {s.juz})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-slate-600">
                      Mode
                    </label>
                    <select
                      value={newMode}
                      onChange={(e) => setNewMode(e.target.value as LearningModeType)}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white border border-[#C6E4D6] text-xs font-bold text-slate-900 outline-none"
                    >
                      <option value="susun_ayat">Susun Ayat</option>
                      <option value="sambung_ayat">Sambung Ayat</option>
                      <option value="tadabbur">Susun Arti</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-slate-600">
                      Level
                    </label>
                    <select
                      value={newDifficulty}
                      onChange={(e) =>
                        setNewDifficulty(Number(e.target.value) as SusunDifficulty)
                      }
                      disabled={newMode !== 'susun_ayat'}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white border border-[#C6E4D6] text-xs font-bold text-slate-900 outline-none disabled:opacity-50"
                    >
                      <option value={1}>Lv 1 (Bayangan)</option>
                      <option value={2}>Lv 2 (Hafalan)</option>
                      <option value={3}>Lv 3 (Mutqin)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-slate-600">
                      Dari Ayat
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={selectedSurahMeta.ayahCount}
                      value={newRangeStart}
                      onChange={(e) => setNewRangeStart(Number(e.target.value))}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white border border-[#C6E4D6] text-xs font-bold tabular-nums text-slate-900 outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <label className="block text-[11px] font-extrabold text-slate-600">
                        Sampai Ayat
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setNewRangeStart(1);
                          setNewRangeEnd(selectedSurahMeta.ayahCount);
                        }}
                        className="text-[10.5px] font-black text-[#167C49] hover:text-[#115E38] underline underline-offset-2"
                      >
                        Full ({selectedSurahMeta.ayahCount})
                      </button>
                    </div>
                    <input
                      type="number"
                      min={newRangeStart}
                      max={selectedSurahMeta.ayahCount}
                      value={newRangeEnd}
                      onChange={(e) => setNewRangeEnd(Number(e.target.value))}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white border border-[#C6E4D6] text-xs font-bold tabular-nums text-slate-900 outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingRoom}
                    className={`min-h-[42px] px-5 py-2 text-xs inline-flex items-center gap-1.5 ${GLOSSY_GREEN_CTA}`}
                  >
                    {creatingRoom ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    <span>Buat &amp; Dapatkan Kode</span>
                  </button>
                </div>
              </form>
            )}

            {/* Active Opened Challenge Room Detail + Live Scoreboard */}
            {activeRoom && (
              <div className="rounded-3xl p-4 sm:p-5 bg-gradient-to-b from-[#FFFDF7] to-[#FDF7E8] border-2 border-[#E7D8B6] border-b-4 border-b-[#D5C094] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#1E9E63] text-white text-[11px] font-black tracking-wider">
                        KODE: {activeRoom.code}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E5D5AE] text-[11px] font-extrabold text-slate-700">
                        {MODE_LABELS[activeRoom.mode]}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                      {activeRoom.title}
                    </h3>
                    <p className="text-xs font-bold text-slate-600">
                      QS. {activeRoom.surahNameLatin} · Ayat {activeRoom.rangeStart}–{activeRoom.rangeEnd} · Dibuat oleh {activeRoom.creatorName}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyInviteLink(activeRoom)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3FAF6] border-2 border-[#D4E6E2] text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5 transition-colors"
                    >
                      {copiedCode === activeRoom.code ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#1E9E63]" />
                          <span className="text-[#157A4B]">Tautan Disalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-600" />
                          <span>Salin Tautan</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenRoomByCode(activeRoom.code)}
                      aria-label="Segarkan skor ruang"
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-white border-2 border-[#D4E6E2] flex items-center justify-center text-slate-600 hover:text-slate-900"
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingRoom ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Live Room Entries */}
                <div className="space-y-2">
                  <p className="text-xs font-black text-slate-700">
                    Papan Skor Ruang ({activeEntries.length} peserta)
                  </p>
                  {activeEntries.length === 0 ? (
                    <p className="text-xs font-semibold text-slate-500 bg-white/75 border border-[#EDE1C5] rounded-2xl p-3.5 text-center">
                      Belum ada peserta yang menyelesaikan tantangan ini. Jadilah yang pertama!
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {activeEntries.map((entry, idx) => {
                        const isMe = authUser?.id === entry.userId;
                        return (
                          <div
                            key={entry.userId}
                            className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                              isMe
                                ? 'bg-[#E8F8F0] border-2 border-[#22A96B]'
                                : 'bg-white border border-[#E7D8B6]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 text-xs font-black tabular-nums flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                                {entry.displayName} {isMe && '(Anda)'}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs font-black tabular-nums shrink-0">
                              <span className="text-[#16824E]">{entry.accuracy}%</span>
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <Clock className="w-3.5 h-3.5" />
                                {formatDuration(entry.durationSec)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-1">
                  {!authUser && (
                    <p className="text-[11px] font-bold text-amber-800">
                      Masuk akun di tab Profil agar skor Anda tercatat di papan ruang ini.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => onStartMabarChallenge(activeRoom)}
                    className={`w-full sm:w-auto sm:ml-auto min-h-[46px] px-5 py-2.5 text-xs sm:text-sm inline-flex items-center justify-center gap-2 ${GLOSSY_GREEN_CTA}`}
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Mainkan Tantangan Ini</span>
                  </button>
                </div>
              </div>
            )}

            {/* Recent Public Rooms for 1-Tap Join */}
            {recentRooms.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-black text-slate-600">Ruang Tantangan Terbaru</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {recentRooms.map((room) => (
                    <button
                      key={room.code}
                      type="button"
                      onClick={() => handleOpenRoomByCode(room.code)}
                      className={`p-3 rounded-2xl text-left flex items-center justify-between gap-2 border-2 transition-all ${
                        activeRoom?.code === room.code
                          ? 'bg-[#E8F8F0] border-[#22A96B]'
                          : 'bg-[#F8FCFB] hover:bg-[#EEF8F5] border-[#DCEBE8]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 truncate">
                          {room.title}
                        </p>
                        <p className="text-[11px] font-bold text-slate-500 truncate">
                          QS. {room.surahNameLatin} ({room.rangeStart}–{room.rangeEnd}) · {MODE_LABELS[room.mode]}
                        </p>
                      </div>
                      <span className="px-2 py-1 rounded-lg bg-white border border-[#D4E6E2] text-[10.5px] font-black tracking-wider text-[#188652] shrink-0">
                        {room.code}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* SECTION 2: LIGA SAFIR NYATA (REAL SUPABASE LEADERBOARD) */}
          <section className="space-y-3.5">
            <div className="rounded-3xl p-4 sm:p-5 bg-gradient-to-br from-[#3B82F6] via-[#2563EB] to-[#1D4ED8] border-2 border-[#93C5FD]/50 border-b-4 border-b-[#1E3A8A] text-white shadow-sm space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-300" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-blue-100">
                    Liga Safir · Peringkat Langsung
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {userRank > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-black tabular-nums">
                      Peringkat #{userRank}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={loadLeagueAndRooms}
                    aria-label="Muat ulang papan peringkat"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingLeague ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>
              <h2 className="text-lg sm:text-xl font-black">Papan Peringkat HafidzQu</h2>
            </div>

            {!isApprovedAccount && (
              <div className="rounded-2xl p-3.5 bg-[#EFF6FF] border-2 border-[#BFDBFE] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold text-blue-950">
                  {accountStatus === 'pending'
                    ? 'Pendaftaran Anda sedang menunggu persetujuan Admin. Setelah disetujui, skor Anda tampil otomatis di Liga Safir & Mabar.'
                    : accountStatus === 'rejected'
                    ? 'Akun Anda belum disetujui Admin sehingga belum dapat mengikuti Liga Safir & Mabar.'
                    : 'Daftar akun & dapatkan persetujuan Admin agar skor Anda tersimpan di cloud serta tampil di Liga Safir.'}
                </p>
                <button
                  type="button"
                  onClick={onGoToProfil}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-black inline-flex items-center gap-1.5 shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{authUser ? 'Cek Status' : 'Daftar / Masuk'}</span>
                </button>
              </div>
            )}

            {loadingLeague && standings.length === 0 ? (
              <div className="rounded-2xl p-8 bg-white border-2 border-[#DCEBE8] text-center space-y-2">
                <Loader2 className="w-6 h-6 animate-spin text-[#2563EB] mx-auto" />
                <p className="text-xs font-bold text-slate-500">
                  Memuat papan peringkat Liga Safir...
                </p>
              </div>
            ) : standings.length === 0 ? (
              <div className="rounded-2xl p-6 bg-white border-2 border-[#DCEBE8] text-center space-y-2">
                <p className="text-sm font-black text-slate-800">
                  Belum ada peserta di papan peringkat
                </p>
                <p className="text-xs font-semibold text-slate-500">
                  Masuk ke akun Anda di menu Profil dan selesaikan 1 sesi latihan untuk menjadi yang pertama di Liga Safir!
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {standings.map((entry, idx) => {
                  const rank = idx + 1;
                  const isUser = authUser?.id === entry.userId;
                  const avatarProfile: UserProfile = {
                    ...profile,
                    displayName: entry.displayName,
                    avatarPresetId: entry.avatarPresetId,
                    avatarPhotoUrl: entry.avatarPhotoUrl,
                  };

                  return (
                    <div
                      key={entry.userId}
                      className={`rounded-2xl px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 ${
                        isUser
                          ? 'bg-gradient-to-r from-[#E8F8F0] to-[#F2FBF6] border-2 border-[#22A96B] shadow-[0_3px_0_0_#A7E3C6]'
                          : rank <= 3
                          ? 'bg-gradient-to-r from-[#FFFDF7] to-white border-2 border-[#E7D8B6] shadow-[0_2px_0_0_#DFCFA9]'
                          : 'bg-white border-2 border-[#DCEBE8] shadow-[0_2px_0_0_#D2E4E0]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full text-xs font-black tabular-nums flex items-center justify-center shrink-0 ${
                            rank === 1
                              ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 ring-2 ring-amber-200'
                              : rank === 2
                              ? 'bg-gradient-to-b from-slate-200 to-slate-300 text-slate-900 ring-2 ring-slate-100'
                              : rank === 3
                              ? 'bg-gradient-to-b from-orange-200 to-orange-400 text-orange-950 ring-2 ring-orange-100'
                              : 'bg-[#E9F3F1] text-slate-600'
                          }`}
                        >
                          {rank}
                        </span>

                        <PlayerAvatar profile={avatarProfile} size={36} shape="circle" />

                        <div className="min-w-0">
                          <p className="text-sm font-extrabold truncate text-slate-900">
                            {entry.displayName}{' '}
                            {isUser && <span className="text-[#16824E]">(Anda)</span>}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500 truncate">
                            Streak {entry.streakDays} Hari · {entry.wordsMastered} Kata
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-black tabular-nums shrink-0 text-[#188652]">
                        {entry.xp} XP
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
        </>
      )}
    </div>
  );
};
