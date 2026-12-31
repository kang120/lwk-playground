import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGuidedInvestment, blankSnapshot, calculateGuidedAssets, investmentFigures, linkedInvestment,
  nextSnapshotMonth, prepareGuidedSnapshot, readSnapshots, saveSnapshot, septemberSnapshot,
  snapshotInvestmentFigures, snapshots2026, sumColumn,
} from '../src/finance-snapshots.js';

test('the September snapshot matches the spreadsheet balances and reported investment totals', () => {
  const { assets, accounts, investments, reported } = septemberSnapshot;
  assert.deepEqual(['sgd', 'myr', 'usd'].map(key => sumColumn(assets, key)), [53091, 169254, 41574.76]);
  assert.deepEqual(accounts.map(account => sumColumn(account.holdings, 'value')), [12647, 12901, 36429, 19746.76]);
  assert.equal(accounts.find(account => account.name === 'MooMoo').reportedTotal, '35642');
  const gold = investmentFigures(investments.find(row => row.name === 'Gold'));
  assert.equal(gold.benefit, -1021);
  const maybank = investmentFigures(investments.find(row => row.name === 'Maybank'));
  assert.equal(maybank.totalCost, 32147);
  assert.equal(maybank.benefit, 932);
  const vwra = investmentFigures(investments.find(row => row.name === 'VWRA'));
  assert.equal(vwra.totalPrice, 12191.76);
  assert.equal(reported.totalCost, '117929.8757');
  assert.equal(reported.benefit, '7696.396068');
});

test('guided updates use fresh balances and rates and keep account and investment figures in sync', () => {
  const draft = prepareGuidedSnapshot(blankSnapshot('2026-10'), septemberSnapshot);
  const broker = draft.accounts.find(account => account.name === 'MooMoo');
  const holding = broker.holdings.find(row => row.name === 'Maybank - 3100');
  const position = linkedInvestment(draft, broker, holding);
  assert.equal(position.quantity, '3100');
  assert.equal(position.price, '');
  const updated = applyGuidedInvestment(draft, broker, holding, { ...position, price: '10.22' });
  assert.equal(linkedInvestment(updated, broker, holding).price, '10.22');
  assert.equal(updated.accounts.find(account => account.id === broker.id).holdings.find(row => row.id === holding.id).value, '31682');
  assert.equal(draft.accounts.find(account => account.id === broker.id).holdings.find(row => row.id === holding.id).value, '');

  updated.rates = { myr: '4', usd: '1.25' };
  updated.accounts = [
    { id: 'account-0', currency: 'SGD', holdings: [{ value: '100' }] },
    { id: 'broker', currency: 'MYR', holdings: [{ value: '40' }, { value: '60' }] },
    { id: 'incomplete', currency: 'USD', holdings: [{ value: '' }] },
  ];
  const assets = calculateGuidedAssets(updated);
  const amount = name => assets.find(row => row.name === name);
  assert.equal(amount('Saving').myr, '400.00');
  assert.equal(amount('Investment (MYR)').myr, '100.00');
  assert.equal(amount('Investment (MYR)').sgd, '25.00');
  assert.equal(amount('Investment (USD)').sgd, '');
});

test('new snapshots copy the structure with blank balances and preserve earlier months', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const starter = readSnapshots(storage);
  const january = blankSnapshot(nextSnapshotMonth(starter.active));
  assert.equal(january.month, '2027-01');
  assert.equal(nextSnapshotMonth('2026-12'), '2027-01');
  assert.equal(january.assets[0].name, 'Saving');
  assert.equal(january.assets[0].sgd, '');
  assert.equal(january.accounts[0].holdings[0].value, '');
  assert.equal(january.accounts.find(account => account.name === 'MooMoo').reportedTotal, '');
  assert.equal(snapshotInvestmentFigures(january.investments[0]).totalCost, null);
  january.assets[0].myr = '-1';
  assert.throws(() => saveSnapshot(storage, january, true), /nonnegative MYR amount for Saving/);
  january.assets[0].myr = '';
  january.assets[0].sgd = '13500.25';
  saveSnapshot(storage, january, true);
  assert.throws(() => saveSnapshot(storage, january, true), /already exists/);
  const updated = saveSnapshot(storage, { ...january, remarks: 'Updated' }, false);
  assert.equal(updated.active, '2027-01');
  assert.equal(updated.months[0].remarks, 'Updated');
  assert.deepEqual(updated.months.find(record => record.month === '2026-09'), septemberSnapshot);
  assert.throws(() => saveSnapshot(storage, { ...january, month: '2026-13' }, true), /valid month/);
});

test('the 2026 import preserves the reported figures, combined period, and existing local edits', () => {
  assert.deepEqual(snapshots2026.map(record => record.month),
    ['01','02','03','04','05','06','07','08','09','10','12'].map(month => '2026-' + month));
  assert.deepEqual(snapshots2026.map(record => sumColumn(record.assets, 'sgd')),
    [31076, 33688, 35566, 36635, 39508, 42473, 59766, 59245.15, 53091, 57879, 62026]);
  assert.equal(snapshots2026[0].createdOn, '2025-12-31');
  assert.equal(snapshots2026[2].remarks, 'Family Vietnam Trip');
  assert.equal(snapshots2026.at(-1).label, 'Nov + Dec 2026');
  assert.equal(snapshots2026.at(-1).reported.roi, '0.33');
  assert.equal(snapshotInvestmentFigures(snapshots2026[6].investments.find(row => row.name === 'VWRA')).benefit, '762.87');
  const edited = { ...septemberSnapshot, remarks: 'My local edit' };
  const storage = { getItem: () => JSON.stringify({ active: edited.month, months: [edited] }) };
  const saved = readSnapshots(storage);
  assert.equal(saved.active, edited.month);
  assert.equal(saved.months.length, 11);
  assert.equal(saved.months.find(record => record.month === edited.month).remarks, 'My local edit');
});
