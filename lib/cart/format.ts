const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/**
 * Formats an integer amount in cents into Brazilian Real (pt-BR).
 */
export function formatBRL(cents: number): string {
  return brlFormatter.format(cents / 100);
}
