import type { ApiErrorCode } from './types';

export function getItemErrorMessage(code: ApiErrorCode | string | undefined, stock?: number): string {
  switch (code) {
    case 'OUT_OF_STOCK':
      return stock !== undefined
        ? `Quantidade solicitada excede o estoque disponível (${stock} ${stock === 1 ? 'unidade' : 'unidades'}).`
        : 'Quantidade solicitada excede o estoque disponível.';
    case 'ITEM_NOT_FOUND':
      return 'Item não encontrado no carrinho.';
    case 'INTERNAL_ERROR':
      return 'Erro no servidor ao atualizar o item. A quantidade anterior foi restaurada.';
    default:
      return 'Não foi possível atualizar o item. A quantidade anterior foi restaurada.';
  }
}

export function getCouponErrorMessage(code: ApiErrorCode | string | undefined): string {
  switch (code) {
    case 'COUPON_NOT_FOUND':
      return 'Cupom não encontrado. Verifique o código e tente novamente.';
    case 'COUPON_EXPIRED':
      return 'Este cupom está expirado e não pode ser aplicado.';
    case 'COUPON_ALREADY_APPLIED':
      return 'Já existe um cupom aplicado. Remova o cupom atual para aplicar outro.';
    default:
      return 'Não foi possível aplicar o cupom. Tente novamente.';
  }
}
