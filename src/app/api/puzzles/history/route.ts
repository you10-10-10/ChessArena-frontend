import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const authClient = await createServerClient();
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user || !user.email_confirmed_at) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc('get_puzzle_history', { p_user_id: user.id });
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') {
        return NextResponse.json(
          { error: 'Puzzle security database update is missing. Apply sql/puzzle_security_and_progress.sql to enable puzzle history.' },
          { status: 503 }
        );
      }
      console.error('Puzzle history lookup failed:', error.code, error.message);
      return NextResponse.json({ error: 'Unable to load puzzle history.' }, { status: 500 });
    }
    if (!Array.isArray(data)) {
      console.error('Puzzle history operation returned an invalid response.');
      return NextResponse.json({ error: 'Unable to load puzzle history.' }, { status: 500 });
    }

    return NextResponse.json({ history: data });
  } catch (error) {
    console.error('Puzzle history request failed:', error);
    return NextResponse.json({ error: 'Unable to load puzzle history.' }, { status: 500 });
  }
}
