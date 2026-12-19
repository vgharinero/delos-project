import { NextResponse } from 'next/server';
import { destroyCurrentSession } from '@/lib/auth';

export async function POST() {
  try {
    await destroyCurrentSession();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Logout failed' }, { status: 500 });
  }
}
