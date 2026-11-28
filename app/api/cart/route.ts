import { NextResponse } from 'next/server';
import { delay, getCartSnapshot } from '@/lib/cart/store';

export async function GET() {
  await delay();
  return NextResponse.json(getCartSnapshot(), { status: 200 });
}
