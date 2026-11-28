import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CartClient } from '@/components/CartClient';
import {
  applyCartCoupon,
  getCartSnapshot,
  removeCartCoupon,
  resetCartStore,
  updateCartItemQuantity,
} from '@/lib/cart/store';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setupStoreBackedFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = init?.method ?? 'GET';

    if (url.startsWith('/api/cart/items/') && method === 'PATCH') {
      const id = decodeURIComponent(url.replace('/api/cart/items/', ''));
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { quantity?: unknown };
      const result = updateCartItemQuantity(id, parsed.quantity);
      return result.ok ? jsonResponse(result.data, 200) : jsonResponse({ code: result.code }, result.status);
    }

    if (url === '/api/cart/coupon' && method === 'POST') {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { code?: unknown };
      const result = applyCartCoupon(parsed.code);
      return result.ok ? jsonResponse(result.data, 200) : jsonResponse({ code: result.code }, result.status);
    }

    if (url === '/api/cart/coupon' && method === 'DELETE') {
      const result = removeCartCoupon();
      return result.ok ? jsonResponse(result.data, 200) : jsonResponse({ code: result.code }, result.status);
    }

    return jsonResponse(getCartSnapshot(), 200);
  });
}

describe('CartClient', () => {
  beforeEach(() => {
    resetCartStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('applies optimistic quantity update immediately and confirms server totals without flickering on rapid clicks', async () => {
    const user = userEvent.setup();
    const deferreds: Array<ReturnType<typeof createDeferred<Response>>> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      const d = createDeferred<Response>();
      deferreds.push(d);
      return d.promise;
    });

    render(<CartClient initialCart={getCartSnapshot()} />);

    const plusBtn = screen.getByRole('button', { name: 'Aumentar quantidade de Camiseta' });

    await user.click(plusBtn);
    expect(screen.getByLabelText('Quantidade de Camiseta: 2')).toBeInTheDocument();

    await user.click(plusBtn);
    expect(screen.getByLabelText('Quantidade de Camiseta: 3')).toBeInTheDocument();

    await user.click(plusBtn);
    expect(screen.getByLabelText('Quantidade de Camiseta: 4')).toBeInTheDocument();
    expect(deferreds).toHaveLength(3);

    // Resolve first request (quantity 2) out of order / before latest: must NOT flicker back to 2
    const snap2 = updateCartItemQuantity('camiseta', 2);
    if (!snap2.ok) throw new Error('Expected ok');
    deferreds[0].resolve(jsonResponse(snap2.data, 200));

    await waitFor(() => {
      expect(screen.getByLabelText('Quantidade de Camiseta: 4')).toBeInTheDocument();
    });

    // Resolve third (latest) request with quantity 4
    const snap4 = updateCartItemQuantity('camiseta', 4);
    if (!snap4.ok) throw new Error('Expected ok');
    deferreds[2].resolve(jsonResponse(snap4.data, 200));

    // Resolve second request late (out-of-order): must NOT overwrite 4 with 3
    const snap3 = { ...snap2.data, items: snap2.data.items.map((i) => (i.id === 'camiseta' ? { ...i, quantity: 3 } : i)) };
    deferreds[1].resolve(jsonResponse(snap3, 200));

    await waitFor(() => {
      expect(screen.getByLabelText('Quantidade de Camiseta: 4')).toBeInTheDocument();
      // 4 * 79.90 + 34.90 + 199.90 = 554.40
      expect(screen.getAllByText(/R\$\s*554,40/).length).toBeGreaterThanOrEqual(2);
    });
  });

  it('rolls back optimistic update and announces error when updating "caneca" (500)', async () => {
    const user = userEvent.setup();
    const deferred = createDeferred<Response>();
    vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(deferred.promise);

    render(<CartClient initialCart={getCartSnapshot()} />);

    const canecaPlus = screen.getByRole('button', { name: 'Aumentar quantidade de Caneca' });
    await user.click(canecaPlus);

    // Optimistically updated to 2
    expect(screen.getByLabelText('Quantidade de Caneca: 2')).toBeInTheDocument();

    // Server responds 500
    const errResult = updateCartItemQuantity('caneca', 2);
    if (errResult.ok) throw new Error('Expected error for caneca');
    deferred.resolve(jsonResponse({ code: errResult.code }, errResult.status));

    await waitFor(() => {
      expect(screen.getByLabelText('Quantidade de Caneca: 1')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Erro no servidor ao atualizar o item. A quantidade anterior foi restaurada.',
      );
    });
  });

  it('applies and removes a valid coupon, returning focus to the coupon input on removal', async () => {
    const user = userEvent.setup();
    setupStoreBackedFetch();

    render(<CartClient initialCart={getCartSnapshot()} />);

    const couponInput = screen.getByLabelText('Código do cupom');
    const applyButton = screen.getByRole('button', { name: 'Aplicar cupom' });

    await user.type(couponInput, 'BEMVINDO10');
    await user.click(applyButton);

    await waitFor(() => {
      expect(screen.getByText('Cupom: BEMVINDO10')).toBeInTheDocument();
      expect(screen.getByText('Cupom BEMVINDO10 aplicado com sucesso.')).toBeInTheDocument();
      // Initial subtotal: 79.90 + 34.90 + 199.90 = 314.70 -> 10% floor = 31.47 -> total 283.23
      expect(screen.getByText(/R\$\s*283,23/)).toBeInTheDocument();
    });

    const removeCouponButton = screen.getByRole('button', { name: 'Remover cupom BEMVINDO10' });
    await user.click(removeCouponButton);

    await waitFor(() => {
      expect(screen.queryByText('Cupom: BEMVINDO10')).not.toBeInTheDocument();
      expect(couponInput).toHaveFocus();
    });
  });

  it('shows distinct error messages and accessible invalid state for COUPON_NOT_FOUND, COUPON_EXPIRED, and COUPON_ALREADY_APPLIED', async () => {
    const user = userEvent.setup();
    setupStoreBackedFetch();

    render(<CartClient initialCart={getCartSnapshot()} />);

    const couponInput = screen.getByLabelText('Código do cupom');
    const applyButton = screen.getByRole('button', { name: 'Aplicar cupom' });

    // 1. COUPON_NOT_FOUND (404)
    await user.type(couponInput, 'INEXISTENTE');
    await user.click(applyButton);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Cupom não encontrado');
      expect(couponInput).toHaveAttribute('aria-invalid', 'true');
    });

    // 2. COUPON_EXPIRED (422)
    await user.clear(couponInput);
    await user.type(couponInput, 'EXPIRADO');
    await user.click(applyButton);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Este cupom está expirado');
      expect(couponInput).toHaveAttribute('aria-invalid', 'true');
    });

    // 3. Apply valid FIXO20, then try another coupon -> COUPON_ALREADY_APPLIED (409)
    await user.clear(couponInput);
    await user.type(couponInput, 'FIXO20');
    await user.click(applyButton);

    await waitFor(() => {
      expect(screen.getByText('Cupom: FIXO20')).toBeInTheDocument();
      expect(couponInput).toHaveAttribute('aria-invalid', 'false');
    });

    await user.type(couponInput, 'BEMVINDO10');
    await user.click(applyButton);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Já existe um cupom aplicado');
      expect(couponInput).toHaveAttribute('aria-invalid', 'true');
    });
  });

  it('removes an item when quantity reaches 0 and moves focus to the next item control', async () => {
    const user = userEvent.setup();
    setupStoreBackedFetch();

    render(<CartClient initialCart={getCartSnapshot()} />);

    const removeCamisetaBtn = screen.getByRole('button', {
      name: 'Diminuir quantidade e remover Camiseta',
    });
    await user.click(removeCamisetaBtn);

    await waitFor(() => {
      expect(screen.queryByText('Camiseta')).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Diminuir quantidade e remover Caneca' }),
      ).toHaveFocus();
    });
  });
});
