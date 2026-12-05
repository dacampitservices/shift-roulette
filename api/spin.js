import { Redis } from '@upstash/redis';

const redis = Redis.fromEnv();
const STATE_KEY = 'shift_roulette_dacamp_v1';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { employeeName } = req.body;
  if (!employeeName) {
    return res.status(400).json({ error: 'Employee name is required' });
  }

  const state = await redis.get(STATE_KEY);
  if (!state || !state.employees.includes(employeeName)) {
    return res.status(400).json({ error: 'Employee not found on roster' });
  }

  if (state.assignments[employeeName]) {
    return res.status(409).json({
      error: 'You have already spun!',
      assignment: state.assignments[employeeName],
      state
    });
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

  state.assignments[employeeName] = {
    accountId: chosen.accountId,
    slot: chosen.slot,
    spunAt: new Date().toISOString()
  };

  await redis.set(STATE_KEY, state);

  return res.status(200).json({
    assignment: state.assignments[employeeName],
    state
  });
}
