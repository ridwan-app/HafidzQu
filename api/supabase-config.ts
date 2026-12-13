export async function GET(): Promise<Response> {
  const rawUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const rawAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  let safeUrl = '';
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        safeUrl = parsed.origin;
      }
    } catch {
      safeUrl = '';
    }
  }

  // Never expose a private service_role or sb_secret key to the browser
  let isPublicClientKey = Boolean(rawAnonKey) && !rawAnonKey.startsWith('sb_secret_');
  if (isPublicClientKey && rawAnonKey.split('.').length === 3) {
    try {
      const payloadJson = Buffer.from(rawAnonKey.split('.')[1], 'base64url').toString('utf8');
      const payload = JSON.parse(payloadJson) as { role?: string };
      if (payload.role && payload.role !== 'anon') {
        isPublicClientKey = false;
      }
    } catch {
      // Non-JWT publishable keys (e.g. sb_publishable_*) remain allowed
    }
  }

  const safeAnonKey = safeUrl && isPublicClientKey ? rawAnonKey : '';

  return Response.json(
    {
      configured: Boolean(safeUrl && safeAnonKey),
      url: safeUrl,
      anonKey: safeAnonKey,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
