'use client';

import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatBRL } from '@/lib/cart/format';
import { getCouponErrorMessage, getItemErrorMessage } from '@/lib/cart/messages';
import type { ApiErrorResponse, CartItem, CartResponse } from '@/lib/cart/types';

interface CartClientProps {
  initialCart: CartResponse;
}

function parseErrorCode(payload: unknown): ApiErrorResponse['code'] | undefined {
  if (typeof payload === 'object' && payload !== null && 'code' in payload) {
    const code = (payload as { code: unknown }).code;
    if (typeof code === 'string') {
      return code as ApiErrorResponse['code'];
    }
  }
  return undefined;
}

export function CartClient({ initialCart }: CartClientProps) {
  const [serverCart, setServerCart] = useState<CartResponse>(initialCart);
  const [optimisticQuantities, setOptimisticQuantities] = useState<Record<string, number>>({});
  const [couponInput, setCouponInput] = useState<string>('');
  const [couponPending, setCouponPending] = useState<boolean>(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);
  const [itemError, setItemError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const confirmedServerCartRef = useRef<CartResponse>(initialCart);
  const optimisticQuantitiesRef = useRef<Record<string, number>>({});
  const latestSeqRef = useRef<Record<string, number>>({});

  const couponInputRef = useRef<HTMLInputElement>(null);
  const emptyHeadingRef = useRef<HTMLHeadingElement>(null);
  const decrementButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const couponHintId = useId();
  const couponErrorId = useId();

  const displayedItems: CartItem[] = serverCart.items
    .map((item) => {
      const optimisticQty = optimisticQuantities[item.id];
      return optimisticQty !== undefined ? { ...item, quantity: optimisticQty } : item;
    })
    .filter((item) => item.quantity > 0);

  const hasPendingItemUpdates = Object.keys(optimisticQuantities).length > 0;

  async function handleQuantityChange(item: CartItem, delta: number) {
    const currentQty = optimisticQuantitiesRef.current[item.id] ?? item.quantity;
    const nextQty = Math.max(0, currentQty + delta);
    if (nextQty === currentQty) {
      return;
    }

    const removedIndex = serverCart.items.findIndex((entry) => entry.id === item.id);

    const nextOptimistic = {
      ...optimisticQuantitiesRef.current,
      [item.id]: nextQty,
    };
    optimisticQuantitiesRef.current = nextOptimistic;
    setOptimisticQuantities(nextOptimistic);
    setItemError(null);

    const reqSeq = (latestSeqRef.current[item.id] ?? 0) + 1;
    latestSeqRef.current[item.id] = reqSeq;

    try {
      const response = await fetch(`/api/cart/items/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: nextQty }),
      });

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      const isLatestForItem = latestSeqRef.current[item.id] === reqSeq;

      if (!response.ok) {
        if (!isLatestForItem) {
          return;
        }

        const errorCode = parseErrorCode(payload);
        const message = getItemErrorMessage(errorCode, item.stock);

        const updatedOptimistic = { ...optimisticQuantitiesRef.current };
        delete updatedOptimistic[item.id];
        optimisticQuantitiesRef.current = updatedOptimistic;

        flushSync(() => {
          setOptimisticQuantities(updatedOptimistic);
          setServerCart(confirmedServerCartRef.current);
          setItemError(message);
        });

        if (nextQty === 0) {
          decrementButtonRefs.current[item.id]?.focus();
        }
        return;
      }

      const updatedCart = payload as CartResponse;
      confirmedServerCartRef.current = updatedCart;

      if (!isLatestForItem) {
        return;
      }

      const updatedOptimistic = { ...optimisticQuantitiesRef.current };
      delete updatedOptimistic[item.id];
      optimisticQuantitiesRef.current = updatedOptimistic;

      flushSync(() => {
        setOptimisticQuantities(updatedOptimistic);
        setServerCart(updatedCart);
        setStatusMessage(
          nextQty === 0
            ? `${item.name} removido do carrinho.`
            : `Quantidade de ${item.name} atualizada para ${nextQty}.`,
        );
      });

      if (nextQty === 0) {
        if (updatedCart.items.length > 0) {
          const targetIndex = Math.min(Math.max(removedIndex, 0), updatedCart.items.length - 1);
          const targetItem = updatedCart.items[targetIndex];
          decrementButtonRefs.current[targetItem.id]?.focus();
        } else {
          emptyHeadingRef.current?.focus();
        }
      }
    } catch {
      if (latestSeqRef.current[item.id] !== reqSeq) {
        return;
      }

      const updatedOptimistic = { ...optimisticQuantitiesRef.current };
      delete updatedOptimistic[item.id];
      optimisticQuantitiesRef.current = updatedOptimistic;

      flushSync(() => {
        setOptimisticQuantities(updatedOptimistic);
        setServerCart(confirmedServerCartRef.current);
        setItemError(getItemErrorMessage(undefined));
      });
    }
  }

  async function handleApplyCoupon(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (couponPending) {
      return;
    }

    const trimmedCode = couponInput.trim();
    if (!trimmedCode) {
      setCouponError('Digite um código de cupom.');
      setCouponSuccess(null);
      couponInputRef.current?.focus();
      return;
    }

    setCouponPending(true);
    setCouponError(null);
    setCouponSuccess(null);

    try {
      const response = await fetch('/api/cart/coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmedCode }),
      });

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const errorCode = parseErrorCode(payload);
        setCouponError(getCouponErrorMessage(errorCode));
        return;
      }

      const updatedCart = payload as CartResponse;
      confirmedServerCartRef.current = updatedCart;
      setServerCart(updatedCart);
      setCouponInput('');
      const appliedCode = updatedCart.coupon?.code ?? trimmedCode.toUpperCase();
      setCouponSuccess(`Cupom ${appliedCode} aplicado com sucesso.`);
    } catch {
      setCouponError(getCouponErrorMessage(undefined));
    } finally {
      setCouponPending(false);
    }
  }

  async function handleRemoveCoupon() {
    if (couponPending) {
      return;
    }

    setCouponPending(true);
    setCouponError(null);
    setCouponSuccess(null);

    try {
      const response = await fetch('/api/cart/coupon', {
        method: 'DELETE',
      });

      if (!response.ok) {
        setCouponError('Não foi possível remover o cupom. Tente novamente.');
        return;
      }

      const updatedCart = (await response.json()) as CartResponse;
      confirmedServerCartRef.current = updatedCart;

      flushSync(() => {
        setServerCart(updatedCart);
        setStatusMessage('Cupom removido do carrinho.');
      });

      couponInputRef.current?.focus();
    } catch {
      setCouponError('Não foi possível remover o cupom. Tente novamente.');
    } finally {
      setCouponPending(false);
    }
  }

  const describedByIds = [couponHintId, couponError ? couponErrorId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Carrinho de compras
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Revise os itens selecionados, ajuste as quantidades ou aplique um cupom de desconto.
        </p>
      </header>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {itemError && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {itemError}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        <section aria-labelledby="cart-items-heading" className="lg:col-span-2">
          <h2 id="cart-items-heading" className="mb-4 text-lg font-semibold text-slate-900">
            Itens no carrinho
          </h2>

          {displayedItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
              <h3
                ref={emptyHeadingRef}
                tabIndex={-1}
                className="text-base font-semibold text-slate-900"
              >
                Seu carrinho está vazio
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Todos os itens foram removidos do carrinho.
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {displayedItems.map((item) => {
                const isOptimistic = optimisticQuantities[item.id] !== undefined;
                return (
                  <li
                    key={item.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{item.name}</h3>
                      <p className="mt-1 text-sm text-slate-600">
                        Preço unitário: {formatBRL(item.unitPriceCents)}
                      </p>
                      <p className="text-xs text-slate-500">
                        Estoque disponível: {item.stock}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        ref={(el) => {
                          decrementButtonRefs.current[item.id] = el;
                        }}
                        type="button"
                        onClick={() => handleQuantityChange(item, -1)}
                        aria-label={
                          item.quantity === 1
                            ? `Diminuir quantidade e remover ${item.name}`
                            : `Diminuir quantidade de ${item.name}`
                        }
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold text-slate-800 hover:bg-slate-100 active:bg-slate-200"
                      >
                        -
                      </button>

                      <span
                        aria-label={`Quantidade de ${item.name}: ${item.quantity}`}
                        className={`min-w-8 text-center text-base font-semibold tabular-nums ${
                          isOptimistic ? 'text-blue-700' : 'text-slate-900'
                        }`}
                      >
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleQuantityChange(item, 1)}
                        aria-label={`Aumentar quantidade de ${item.name}`}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold text-slate-800 hover:bg-slate-100 active:bg-slate-200"
                      >
                        +
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside aria-labelledby="order-summary-heading" className="space-y-6">
          <section
            aria-labelledby="coupon-heading"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 id="coupon-heading" className="mb-3 text-lg font-semibold text-slate-900">
              Cupom de desconto
            </h2>

            <form onSubmit={handleApplyCoupon} noValidate className="space-y-3">
              <div>
                <label
                  htmlFor="coupon-code"
                  className="block text-sm font-medium text-slate-800"
                >
                  Código do cupom
                </label>
                <p id={couponHintId} className="mt-0.5 text-xs text-slate-500">
                  Ex.: BEMVINDO10 ou FIXO20
                </p>
                <input
                  ref={couponInputRef}
                  id="coupon-code"
                  name="code"
                  type="text"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value);
                    if (couponError) {
                      setCouponError(null);
                    }
                  }}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="done"
                  aria-invalid={Boolean(couponError)}
                  aria-describedby={describedByIds}
                  className="mt-2 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400"
                  placeholder="Digite o código"
                />
              </div>

              <button
                type="submit"
                disabled={couponPending}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {couponPending ? 'Aplicando...' : 'Aplicar cupom'}
              </button>
            </form>

            {couponError && (
              <p
                id={couponErrorId}
                role="alert"
                className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-red-900"
              >
                {couponError}
              </p>
            )}

            {couponSuccess && !couponError && (
              <p
                role="status"
                aria-live="polite"
                className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900"
              >
                {couponSuccess}
              </p>
            )}

            {serverCart.coupon && (
              <div className="mt-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <div>
                  <p className="text-sm font-semibold text-emerald-900">
                    Cupom: {serverCart.coupon.code}
                  </p>
                  <p className="text-xs text-emerald-800">
                    Desconto de {formatBRL(serverCart.coupon.discountCents)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  disabled={couponPending}
                  aria-label={`Remover cupom ${serverCart.coupon.code}`}
                  className="inline-flex min-h-9 items-center rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Remover cupom
                </button>
              </div>
            )}
          </section>

          <section
            aria-busy={hasPendingItemUpdates}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 id="order-summary-heading" className="mb-4 text-lg font-semibold text-slate-900">
              Resumo do pedido
            </h2>

            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">Subtotal</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {formatBRL(serverCart.subtotalCents)}
                </dd>
              </div>

              {serverCart.coupon && (
                <div className="flex items-center justify-between text-emerald-800">
                  <dt>Desconto ({serverCart.coupon.code})</dt>
                  <dd className="font-medium tabular-nums">
                    -{formatBRL(serverCart.coupon.discountCents)}
                  </dd>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatBRL(serverCart.totalCents)}</dd>
              </div>
            </dl>

            {hasPendingItemUpdates && (
              <p className="mt-3 text-xs font-medium text-blue-700" role="status" aria-live="polite">
                Atualizando totais com o servidor...
              </p>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
