interface VercelRequestLike {
  method?: string;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

function readFirstEnv(names: string[]): string {
  for (const name of names) {
    const val = process.env[name]?.trim();
    if (val) return val.replace(/^["']|["']$/g, '').trim();
  }
  return '';
}

export default function handler(req: VercelRequestLike, res: VercelResponseLike): void {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawUrl = readFirstEnv([
    'VITE_SUPABASE_URL',
    'SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_URL',
  ]);
  const rawAnonKey = readFirstEnv([
    'VITE_SUPABASE_ANON_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  ]);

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

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    configured: Boolean(safeUrl && safeAnonKey),
    url: safeUrl,
    anonKey: safeAnonKey,
  });
}
