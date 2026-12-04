import React, { useEffect, useState } from 'react';
import './exchange.css';

const cimb = 'https://www.cimbclicks.com.sg/sgd-to-myr';
const source = 'https://frankfurter.dev/providers/mas/';
const day = 86400000;
const ranges = [[30, '1 month'], [90, '3 months'], [365, '1 year']];
const calendar = new Intl.DateTimeFormat('en-SG', { dateStyle: 'medium', timeZone: 'UTC' });
const ringgit = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const showDate = date => calendar.format(Date.parse(date));
const showRate = rate => rate.toFixed(4);

function HistoryChart({ history }) {
  const [days, setDays] = useState(90);
  const [selection, setSelection] = useState(null);
  const cutoff = Date.parse(history.at(-1).date) - days * day;
  const rows = history.filter(row => Date.parse(row.date) > cutoff);
  const first = rows[0], last = rows.at(-1);
  const active = rows[selection] ?? last;
  const values = rows.map(row => row.rate);
  const minimum = Math.min(...values), maximum = Math.max(...values);
  const padding = Math.max(.004, (maximum - minimum) * .1);
  const low = minimum - padding, high = maximum + padding;
  const duration = Math.max(day, Date.parse(last.date) - Date.parse(first.date));
  const x = date => 4 + 592 * (Date.parse(date) - Date.parse(first.date)) / duration;
  const y = rate => 4 + 192 * (high - rate) / (high - low);
  const path = rows.map(({ date, rate }, index) => `${index ? 'L' : 'M'}${x(date)},${y(rate)}`).join(' ');

  return <section className="exchange-history" aria-labelledby="exchange-history-heading">
    <div className="exchange-chart-header">
      <div><h2 id="exchange-history-heading">Exchange-rate history</h2><p>MYR per 1 SGD · Daily MAS reference rates</p></div>
      <div className="exchange-ranges" role="group" aria-label="Chart period">
        {ranges.map(([range, label]) => <button type="button" key={range} aria-pressed={days === range} onClick={() => { setDays(range); setSelection(null); }}>{label}</button>)}
      </div>
    </div>
    <div className="exchange-reading"><strong>{showRate(active.rate)} MYR</strong><span>{showDate(active.date)}</span></div>
    <div className="exchange-plot">
      <div className="exchange-axis" aria-hidden="true"><span>{high.toFixed(3)}</span><span>{((high + low) / 2).toFixed(3)}</span><span>{low.toFixed(3)}</span></div>
      <div>
        <svg viewBox="0 0 600 200" preserveAspectRatio="none" role="img" aria-label={`SGD to MYR from ${showDate(first.date)} to ${showDate(last.date)}. Low ${showRate(minimum)}, high ${showRate(maximum)} MYR.`}>
          <defs><linearGradient id="exchange-history-fill" x2="0" y2="1"><stop stopColor="#8473ee" stopOpacity=".32"/><stop offset="100%" stopColor="#8473ee" stopOpacity=".03"/></linearGradient></defs>
          <path className="exchange-chart-grid" d="M0 4H600 M0 100H600 M0 196H600" vectorEffect="non-scaling-stroke"/>
          <path d={`${path} L${x(last.date)},196 L${x(first.date)},196 Z`} fill="url(#exchange-history-fill)"/>
          <path className="exchange-chart-line" d={path} vectorEffect="non-scaling-stroke"/>
          <line className="exchange-chart-cursor" x1={x(active.date)} x2={x(active.date)} y1="4" y2="196" vectorEffect="non-scaling-stroke"/>
          <line className="exchange-chart-point" x1={x(active.date)} x2={x(active.date)} y1={y(active.rate)} y2={y(active.rate) + .01} vectorEffect="non-scaling-stroke"/>
        </svg>
        <div className="exchange-chart-dates"><span>{showDate(first.date)}</span><span>{showDate(last.date)}</span></div>
      </div>
    </div>
    {rows.length > 1 && <label className="exchange-scrub">Explore dates
      <input type="range" min="0" max={rows.length - 1} value={selection ?? rows.length - 1}
        aria-valuetext={`${showDate(active.date)}, ${showRate(active.rate)} MYR per SGD`} onChange={event => setSelection(Number(event.target.value))}/>
    </label>}
    <p className="exchange-source">Source: <a href={source} target="_blank" rel="noreferrer">Monetary Authority of Singapore via Frankfurter</a></p>
  </section>;
}

export default function Exchange() {
  const [history, setHistory] = useState([]);
  const [amount, setAmount] = useState('100');
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => { document.title = 'SGD to MYR | Exchange'; }, []);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch('/api/exchange/sgd-myr', { signal: controller.signal });
        if (!response.ok) throw new Error('Exchange rates unavailable');
        const data = await response.json();
        if (!data.history?.length) throw new Error('Exchange history unavailable');
        setHistory(data.history);
        setError(false);
      } catch (failure) {
        if (failure.name !== 'AbortError') setError(true);
      }
    };
    refresh();
    const timer = setInterval(refresh, 300000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [retry]);
  const latest = history.at(-1);
  const value = Number(amount);
  const estimate = latest && amount !== '' && value >= 0 && Number.isFinite(value * latest.rate) ? ringgit.format(value * latest.rate) : '—';

  return <main className="exchange-page">
    <div className="exchange-shell">
      <section className="exchange-hero" aria-labelledby="exchange-title">
        <div>
          <h1 id="exchange-title">SGD to MYR</h1>
          <p className="exchange-rate">{latest ? `1 SGD = ${showRate(latest.rate)} MYR` : error ? 'Rate unavailable' : 'Loading rate…'}</p>
          <p>{latest && `MAS reference rate · ${showDate(latest.date)}`}</p>
          <a className="exchange-cimb" href={cimb} target="_blank" rel="noreferrer">View CIMB’s live transfer rate</a>
        </div>
        <div className="exchange-converter">
          <label htmlFor="exchange-amount">Amount in SGD</label>
          <input id="exchange-amount" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={event => setAmount(event.target.value)}/>
          <p>Estimated MYR</p><output htmlFor="exchange-amount">{estimate}</output>
        </div>
      </section>
      {error && <div className="exchange-error" role="status"><span>{latest ? 'Couldn’t refresh. Showing the last loaded reference rates.' : 'Reference rates are temporarily unavailable.'}</span><button type="button" onClick={() => { setError(false); setRetry(previous => previous + 1); }}>Retry</button></div>}
      {latest ? <HistoryChart history={history}/> : !error && <p role="status">Loading exchange-rate history…</p>}
    </div>
  </main>;
}
