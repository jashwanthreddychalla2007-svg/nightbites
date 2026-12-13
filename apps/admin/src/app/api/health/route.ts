import { NextResponse } from 'next/server';

export function GET() {
  return NextResponse.json({
    ok: true,
    service: '@nightbite/admin',
    timestamp: new Date().toISOString(),
  });
}
