import { Redis } from '@upstash/redis';

const redis = Redis.fromEnv();
const STATE_KEY = 'shift_roulette_dacamp_v1';

const DEFAULT_DATA = {
  employees: [
    'Employee 1', 'Employee 2', 'Employee 3', 'Employee 4', 'Employee 5',
    'Employee 6', 'Employee 7', 'Employee 8', 'Employee 9', 'Employee 10'
  ],
  accounts: [
    { id: 'acc-1', name: 'Pod Alpha', shift: '08:00 AM - 04:00 PM', color: '#2C3E24' },
    { id: 'acc-2', name: 'Pod Bravo', shift: '09:00 AM - 05:00 PM', color: '#6B5736' },
    { id: 'acc-3', name: 'Pod Charlie', shift: '10:00 AM - 06:00 PM', color: '#4B5E3A' },
    { id: 'acc-4', name: 'Pod Delta', shift: '02:00 PM - 10:00 PM', color: '#8C6D46' },
    { id: 'acc-5', name: 'Pod Echo', shift: '10:00 PM - 06:00 AM', color: '#3B4832' },
  ],
  assignments: {}
};

export default async function handler(req, res) {
  let state = await redis.get(STATE_KEY);
  if (!state) {
    state = DEFAULT_DATA;
    await redis.set(STATE_KEY, state);
  }

  if (req.method === 'GET') {
    return res.status(200).json(state);
  }

  if (req.method === 'POST') {
    const { pin, action, employees, accounts } = req.body;
    if (pin !== (process.env.EMPLOYER_PIN || '1234')) {
      return res.status(401).json({ error: 'Invalid Employer PIN' });
    }

    if (action === 'RESET') {
      state.assignments = {};
    } else if (action === 'UPDATE_CONFIG') {
      state.employees = employees;
      state.accounts = accounts;
      state.assignments = {};
    }

    await redis.set(STATE_KEY, state);
    return res.status(200).json(state);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
