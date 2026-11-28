import { NextResponse } from 'next/server';
import { delay, updateCartItemQuantity } from '@/lib/cart/store';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  await delay();
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ code: 'BAD_REQUEST' }, { status: 400 });
  }

  const quantity =
    typeof body === 'object' && body !== null && 'quantity' in body
      ? (body as { quantity: unknown }).quantity
      : undefined;

  const result = updateCartItemQuantity(id, quantity);
  if (!result.ok) {
    return NextResponse.json({ code: result.code }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: result.status });
}
