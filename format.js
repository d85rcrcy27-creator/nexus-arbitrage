export const fmtApr = (value) => (value == null ? '—' : `${(value * 100).toFixed(1)}%`);

export const fmtRate = (value) => (value == null ? '—' : `${(value * 100).toFixed(4)}%`);

export const fmtUsd = (value) => {
  if (value == null) return '—';
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(0)}K`;
  return `$${value.toFixed(0)}`;
};

export const fmtHours = (hours) => {
  if (hours == null) return '—';
  if (hours < 48) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
};

export const fmtTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};