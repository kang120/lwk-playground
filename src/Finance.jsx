import React, { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import FinanceSnapshots from './FinanceSnapshots.jsx';
import { cents, readPlanner, rowTotal, savePlannerVersion, sumRows, writePlanner } from './finance-plan.js';
import './finance.css';

const storage = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
const currency = new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' });
const money = value => currency.format(value / 100);
const newRow = () => ({ id: crypto.randomUUID(), label: '', platform: '', amount: '' });

function TextField({ value, label, onChange, required = false }) {
  return <input type="text" aria-label={label} value={value} required={required}
    maxLength={120} onChange={event => onChange(event.target.value)}/>;
}

function AmountField({ value, label, onChange }) {
  return <input type="number" aria-label={label} value={value} required min="0"
    max="100000000" step="0.01" inputMode="decimal" onChange={event => onChange(event.target.value)}/>;
}

function RemoveRow({ label, onClick }) {
  return <button className="finance-remove" type="button" aria-label={'Remove ' + label} onClick={onClick}>
    <Icon name="trash" size={16}/>
  </button>;
}

function LineItems({ rows, onChange, transfer = false, detailed = false }) {
  const editing = Boolean(onChange);
  const listLabel = transfer ? 'transfer' : 'line item';
  return <>
    <div className="finance-table-wrap">
      <table className="finance-table">
        <thead><tr>
          <th scope="col">{transfer ? 'Platform' : 'Item'}</th>
          <th scope="col">{transfer ? 'Remarks' : 'Platform'}</th>
          {detailed && <th scope="col">Notes</th>}
          <th scope="col" className="finance-amount">Amount</th>
          {editing && <th scope="col"><span className="finance-sr-only">Actions</span></th>}
        </tr></thead>
        <tbody>{rows.map((row, index) => {
          const update = (field, value) => onChange(rows.map(item => item.id === row.id ? { ...item, [field]: value } : item));
          const rowName = row.label || listLabel + ' ' + (index + 1);
          const item = editing ? <TextField value={row.label} label={(transfer ? 'Remarks' : 'Item') + ' for ' + rowName}
            required onChange={value => update('label', value)}/> : row.label;
          const platform = editing ? <TextField value={row.platform} label={'Platform for ' + rowName}
            required={transfer} onChange={value => update('platform', value)}/> : row.platform;
          const displayed = value => row.excluded && !editing ? <s>{value}</s> : value;
          return <tr key={row.id}>
            <td>{displayed(transfer ? platform : item)}
              {row.excluded && !editing && <small className="finance-excluded">Excluded</small>}
            </td>
            <td>{displayed(transfer ? item : platform)}</td>
            {detailed && <td>{editing ? <TextField value={row.note ?? ''} label={'Notes for ' + rowName}
              onChange={value => update('note', value)}/> : row.note}</td>}
            <td className="finance-amount">{editing ? <>
              <AmountField value={row.amount} label={'Amount for ' + rowName} onChange={value => update('amount', value)}/>
              {detailed && <label className="finance-excluded">
                <input type="checkbox" checked={Boolean(row.excluded)} aria-label={'Exclude ' + rowName + ' from the total'}
                  onChange={event => update('excluded', event.target.checked)}/> Exclude
              </label>}
            </> : displayed(money(cents(row.amount)))}</td>
            {editing && <td><RemoveRow label={rowName} onClick={() => onChange(rows.filter(item => item.id !== row.id))}/></td>}
          </tr>;
        })}</tbody>
        <tfoot><tr>
          <th scope="row" colSpan={detailed ? 3 : 2}>Total</th><td className="finance-amount">{money(sumRows(rows))}</td>{editing && <td/>}
        </tr></tfoot>
      </table>
    </div>
    {editing && <button type="button" className="button record-button finance-add" onClick={() => onChange([...rows, newRow()])}>
      Add {listLabel}
    </button>}
  </>;
}

function MonthlyPlanner() {
  const [saved, setSaved] = useState(() => readPlanner(storage));
  const [draft, setDraft] = useState(null);
  const [mode, setMode] = useState('view');
  const [versionName, setVersionName] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const selected = saved.versions.find(version => version.id === saved.active);
  const editing = draft !== null;
  const creatingVersion = mode === 'create';
  const renaming = mode === 'rename';
  const plan = draft ?? selected.plan;
  const income = cents(plan.income.amount);
  const allocated = sumRows(plan.budget);
  const transfers = sumRows(plan.transfers);
  const remaining = income - allocated;

  const startEditing = (event, nextMode) => {
    event.preventDefault();
    setMode(nextMode);
    setDraft(nextMode === 'rename' ? null : selected.plan);
    setVersionName(nextMode === 'create' ? 'Version ' + (saved.versions.length + 1) : selected.name);
    setError('');
    setStatus('');
  };
  const closeEditor = () => {
    setMode('view');
    setDraft(null);
    setError('');
  };
  const selectVersion = event => {
    const latest = readPlanner(storage);
    const versions = latest.versions.some(version => version.id === event.target.value) ? latest.versions : saved.versions;
    const next = { versions, active: event.target.value };
    setSaved(next);
    setStatus('');
    try { writePlanner(storage, next); setError(''); }
    catch { setError('This browser could not remember your selected version.'); }
  };
  const updateBudget = (id, field, value) => {
    setDraft(previous => ({
      ...previous,
      budget: previous.budget.map(row => row.id === id ? { ...row, [field]: value } : row),
    }));
  };
  const saveVersion = event => {
    event.preventDefault();
    if (mode === 'view') return;
    const name = versionName.trim();
    if (!name) { setError('Enter a name for this version.'); return; }
    const version = { id: creatingVersion ? crypto.randomUUID() : selected.id, name };
    if (editing) version.plan = draft;
    try {
      setSaved(savePlannerVersion(storage, version));
      closeEditor();
      setStatus((creatingVersion ? 'Created ' : renaming ? 'Renamed to ' : 'Updated ') + name + '.');
    } catch { setError('This browser could not save the version. Your edits are still open.'); }
  };

  return <form className="finance-shell" onSubmit={saveVersion}>
      <section className="finance-hero" aria-labelledby="finance-title">
        <div>
          <h1 id="finance-title">Monthly planner</h1>
          <p>Budget your income and plan your transfers in SGD.</p>
          <div className="finance-metrics">
            <div><span>Income</span><strong>{money(income)}</strong></div>
            <div><span>Allocated</span><strong>{money(allocated)}</strong></div>
            <div data-overspent={remaining < 0}><span>{remaining < 0 ? 'Over budget' : 'Unallocated'}</span><strong>{money(Math.abs(remaining))}</strong></div>
          </div>
        </div>
        <div className="finance-versions" key={mode}>
          {mode !== 'view' ? <>
            <label htmlFor="finance-version-name">{creatingVersion ? 'New version name' : 'Version name'}</label>
            <input id="finance-version-name" value={versionName} required maxLength={64} autoFocus
              onChange={event => setVersionName(event.target.value)}/>
            <div className="finance-version-actions">
              <button className="button finance-primary" type="submit">{creatingVersion ? 'Create version' : renaming ? 'Save name' : 'Save changes'}</button>
              <button className="button finance-secondary" type="button" onClick={closeEditor}>Cancel</button>
            </div>
          </> : <>
            <label htmlFor="finance-version">Planner version</label>
            <div className="finance-version-select">
              <Icon name="document" size={18}/>
              <select id="finance-version" value={saved.active} onChange={selectVersion}>
                {saved.versions.map(version => <option key={version.id} value={version.id}>{version.name}</option>)}
              </select>
              <Icon name="chevron" size={17}/>
            </div>
            <button className="button finance-primary finance-edit-version" type="button" onClick={event => startEditing(event, 'edit')}>
              <Icon name="pencil" size={17}/>Edit current version
            </button>
            <div className="finance-version-tools">
              <button type="button" onClick={event => startEditing(event, 'create')}>
                <Icon name="plus" size={17}/>New version
              </button>
              <button type="button" onClick={event => startEditing(event, 'rename')}>
                <Icon name="rename" size={17}/>Rename
              </button>
            </div>
          </>}
          <p className="finance-storage-note">Versions are saved in this browser.</p>
          {status && <p role="status">{status}</p>}
          {error && <p role="alert">{error}</p>}
        </div>
      </section>

      <div className="finance-overview">
        <section className="finance-card" aria-labelledby="finance-budget">
          <h2 id="finance-budget">Income & allocation</h2>
          <div className="finance-income">
            {editing ? <>
              <TextField label="Income source" value={plan.income.label} required
                onChange={label => setDraft(previous => ({ ...previous, income: { ...previous.income, label } }))}/>
              <AmountField label="Monthly income" value={plan.income.amount}
                onChange={amount => setDraft(previous => ({ ...previous, income: { ...previous.income, amount } }))}/>
            </> : <><strong>{plan.income.label}</strong><strong>{money(income)}</strong></>}
          </div>
          <ul className="finance-allocations">{plan.budget.map(row => <li key={row.id}>
            <div className="finance-allocation-line">
              <div>
                {editing ? <TextField label={'Category ' + row.label} value={row.label} required
                  onChange={value => updateBudget(row.id, 'label', value)}/> : <strong>{row.label}</strong>}
              </div>
              {editing && !row.items ? <AmountField value={row.amount} label={'Amount for ' + row.label}
                onChange={value => updateBudget(row.id, 'amount', value)}/> : <strong>{money(rowTotal(row))}</strong>}
            </div>
            <div className="finance-bar" aria-hidden="true"><span style={{ width: allocated ? (100 * rowTotal(row) / allocated) + '%' : '0%' }}/></div>
          </li>)}</ul>
        </section>

        <section className="finance-card" aria-labelledby="finance-transfers">
          <h2 id="finance-transfers">Platform transfers</h2>
          <p className="finance-card-note">Transfer totals are tracked separately from the budget.</p>
          <LineItems transfer rows={plan.transfers} onChange={editing ? rows => setDraft(previous => ({ ...previous, transfers: rows })) : null}/>
          {transfers !== allocated && <p className="finance-card-note">Transfers are {money(Math.abs(transfers - allocated))} {transfers > allocated ? 'above' : 'below'} the allocation total.</p>}
        </section>
      </div>

      <section aria-labelledby="finance-breakdown">
        <h2 className="finance-breakdown-title" id="finance-breakdown">Budget breakdown</h2>
        <div className="finance-breakdowns">
          {plan.budget.filter(row => row.items).map(group => <section className="finance-card" key={group.id} aria-labelledby={'finance-group-' + group.id}>
            <h3 id={'finance-group-' + group.id}>{group.label}</h3>
            <LineItems rows={group.items} onChange={editing ? rows => updateBudget(group.id, 'items', rows) : null}/>
          </section>)}
        </div>
      </section>
      {plan.details?.length > 0 && <section className="finance-details" aria-labelledby="finance-details">
        <h2 className="finance-breakdown-title" id="finance-details">Expense &amp; investment details</h2>
        <p className="finance-card-note">The allocation above already includes these amounts.</p>
        <div className="finance-breakdowns">
          {plan.details.map(group => <section className="finance-card" key={group.id} aria-labelledby={'finance-detail-' + group.id}>
            <h3 id={'finance-detail-' + group.id}>{group.label}</h3>
            <LineItems detailed rows={group.items} onChange={editing ? items => setDraft(previous => ({
              ...previous,
              details: previous.details.map(detail => detail.id === group.id ? { ...detail, items } : detail),
            })) : null}/>
          </section>)}
        </div>
      </section>}
  </form>;
}

export default function Finance({ page }) {
  const snapshots = page === 'finance-snapshots';
  useEffect(() => {
    document.title = 'Finance | ' + (snapshots ? 'Monthly snapshots' : 'Monthly planner');
  }, [snapshots]);

  return <>
    <nav className="finance-subnav" aria-label="Finance pages">
      <a href="#finance" aria-current={snapshots ? undefined : 'page'}><Icon name="wallet" size={17}/>Monthly planner</a>
      <a href="#finance-snapshots" aria-current={snapshots ? 'page' : undefined}><Icon name="calendar" size={17}/>Monthly snapshots</a>
    </nav>
    <main className="finance-page" key={page}>
      {snapshots ? <FinanceSnapshots/> : <MonthlyPlanner/>}
    </main>
  </>;
}
