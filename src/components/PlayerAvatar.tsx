import React, { useRef, useState } from 'react';
import { Camera, Check, Trash2 } from 'lucide-react';
import { AvatarPresetId, UserProfile } from '../types';
import avatarIkhwanPeci from '../assets/images/avatar_ikhwan_peci_1797084652707.jpg';
import avatarAkhwatMint from '../assets/images/avatar_akhwat_hijab_1797084652626.jpg';
import avatarIkhwanSongkok from '../assets/images/avatar_ikhwan_songkok_1797084656392.jpg';
import avatarAkhwatPeach from '../assets/images/avatar_akhwat_cream_1797084654493.jpg';

export const AVATAR_PRESETS: Array<{
  id: AvatarPresetId;
  label: string;
  src: string;
}> = [
  { id: 'ikhwan_peci', label: 'Santri Peci', src: avatarIkhwanPeci },
  { id: 'akhwat_mint', label: 'Santriwati Mint', src: avatarAkhwatMint },
  { id: 'ikhwan_songkok', label: 'Pemuda Songkok', src: avatarIkhwanSongkok },
  { id: 'akhwat_peach', label: 'Muslimah Peach', src: avatarAkhwatPeach },
];

export function resolveAvatarSrc(profile: Pick<UserProfile, 'avatarPhotoUrl' | 'avatarPresetId'>): string {
  const rawUrl = typeof profile.avatarPhotoUrl === 'string' ? profile.avatarPhotoUrl.trim() : '';
  if (
    rawUrl &&
    (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(rawUrl) || /^https:\/\//i.test(rawUrl))
  ) {
    return rawUrl;
  }
  const preset = AVATAR_PRESETS.find((p) => p.id === profile.avatarPresetId);
  return preset ? preset.src : AVATAR_PRESETS[0].src;
}

interface PlayerAvatarProps {
  profile: Pick<UserProfile, 'displayName' | 'avatarPhotoUrl' | 'avatarPresetId'>;
  size?: number;
  shape?: 'circle' | 'rounded';
  className?: string;
}

/**
 * Displays the player's uploaded profile photo or selected realistic 3D cartoon character.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  profile,
  size = 64,
  shape = 'circle',
  className = '',
}) => {
  const src = resolveAvatarSrc(profile);
  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-2xl';

  return (
    <div
      style={{ width: size, height: size }}
      className={`overflow-hidden shrink-0 bg-white border-[2.5px] border-white shadow-[0_4px_10px_rgba(15,23,42,0.16)] ${radiusClass} ${className}`}
    >
      <img
        src={src}
        alt={`Foto profil ${profile.displayName || 'Pemain'}`}
        className="w-full h-full object-cover object-top select-none"
        draggable={false}
      />
    </div>
  );
};

/**
 * Center-crops and compresses an uploaded image to a 256x256 JPEG data URL
 * so custom profile photos persist cleanly in localStorage.
 */
function compressImageToSquareDataUrl(file: File, targetSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Kanvas gambar tidak tersedia.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface PlayerAvatarEditorProps {
  profile: UserProfile;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
}

export const PlayerAvatarEditor: React.FC<PlayerAvatarEditorProps> = ({
  profile,
  onUpdateProfile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const activePreset = profile.avatarPresetId || 'ikhwan_peci';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Pilih berkas foto berformat JPG, PNG, atau WebP.');
      return;
    }

    try {
      setUploadError(null);
      const dataUrl = await compressImageToSquareDataUrl(file, 256);
      onUpdateProfile({ avatarPhotoUrl: dataUrl });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Upload Custom Photo Row */}
      <div className="flex items-center gap-3">
        <PlayerAvatar profile={profile} size={60} shape="circle" />

        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1E9E63] hover:bg-[#178552] border-b-2 border-[#116E3D] active:translate-y-0.5 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-all"
          >
            <Camera className="w-4 h-4" />
            <span>{profile.avatarPhotoUrl ? 'Ganti Foto' : 'Unggah Foto'}</span>
          </button>

          {profile.avatarPhotoUrl && (
            <button
              type="button"
              onClick={() => onUpdateProfile({ avatarPhotoUrl: null })}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Foto</span>
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <p className="text-xs font-bold text-rose-600">{uploadError}</p>
      )}

      {/* 4 Realistic Cartoon Character Presets */}
      <div className="space-y-2">
        <p className="text-xs font-extrabold text-slate-500">
          Atau Pilih Karakter Ilustrasi
        </p>
        <div className="grid grid-cols-4 gap-2.5">
          {AVATAR_PRESETS.map((preset) => {
            const isSelected = !profile.avatarPhotoUrl && activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onUpdateProfile({
                    avatarPresetId: preset.id,
                    avatarPhotoUrl: null,
                  })
                }
                className={`relative rounded-2xl p-1 transition-all active:scale-95 ${
                  isSelected
                    ? 'bg-[#E6F6EE] ring-2 ring-[#1E9E63] shadow-xs'
                    : 'bg-[#F4F9F9] border border-[#DCEBE8] hover:border-[#34C77B]'
                }`}
                aria-label={`Pilih karakter ${preset.label}`}
                title={preset.label}
              >
                <img
                  src={preset.src}
                  alt={preset.label}
                  className="w-full aspect-square rounded-xl object-cover object-top"
                  draggable={false}
                />
                {isSelected && (
                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#1E9E63] text-white flex items-center justify-center shadow-xs ring-2 ring-white">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
