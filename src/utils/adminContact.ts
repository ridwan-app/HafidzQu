export const ADMIN_WHATSAPP_NUMBER = '6285230406614';
export const ADMIN_WHATSAPP_DISPLAY = '0852-3040-6614';

export function buildAdminWhatsAppUrl(message: string): string {
  return `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildApprovalRequestMessage(accountLabel: string, displayName?: string): string {
  const cleanAccount = accountLabel.trim();
  const cleanName = displayName?.trim();
  const identity =
    cleanName && cleanAccount
      ? `${cleanName} (${cleanAccount})`
      : cleanAccount || cleanName || 'pengguna baru';
  return `Assalamu'alaikum Admin HafidzQu, saya baru mendaftar akun ${identity}. Mohon persetujuan aktivasi akunnya. Terima kasih.`;
}

export function buildGeneralSupportMessage(accountLabel?: string, displayName?: string): string {
  const cleanAccount = accountLabel?.trim();
  const cleanName = displayName?.trim();
  if (cleanName && cleanAccount) {
    return `Assalamu'alaikum Admin HafidzQu, saya ${cleanName} (${cleanAccount}). Saya ingin bertanya/berkonsultasi terkait aplikasi HafidzQu.`;
  }
  if (cleanName) {
    return `Assalamu'alaikum Admin HafidzQu, saya ${cleanName}. Saya ingin bertanya terkait aplikasi HafidzQu.`;
  }
  return `Assalamu'alaikum Admin HafidzQu, saya ingin bertanya terkait aplikasi HafidzQu.`;
}
