import { Suspense } from 'react';
import { connection } from 'next/server';
import { CartClient } from '@/components/CartClient';
import { getCartSnapshot } from '@/lib/cart/store';

async function CartLoader() {
  await connection();
  const initialCart = getCartSnapshot();
  return <CartClient initialCart={initialCart} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
          <p className="text-sm text-slate-600">Carregando carrinho...</p>
        </main>
      }
    >
      <CartLoader />
    </Suspense>
  );
}
