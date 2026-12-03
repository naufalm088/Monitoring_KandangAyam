import { HISTORY_INTERVAL_MS } from "./config";

export const RANGE_OPTIONS = [
  { key: "1h", label: "1 Jam", ms: 60 * 60 * 1000 },
  { key: "6h", label: "6 Jam", ms: 6 * 60 * 60 * 1000 },
  { key: "24h", label: "24 Jam", ms: 24 * 60 * 60 * 1000 },
  { key: "7d", label: "7 Hari", ms: 7 * 24 * 60 * 60 * 1000 },
  { key: "all", label: "Semua", ms: null },
];

export function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function round1(value) {
  return value == null || !Number.isFinite(value)
    ? null
    : Math.round(value * 10) / 10;
}

export function sortRows(rows) {
  return [...rows].sort((a, b) => a.created_at - b.created_at);
}

export function filterRowsByRange(rows, rangeKey) {
  const sorted = sortRows(rows);
  const option = RANGE_OPTIONS.find((r) => r.key === rangeKey);
  if (!option || option.ms == null || sorted.length === 0) return sorted;
  const latest = sorted[sorted.length - 1].created_at;
  const from = latest - option.ms;
  return sorted.filter((row) => row.created_at >= from);
}

export function downsample(rows, maxPoints = 400) {
  if (rows.length <= maxPoints) return rows;
  const step = (rows.length - 1) / (maxPoints - 1);
  const out = [];
  let lastIndex = -1;
  for (let i = 0; i < maxPoints; i += 1) {
    const index = Math.round(i * step);
    if (index !== lastIndex) {
      out.push(rows[index]);
      lastIndex = index;
    }
  }
  return out;
}

export function stats(values) {
  const arr = values
    .map(toNumber)
    .filter((value) => value !== null)
    .sort((a, b) => a - b);
  const n = arr.length;
  if (!n) {
    return {
      count: 0,
      avg: null,
      min: null,
      max: null,
      median: null,
      p95: null,
      stddev: null,
    };
  }

  const sum = arr.reduce((total, value) => total + value, 0);
  const avg = sum / n;
  const variance =
    arr.reduce((total, value) => total + (value - avg) ** 2, 0) / n;
  const median =
    n % 2 === 1
      ? arr[Math.floor(n / 2)]
      : (arr[n / 2 - 1] + arr[n / 2]) / 2;

  return {
    count: n,
    avg: round1(avg),
    min: round1(arr[0]),
    max: round1(arr[n - 1]),
    median: round1(median),
    p95: round1(arr[Math.max(0, Math.ceil(n * 0.95) - 1)]),
    stddev: round1(Math.sqrt(variance)),
  };
}

export function pearson(pairs) {
  const valid = pairs.filter(
    ([x, y]) => Number.isFinite(x) && Number.isFinite(y),
  );
  const n = valid.length;
  if (n < 2) return 0;
  const sumX = valid.reduce((total, [x]) => total + x, 0);
  const sumY = valid.reduce((total, [, y]) => total + y, 0);
  const avgX = sumX / n;
  const avgY = sumY / n;
  let numerator = 0;
  let denomX = 0;
  let denomY = 0;
  for (const [x, y] of valid) {
    numerator += (x - avgX) * (y - avgY);
    denomX += (x - avgX) ** 2;
    denomY += (y - avgY) ** 2;
  }
  if (denomX === 0 || denomY === 0) return 0;
  return Math.round((numerator / Math.sqrt(denomX * denomY)) * 100) / 100;
}

export function histogram(values, binSize) {
  const arr = values.map(toNumber).filter((value) => value !== null);
  if (!arr.length) return [];
  const lo = Math.floor(Math.min(...arr) / binSize) * binSize;
  const hi = Math.ceil(Math.max(...arr) / binSize) * binSize;
  const end = hi <= lo ? lo + binSize : hi;
  const bins = [];
  for (let start = lo; start < end; start += binSize) {
    const stop = start + binSize;
    const count = arr.filter(
      (value) => value >= start && (value < stop || stop === end),
    ).length;
    bins.push({
      from: round1(start),
      to: round1(stop),
      label: `${round1(start)} - ${round1(stop)}`,
      count,
    });
  }
  return bins;
}

