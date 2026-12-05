import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const STATE_KEY = 'shift_roulette_dacamp_v5';

const DEFAULT_DATA = {
  maxParticipants: 10,
  accounts: [
    { id: 'acc-1', name: 'Acc 1', shift1: '12:00 PM - 04:00 PM', shift2: '04:00 PM - 08:00 PM', color: '#2C3E24' },
    { id: 'acc-2', name: 'Acc 2', shift1: '12:00 PM - 04:00 PM', shift2: '04:00 PM - 08:00 PM', color: '#6B5736' },
    { id: 'acc-3', name: 'Acc 3', shift1: '12:00 PM - 04:00 PM', shift2: '04:00 PM - 08:00 PM', color: '#4B5E3A' },
    { id: 'acc-4', name: 'Acc 4', shift1: '12:00 PM - 04:00 PM', shift2: '04:00 PM - 08:00 PM', color: '#8C6D46' },
    { id: 'acc-5', name: 'Acc 5', shift1: '12:00 PM - 04:00 PM', shift2: '04:00 PM - 08:00 PM', color: '#3B4832' },
  ],
  assignments: {}
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  let state = await redis.get(STATE_KEY);
  if (!state) {
    state = DEFAULT_DATA;
    await redis.set(STATE_KEY, state);
  }

  if (req.method === 'GET') {
    return res.status(200).json(state);
  }

  if (req.method === 'POST') {
    const { pin, action, accounts, employeeName } = req.body;
    if (pin !== (process.env.EMPLOYER_PIN || '1234')) {
      return res.status(401).json({ error: 'Invalid Employer PIN' });
    }

    if (action === 'RESET') {
      state.assignments = {};
    } else if (action === 'UPDATE_CONFIG') {
      state.accounts = accounts;
      state.assignments = {};
    } else if (action === 'REMOVE_EMPLOYEE' && employeeName) {
      delete state.assignments[employeeName];
    }

    await redis.set(STATE_KEY, state);
    return res.status(200).json(state);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
