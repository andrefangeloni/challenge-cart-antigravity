# Tela de Carrinho — Next.js App Router + TypeScript

Tela de carrinho de compras construída em React + TypeScript (strict, sem `any`) com Next.js App Router, Tailwind CSS, Route Handlers mockados em memória (latência fixa de 600ms) e testes com React Testing Library + `user-event`.

## Funcionalidades

- **Atualização otimista de quantidade** (`+`, `-` e remoção ao chegar em `0`) com rollback automático e mensagem de erro em `role="alert"` caso a API falhe (ex.: item `caneca` retorna `500` e item `limitado` retorna `409 OUT_OF_STOCK` acima de 3 unidades).
- **Consistência em cliques rápidos**: controle por sequência de requisições por item para evitar flickering de valores intermediários e respostas fora de ordem.
- **Cupons de desconto**: `BEMVINDO10` (10% arredondado para baixo), `FIXO20` (R$ 20,00 fixo), `EXPIRADO` (`422 COUPON_EXPIRED`), códigos desconhecidos (`404 COUPON_NOT_FOUND`) e tentativa de aplicar com cupom ativo (`409 COUPON_ALREADY_APPLIED`).
- **Acessibilidade**: `<label>` associado via `for`/`id`, `aria-invalid` e `aria-describedby`, `:focus-visible`, `aria-live` para status e erros, e retorno lógico de foco ao remover item ou cupom.
- **Zero `useEffect` desnecessário**: estado inicial carregado no Server Component (`app/page.tsx`).

## Scripts

```bash
npm run dev        # Servidor de desenvolvimento
npm run typecheck  # Verificação estrita de tipos (tsc --noEmit)
npm run lint       # ESLint
npm test           # Testes com Vitest + React Testing Library
npm run build      # Build de produção Next.js
```