export function fanStats(rows) {
  const sorted = sortRows(rows);
  let totalMs = 0;
  let onMs = 0;
  let autoMs = 0;
  let fanSwitches = 0;
  let modeSwitches = 0;

  if (sorted.length === 1) {
    totalMs = HISTORY_INTERVAL_MS;
    if (sorted[0].fanOn) onMs = totalMs;
    if (sorted[0].autoMode) autoMs = totalMs;
  }

  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const current = sorted[i];
    const dt = current.created_at - prev.created_at;
    if (dt <= 0) continue;
    if (dt > HISTORY_INTERVAL_MS * 4) continue;
    totalMs += dt;
    if (prev.fanOn) onMs += dt;
    if (prev.autoMode) autoMs += dt;
    if (!!current.fanOn !== !!prev.fanOn) fanSwitches += 1;
    if (!!current.autoMode !== !!prev.autoMode) modeSwitches += 1;
  }

  const fanOnSamples = sorted.filter((row) => row.fanOn).length;
  const autoSamples = sorted.filter((row) => row.autoMode).length;
  const count = sorted.length;

  return {
    totalMs,
    onMs,
    autoMs,
    fanSwitches,
    modeSwitches,
    fanOnSamples,
    autoSamples,
    fanOnPct: totalMs
      ? (onMs / totalMs) * 100
      : count
        ? (fanOnSamples / count) * 100
        : 0,
    autoPct: totalMs
      ? (autoMs / totalMs) * 100
      : count
        ? (autoSamples / count) * 100
        : 0,
  };
}

export function completeness(rows, intervalMs = HISTORY_INTERVAL_MS) {
  const sorted = sortRows(rows);
  if (!sorted.length) {
    return {
      expected: 0,
      actual: 0,
      missing: 0,
      completeness: 0,
      gaps: 0,
      maxGapMs: 0,
    };
  }
  if (sorted.length === 1) {
    return {
      expected: 1,
      actual: 1,
      missing: 0,
      completeness: 100,
      gaps: 0,
      maxGapMs: 0,
    };
  }

  const span = sorted[sorted.length - 1].created_at - sorted[0].created_at;
  const expected = Math.floor(span / intervalMs) + 1;
  const actual = sorted.length;
  const missing = Math.max(0, expected - actual);
  let gaps = 0;
  let maxGapMs = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    const dt = sorted[i].created_at - sorted[i - 1].created_at;
    if (dt > intervalMs * 2.5) {
      gaps += 1;
      maxGapMs = Math.max(maxGapMs, dt);
    }
  }

  return {
    expected,
    actual,
    missing,
    completeness: expected ? Math.min(100, (actual / expected) * 100) : 100,
    gaps,
    maxGapMs,
  };
}

function hourKey(ts) {
  const d = new Date(ts);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
    String(d.getHours()).padStart(2, "0"),
  ].join("-");
}

function hourLabel(ts, withDate) {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  if (!withDate) return `${hh}:00`;
  return `${String(d.getDate()).padStart(2, "0")}/${String(
    d.getMonth() + 1,
  ).padStart(2, "0")} ${hh}:00`;
}

