import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import {
  applyGuidedInvestment, calculateGuidedAssets, isCashHolding, isSavingsAccount, linkedInvestment,
  prepareGuidedSnapshot, sumColumn,
} from './finance-snapshots.js';
import './finance-snapshot-guide.css';

const currencies = ['SGD', 'MYR', 'USD'];
const money = new Intl.NumberFormat('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amountFields = [
  ['quantity', 'Shares or grams'],
  ['cost', 'Average unit cost'],
  ['price', 'Closing unit price'],
  ['dividend', 'Dividends received'],
];

function NumberQuestion({ label, value, onChange }) {
  return <label className="snapshot-question">
    <span>{label}</span>
    <input type="number" inputMode="decimal" min="0" step="any" value={value}
      onChange={event => onChange(event.target.value)}/>
  </label>;
}

function InvestmentQuestions({ snapshot, account, activity, setActivity, onHolding, onAdd, onRemove, onInvestment }) {
  const positions = account.holdings.filter(holding => !isCashHolding(account, holding));
  return <>
    <fieldset className="snapshot-guide-activity">
      <legend>Have you bought any stock or added holdings in {account.name} this month?</legend>
      <div className="snapshot-guide-choices">
        {[['no', 'No purchases'], ['existing', 'Added to a holding'], ['new', 'Bought a new holding']].map(([value, label]) => (
          <label key={value}>
            <input type="radio" name="investment-activity" value={value} checked={activity === value}
              onChange={() => setActivity(value)}/>
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
    {activity === 'existing' && <p className="snapshot-guide-note">Enter the updated shares, unit cost, and closing price for the holding below.</p>}
    {positions.length > 0 && <div className="snapshot-guide-positions">
      {positions.map(holding => {
        const investment = linkedInvestment(snapshot, account, holding);
        return <div className="snapshot-guide-position" key={holding.id}>
          <div className="snapshot-guide-position-heading">
            <label className="snapshot-question">Holding name
              <input value={holding.name} required maxLength={100} onChange={event => onHolding(holding.id, { name: event.target.value })}/>
            </label>
            <button type="button" className="finance-remove" aria-label={'Remove holding ' + (holding.name || 'new holding')}
              onClick={() => onRemove(holding.id)}><Icon name="trash" size={16}/></button>
          </div>
          <NumberQuestion label={"What's its current value in " + account.currency + '?'} value={holding.value}
            onChange={value => onHolding(holding.id, { value })}/>
          <details open={activity === 'existing' || undefined}>
            <summary>Shares, price and dividends</summary>
            <p className="snapshot-guide-note">Shares × closing price fills the holding value.</p>
            <div className="snapshot-guide-fields">
              {amountFields.map(([name, label]) => <NumberQuestion key={name} label={label} value={investment?.[name] ?? ''}
                onChange={value => onInvestment(holding, investment, name, value)}/>)}
            </div>
          </details>
        </div>;
      })}
    </div>}
    {activity === 'new' && <button type="button" className="button record-button" onClick={onAdd}><Icon name="plus" size={16}/>Add holding</button>}
  </>;
}

export default function FinanceSnapshotGuide({ snapshot, creating, previous, onApply, onCancel }) {
  const [draft, setDraft] = useState(() => prepareGuidedSnapshot(snapshot, creating ? previous : null));
  const [step, setStep] = useState(0);
  const [activities, setActivities] = useState({});
  const [calculate, setCalculate] = useState(creating);
  const heading = useRef(null);
  const brokers = draft.accounts.filter(account => !isSavingsAccount(account));
  const review = step === brokers.length + 1;
  const account = step > 0 && !review ? brokers[step - 1] : null;
  const stepName = review ? 'Review and exchange rates' : account ? account.name : 'Cash and savings';
  const stepCount = brokers.length + 2;
  useEffect(() => { heading.current?.focus(); }, [step]);

  const updateAccount = (id, update) => {
    setDraft(current => ({ ...current, accounts: current.accounts.map(item => item.id === id ? update(item) : item) }));
  };
  const updateHolding = (accountId, holdingId, changed) => {
    updateAccount(accountId, item => ({ ...item, holdings: item.holdings.map(holding => holding.id === holdingId ? { ...holding, ...changed } : holding) }));
  };
  const updateCash = (item, value) => {
    const cash = item.holdings.find(holding => isCashHolding(item, holding));
    if (cash) updateHolding(item.id, cash.id, { value });
    else updateAccount(item.id, account => ({
      ...account, holdings: [...account.holdings, { id: crypto.randomUUID(), name: 'Cash', value }],
    }));
  };
  const updateInvestment = (holding, existing, key, value) => {
    const position = existing ?? {
      id: crypto.randomUUID(), name: holding.name, currency: account.currency,
      accountId: account.id, quantity: '', cost: '', price: '', dividend: '',
    };
    setDraft(current => applyGuidedInvestment(current, account, holding, { ...position, [key]: value }));
  };
  const removeHolding = holdingId => {
    const holding = account.holdings.find(row => row.id === holdingId);
    const linked = linkedInvestment(draft, account, holding);
    setDraft(current => ({
      ...current,
      accounts: current.accounts.map(item => item.id === account.id ? {
        ...item, holdings: item.holdings.filter(row => row.id !== holdingId),
      } : item),
      investments: current.investments.filter(row => row.id !== linked?.id),
    }));
  };

  const previewAssets = review && calculate ? calculateGuidedAssets(draft) : draft.assets;
  const advance = event => {
    event.preventDefault();
    if (review) onApply({ ...draft, assets: previewAssets });
    else setStep(current => current + 1);
  };

  return <section id="finance-snapshots" className="snapshot-section" aria-labelledby="snapshot-guide-title">
    <div className="finance-shell snapshot-guide-shell">
      <form className="finance-card snapshot-guide" onSubmit={advance}>
        <header>
          <p className="snapshot-guide-kicker">Guided monthly update</p>
          <h1 id="snapshot-guide-title" tabIndex={-1} ref={heading}>{stepName}</h1>
          <div className="snapshot-guide-progress">
            <progress value={step + 1} max={stepCount} aria-label="Guided update progress"/>
            <span>Step {step + 1} of {stepCount}</span>
          </div>
        </header>

        {step === 0 && <>
          <label className="snapshot-question snapshot-guide-month">Snapshot month
            <input type="month" value={draft.month} required readOnly={!creating}
              pattern="[0-9]{4}-(0[1-9]|1[0-2])" onChange={event => setDraft({ ...draft, month: event.target.value })}/>
          </label>
          <div className="snapshot-guide-fields">
            {draft.accounts.map(item => {
              const cash = item.holdings.filter(holding => isCashHolding(item, holding));
              return cash.length ? cash.map(holding => (
                <NumberQuestion key={item.id + ':' + holding.id} value={holding.value}
                  label={isSavingsAccount(item) ? "What's the savings balance in " + holding.name + ' (' + item.currency + ')?'
                    : "What's the cash balance in " + item.name + ' (' + item.currency + ')?'}
                  onChange={value => updateHolding(item.id, holding.id, { value })}/>
              )) : <NumberQuestion key={item.id} label={"What's the cash balance in " + item.name + ' (' + item.currency + ')?'}
                value="" onChange={value => updateCash(item, value)}/>;
            })}
          </div>
          <p className="snapshot-guide-note">Enter 0 for a zero balance. Leave unknown amounts blank.</p>
        </>}

        {account && <InvestmentQuestions key={account.id} snapshot={draft} account={account}
          activity={activities[account.id] ?? 'no'} setActivity={value => setActivities({ ...activities, [account.id]: value })}
          onHolding={(holdingId, changed) => updateHolding(account.id, holdingId, changed)}
          onAdd={() => updateAccount(account.id, item => ({
            ...item, holdings: [...item.holdings, { id: crypto.randomUUID(), name: '', value: '' }],
          }))}
          onRemove={removeHolding} onInvestment={updateInvestment}/>}

        {review && <>
          <div className="snapshot-guide-fields">
            {['myr', 'usd'].map(key => <NumberQuestion key={key} label={'1 SGD in ' + key.toUpperCase()} value={draft.rates[key]}
              onChange={value => setDraft(current => ({ ...current, rates: { ...current.rates, [key]: value } }))}/>)}
          </div>
          <label className="snapshot-guide-checkbox">
            <input type="checkbox" checked={calculate} onChange={event => setCalculate(event.target.checked)}/>
            Calculate asset summary from account balances
          </label>
          {calculate && <p className="snapshot-guide-note">Calculates complete categories, including brokerage cash. Converted amounts use the rates above.</p>}
          <dl className="snapshot-metrics snapshot-guide-totals">
            {currencies.map(currency => <div key={currency}>
              <dt>Total {currency}</dt>
              <dd>{previewAssets.some(row => row[currency.toLowerCase()] !== '')
                ? money.format(sumColumn(previewAssets, currency.toLowerCase())) : '—'}</dd>
            </div>)}
          </dl>
        </>}

        <footer className="snapshot-guide-actions">
          <button type="button" className="button record-button" onClick={onCancel}>Cancel</button>
          <button type="button" className="button record-button" onClick={() => onApply(draft)}>Use table editor</button>
          {step > 0 && <button type="button" className="button record-button" onClick={() => setStep(current => current - 1)}>Back</button>}
          <button className="button photo-button" type="submit">{review ? 'Apply answers' : 'Continue'}</button>
        </footer>
      </form>
    </div>
  </section>;
}
