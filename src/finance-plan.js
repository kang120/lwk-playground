const STORAGE_KEY = 'lwk-finance-planner-v1';

const rows = (prefix, entries) => entries.map(([label, amount, platform, attributes], index) => ({
  id: prefix + '-' + (index + 1), label, amount: String(amount), platform, ...attributes,
}));

export const originalVersion = {
  id: 'original',
  name: 'Original plan',
  plan: {
    income: { label: 'Salary', amount: '5240' },
    budget: [
      { id: 'sg', label: 'SG Expense', platform: 'DBS M', items: rows('sg', [
        ['Rental', 600, 'DBS M'], ['Meal', 300, 'DBS M'], ['Transport', 100, 'DBS M'],
      ]) },
      { id: 'my', label: 'MY Expense', platform: 'CIMB MY', items: rows('my', [
        ['Phone Bill (MY)', 10, 'CIMB MY'], ['Insurance', 70, 'CIMB MY'],
      ]) },
      ...rows('parent', [['Parent Allowance', 600, 'MOM OCBC']]),
      { id: 'savings', label: 'Savings + Investment + CPF', platform: '', items: rows('savings', [
        ['Emergency', 500, 'OCBC'], ['CPF', 500, 'CPF'], ['ETF', 1000, 'IBKR'],
        ['MY Stock', 500, 'Moomoo'], ['Gold', 500, 'UOB Gold'],
      ]) },
      ...rows('other', [['Travel', 200, 'Trust'], ['Entertainment + Others', 360, 'DBS']]),
    ],
    transfers: rows('transfer', [
      ['SG Expense', 1000, 'DBS M'],
      ['Parent Allowance', 600, 'Mom OCBC'],
      ['Emergency Savings', 550, 'OCBC'],
      ['CPF', 450, 'CPF'],
      ['ETF Investment', 1000, 'IBKR'],
      ['Investment (Wait rate)', 1000, 'CIMB => MY'],
      ['MY Expense (Convert immediately)', 80, 'CIMB => MY'],
      ['Travel', 200, 'Trust'],
      ['Entertainment + Others', 360, 'DBS'],
    ]),
  },
};

export const planV2 = {
  id: 'plan-v2',
  name: 'Plan V2',
  plan: {
    income: { label: 'Salary', amount: '4540' },
    budget: [
      ...originalVersion.plan.budget.slice(0, 3),
      { id: 'savings', label: 'Savings + Investment', platform: '', items: rows('v2-savings', [
        ['Emergency', 500, 'OCBC'], ['ETF', 1000, 'IBKR'],
        ['MY Stock', 500, 'Moomoo'], ['Gold', 500, 'UOB Gold'],
      ]) },
      ...rows('v2-other', [['Travel', 100, 'Trust'], ['Entertainment + Others', 260, 'DBS']]),
    ],
    transfers: rows('v2-transfer', [
      ['SG Expense', 1000, 'DBS M'],
      ['Parent Allowance', 600, 'Mom OCBC'],
      ['Emergency Savings', 500, 'OCBC'],
      ['ETF Investment', 1000, 'IBKR'],
      ['Investment (Wait rate)', 1000, 'CIMB => MY'],
      ['MY Expense (Convert immediately)', 80, 'CIMB => MY'],
      ['Travel', 100, 'Trust'],
      ['Entertainment + Others', 260, 'DBS'],
    ]),
  },
};

export const planV1 = {
  id: 'plan-v1',
  name: 'Plan V1',
  plan: {
    income: { label: 'Basics', amount: '3200', platform: 'OCBC' },
    budget: [
      { id: 'monthly-expense', label: 'Monthly Expense', platform: '', items: rows('v1-monthly', [
        ['Rental', 600, 'DBS M'], ['Transport', 100, 'DBS M'], ['Expense', 300, 'DBS M'],
        ['Expense (Flexible)', 200, 'CIMB'], ['Parents Allowance', 400, 'Mom OCBC'],
      ]) },
      { id: 'savings', label: 'Savings', platform: '', items: rows('v1-savings', [
        ['Cash Flow', 200, 'DBS'], ['Emergency', 600, 'OCBC'], ['Investment', 800, 'Moomoo'],
      ]) },
    ],
    transfers: rows('v1-transfer', [
      ['Emergency Savings', 600, 'OCBC'],
      ['Parents Allowance', 400, 'Mom OCBC'],
      ['Expense + Investment', 1600, 'DBS M'],
      ['Cash Flow Savings', 200, 'DBS'],
      ['Flexible Expense + Investment', 400, 'CIMB'],
    ]),
    details: [
      { id: 'expense', label: 'Expense', items: rows('v1-expense', [
        ['Daily Meal', 235, 'DBS M'], ['Gym', 55, 'DBS M'], ['Phone Bill (SG)', 10, 'DBS M'],
        ['Phone Bill (MY)', 10, 'CIMB', { note: 'RM30' }],
        ['Insurance', 70, 'CIMB', { note: 'RM229' }],
        ['Others', 120, 'CIMB'],
      ]) },
      { id: 'investment', label: 'Investment', items: rows('v1-investment', [
        ['SPY', 500, 'IBKR', { note: '(Expected +10%)' }],
        ['SG Blue Chip', 200, 'Moomoo', { note: '(Expected +5%)', excluded: true }],
        ['MY Blue Chip', 200, 'Moomoo', { note: '(Expected +5%)' }],
        ['Short Term (Risk)', 100, 'Moomoo'],
      ]) },
    ],
  },
};

const starterVersions = [planV2, planV1, originalVersion];

export const cents = amount => Math.round(Number(amount || 0) * 100);
export const rowTotal = row => row.items ? sumRows(row.items) : cents(row.amount);
export const sumRows = entries => entries.reduce((total, row) => total + (row.excluded ? 0 : rowTotal(row)), 0);

export function readPlanner(storage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (Array.isArray(saved?.versions) && saved.versions.some(version => version.id === saved.active)) {
      const ids = new Set(saved.versions.map(version => version.id));
      return { ...saved, versions: [...saved.versions, ...starterVersions.filter(version => !ids.has(version.id))] };
    }
  } catch {
    // Starter plans are available even if browser storage is blocked.
  }
  return { active: planV2.id, versions: starterVersions };
}

export function writePlanner(storage, state) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function savePlannerVersion(storage, version) {
  const { versions } = readPlanner(storage);
  const exists = versions.some(item => item.id === version.id);
  if (!exists && !version.plan) throw new Error('The planner version is no longer available.');
  const next = {
    active: version.id,
    versions: exists ? versions.map(item => item.id === version.id ? { ...item, ...version } : item) : [version, ...versions],
  };
  writePlanner(storage, next);
  return next;
}