export function hourlySummary(rows, alerts = []) {
  const groups = new Map();
  for (const row of rows) {
    const key = hourKey(row.created_at);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const withDate =
    rows.length > 1 && rows[rows.length - 1].created_at - rows[0].created_at > 36 * 60 * 60 * 1000;

  const alertCounts = new Map();
  for (const alert of alerts) {
    const key = hourKey(alert.created_at);
    alertCounts.set(key, (alertCounts.get(key) || 0) + 1);
  }

  return [...groups.entries()]
    .map(([key, group]) => {
      const temp = stats(group.map((row) => row.temperature));
      const hum = stats(group.map((row) => row.humidity));
      const fan = fanStats(group);
      return {
        key,
        label: hourLabel(group[0].created_at, withDate),
        samples: group.length,
        tempAvg: temp.avg,
        tempMin: temp.min,
        tempMax: temp.max,
        humAvg: hum.avg,
        humMin: hum.min,
        humMax: hum.max,
        fanOnPct: round1(fan.fanOnPct),
        sensorErrors: group.filter((row) => row.sensorOk === false).length,
        alerts: alertCounts.get(key) || 0,
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

export function alertBreakdown(alerts = [], from, to) {
  const list = alerts.filter(
    (alert) => alert.created_at >= from && alert.created_at <= to,
  );
  const counts = new Map();
  for (const alert of list) {
    counts.set(alert.type, (counts.get(alert.type) || 0) + 1);
  }
  return {
    total: list.length,
    unread: list.filter((alert) => !alert.read).length,
    counts: [...counts.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count),
  };
}

export function latencyStats(latencies = [], from, to) {
  const values = latencies
    .filter((entry) => entry.created_at >= from && entry.created_at <= to)
    .map((entry) => entry.latency_ms);
  return stats(values);
}

export function timeLabel(ts, withDate = false) {
  if (!ts) return "--";
  return new Date(ts).toLocaleString(
    "id-ID",
    withDate
      ? {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }
      : { hour: "2-digit", minute: "2-digit" },
  );
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "0 mnt";
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes < 60) return `${totalMinutes} mnt`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours} jam ${minutes} mnt`;
}

export function buildReport(
  history,
  { rangeKey = "24h", alerts = [], latencies = [] } = {},
) {
  const rows = filterRowsByRange(history, rangeKey);
  const from = rows.length ? rows[0].created_at : Date.now();
  const to = rows.length ? rows[rows.length - 1].created_at : Date.now();
  const alertsInRange = alerts.filter(
    (alert) => alert.created_at >= from && alert.created_at <= to,
  );

  const temp = stats(rows.map((row) => row.temperature));
  const hum = stats(rows.map((row) => row.humidity));
  const fan = fanStats(rows);
  const quality = completeness(rows);
  const sensorErrors = rows.filter((row) => row.sensorOk === false).length;
  const rssi = stats(rows.map((row) => row.rssi));
  const alertInfo = alertBreakdown(alerts, from, to);
  const latency = latencyStats(latencies, from, to);

  const scatter = downsample(
    rows
      .map((row) => ({
        temperature: toNumber(row.temperature),
        humidity: toNumber(row.humidity),
      }))
      .filter(
        (point) => point.temperature !== null && point.humidity !== null,
      ),
    500,
  );

  const chartRows = downsample(rows, 360).map((row) => ({
    ...row,
    time: timeLabel(row.created_at),
    fullTime: timeLabel(row.created_at, true),
    temperature: toNumber(row.temperature),
    humidity: toNumber(row.humidity),
    fanValue: row.fanOn ? 1 : 0,
    autoValue: row.autoMode ? 1 : 0,
  }));

  return {
    rows,
    from,
    to,
    temp,
    hum,
    fan: {
      ...fan,
      fanOnPct: round1(fan.fanOnPct),
      autoPct: round1(fan.autoPct),
    },
    quality: {
      ...quality,
      completeness: round1(quality.completeness),
    },
    sensorErrors,
    sensorOkPct: rows.length
      ? round1(((rows.length - sensorErrors) / rows.length) * 100)
      : 0,
    rssi,
    alertInfo,
    latency,
    hourly: hourlySummary(rows, alertsInRange),
    tempHist: histogram(
      rows.map((row) => row.temperature),
      1,
    ),
    humHist: histogram(
      rows.map((row) => row.humidity),
      5,
    ),
    scatter,
    correlation: pearson(
      scatter.map((point) => [point.temperature, point.humidity]),
    ),
    chartRows,
    alertsInRange,
  };
}
