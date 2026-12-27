// Lets the Book Log owner see who has an account and add new people.
// The secret key stays here on the server; the web page only ever has the public key.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';

const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  (secretKeys && JSON.parse(secretKeys).default) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: corsHeaders });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    // app_metadata can only be changed from the server, so people can't make themselves the owner.
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: who } = token ? await admin.auth.getUser(token) : { data: null };
    if (!who?.user) return reply({ error: 'Sign in again first.' }, 401);
    if (who.user.app_metadata?.role !== 'owner') return reply({ error: 'Only the owner can manage people.' }, 403);

    if (req.method === 'GET') {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (error) throw error;
      const people = data.users
        .map((u) => ({ email: u.email ?? '', owner: u.app_metadata?.role === 'owner' }))
        .sort((a, b) => Number(b.owner) - Number(a.owner) || a.email.localeCompare(b.email));
      return reply({ people });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(() => null);
      const email = String(body?.email ?? '').trim().toLowerCase();
      const passcode = String(body?.passcode ?? '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: 'Enter a full email address.' }, 400);
      if (passcode.length < 6) return reply({ error: 'Use at least 6 characters for the passcode.' }, 400);
      // email_confirm: they can sign in right away, and no email is sent.
      const { error } = await admin.auth.admin.createUser({ email, password: passcode, email_confirm: true });
      if (error?.code === 'email_exists') return reply({ error: 'That email already has an account.' }, 409);
      if (error?.code === 'weak_password') return reply({ error: error.message }, 400);
      if (error) throw error;
      return reply({ email }, 201);
    }

    return reply({ error: 'Not supported.' }, 405);
  } catch (e) {
    console.error(e);
    return reply({ error: 'Something went wrong. Try again in a moment.' }, 500);
  }
});
