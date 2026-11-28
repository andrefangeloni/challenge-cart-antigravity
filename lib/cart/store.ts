import type { ApiErrorCode, AppliedCoupon, CartItem, CartResponse } from './types';

export const API_LATENCY_MS = 600;

interface CartState {
  items: CartItem[];
  couponCode: string | null;
}

const INITIAL_ITEMS: readonly CartItem[] = [
  {
    id: 'camiseta',
    name: 'Camiseta',
    unitPriceCents: 7990,
    quantity: 1,
    stock: 10,
  },
  {
    id: 'caneca',
    name: 'Caneca',
    unitPriceCents: 3490,
    quantity: 1,
    stock: 10,
  },
  {
    id: 'limitado',
    name: 'Limitado',
    unitPriceCents: 19990,
    quantity: 1,
    stock: 3,
  },
];

const globalForCart = globalThis as typeof globalThis & {
  __cartState?: CartState;
};

function createInitialState(): CartState {
  return {
    items: INITIAL_ITEMS.map((item) => ({ ...item })),
    couponCode: null,
  };
}

function getState(): CartState {
  if (!globalForCart.__cartState) {
    globalForCart.__cartState = createInitialState();
  }
  return globalForCart.__cartState;
}

export function resetCartStore(): void {
  globalForCart.__cartState = createInitialState();
}

export function delay(ms: number = API_LATENCY_MS): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function computeDiscountCents(couponCode: string, subtotalCents: number): number {
  if (couponCode === 'BEMVINDO10') {
    return Math.floor(subtotalCents * 0.1);
  }
  if (couponCode === 'FIXO20') {
    return Math.min(2000, subtotalCents);
  }
  return 0;
}

export function getCartSnapshot(): CartResponse {
  const state = getState();
  const subtotalCents = state.items.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0,
  );

  let coupon: AppliedCoupon | null = null;
  if (state.couponCode) {
    coupon = {
      code: state.couponCode,
      discountCents: computeDiscountCents(state.couponCode, subtotalCents),
    };
  }

  const totalCents = Math.max(0, subtotalCents - (coupon?.discountCents ?? 0));

  return {
    items: state.items.map((item) => ({ ...item })),
    coupon,
    subtotalCents,
    totalCents,
  };
}

type MutationResult =
  | { ok: true; status: 200; data: CartResponse }
  | { ok: false; status: number; code: ApiErrorCode };

export function updateCartItemQuantity(id: string, quantity: unknown): MutationResult {
  if (id === 'caneca') {
    return { ok: false, status: 500, code: 'INTERNAL_ERROR' };
  }

  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
    return { ok: false, status: 400, code: 'BAD_REQUEST' };
  }

  const state = getState();
  const itemIndex = state.items.findIndex((item) => item.id === id);
  if (itemIndex === -1) {
    return { ok: false, status: 404, code: 'ITEM_NOT_FOUND' };
  }

  const item = state.items[itemIndex];
  if (quantity > item.stock) {
    return { ok: false, status: 409, code: 'OUT_OF_STOCK' };
  }

  if (quantity === 0) {
    state.items.splice(itemIndex, 1);
  } else {
    state.items[itemIndex] = { ...item, quantity };
  }

  return { ok: true, status: 200, data: getCartSnapshot() };
}

export function applyCartCoupon(rawCode: unknown): MutationResult {
  if (typeof rawCode !== 'string') {
    return { ok: false, status: 400, code: 'BAD_REQUEST' };
  }

  const state = getState();
  if (state.couponCode !== null) {
    return { ok: false, status: 409, code: 'COUPON_ALREADY_APPLIED' };
  }

  const code = rawCode.trim().toUpperCase();
  if (code === 'EXPIRADO') {
    return { ok: false, status: 422, code: 'COUPON_EXPIRED' };
  }

  if (code !== 'BEMVINDO10' && code !== 'FIXO20') {
    return { ok: false, status: 404, code: 'COUPON_NOT_FOUND' };
  }

  state.couponCode = code;
  return { ok: true, status: 200, data: getCartSnapshot() };
}

export function removeCartCoupon(): MutationResult {
  const state = getState();
  state.couponCode = null;
  return { ok: true, status: 200, data: getCartSnapshot() };
}
