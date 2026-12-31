import { snapshotRows2026 } from './finance-snapshots-2026.js';

const STORAGE_KEY = 'lwk-finance-snapshots-v1';

export const snapshots2026 = snapshotRows2026.map(({
  month, label, createdOn, remarks, rates: [myr, usd], summaries, accounts, investments, investmentTotals,
}) => ({
  month, ...(label ? { label } : {}), createdOn, remarks, rates: { myr, usd },
  assets: summaries.map(([name, sgd, myr, usd], index) => ({ id: 'asset-' + index, name, sgd, myr, usd })),
  accounts: accounts.map(([name, currency, holdings, reportedTotal], index) => ({
    id: 'account-' + index, name, currency, reportedTotal,
    holdings: holdings.map(([name, value], index) => ({ id: 'holding-' + index, name, value })),
  })),
  investments: investments.map(([name, currency, quantity, cost, price, totalCost, totalPrice, dividend, benefit, roi], index) => ({
    id: 'investment-' + index, name, currency, quantity, cost, price, dividend,
    sourceFigures: { totalCost, totalPrice, benefit, roi },
  })),
  reported: Object.fromEntries(['totalCost', 'totalPrice', 'dividend', 'benefit', 'roi']
    .map((key, index) => [key, investmentTotals[index]])),
}));

export const septemberSnapshot = snapshots2026.find(record => record.month === '2026-09');

const toCents = value => Math.round(Number(value || 0) * 100);
export const sumColumn = (rows, key) => rows.reduce((total, row) => total + toCents(row[key]), 0) / 100;

export function investmentFigures(row) {
  const cost = row.quantity && row.cost ? toCents(Number(row.quantity) * Number(row.cost)) : null;
  const price = row.quantity && row.price ? toCents(Number(row.quantity) * Number(row.price)) : null;
  const benefit = cost === null || price === null ? null : price - cost + toCents(row.dividend);
  return {
    totalCost: cost === null ? null : cost / 100,
    totalPrice: price === null ? null : price / 100,
    benefit: benefit === null ? null : benefit / 100,
    roi: benefit === null || !cost ? null : benefit / cost * 100,
  };
}

export function snapshotInvestmentFigures(row) {
  return row.sourceFigures ?? investmentFigures(row);
}

export function nextSnapshotMonth(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  return monthNumber === 12 ? (year + 1) + '-01' : year + '-' + String(monthNumber + 1).padStart(2, '0');
}

export function isSavingsAccount(account) {
  return account.category ? account.category === 'saving' : account.id === 'account-0' || /^savings? accounts?$/i.test(account.name);
}

export function isCashHolding(account, holding) {
  return isSavingsAccount(account) || /^cash$/i.test(holding.name.trim());
}

export function prepareGuidedSnapshot(snapshot, previous) {
  return {
    ...snapshot,
    investments: snapshot.investments.map(row => {
      const prior = previous?.investments.find(position => position.id === row.id);
      return { ...row, quantity: row.quantity || prior?.quantity || '', cost: row.cost || prior?.cost || '' };
    }),
  };
}

export function linkedInvestment(snapshot, account, holding) {
  if (holding.investmentId) return snapshot.investments.find(row => row.id === holding.investmentId);
  const label = holding.name.replace(/\s+-\s+\d[\d,.]*g?$/i, '').trim().toLowerCase();
  return snapshot.investments.find(row => row.currency === account.currency && row.name.trim().toLowerCase() === label
    && (!row.accountId || row.accountId === account.id));
}

export function applyGuidedInvestment(snapshot, account, holding, investment) {
  const { sourceFigures, ...updatedInvestment } = investment;
  const figures = investmentFigures(updatedInvestment);
  const accounts = snapshot.accounts.map(item => item.id === account.id ? {
    ...item,
    holdings: item.holdings.map(row => row.id === holding.id ? {
      ...row,
      investmentId: investment.id,
      value: figures.totalPrice === null ? row.value : String(figures.totalPrice),
    } : row),
  } : item);
  const investments = snapshot.investments.some(row => row.id === investment.id)
    ? snapshot.investments.map(row => row.id === updatedInvestment.id ? updatedInvestment : row)
    : [...snapshot.investments, updatedInvestment];
  return { ...snapshot, accounts, investments };
}

