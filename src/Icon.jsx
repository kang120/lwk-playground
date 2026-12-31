import React from 'react';
export default function Icon({ name, size = 19 }) {
  const paths = {
    exchange: <path d="M3 7h17m-4-4 4 4-4 4m5 6H4m4-4-4 4 4 4"/>,
    globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
    grid: <g fill="currentColor" stroke="none">{[5, 12, 19].flatMap(y =>
      [5, 12, 19].map(x => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.8"/>)
    )}</g>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/></>,
    chevron: <path d="m7 10 5 5 5-5"/>,
    share: <><path d="M12 15V3m-4 4 4-4 4 4M5 11v10h14V11"/></>,
    download: <><path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
    moon: <path d="M20.8 13.1A8.9 8.9 0 0 1 10.9 3.2 9 9 0 1 0 20.8 13.1Z"/>,
    logout: <path d="M10 17l5-5-5-5m5 5H3m11-8h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/>,
    wallet: <path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7m18 6h-4a2 2 0 0 0 0 4h4"/>,
    pencil: <path d="m14 6 4 4m-8 9-5 1 1-5L16 5a2.8 2.8 0 0 1 4 4L10 19Z"/>,
    plus: <path d="M12 5v14M5 12h14"/>,
    rename: <path d="M6 6h12m-6 0v12m-3 0h6M6 6v3m12-3v3"/>,
    archive: <><rect x="3" y="3" width="18" height="5" rx="1.5"/><path d="M5 8v12h14V8m-10 4h6"/></>,
    route: <><circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M5 8v7a3 3 0 0 0 3 3h9"/></>,
    map: <><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Z"/><path d="M9 3v16M15 5v16"/></>,
    document: <><path d="M6 3h8l4 4v14H6zM14 3v5h4"/><path d="M9 12h6m-6 4h6"/></>,
    phone: <><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/></>,
    camera: <><path d="M3 7h5l2-3h4l2 3h5v13H3Z"/><circle cx="12" cy="13" r="4"/></>,
    close: <path d="m6 6 12 12M6 18 18 6"/>,
    pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function CountryFlag({ country }) {
  if (country === 'china') return <svg className="country-flag" width="20" height="14" viewBox="0 0 30 20" aria-hidden="true">
    <path fill="#de2910" d="M0 0h30v20H0z"/>
    <g fill="#ffde00">
      <path d="m5 2 .71 2.18H8L6.15 5.53l.7 2.18L5 6.36 3.15 7.71l.7-2.18L2 4.18h2.29z"/>
      {[[10, 2, 240], [12, 4, 261], [12, 7, 286], [10, 9, 309]].map(([x, y, angle]) =>
        <path key={y} d="m0-1 .24.73H1l-.62.45.24.73L0 .46l-.62.45.24-.73L-1-.27h.76z"
          transform={`translate(${x} ${y}) rotate(${angle})`}/>)}
    </g>
  </svg>;
  if (country === 'iceland') return <svg className="country-flag" width="20" height="14" viewBox="0 0 25 18" aria-hidden="true">
    <path fill="#02529c" d="M0 0h25v18H0z"/>
    <path fill="#fff" d="M7 0h4v18H7zM0 7h25v4H0z"/>
    <path fill="#dc1e35" d="M8 0h2v18H8zM0 8h25v2H0z"/>
  </svg>;
  return <svg className="country-flag" width="20" height="14" viewBox="0 0 30 20" aria-hidden="true">
    <path fill="#fff" d="M0 0h30v20H0z"/>
    <path fill="#ef3340" d="M0 0h30v10H0z"/>
    <circle fill="#fff" cx="6.5" cy="5" r="3.8"/>
    <circle fill="#ef3340" cx="8" cy="5" r="3.65"/>
    {[[10.1, 2.25], [12.5, 4], [11.6, 6.8], [8.65, 6.8], [7.75, 4]].map(([x, y]) =>
      <path key={x} transform={`translate(${x} ${y})`} fill="#fff" d="M0-1.15l.27.79h.83l-.67.49.25.8L0 .45l-.68.48.25-.8-.67-.49h.83z"/>
    )}
  </svg>;
}
