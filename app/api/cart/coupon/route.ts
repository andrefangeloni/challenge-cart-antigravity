import { NextResponse } from 'next/server';
import { applyCartCoupon, delay, removeCartCoupon } from '@/lib/cart/store';

export async function POST(request: Request) {
  await delay();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ code: 'BAD_REQUEST' }, { status: 400 });
  }

  const code =
    typeof body === 'object' && body !== null && 'code' in body
      ? (body as { code: unknown }).code
      : undefined;

  const result = applyCartCoupon(code);
  if (!result.ok) {
    return NextResponse.json({ code: result.code }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: result.status });
}

export async function DELETE() {
  await delay();
  const result = removeCartCoupon();
  if (!result.ok) {
    return NextResponse.json({ code: result.code }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: result.status });
}
