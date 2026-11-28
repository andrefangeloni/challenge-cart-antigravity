export interface CartItem {
  id: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  stock: number;
}

export interface AppliedCoupon {
  code: string;
  discountCents: number;
}

export interface CartResponse {
  items: CartItem[];
  coupon: AppliedCoupon | null;
  subtotalCents: number;
  totalCents: number;
}

export type ApiErrorCode =
  | 'OUT_OF_STOCK'
  | 'COUPON_NOT_FOUND'
  | 'COUPON_EXPIRED'
  | 'COUPON_ALREADY_APPLIED'
  | 'ITEM_NOT_FOUND'
  | 'BAD_REQUEST'
  | 'INTERNAL_ERROR';

export interface ApiErrorResponse {
  code: ApiErrorCode;
}
