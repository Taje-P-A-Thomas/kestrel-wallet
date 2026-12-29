export type Tx = {
  id: string;
  title: string;
  category: string;
  amount: number; // negative = money out
  at: number;
  note?: string;
  status?: 'completed' | 'pending' | 'reversed';
  /** A sample contact's id on the phone, or a person's @handle on the server. */
  counterparty?: string;
  /** The other person's name, for lines from the server. */
  counterpartyName?: string;
  /** Marked for review by a Kestrel admin. */
  flagged?: boolean;
  /** Set on a top-up paid with PayPal (test sandbox); each PayPal order adds money once. */
  paypalOrderId?: string;
};

export type Contact = { id: string; name: string; handle: string; gradient: number };

export const contacts: Contact[] = [
  { id: 'k1', name: 'Maya Chen', handle: '@mayac', gradient: 1 },
  { id: 'k2', name: 'Jordan Reid', handle: '@jreid', gradient: 2 },
  { id: 'k3', name: 'Priya Nair', handle: '@priya.n', gradient: 4 },
  { id: 'k4', name: 'Leo Martins', handle: '@leobass', gradient: 3 },
  { id: 'k5', name: 'Ava Brooks', handle: '@avab', gradient: 5 },
  { id: 'k6', name: 'Sam Okafor', handle: '@samo', gradient: 0 },
];

const day = 86400000;
const merchants: [string, string, number, number][] = [
  // title, category, min, max
  ['Brew Lab Coffee', 'food', 4, 9],
  ['Fresh Market', 'groceries', 18, 95],
  ['City Rides', 'transport', 6, 22],
  ['Noodle House', 'food', 12, 34],
  ['Streamly', 'entertainment', 12, 12],
  ['Urban Threads', 'shopping', 25, 140],
  ['PowerGrid Energy', 'bills', 60, 110],
  ['Cinema 8', 'entertainment', 14, 32],
  ['Fuel Stop', 'transport', 30, 55],
  ['Gadget Hub', 'shopping', 40, 260],
  ['Pizza Corner', 'food', 15, 28],
  ['FiberNet Internet', 'bills', 59, 59],
];

// deterministic pseudo-random so the demo looks the same everywhere
function rng(seed: number) {
  // mulberry32
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedTransactions(now = Date.now()): Tx[] {
  const r = rng(42);
  const out: Tx[] = [];
  for (let d = 0; d < 75; d++) {
    const count = 1 + Math.floor(r() * 3);
    for (let k = 0; k < count; k++) {
      const [title, category, min, max] = merchants[Math.floor(r() * merchants.length)];
      const amount = -Math.round((min + r() * (max - min)) * 100) / 100;
      out.push({
        id: `s${d}-${k}`,
        title,
        category,
        amount,
        at: now - d * day - Math.floor(r() * 12 + 7) * 3600000,
        status: 'completed',
      });
    }
    if (d % 14 === 3)
      out.push({
        id: `pay${d}`,
        title: 'Salary · Northwind Studio',
        category: 'income',
        amount: 2850,
        at: now - d * day - 9 * 3600000,
        status: 'completed',
      });
    if (d % 9 === 5) {
      const c = contacts[Math.floor(r() * contacts.length)];
      const amt = Math.round((10 + r() * 60) * 100) / 100;
      const inbound = r() > 0.5;
      out.push({
        id: `p${d}`,
        title: inbound ? `From ${c.name}` : `To ${c.name}`,
        category: 'transfer',
        amount: inbound ? amt : -amt,
        at: now - d * day - 15 * 3600000,
        counterparty: c.id,
        note: inbound ? 'Dinner split 🍜' : 'Concert tickets',
        status: 'completed',
      });
    }
  }
  out.push({
    id: 'pending1',
    title: 'Gadget Hub',
    category: 'shopping',
    amount: -89.99,
    at: now - 2 * 3600000,
    status: 'pending',
  });
  return out.sort((a, b) => b.at - a.at);
}

export const STARTING_BALANCE = 4280.55;
