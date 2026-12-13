import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { AgeMode, ColorScheme } from '../types';
import { getThemeClasses } from '../utils/themeTokens';

interface PWAInstallButtonProps {
  ageMode: AgeMode;
  colorScheme: ColorScheme;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  ageMode,
  colorScheme,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const theme = getThemeClasses(ageMode, colorScheme);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm whitespace-nowrap shrink-0 ${
          fullWidth ? 'w-full' : ''
        } ${theme.primaryBtn}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Pasang Aplikasi HafidzQu</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm whitespace-nowrap shrink-0 ${
            fullWidth ? 'w-full' : ''
          } ${theme.secondaryBtn}`}
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>Pasang di iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className={`w-full max-w-sm p-6 ${theme.card}`}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className={`text-base font-bold ${theme.textPrimary}`}>
                  Pasang HafidzQu di iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5"
                  aria-label="Tutup panduan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className={`space-y-2 text-sm ${theme.textSecondary} list-decimal pl-4`}>
                <li>
                  Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
                </li>
                <li>
                  Ketuk <strong>Tambah</strong> untuk membuka HafidzQu layaknya aplikasi penuh.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className={`mt-5 w-full min-h-[44px] text-sm ${theme.primaryBtn}`}
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-medium text-white shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline — Menggunakan surah tersimpan</span>
    </div>
  );
};
