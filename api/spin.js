import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const STATE_KEY = 'shift_roulette_dacamp_v5';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawName = (req.body?.employeeName || '').trim();
  if (rawName.length < 2) {
    return res.status(400).json({ error: 'Please enter your full name.' });
  }

  const state = await redis.get(STATE_KEY);
  if (!state) {
    return res.status(500).json({ error: 'Board not initialized yet.' });
  }

  const existingKey = Object.keys(state.assignments).find(
    (name) => name.toLowerCase() === rawName.toLowerCase()
  );

  if (existingKey) {
    return res.status(409).json({
      error: `${existingKey} has already spun!`,
      assignment: state.assignments[existingKey],
      matchedName: existingKey,
      state
    });
  }

  if (Object.keys(state.assignments).length >= 10) {
    return res.status(400).json({ error: 'All 10 shift slots have already been claimed!' });
  }

  const takenSlots = new Set(
    Object.values(state.assignments).map((a) => `${a.accountId}:${a.slot}`)
  );

  const availableSlots = [];
  for (const acc of state.accounts) {
    for (const slot of [1, 2]) {
      if (!takenSlots.has(`${acc.id}:${slot}`)) {
        availableSlots.push({ accountId: acc.id, slot });
      }
    }
  }

  if (availableSlots.length === 0) {
    return res.status(400).json({ error: 'All 10 shift slots are already filled!' });
  }

  const chosen = availableSlots[Math.floor(Math.random() * availableSlots.length)];

  state.assignments[rawName] = {
    accountId: chosen.accountId,
    slot: chosen.slot,
    spunAt: new Date().toISOString()
  };

  await redis.set(STATE_KEY, state);

  return res.status(200).json({
    assignment: state.assignments[rawName],
    matchedName: rawName,
    state
  });
}
