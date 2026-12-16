import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'Direct puzzle completion is no longer supported. Submit moves through the authenticated puzzle attempt flow.' },
    { status: 410 }
  );
}
