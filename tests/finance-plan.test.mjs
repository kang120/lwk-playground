import test from 'node:test';
import assert from 'node:assert/strict';
import { cents, originalVersion, planV1, planV2, readPlanner, rowTotal, savePlannerVersion, sumRows, writePlanner } from '../src/finance-plan.js';

test('the original budget preserves the provided subtotals and transfer splits', () => {
  const { income, budget, transfers } = originalVersion.plan;
  assert.equal(cents(income.amount), 524000);
  assert.deepEqual(budget.map(rowTotal), [100000, 8000, 60000, 300000, 20000, 36000]);
  assert.equal(sumRows(budget), 524000);
  assert.equal(sumRows(transfers), 524000);
  assert.equal(transfers.find(row => row.label === 'Emergency Savings').amount, '550');
  assert.equal(transfers.find(row => row.label === 'CPF').amount, '450');
  assert.equal(transfers.filter(row => row.platform === 'CIMB => MY').length, 2);
});

test('a saved edit preserves the original version and reloads the selected snapshot', () => {
  const backing = new Map();
  const storage = { getItem: key => backing.get(key), setItem: (key, value) => backing.set(key, value) };
  writePlanner(storage, { active: originalVersion.id, versions: [originalVersion] });
  const initial = readPlanner(storage);
  assert.equal(initial.active, originalVersion.id);
  assert.deepEqual(initial.versions.map(version => version.id), ['original', 'plan-v2', 'plan-v1']);
  const plan = structuredClone(initial.versions[0].plan);
  plan.budget[0].items[0].amount = '620.25';
  const edited = { id: 'revised', name: 'Revised rent', plan };
  savePlannerVersion(storage, edited);
  const saved = readPlanner(storage);
  assert.equal(saved.active, 'revised');
  assert.equal(sumRows(saved.versions[0].plan.budget), 526025);
  assert.equal(sumRows(saved.versions[1].plan.budget), 524000);
  assert.equal(readPlanner({ getItem() { throw new Error('blocked'); } }).active, 'plan-v2');
  const updated = { ...edited, name: 'Updated rent', plan: structuredClone(edited.plan) };
  updated.plan.budget[0].items[0].amount = '640.25';
  savePlannerVersion(storage, updated);
  const reloaded = readPlanner(storage);
  assert.equal(reloaded.active, edited.id);
  assert.deepEqual(reloaded.versions.map(({ id, name }) => [id, name]), [
    ['revised', 'Updated rent'], ['original', 'Original plan'],
    ['plan-v2', 'Plan V2'], ['plan-v1', 'Plan V1'],
  ]);
  assert.equal(sumRows(reloaded.versions[0].plan.budget), 528025);
  assert.equal(sumRows(reloaded.versions[1].plan.budget), 524000);
  const renamed = savePlannerVersion(storage, { id: edited.id, name: 'January plan' });
  assert.equal(renamed.versions[0].name, 'January plan');
  assert.deepEqual(renamed.versions[0].plan, updated.plan);
  assert.equal(renamed.versions.length, 4);
});

test('Plan V1 and Plan V2 balance, and the V1 detail exclusions do not affect allocations', () => {
  const v1 = planV1.plan, v2 = planV2.plan;
  assert.equal(cents(v1.income.amount), 320000);
  assert.deepEqual(v1.budget.map(rowTotal), [160000, 160000]);
  assert.equal(sumRows(v1.transfers), 320000);
  assert.deepEqual(v1.details.map(rowTotal), [50000, 80000]);
  assert.equal(v1.details[0].items.find(row => row.label === 'Insurance').note, 'RM229');
  assert.equal(v1.details[1].items.find(row => row.label === 'SG Blue Chip').excluded, true);
  assert.equal(cents(v2.income.amount), 454000);
  assert.equal(sumRows(v2.budget), 454000);
  assert.equal(sumRows(v2.transfers), 454000);
  assert.equal(v2.budget.find(row => row.id === 'savings').items.some(row => row.label === 'CPF'), false);
});
