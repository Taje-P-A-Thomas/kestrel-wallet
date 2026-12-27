export const colors = {
  bg: '#060A12',
  surface: '#0F1622',
  surface2: '#172131',
  border: '#223047',
  text: '#F2F6FC',
  textDim: '#9AA8BE',
  textMuted: '#7B8AA1',
  accent: '#C6F432',
  accentInk: '#16200A',
  green: '#34D399',
  red: '#F87171',
  blue: '#60A5FA',
  amber: '#FBBF24',
  violet: '#A78BFA',
};

export const categoryMeta: Record<string, { icon: string; color: string; label: string }> = {
  food: { icon: 'restaurant', color: '#FB923C', label: 'Food & drink' },
  groceries: { icon: 'cart', color: '#34D399', label: 'Groceries' },
  transport: { icon: 'car', color: '#60A5FA', label: 'Transport' },
  shopping: { icon: 'bag-handle', color: '#F472B6', label: 'Shopping' },
  bills: { icon: 'flash', color: '#FBBF24', label: 'Bills' },
  entertainment: { icon: 'film', color: '#A78BFA', label: 'Entertainment' },
  income: { icon: 'arrow-down', color: '#C6F432', label: 'Income' },
  transfer: { icon: 'swap-horizontal', color: '#22D3EE', label: 'Transfers' },
};

export const money = (n: number, opts: { sign?: boolean; cents?: boolean } = {}) => {
  const abs = Math.abs(n);
  // Digits and decimals follow the device's own region.
  const s = abs.toLocaleString(undefined, {
    minimumFractionDigits: opts.cents === false ? 0 : 2,
    maximumFractionDigits: opts.cents === false ? 0 : 2,
  });
  const sign = opts.sign ? (n < 0 ? '−' : '+') : n < 0 ? '−' : '';
  return `${sign}$${s}`;
};
