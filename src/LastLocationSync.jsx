import React from 'react';
import Icon from './Icon.jsx';
import { describeLocationSync } from './location-sync.js';
export default function LastLocationSync({ at, confirmed, error }) {
  const value = describeLocationSync({ at, confirmed, error });
  return <span className="location-sync" title={value.title}>
    <Icon name="clock" size={16}/><span>Last location sync: {value.dateTime
      ? <time dateTime={value.dateTime}>{value.text}</time> : value.text}</span>
  </span>;
}
