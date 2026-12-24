// Supabase Edge Function: create-checkout
// Giriş yapmış VE iki adımlı doğrulamayı (2FA / aal2) tamamlamış kullanıcı için
// Polar ödeme sayfası (checkout) oluşturur ve adresini döndürür.
//
// Gerekli secret'lar (Dashboard → Edge Functions → Secrets):
//   POLAR_ACCESS_TOKEN  : Polar sandbox'ta oluşturulan Organization Access Token (checkouts:write)
//   POLAR_PRODUCT_ID    : Polar'daki "PC Önerici Premium" ürününün ID'si
//   POLAR_API_URL       : (isteğe bağlı) varsayılan https://sandbox-api.polar.sh
// Bu fonksiyonda "Verify JWT" KAPALI olmalı; kimlik doğrulama aşağıda kodla yapılıyor.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
// deno-lint-ignore no-explicit-any
const json = (body: any, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// JWT'nin içini okur (imza kontrolü auth.getUser ile ayrıca yapılıyor)
// deno-lint-ignore no-explicit-any
export function jwtClaims(token: string): Record<string, any> {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)));
  } catch {
    return {};
  }
}

function adminKey(): string | undefined {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default; } catch { return undefined; }
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Sadece POST' }, 405);

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Giriş yapmalısın' }, 401);

  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, adminKey()!, { auth: { persistSession: false } });

  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (userErr || !user) return json({ error: 'Oturum geçersiz, tekrar giriş yap' }, 401);

  // Ödeme için 2FA şart: oturum aal2 seviyesinde olmalı
  if (jwtClaims(token).aal !== 'aal2') return json({ error: 'Ödeme için iki adımlı doğrulama (2FA) gerekli' }, 403);

  const { data: sub } = await admin.from('subscriptions').select('status').eq('user_id', user.id).maybeSingle();
  if (sub && sub.status === 'active') return json({ error: 'Zaten Premium üyesin' }, 409);

  const apiUrl = Deno.env.get('POLAR_API_URL') || 'https://sandbox-api.polar.sh';
  const res = await fetch(`${apiUrl}/v1/checkouts/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${Deno.env.get('POLAR_ACCESS_TOKEN')}`,
      'Content-Type': 'application/json',
      'Polar-Version': '2026-10',
    },
    body: JSON.stringify({
      products: [Deno.env.get('POLAR_PRODUCT_ID')],
      external_customer_id: user.id,   // webhook'ta customer.external_id olarak geri gelir
      customer_email: user.email,
      metadata: { user_id: user.id, app: 'pc-onerici' },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) {
    console.error('Polar checkout hatası', res.status, JSON.stringify(body));
    return json({ error: 'Ödeme sayfası oluşturulamadı', detail: body?.detail ?? res.status }, 502);
  }
  return json({ url: body.url, id: body.id });
}

if (typeof Deno !== 'undefined' && Deno.serve) Deno.serve(handler);
