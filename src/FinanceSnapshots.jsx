import React, { useState } from 'react';
import Icon from './Icon.jsx';
import FinanceSnapshotGuide from './FinanceSnapshotGuide.jsx';
import {
  blankSnapshot, nextSnapshotMonth, readSnapshots, saveSnapshot, selectSnapshot, snapshotInvestmentFigures, sumColumn,
} from './finance-snapshots.js';
import './finance-snapshots.css';

const storage = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
const currencies = ['SGD', 'MYR', 'USD'];
const assetCurrencyKey = 'lwk-finance-asset-currency';
const money = new Intl.NumberFormat('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const precise = new Intl.NumberFormat('en-SG', { maximumFractionDigits: 6 });
const monthFormat = new Intl.DateTimeFormat('en-SG', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthOnlyFormat = new Intl.DateTimeFormat('en-SG', { month: 'long', timeZone: 'UTC' });
const dateFormat = new Intl.DateTimeFormat('en-SG', { dateStyle: 'medium', timeZone: 'UTC' });
const monthLabel = month => monthFormat.format(new Date(month + '-01T00:00:00Z'));
const snapshotLabel = record => record.label ?? monthLabel(record.month);
const snapshotMonthLabel = ({ month, label }) => label
  ? label.replace(/\s+\d{4}$/, '')
  : monthOnlyFormat.format(new Date(month + '-01T00:00:00Z'));
const display = (value, format = money) => value === '' || value == null ? '—' : format.format(Number(value));
const newId = () => crypto.randomUUID();

const investmentColumns = [
  { key: 'name', label: 'Asset' },
  { key: 'currency', label: 'Currency' },
  { key: 'quantity', label: 'Shares / grams', numeric: true, format: precise },
  { key: 'cost', label: 'Unit cost', numeric: true, format: precise },
  { key: 'price', label: 'Unit price', numeric: true, format: precise },
  { key: 'totalCost', label: 'Total cost', numeric: true, derived: true },
  { key: 'totalPrice', label: 'Total price', numeric: true, derived: true },
  { key: 'dividend', label: 'Dividends', numeric: true },
  { key: 'benefit', label: 'Benefit', numeric: true, derived: true },
  { key: 'roi', label: 'ROI', numeric: true, derived: true, percent: true },
];

function CurrencySelect({ value, label, onChange }) {
  return <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    {currencies.map(currency => <option key={currency}>{currency}</option>)}
  </select>;
}

function NumberInput({ value, label, onChange, signed = false }) {
  return <input type="number" aria-label={label} inputMode="decimal" value={value} step="any"
    min={signed ? undefined : 0} onChange={event => onChange(event.target.value)}/>;
}

function SnapshotTable({ rows, columns, label, total, getFigures, onChange, makeRow }) {
  const editing = Boolean(onChange);
  return <>
    <div className="finance-table-wrap snapshot-table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="finance-table snapshot-table">
        <thead><tr>{columns.map(column => <th key={column.key} scope="col" className={column.numeric ? 'finance-amount' : undefined}>{column.label}</th>)}
          {editing && <th scope="col"><span className="finance-sr-only">Actions</span></th>}
        </tr></thead>
        <tbody>{rows.map((row, index) => {
          const figures = getFigures?.(row);
          const rowLabel = row.name || 'row ' + (index + 1);
          const update = (key, value) => onChange(rows.map(item => {
            if (item.id !== row.id) return item;
            const next = { ...item, [key]: value };
            if (getFigures && key !== 'name') delete next.sourceFigures;
            return next;
          }));
          return <tr key={row.id}>
            {columns.map(column => {
              const { key, label, numeric, derived, percent, format } = column;
              const value = derived ? figures[key] : row[key];
              const inputLabel = label + ' for ' + rowLabel;
              return <td key={key} className={numeric ? 'finance-amount' : undefined}>
                {editing && !derived ? (
                  key === 'currency' ? <CurrencySelect value={value} label={inputLabel} onChange={next => update(key, next)}/>
                    : numeric ? <NumberInput value={value} label={inputLabel} onChange={next => update(key, next)}/>
                      : <input aria-label={inputLabel} value={value} required maxLength={100} onChange={event => update(key, event.target.value)}/>
                ) : numeric ? display(value, format) + (percent && value !== null ? '%' : '') : value}
              </td>;
            })}
            {editing && <td><button className="finance-remove" type="button" aria-label={'Remove ' + rowLabel}
              onClick={() => onChange(rows.filter(item => item.id !== row.id))}><Icon name="trash" size={16}/></button></td>}
          </tr>;
        })}</tbody>
        {total && <tfoot><tr>
          <th scope="row">Total</th>
          {columns.slice(1).map(column => <td className="finance-amount" key={column.key}>{display(total[column.key])}</td>)}
          {editing && <td/>}
        </tr></tfoot>}
      </table>
    </div>
    {editing && <button className="button record-button finance-add" type="button" onClick={() => onChange([...rows, makeRow()])}>
      <Icon name="plus" size={16}/>Add row
    </button>}
  </>;
}

function AccountCard({ account, onChange, onRemove }) {
  const editing = Boolean(onChange);
  return <section className="finance-card snapshot-account" aria-label={account.name || 'Account'}>
    <div className="snapshot-account-heading">
      {editing ? <>
        <input aria-label="Account name" value={account.name} required maxLength={100} onChange={event => onChange({ name: event.target.value })}/>
        <CurrencySelect value={account.currency} label={'Currency for ' + (account.name || 'account')}
          onChange={currency => onChange({ currency })}/>
        <button className="finance-remove" type="button" aria-label={'Remove account ' + account.name} onClick={onRemove}><Icon name="trash" size={16}/></button>
      </> : <><h3>{account.name}</h3><span className="snapshot-currency">{account.currency}</span></>}
    </div>
    <SnapshotTable label={(account.name || 'Account') + ' holdings'} rows={account.holdings}
      columns={[{ key: 'name', label: 'Asset' }, { key: 'value', label: 'Value', numeric: true }]}
      total={{ value: sumColumn(account.holdings, 'value') }}
      onChange={editing ? holdings => onChange({ holdings }) : null}
      makeRow={() => ({ id: newId(), name: '', value: '' })}/>
    {(editing || account.reportedTotal) && <div className="snapshot-account-reported">
      <span>Reported subtotal</span>
      {editing ? <NumberInput value={account.reportedTotal ?? ''} label={'Reported subtotal for ' + (account.name || 'account')}
        onChange={reportedTotal => onChange({ reportedTotal })}/> : <strong>{display(account.reportedTotal)}</strong>}
    </div>}
  </section>;
}

export default function FinanceSnapshots() {
  const [saved, setSaved] = useState(() => readSnapshots(storage));
  const [assetCurrency, setAssetCurrency] = useState(() => {
    try {
      const preferred = storage.getItem(assetCurrencyKey);
      if (currencies.includes(preferred)) return preferred;
    } catch {}
    return 'SGD';
  });
  const [draft, setDraft] = useState(null);
  const [creating, setCreating] = useState(false);
  const [guided, setGuided] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const active = saved.months.find(record => record.month === saved.active);
  const snapshot = draft ?? active;
  const orderedMonths = [...saved.months].sort((a, b) => b.month.localeCompare(a.month));
  const year = snapshot.month.slice(0, 4);
  const years = [...new Set(orderedMonths.map(record => record.month.slice(0, 4)))];
  const editing = draft !== null;
  const update = fields => setDraft(previous => ({ ...previous, ...fields }));
  const assetKey = assetCurrency.toLowerCase();
  const assetTotal = sumColumn(snapshot.assets, assetKey);
  const assetColumns = [
    { key: 'name', label: 'Asset' },
    { key: assetKey, label: 'Amount (' + assetCurrency + ')', numeric: true },
  ];

  const chooseAssetCurrency = currency => {
    setAssetCurrency(currency);
    try { storage.setItem(assetCurrencyKey, currency); } catch {}
  };

  const chooseMonth = month => {
    setNotice('');
    try {
      setSaved(selectSnapshot(storage, readSnapshots(storage), month));
      setError('');
    } catch {
      setSaved(previous => ({ ...previous, active: month }));
      setError('This browser could not remember your selected month.');
    }
  };

  const chooseYear = event => {
    const prefix = event.target.value + '-';
    const matchingMonth = prefix + snapshot.month.slice(5);
    const next = orderedMonths.find(record => record.month === matchingMonth)
      ?? orderedMonths.find(record => record.month.startsWith(prefix));
    if (next) chooseMonth(next.month);
  };

  const openEditor = (event, create) => {
    event.preventDefault();
    setCreating(create);
    setNotice('');
    setError('');
    const latest = orderedMonths[0].month;
    const today = new Date();
    const currentMonth = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
    setDraft(create ? blankSnapshot(currentMonth > latest ? currentMonth : nextSnapshotMonth(latest), active) : active);
    setGuided(true);
  };

  const save = event => {
    event.preventDefault();
    if (!editing) return;
    try {
      setSaved(saveSnapshot(storage, draft, creating));
      setError('');
      setNotice('Saved ' + snapshotLabel(draft) + '.');
      setDraft(null);
    } catch (failure) {
      setError(failure instanceof DOMException ? 'This browser could not save the snapshot. Your edits are still open.' : failure.message);
      document.getElementById('snapshot-month')?.focus();
    }
  };

  if (guided && editing) return <FinanceSnapshotGuide snapshot={draft} creating={creating} previous={active}
    onApply={next => {
      setDraft(next);
      setGuided(false);
      setNotice('Review your answers, then choose Save month.');
    }}
    onCancel={() => { setDraft(null); setGuided(false); }}/>;

  return <section id="finance-snapshots" className="snapshot-section" aria-labelledby="snapshot-title">
    <form className="finance-shell snapshot-shell" onSubmit={save}>
      <div className="snapshot-hero">
        <div>
          <h1 id="snapshot-title">Monthly snapshots</h1>
          <p>Track assets, account balances, and investments month by month.</p>
        </div>
        <div className="snapshot-month-controls" key={editing ? 'edit' : 'view'}>
          {editing ? <>
            <label htmlFor="snapshot-month">Month</label>
            <input id="snapshot-month" type="month" value={snapshot.month} required readOnly={!creating}
              pattern="[0-9]{4}-(0[1-9]|1[0-2])" onChange={event => update({ month: event.target.value })}/>
            <div className="snapshot-actions">
              <button className="button photo-button" type="submit">Save month</button>
              <button className="button record-button" type="button" onClick={() => { setDraft(null); setError(''); }}>Cancel</button>
              <button className="button record-button" type="button" onClick={event => {
                event.preventDefault();
                setNotice('');
                setGuided(true);
              }}>Guided update</button>
            </div>
          </> : <>
            <div className="snapshot-month-options">
              <label htmlFor="snapshot-year">Year
                <select id="snapshot-year" value={year} onChange={chooseYear}>
                  {years.map(option => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
              <label htmlFor="snapshot-month">Month
                <select id="snapshot-month" value={snapshot.month} onChange={event => chooseMonth(event.target.value)}>
                  {orderedMonths.filter(record => record.month.startsWith(year + '-')).map(record =>
                    <option key={record.month} value={record.month}>{snapshotMonthLabel(record)}</option>)}
                </select>
              </label>
            </div>
            <div className="snapshot-actions">
              <button type="button" className="button photo-button" onClick={event => openEditor(event, true)}>
                <Icon name="plus" size={17}/>New month
              </button>
              <button type="button" className="button record-button" onClick={event => openEditor(event, false)}>
                <Icon name="pencil" size={17}/>Edit month
              </button>
            </div>
          </>}
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>

      <div className="snapshot-overview">
        <section className="finance-card" aria-labelledby="snapshot-assets">
          <div className="snapshot-asset-heading">
            <h2 id="snapshot-assets">Asset summary</h2>
            <div className="snapshot-currency-switch" role="group" aria-label="Asset currency">
              {currencies.map(currency => <button key={currency} type="button" aria-pressed={assetCurrency === currency}
                onClick={() => chooseAssetCurrency(currency)}>{currency}</button>)}
            </div>
          </div>
          <div className="snapshot-asset-total" aria-live="polite" aria-atomic="true">
            <span>Total assets</span>
            <strong>{assetCurrency} {display(assetTotal)}</strong>
          </div>
          <SnapshotTable label={'Asset balances in ' + assetCurrency} rows={snapshot.assets} columns={assetColumns} total={{ [assetKey]: assetTotal }}
            onChange={editing ? assets => update({ assets }) : null}
            makeRow={() => ({ id: newId(), name: '', sgd: '', myr: '', usd: '' })}/>
        </section>
        <section className="finance-card snapshot-notes" aria-labelledby="snapshot-notes">
          <h2 id="snapshot-notes">Rates &amp; notes</h2>
          <dl>
            {['myr', 'usd'].map(key => <div key={key}>
              <dt>SGD to {key.toUpperCase()}</dt>
              <dd>{editing ? <NumberInput value={snapshot.rates[key]} label={'SGD to ' + key.toUpperCase()}
                onChange={value => update({ rates: { ...snapshot.rates, [key]: value } })}/> : display(snapshot.rates[key], precise)}</dd>
            </div>)}
            <div>
              <dt>Created on</dt>
              <dd>{editing ? <input type="date" aria-label="Created on" value={snapshot.createdOn}
                onChange={event => update({ createdOn: event.target.value })}/> :
                snapshot.createdOn ? dateFormat.format(new Date(snapshot.createdOn + 'T00:00:00Z')) : '—'}</dd>
            </div>
          </dl>
          {editing ? <label className="snapshot-remarks">Remarks<textarea value={snapshot.remarks} rows={3} maxLength={1000}
            onChange={event => update({ remarks: event.target.value })}/></label> :
            snapshot.remarks && <p className="snapshot-remarks">{snapshot.remarks}</p>}
        </section>
      </div>

      <section aria-labelledby="snapshot-accounts">
        <div className="snapshot-section-heading">
          <h2 id="snapshot-accounts">Accounts &amp; holdings</h2>
          {editing && <button className="button record-button" type="button" onClick={() => update({
            accounts: [...snapshot.accounts, { id: newId(), name: '', currency: 'SGD', holdings: [] }],
          })}><Icon name="plus" size={16}/>Add account</button>}
        </div>
        <div className="snapshot-accounts">
          {snapshot.accounts.map(account => <AccountCard key={account.id} account={account}
            onChange={editing ? fields => update({ accounts: snapshot.accounts.map(item => item.id === account.id ? { ...item, ...fields } : item) }) : null}
            onRemove={() => update({ accounts: snapshot.accounts.filter(item => item.id !== account.id) })}/>)}
        </div>
      </section>

      <section className="finance-card snapshot-investments" aria-labelledby="snapshot-investments">
        <h2 id="snapshot-investments">Investment performance</h2>
        <SnapshotTable label="Investment performance by holding" rows={snapshot.investments} columns={investmentColumns}
          getFigures={snapshotInvestmentFigures} onChange={editing ? investments => update({ investments }) : null}
          makeRow={() => ({ id: newId(), name: '', currency: 'SGD', quantity: '', cost: '', price: '', dividend: '' })}/>
        {(editing || Object.values(snapshot.reported).some(value => value !== '')) && <>
          <h3>Reported investment totals</h3>
          <dl className="snapshot-reported">
            {investmentColumns.filter(column => ['totalCost', 'totalPrice', 'dividend', 'benefit', 'roi'].includes(column.key)).map(({ key, label }) => (
              <div key={key}><dt>{label}</dt><dd>{editing ?
                <NumberInput label={'Reported ' + label.toLowerCase()} value={snapshot.reported[key]} signed={key === 'benefit' || key === 'roi'}
                  onChange={value => update({ reported: { ...snapshot.reported, [key]: value } })}/> :
                display(snapshot.reported[key], precise) + (key === 'roi' && snapshot.reported[key] !== '' ? '%' : '')}</dd></div>
            ))}
          </dl>
        </>}
      </section>
      {editing && <div className="snapshot-save">
        <button className="button photo-button" type="submit">Save month</button>
      </div>}
    </form>
  </section>;
}
