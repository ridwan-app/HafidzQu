import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  Film,
  Image as ImageIcon,
  Images,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Unlock,
  UserCheck,
  UserPlus,
  UserX,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AccountApprovalStatus,
  AdminUserRecord,
  ArabicFontFamily,
  CloudAuthUser,
  QariId,
  UserProfile,
} from '../types';
import { getArabicFontClass, getThemeClasses } from '../utils/themeTokens';
import {
  fetchAdminUsersList,
  formatAccountLabel,
  signInWithEmail,
  signOutSupabase,
  signUpWithEmail,
  updateUserApprovalStatus,
  updateUserRole,
} from '../services/supabaseClient';
import { PlayerAvatar, PlayerAvatarEditor } from './PlayerAvatar';
import {
  buildAdminWhatsAppUrl,
  buildApprovalRequestMessage,
  buildGeneralSupportMessage,
} from '../utils/adminContact';
import islamicHeroBanner from '../assets/images/islamic_hero_clean_1797170905608.jpg';

interface StatistikViewProps {
  profile: UserProfile;
  authUser: CloudAuthUser | null;
  accountStatus: AccountApprovalStatus;
  isApprovedAccount: boolean;
  isAdminAccount: boolean;
  supabaseAvailable: boolean;
  isSyncingCloud: boolean;
  cloudSchemaMissing: boolean;
  cloudSyncError: string | null;
  onUpdateProfile: (patch: Partial<UserProfile>, immediate?: boolean) => void;
  onManualSyncCloud: () => Promise<{
    approvalStatus: AccountApprovalStatus;
    role: 'member' | 'admin';
    syncError?: string;
  } | null>;
  onResetAllProgress: () => Promise<{ ok: boolean; error?: string }>;
}

type AdminFilterTab = 'pending' | 'approved' | 'rejected';