export function calculateGuidedAssets(snapshot) {
  const currencies = { SGD: 1, MYR: Number(snapshot.rates.myr), USD: Number(snapshot.rates.usd) };
  const groups = new Map();
  for (const account of snapshot.accounts) {
    const name = isSavingsAccount(account) ? 'Saving' : 'Investment (' + account.currency + ')';
    const group = groups.get(name) ?? { accounts: [], complete: true };
    group.accounts.push(account);
    group.complete &&= account.holdings.length > 0 && account.holdings.every(row => String(row.value ?? '').trim() !== '');
    groups.set(name, group);
  }
  const assets = [...snapshot.assets];
  for (const [name, group] of groups) {
    if (!group.complete) continue;
    const index = assets.findIndex(row => row.name === name);
    const row = index >= 0 ? assets[index] : { id: 'guided-' + name, name, sgd: '', myr: '', usd: '' };
    const balances = Object.fromEntries(Object.entries(currencies).map(([currency, rate]) => {
      const values = group.accounts.map(account => {
        const value = sumColumn(account.holdings, 'value');
        const sourceRate = currencies[account.currency];
        if (account.currency === currency) return value;
        return sourceRate > 0 && rate > 0 ? value / sourceRate * rate : null;
      });
      const total = values.includes(null) ? '' : (toCents(values.reduce((sum, value) => sum + value, 0)) / 100).toFixed(2);
      return [currency.toLowerCase(), total];
    }));
    const updated = { ...row, ...balances };
    if (index < 0) assets.push(updated);
    else assets[index] = updated;
  }
  return assets;
}

export function blankSnapshot(month, template = septemberSnapshot) {
  return {
    month, createdOn: '', remarks: '', rates: { myr: '', usd: '' },
    assets: template.assets.map(row => ({ ...row, sgd: '', myr: '', usd: '' })),
    accounts: template.accounts.map(account => ({
      ...account, reportedTotal: '', holdings: account.holdings.map(row => ({ ...row, value: '' })),
    })),
    investments: template.investments.map(({ sourceFigures, ...row }) => ({ ...row, quantity: '', cost: '', price: '', dividend: '' })),
    reported: { totalCost: '', totalPrice: '', dividend: '', benefit: '', roi: '' },
  };
}

export function readSnapshots(storage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (Array.isArray(saved?.months) && saved.months.some(record => record.month === saved.active)) {
      const known = new Set(saved.months.map(record => record.month));
      return { ...saved, months: [...saved.months, ...snapshots2026.filter(record => !known.has(record.month))] };
    }
  } catch {
    // Imported months are available even when browser storage is blocked.
  }
  return { active: snapshots2026.at(-1).month, months: snapshots2026 };
}

export function saveSnapshot(storage, snapshot, creating) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(snapshot.month)) throw new Error('Choose a valid month.');
  for (const row of snapshot.assets) {
    for (const currency of ['sgd', 'myr', 'usd']) {
      const amount = Number(row[currency] ?? 0);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new Error('Enter a nonnegative ' + currency.toUpperCase() + ' amount for ' + row.name + '.');
      }
    }
  }
  const { months } = readSnapshots(storage);
  if (creating && months.some(record => record.month === snapshot.month)) {
    throw new Error('This month already exists. Select it from the month list to make changes.');
  }
  const next = { active: snapshot.month, months: [snapshot, ...months.filter(record => record.month !== snapshot.month)] };
  storage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function selectSnapshot(storage, state, month) {
  if (!state.months.some(record => record.month === month)) throw new Error('This month is no longer available.');
  const next = { ...state, active: month };
  storage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
