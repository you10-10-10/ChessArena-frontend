import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerClient } from '@/lib/supabase/server';

type RouteContext = { params: Promise<{ puzzleId: string }> };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const { puzzleId } = await params;
    if (!UUID_PATTERN.test(puzzleId)) {
      return NextResponse.json({ error: 'Invalid puzzle ID.' }, { status: 400 });
    }

    const authClient = await createServerClient();
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user || !user.email_confirmed_at) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const contentLength = Number(request.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > 4096) {
      return NextResponse.json({ error: 'Request body is too large.' }, { status: 413 });
    }

    let parsedBody: unknown;
    try {
      parsedBody = await request.json();
    } catch {
      return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
    }
    if (
      !isRecord(parsedBody)
      || Object.keys(parsedBody).length !== 1
      || typeof parsedBody.clientRequestId !== 'string'
      || !UUID_PATTERN.test(parsedBody.clientRequestId)
    ) {
      return NextResponse.json({ error: 'Invalid puzzle attempt request.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc('start_puzzle_attempt', {
      p_user_id: user.id,
      p_puzzle_id: puzzleId,
      p_client_request_id: parsedBody.clientRequestId,
    });
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') {
        return NextResponse.json(
          { error: 'Puzzle security database update is missing. Apply sql/puzzle_security_and_progress.sql before enabling puzzle solving.' },
          { status: 503 }
        );
      }
      if (error.message.includes('puzzle_attempt_rate_limited')) {
        return NextResponse.json({ error: 'Too many attempts for this puzzle. Try again later.' }, { status: 429 });
      }
      if (error.message.includes('puzzle_not_available')) {
        return NextResponse.json({ error: 'Puzzle not found.' }, { status: 404 });
      }
      console.error('Puzzle attempt start failed:', error.code, error.message);
      return NextResponse.json({ error: 'Unable to start puzzle attempt.' }, { status: 500 });
    }
    if (
      !isRecord(data)
      || typeof data.attemptId !== 'string'
      || typeof data.fen !== 'string'
      || typeof data.status !== 'string'
      || !Number.isInteger(data.moveIndex)
      || !Number.isInteger(data.rating)
      || !Number.isInteger(data.hintsUsed)
    ) {
      console.error('Puzzle attempt start returned an invalid response.');
      return NextResponse.json({ error: 'Unable to start puzzle attempt.' }, { status: 500 });
    }

    return NextResponse.json({
      attemptId: data.attemptId,
      fen: data.fen,
      status: data.status,
      moveIndex: data.moveIndex,
      rating: data.rating,
      hintsUsed: data.hintsUsed,
    });
  } catch (error) {
    console.error('Puzzle attempt start request failed:', error);
    return NextResponse.json({ error: 'Unable to start puzzle attempt.' }, { status: 500 });
  }
}
