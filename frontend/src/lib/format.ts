export function formatCurrency(amount: number, compact = false): string {
  if (compact && Math.abs(amount) >= 1000) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1,
    }).format(amount);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

export function formatMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-');
  return new Date(Number(y), Number(m) - 1).toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

export const CATEGORY_COLORS: Record<string, string> = {
  'FOOD_AND_DRINK':        '#f97316',
  'TRAVEL':                '#3b82f6',
  'SHOPPING':              '#8b5cf6',
  'ENTERTAINMENT':         '#ec4899',
  'HEALTH':                '#10b981',
  'TRANSPORTATION':        '#06b6d4',
  'UTILITIES':             '#6b7280',
  'RENT_AND_UTILITIES':    '#6b7280',
  'INCOME':                '#22c55e',
  'TRANSFER':              '#94a3b8',
  'Uncategorized':         '#cbd5e1',
};

export function categoryColor(category: string): string {
  return CATEGORY_COLORS[category] || '#a78bfa';
}

export function categoryLabel(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