export const StatistikView: React.FC<StatistikViewProps> = ({
  profile,
  authUser,
  accountStatus,
  isApprovedAccount,
  isAdminAccount,
  supabaseAvailable,
  isSyncingCloud,
  cloudSchemaMissing,
  cloudSyncError,
  onUpdateProfile,
  onManualSyncCloud,
  onResetAllProgress,
}) => {
  const theme = getThemeClasses();
  const arabicFontClass = getArabicFontClass(profile.arabicFontFamily);

  // Supabase Auth form state
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [registerNameInput, setRegisterNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Admin approval panel state
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [adminFilter, setAdminFilter] = useState<AdminFilterTab>('pending');
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminActionId, setAdminActionId] = useState<string | null>(null);
  const [adminFeedback, setAdminFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const loadAdminUsers = useCallback(async () => {
    if (!isAdminAccount) return;
    setAdminLoading(true);
    setAdminFeedback((prev) => (prev && !prev.ok ? null : prev));
    try {
      const res = await fetchAdminUsersList();
      if (res.ok) {
        setAdminUsers(res.users);
      } else if (res.error) {
        setAdminFeedback({ ok: false, message: res.error });
      }
    } finally {
      setAdminLoading(false);
    }
  }, [isAdminAccount]);

  useEffect(() => {
    if (isAdminAccount) {
      loadAdminUsers();
    } else {
      setAdminUsers([]);
    }
  }, [isAdminAccount, loadAdminUsers]);

  const handleAdminDecision = async (
    target: AdminUserRecord,
    nextStatus: 'approved' | 'rejected'
  ) => {
    setAdminActionId(target.id);
    setAdminFeedback(null);
    try {
      const res = await updateUserApprovalStatus(target.id, nextStatus);
      if (res.ok) {
        setAdminUsers((prev) =>
          prev.map((u) =>
            u.id === target.id ? { ...u, approvalStatus: nextStatus } : u
          )
        );
        setAdminFeedback({
          ok: true,
          message:
            nextStatus === 'approved'
              ? `Akun ${target.displayName} (${formatAccountLabel(target.email)}) telah disetujui.`
              : `Pendaftaran ${target.displayName} ditolak.`,
        });
      } else {
        setAdminFeedback({
          ok: false,
          message: res.error || 'Gagal memperbarui status persetujuan.',
        });
      }
    } finally {
      setAdminActionId(null);
    }
  };

  const handleToggleAdminRole = async (target: AdminUserRecord) => {
    const nextRole = target.role === 'admin' ? 'member' : 'admin';
    setAdminActionId(target.id);
    setAdminFeedback(null);
    try {
      const res = await updateUserRole(target.id, nextRole);
      if (res.ok) {
        setAdminUsers((prev) =>
          prev.map((u) =>
            u.id === target.id
              ? {
                  ...u,
                  role: nextRole,
                  approvalStatus: nextRole === 'admin' ? 'approved' : u.approvalStatus,
                }
              : u
          )
        );
        setAdminFeedback({
          ok: true,
          message:
            nextRole === 'admin'
              ? `${target.displayName} (${formatAccountLabel(target.email)}) kini menjadi Admin.`
              : `Hak Admin untuk ${target.displayName} telah dicabut.`,
        });
      } else {
        setAdminFeedback({
          ok: false,
          message: res.error || 'Gagal memperbarui peran Admin.',
        });
      }
    } finally {
      setAdminActionId(null);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthFeedback(null);
    try {
      if (authTab === 'login') {
        const res = await signInWithEmail(emailInput, passwordInput);
        if (!res.ok) {
          setAuthFeedback({ ok: false, message: res.error || 'Gagal masuk.' });
        } else {
          setPasswordInput('');
          setAuthFeedback({
            ok: true,
            message: 'Berhasil masuk! Memeriksa status persetujuan akun Anda...',
          });
        }
      } else {
        const res = await signUpWithEmail(
          emailInput,
          passwordInput,
          registerNameInput.trim()
        );
        if (!res.ok) {
          setAuthFeedback({ ok: false, message: res.error || 'Gagal mendaftar.' });
        } else if (res.needsEmailConfirm) {
          setPasswordInput('');
          setRegisterNameInput('');
          setAuthFeedback({
            ok: true,
            message:
              'Pendaftaran terkirim! Cek email Anda untuk konfirmasi, lalu tunggu persetujuan Admin.',
          });
        } else {
          setPasswordInput('');
          setRegisterNameInput('');
          setAuthFeedback({
            ok: true,
            message:
              'Akun berhasil dibuat! Memeriksa status akses Anda di database...',
          });
        }
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setAuthLoading(true);
    setAuthFeedback(null);
    try {
      await signOutSupabase();
      setConfirmSignOutOpen(false);
      setAuthFeedback({
        ok: true,
        message: 'Anda telah keluar akun. Tampilan kembali ke data Mode Tamu perangkat ini.',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleConfirmResetProgress = async () => {
    setResetLoading(true);
    setResetFeedback(null);
    try {
      const res = await onResetAllProgress();
      setConfirmResetOpen(false);
      if (res.ok) {
        setResetFeedback({
          ok: true,
          message:
            'Semua progres, XP, bintang, surah, dan target harian berhasil direset ke 0.',
        });
      } else {
        setResetFeedback({
          ok: false,
          message:
            res.error ||
            'Progres lokal direset, namun sinkronisasi reset ke cloud menemui kendala.',
        });
      }
    } finally {
      setResetLoading(false);
    }
  };

  const level = Math.floor(profile.xp / 1000) + 1;
  const levelTitle =
    level >= 5 ? 'Hafidz Mutqin' : level >= 3 ? 'Penjaga Juz Amma' : 'Al-Hafidz Pemula';

  const pendingCount = adminUsers.filter((u) => u.approvalStatus === 'pending').length;
  const approvedCount = adminUsers.filter((u) => u.approvalStatus === 'approved').length;
  const rejectedCount = adminUsers.filter((u) => u.approvalStatus === 'rejected').length;
  const filteredAdminUsers = adminUsers.filter((u) => u.approvalStatus === adminFilter);

  const [downloadingBrief, setDownloadingBrief] = useState(false);
  const [downloadingVideo, setDownloadingVideo] = useState(false);
  const [downloadingThumb, setDownloadingThumb] = useState(false);
  const [downloadingScreenshots, setDownloadingScreenshots] = useState(false);

  const handleDownloadPromoBrief = async () => {
    if (downloadingBrief) return;
    setDownloadingBrief(true);
    try {
      const response = await fetch('/HafidzQu_Brief_Promosi_Lengkap.docx', {
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error('Gagal mengunduh file brief.');
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'HafidzQu_Brief_Promosi_Lengkap.docx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch {
      setAdminFeedback({
        ok: false,
        message: 'Gagal mengunduh file brief promosi. Coba segarkan halaman lalu ulangi.',
      });
    } finally {
      setDownloadingBrief(false);
    }
  };

  const handleDownloadPromoVideo = async () => {
    if (downloadingVideo) return;
    setDownloadingVideo(true);
    try {
      const response = await fetch('/api/download-video', {
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error('Gagal mengunduh video promosi.');
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'HafidzQu_Video_Promo.mp4';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch {
      setAdminFeedback({
        ok: false,
        message: 'Gagal mengunduh video promosi. Coba segarkan halaman lalu ulangi.',
      });
    } finally {
      setDownloadingVideo(false);
    }
  };

  const handleDownloadPromoThumb = async () => {
    if (downloadingThumb) return;
    setDownloadingThumb(true);
    try {
      const response = await fetch('/api/download-thumbnail', {
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error('Gagal mengunduh cover YouTube.');
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'HafidzQu_Thumbnail_YouTube.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 8000);
    } catch {
      setAdminFeedback({
        ok: false,
        message: 'Gagal mengunduh cover YouTube. Coba segarkan halaman lalu ulangi.',
      });
    } finally {
      setDownloadingThumb(false);
    }
  };

  const handleDownloadScreenshots = async () => {
    if (downloadingScreenshots) return;
    setDownloadingScreenshots(true);
    try {
      const response = await fetch('/api/download-screenshots', {
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error('Gagal mengunduh paket screenshot.');
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'HafidzQu_4_Screenshot_Promosi.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch {
      setAdminFeedback({
        ok: false,
        message: 'Gagal mengunduh 4 screenshot promosi. Coba segarkan halaman lalu ulangi.',
      });
    } finally {
      setDownloadingScreenshots(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Unified Sunlit Islamic Profile Banner matching Beranda (Side-by-Side Avatar + Translucent Glass Card) */}
      <section className="relative overflow-hidden rounded-3xl px-3.5 py-3 sm:px-5 sm:py-4 min-h-[136px] sm:min-h-[164px] flex flex-col justify-end bg-gradient-to-br from-[#6ED0EC] to-[#8AD8A7] border-2 border-[#BFE6DE] shadow-[0_8px_22px_rgba(14,116,144,0.14)]">
        <img
          src={islamicHeroBanner}
          alt="Ilustrasi masjid pagi cerah"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0E4A39]/42 via-[#0E4A39]/10 to-transparent pointer-events-none"
        />

        <div className="relative z-10 w-full flex items-center gap-2.5 sm:gap-3.5 pt-10 sm:pt-14">
          <PlayerAvatar profile={profile} size={62} shape="circle" />
          <div className="flex-1 min-w-0 backdrop-blur-sm bg-white/45 border border-white/65 rounded-2xl px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-base sm:text-lg font-black text-slate-900 truncate leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)]">
                {profile.displayName}
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-black leading-none shrink-0 shadow-xs ${
                  isAdminAccount
                    ? 'bg-indigo-600 text-white'
                    : isApprovedAccount
                    ? 'bg-[#1E9E63] text-white'
                    : accountStatus === 'pending'
                    ? 'bg-amber-500 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {isAdminAccount
                  ? 'Admin'
                  : isApprovedAccount
                  ? 'Terverifikasi'
                  : accountStatus === 'pending'
                  ? 'Menunggu'
                  : 'Mode Tamu'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="px-2.5 py-0.5 rounded-full bg-[#1E9E63] text-white text-[10.5px] font-extrabold leading-none shadow-xs">
                Lv. {level}
              </span>
              <span className="text-xs font-extrabold text-slate-900 truncate drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)]">
                {levelTitle}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* PANEL PERSETUJUAN ADMIN (Hanya tampil untuk akun Admin) */}
      {isAdminAccount && (
        <section className={`p-4 sm:p-5 space-y-3.5 ${theme.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>Panel Persetujuan Admin</span>
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleDownloadScreenshots()}
                disabled={downloadingScreenshots}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 text-xs font-extrabold text-violet-800 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {downloadingScreenshots ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Images className="w-3.5 h-3.5" />
                )}
                <span>Unduh 4 Screenshot (.zip)</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadPromoThumb()}
                disabled={downloadingThumb}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-extrabold text-amber-800 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {downloadingThumb ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5" />
                )}
                <span>Unduh Cover YT (.png)</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadPromoVideo()}
                disabled={downloadingVideo}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-extrabold text-sky-800 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {downloadingVideo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Film className="w-3.5 h-3.5" />
                )}
                <span>Unduh Video (.mp4)</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadPromoBrief()}
                disabled={downloadingBrief}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#E8F8EF] hover:bg-[#D7F3E3] border border-[#B7E4CA] text-xs font-extrabold text-[#156C35] inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {downloadingBrief ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Unduh Brief (.docx)</span>
              </button>
              <button
                type="button"
                onClick={loadAdminUsers}
                disabled={adminLoading}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EEF6FB] hover:bg-[#E1EFF8] border border-[#CDE1EE] text-xs font-extrabold text-slate-700 inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#E9F2F2] border border-[#D4E4E2]">
            {(
              [
                { id: 'pending' as AdminFilterTab, label: `Menunggu (${pendingCount})` },
                { id: 'approved' as AdminFilterTab, label: `Disetujui (${approvedCount})` },
                { id: 'rejected' as AdminFilterTab, label: `Ditolak (${rejectedCount})` },
              ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAdminFilter(tab.id)}
                className={`min-h-[34px] px-2 rounded-full text-[11px] font-extrabold whitespace-nowrap transition-colors ${
                  adminFilter === tab.id
                    ? 'bg-[#22A96B] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {adminFeedback && (
            <div
              role="status"
              className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                adminFeedback.ok
                  ? 'bg-[#E8F8F0] border-[#A7E3C6] text-[#14653D]'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {adminFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{adminFeedback.message}</span>
            </div>
          )}

          {adminLoading && adminUsers.length === 0 ? (
            <div className="py-6 text-center text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#1E9E63]" />
              <span>Memuat daftar pengguna...</span>
            </div>
          ) : filteredAdminUsers.length === 0 ? (
            <p className="text-xs font-semibold text-slate-500 bg-[#F7FBFA] border border-[#E2EFEC] rounded-2xl p-4 text-center">
              {adminFilter === 'pending'
                ? 'Tidak ada pendaftar yang menunggu persetujuan saat ini.'
                : adminFilter === 'approved'
                ? 'Belum ada pengguna yang disetujui.'
                : 'Tidak ada pendaftar yang ditolak.'}
            </p>
          ) : (
            <div className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5">
              {filteredAdminUsers.map((u) => {
                const isSelf = authUser?.id === u.id;
                const busy = adminActionId === u.id;
                return (
                  <div
                    key={u.id}
                    className="p-3 rounded-2xl bg-[#F8FCFB] border border-[#DCEBE8] flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-black text-slate-900 truncate">
                        {u.displayName}{' '}
                        {u.role === 'admin' && (
                          <span className="text-[10.5px] font-black text-indigo-600">(Admin)</span>
                        )}
                      </p>
                      <p className="text-[11px] font-bold text-slate-500 truncate">
                        {formatAccountLabel(u.email)} · {u.xp} XP
                      </p>
                    </div>

                    {!isSelf && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {u.approvalStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdminDecision(u, 'approved')}
                            className="min-h-[34px] px-3 py-1 rounded-xl bg-[#1E9E63] hover:bg-[#168452] text-white text-xs font-black inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" />
                            )}
                            <span>Setujui</span>
                          </button>
                        )}
                        {u.approvalStatus === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleAdminRole(u)}
                            className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-black inline-flex items-center gap-1 disabled:opacity-50 border ${
                              u.role === 'admin'
                                ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                                : 'bg-white hover:bg-indigo-50 border-[#D4E4E2] text-slate-700'
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{u.role === 'admin' ? 'Cabut Admin' : 'Jadikan Admin'}</span>
                          </button>
                        )}
                        {u.role !== 'admin' && u.approvalStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdminDecision(u, 'rejected')}
                            className="min-h-[34px] px-3 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-black inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Responsive 2-Column Layout for Settings & Typography on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Left Column: Avatar, Name, Qari, Age Mode, Sound & All Juz */}
        <div className={`p-4 space-y-4 ${theme.card}`}>
          <div className="space-y-3">
            <h2 className="text-sm font-black text-slate-900">Foto &amp; Karakter Profil</h2>
            <PlayerAvatarEditor profile={profile} onUpdateProfile={onUpdateProfile} />
          </div>

          <div className="space-y-1.5 pt-3 border-t border-[#E6F0EE]">
            <label
              htmlFor="profile-display-name"
              className="block text-xs font-extrabold text-slate-600"
            >
              Nama Pemain
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={profile.displayName}
              onChange={(e) => onUpdateProfile({ displayName: e.target.value })}
              onBlur={(e) => {
                const cleaned = e.target.value.trim();
                if (cleaned) {
                  onUpdateProfile({ displayName: cleaned }, true);
                }
              }}
              placeholder="Masukkan nama Anda"
              className={`w-full min-h-[44px] px-3.5 py-2 text-sm font-bold ${theme.inputField}`}
            />
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[#E6F0EE]">
            <h2 className="text-sm font-black text-slate-900">Qari Murottal</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'ar.husary', name: 'Al-Husary', note: 'Tajwid & tartil' },
                  { id: 'ar.alafasy', name: 'Al-Afasy', note: 'Irama merdu' },
                ] as Array<{ id: QariId; name: string; note: string }>
              ).map((q) => {
                const active = profile.qari === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onUpdateProfile({ qari: q.id })}
                    className={`p-3 text-left transition-all ${
                      active ? theme.tileSelected : theme.tileBtn
                    }`}
                  >
                    <p className="text-xs font-extrabold flex items-center justify-between">
                      <span>{q.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#1E9E63]" />}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-500 mt-0.5">{q.note}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[#E6F0EE]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-slate-900">Efek Suara Latihan</p>
                <p className="text-[11px] font-semibold text-slate-500">
                  Nada lembut saat kata cocok
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateProfile({ soundEnabled: !profile.soundEnabled })}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 ${
                  profile.soundEnabled ? theme.primaryBtn : theme.secondaryBtn
                }`}
              >
                {profile.soundEnabled ? (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>Aktif</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-4 h-4" />
                    <span>Mati</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6F0EE]">
              <div>
                <p className="text-xs font-extrabold text-slate-900">Akses 30 Juz Lengkap</p>
                <p className="text-[11px] font-semibold text-slate-500">
                  {isApprovedAccount
                    ? 'Buka seluruh 114 surah Al-Qur\'an'
                    : 'Tersedia setelah akun disetujui Admin'}
                </p>
              </div>
              <button
                type="button"
                disabled={!isApprovedAccount}
                onClick={() => onUpdateProfile({ allJuzUnlocked: !profile.allJuzUnlocked })}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-55 ${
                  isApprovedAccount && profile.allJuzUnlocked
                    ? theme.primaryBtn
                    : theme.secondaryBtn
                }`}
              >
                {!isApprovedAccount ? (
                  <>
                    <Lock className="w-4 h-4 text-amber-600" />
                    <span>Terkunci</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4" />
                    <span>{profile.allJuzUnlocked ? 'Terbuka' : 'Buka Semua'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Akun & Sinkronisasi + Tipografi Mushaf + Pasang Aplikasi */}
        <div className="space-y-4">
          <div className={`p-4 space-y-3.5 ${theme.card}`}>
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-[#1E9E63]" />
              <span>Akun &amp; Penyimpanan Database</span>
            </h2>

            {!supabaseAvailable ? (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 space-y-1.5">
                <p className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Koneksi Supabase belum terbaca</span>
                </p>
                <p className="text-[11px] font-semibold text-amber-900 leading-relaxed">
                  Pastikan <code className="px-1 py-0.5 rounded bg-amber-100 font-mono text-[10.5px]">VITE_SUPABASE_URL</code> dan{' '}
                  <code className="px-1 py-0.5 rounded bg-amber-100 font-mono text-[10.5px]">VITE_SUPABASE_ANON_KEY</code> (atau{' '}
                  <code className="px-1 py-0.5 rounded bg-amber-100 font-mono text-[10.5px]">SUPABASE_URL</code> &amp;{' '}
                  <code className="px-1 py-0.5 rounded bg-amber-100 font-mono text-[10.5px]">SUPABASE_ANON_KEY</code>) sudah diisi di Environment Variables lalu lakukan <strong>Redeploy</strong>.
                </p>
              </div>
            ) : authUser ? (
              <div className="space-y-3">
                {isApprovedAccount ? (
                  <div className="p-3 rounded-2xl bg-[#EEFBF4] border border-[#BEEAD2] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#1A7A4C]">
                        {isAdminAccount ? 'Akun Admin Aktif' : 'Akun Disetujui & Terhubung'}
                      </p>
                      <p className="text-xs sm:text-sm font-black text-slate-900 truncate">
                        {formatAccountLabel(authUser.email)}
                      </p>
                    </div>
                    <CheckCircle2 className="w-5 h-5 text-[#1E9E63] shrink-0" />
                  </div>
                ) : accountStatus === 'rejected' ? (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
                    <p className="text-xs font-black text-rose-800 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>Pendaftaran Belum Disetujui Admin</span>
                    </p>
                    <p className="text-[11px] font-semibold text-rose-700 leading-relaxed">
                      Akun <strong>{formatAccountLabel(authUser.email)}</strong> belum disetujui. Anda masih dapat
                      berlatih Juz 30 dalam mode tamu (tersimpan di perangkat).
                    </p>
                    <a
                      href={buildAdminWhatsAppUrl(
                        buildApprovalRequestMessage(
                          formatAccountLabel(authUser.email),
                          profile.displayName
                        )
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-rose-100/70 border border-rose-300 text-rose-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Hubungi Admin via WhatsApp</span>
                    </a>
                  </div>
                ) : (
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 space-y-2.5">
                    <div className="space-y-1">
                      <p className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Menunggu Persetujuan Admin</span>
                      </p>
                      <p className="text-[11px] font-semibold text-amber-900 leading-relaxed">
                        Pendaftaran untuk <strong>{formatAccountLabel(authUser.email)}</strong> sudah diterima. Selama
                        menunggu persetujuan, progres tersimpan lokal di perangkat dan fitur cloud
                        (Tasmi&apos; AI, Mabar, 30 Juz) akan terbuka otomatis setelah disetujui.
                      </p>
                    </div>
                    <a
                      href={buildAdminWhatsAppUrl(
                        buildApprovalRequestMessage(
                          formatAccountLabel(authUser.email),
                          profile.displayName
                        )
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1E9E63] hover:bg-[#168452] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Konfirmasi ke Admin via WhatsApp</span>
                    </a>
                  </div>
                )}

                {cloudSchemaMissing && (
                  <p className="text-[11.5px] font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl p-2.5 leading-snug">
                    Jalankan file{' '}
                    <code className="px-1 py-0.5 rounded bg-amber-100 font-mono text-[10.5px]">
                      supabase_schema.sql
                    </code>{' '}
                    di SQL Editor Supabase Anda untuk mengaktifkan tabel &amp; persetujuan Admin.
                  </p>
                )}

                {cloudSyncError && (
                  <p className="text-[11.5px] font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-2.5 leading-snug">
                    Kendala sinkronisasi database: {cloudSyncError}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isSyncingCloud}
                    onClick={async () => {
                      const res = await onManualSyncCloud();
                      if (!res) return;
                      if (res.syncError) {
                        setAuthFeedback({
                          ok: false,
                          message: `Gagal memeriksa status: ${res.syncError}`,
                        });
                      } else if (res.approvalStatus === 'approved' && res.role === 'admin') {
                        setAuthFeedback({
                          ok: true,
                          message: 'Akun Admin aktif! Panel Persetujuan Admin kini tersedia di atas.',
                        });
                      } else if (res.approvalStatus === 'approved') {
                        setAuthFeedback({
                          ok: true,
                          message: 'Akun sudah disetujui dan tersinkronisasi dengan database.',
                        });
                      } else {
                        setAuthFeedback({
                          ok: true,
                          message: 'Status akun masih menunggu persetujuan Admin.',
                        });
                      }
                    }}
                    className={`min-h-[42px] px-3 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${theme.secondaryBtn}`}
                  >
                    <RefreshCw
                      className={`w-4 h-4 text-[#1E9E63] shrink-0 ${
                        isSyncingCloud ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {isSyncingCloud
                        ? 'Memeriksa...'
                        : isApprovedAccount
                        ? 'Sinkronkan'
                        : 'Cek Status'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => setConfirmSignOutOpen(true)}
                    className="min-h-[42px] px-3 py-2 rounded-2xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>Keluar Akun</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#E9F2F2] border border-[#D4E4E2]">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setAuthFeedback(null);
                    }}
                    className={`min-h-[34px] rounded-full text-xs font-extrabold transition-colors ${
                      authTab === 'login'
                        ? 'bg-[#22A96B] text-white shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setAuthFeedback(null);
                    }}
                    className={`min-h-[34px] rounded-full text-xs font-extrabold transition-colors ${
                      authTab === 'register'
                        ? 'bg-[#22A96B] text-white shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Daftar Baru
                  </button>
                </div>

                <div className="space-y-2">
                  {authTab === 'register' && (
                    <input
                      type="text"
                      value={registerNameInput}
                      onChange={(e) => setRegisterNameInput(e.target.value)}
                      placeholder="Nama panggilan (mis. Ahmad)"
                      autoComplete="name"
                      className={`w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-bold ${theme.inputField}`}
                    />
                  )}
                  <input
                    type="text"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Username atau email (mis. ridwan)"
                    autoComplete="username"
                    autoCapitalize="none"
                    className={`w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-bold ${theme.inputField}`}
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Kata sandi (minimal 6 karakter)"
                    autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                    className={`w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-bold ${theme.inputField}`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className={`w-full min-h-[44px] px-4 py-2 text-xs sm:text-sm inline-flex items-center justify-center gap-2 ${theme.primaryBtn}`}
                >
                  {authLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : authTab === 'login' ? (
                    <LogIn className="w-4 h-4" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>
                    {authTab === 'login' ? 'Masuk ke Akun' : 'Kirim Pendaftaran ke Admin'}
                  </span>
                </button>
              </form>
            )}

            {authFeedback && (
              <div
                role="status"
                className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  authFeedback.ok
                    ? 'bg-[#E8F8F0] border-[#A7E3C6] text-[#14653D]'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {authFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{authFeedback.message}</span>
              </div>
            )}
          </div>

          {/* Tipografi Mushaf */}
          <div className={`p-4 space-y-3.5 ${theme.card}`}>
            <h2 className="text-sm font-black text-slate-900">Tipografi Mushaf</h2>

            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'amiri', label: 'Amiri' },
                  { id: 'scheherazade', label: 'Scheherazade' },
                ] as Array<{ id: ArabicFontFamily; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdateProfile({ arabicFontFamily: f.id })}
                  className={`min-h-[42px] px-3 py-2 text-xs font-extrabold ${
                    profile.arabicFontFamily === f.id ? theme.tileSelected : theme.tileBtn
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="arabic-font-size" className="font-bold text-slate-600">
                  Ukuran Huruf Arab
                </label>
                <span className="font-black tabular-nums text-[#188652]">
                  {profile.arabicFontSize} px
                </span>
              </div>
              <input
                id="arabic-font-size"
                type="range"
                min={24}
                max={44}
                step={2}
                value={profile.arabicFontSize}
                onChange={(e) =>
                  onUpdateProfile({ arabicFontSize: Number(e.target.value) })
                }
                className="w-full accent-[#1E9E63] cursor-pointer"
              />
            </div>

            <div className={`p-4 text-center ${theme.mushafPaper}`}>
              <p
                dir="rtl"
                style={{ fontSize: `${profile.arabicFontSize}px`, lineHeight: 1.9 }}
                className={`${arabicFontClass} text-slate-900`}
              >
                بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
              </p>
            </div>
          </div>

          {/* Bantuan & Hubungi Admin */}
          <div className={`p-4 ${theme.card}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-black text-slate-900">Bantuan &amp; Hubungi Admin</h2>
              </div>
              <a
                href={buildAdminWhatsAppUrl(
                  buildGeneralSupportMessage(
                    authUser ? formatAccountLabel(authUser.email) : undefined,
                    profile.displayName
                  )
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-2xl bg-[#E8F8F0] hover:bg-[#D5F2E3] border-2 border-[#A7E3C6] text-[#14653D] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Chat WA</span>
              </a>
            </div>
          </div>

          {/* Reset Progres & Capaian */}
          <div className={`p-4 space-y-2.5 ${theme.card}`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900">Reset Progres</h2>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                  Mulai hafalan dari 0. Nama dan foto profil tetap aman.
                </p>
              </div>
              <button
                type="button"
                disabled={resetLoading}
                onClick={() => setConfirmResetOpen(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-2xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Reset</span>
              </button>
            </div>

            {resetFeedback && (
              <div
                role="status"
                className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  resetFeedback.ok
                    ? 'bg-[#E8F8F0] border-[#A7E3C6] text-[#14653D]'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {resetFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{resetFeedback.message}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal Konfirmasi Keluar Akun */}
      {confirmSignOutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-signout-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => !authLoading && setConfirmSignOutOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl p-5 space-y-4 bg-white border-2 border-[#DCEBE8] text-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 id="confirm-signout-title" className="text-base font-black text-slate-900">
                Keluar dari Akun?
              </h3>
              <p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
                Semua data akun Anda tetap tersimpan aman di cloud. Tampilan perangkat ini akan
                kembali ke memori Mode Tamu lokal.
              </p>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => setConfirmSignOutOpen(false)}
                className={`flex-1 min-h-[44px] px-3 py-2 text-xs sm:text-sm ${theme.secondaryBtn}`}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={authLoading}
                onClick={handleConfirmSignOut}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {authLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                <span>Ya, Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Reset Progres */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-reset-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => !resetLoading && setConfirmResetOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl p-5 space-y-4 bg-white border-2 border-[#DCEBE8] text-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 id="confirm-reset-title" className="text-base font-black text-slate-900">
                Reset Semua Progres?
              </h3>
              <p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
                XP, bintang, streak, progres surah, antrean muraja&apos;ah, dan target harian akan
                dikembalikan ke 0. Nama dan foto profil tidak akan berubah.
                {isApprovedAccount
                  ? ' Perubahan ini juga diterapkan ke akun cloud Anda.'
                  : ''}
              </p>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={resetLoading}
                onClick={() => setConfirmResetOpen(false)}
                className={`flex-1 min-h-[44px] px-3 py-2 text-xs sm:text-sm ${theme.secondaryBtn}`}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={resetLoading}
                onClick={handleConfirmResetProgress}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {resetLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                <span>Ya, Reset ke 0</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
