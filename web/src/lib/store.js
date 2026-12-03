const PREFIX = "coopsense:";

export const KEYS = {
  settings: `${PREFIX}settings`,
  history: `${PREFIX}history`,
  alerts: `${PREFIX}alerts`,
  schedules: `${PREFIX}schedules`,
  logs: `${PREFIX}logs`,
  device: `${PREFIX}device`,
  latencies: `${PREFIX}latencies`,
  latencyTests: `${PREFIX}latency_tests`,
  testSessions: `${PREFIX}test_sessions`,
  activeSession: `${PREFIX}active_session`,
};

const MAX_HISTORY = 5000;
const MAX_ALERTS = 200;
const MAX_LOGS = 300;
const MAX_LATENCIES = 500;
const MAX_LATENCY_TESTS = 20;
const MAX_TEST_SESSIONS = 50;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* penyimpanan penuh / mode privat */
  }
  return value;
}

function makeId() {
  return Date.now() + Math.floor(Math.random() * 1000);
}

export const DEFAULT_SETTINGS = {
  tempHigh: 35,
  humHigh: 80,
  humLow: 30,
  tempOn: 35,
  tempOff: 33,
  alertsEnabled: true,
  simulation: false,
};

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) };
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  return write(KEYS.settings, next);
}

export function getHistory() {
  return read(KEYS.history, []);
}

export function appendHistory(sample, minGapMs = 9000) {
  const list = getHistory();
  const last = list[list.length - 1];
  if (last && sample.created_at - last.created_at < minGapMs) {
    list[list.length - 1] = sample;
  } else {
    list.push(sample);
  }
  return write(KEYS.history, list.slice(-MAX_HISTORY));
}

export function clearHistory() {
  return write(KEYS.history, []);
}

export function getAlerts() {
  return read(KEYS.alerts, []);
}

export function addAlert({ type, message, value = null }) {
  const list = getAlerts();
  list.unshift({
    id: makeId(),
    type,
    message,
    value,
    read: false,
    created_at: Date.now(),
  });
  return write(KEYS.alerts, list.slice(0, MAX_ALERTS));
}

export function markAlertRead(id) {
  return write(
    KEYS.alerts,
    getAlerts().map((a) => (a.id === id ? { ...a, read: true } : a)),
  );
}

export function markAllAlertsRead() {
  return write(
    KEYS.alerts,
    getAlerts().map((a) => ({ ...a, read: true })),
  );
}

export function clearAlerts() {
  return write(KEYS.alerts, []);
}

export function getLogs() {
  return read(KEYS.logs, []);
}

export function addLog(action, detail = {}, source = "web") {
  const list = getLogs();
  list.unshift({
    id: makeId(),
    action,
    detail,
    source,
    created_at: Date.now(),
  });
  return write(KEYS.logs, list.slice(0, MAX_LOGS));
}

export function clearLogs() {
  return write(KEYS.logs, []);
}

export function getSchedules() {
  return read(KEYS.schedules, []);
}

export function addSchedule(data) {
  const list = getSchedules();
  list.push({
    id: makeId(),
    title: data.title,
    type: data.type || "lainnya",
    time: data.time,
    notes: data.notes || "",
    enabled: data.enabled !== false,
    days: data.days || [],
    last_run_date: null,
    created_at: Date.now(),
  });
  return write(KEYS.schedules, list);
}

export function updateSchedule(id, patch) {
  return write(
    KEYS.schedules,
    getSchedules().map((s) => (s.id === id ? { ...s, ...patch } : s)),
  );
}

export function deleteSchedule(id) {
  return write(
    KEYS.schedules,
    getSchedules().filter((s) => s.id !== id),
  );
}

export function markScheduleRun(id, date) {
  return write(
    KEYS.schedules,
    getSchedules().map((s) =>
      s.id === id ? { ...s, last_run_date: date } : s,
    ),
  );
}

export function getDeviceState() {
  return read(KEYS.device, null);
}

export function saveDeviceState(state) {
  return write(KEYS.device, state);
}

export function getLatencies() {
  return read(KEYS.latencies, []);
}

export function addLatency(entry) {
  const list = getLatencies();
  list.unshift({
    id: makeId(),
    request_id: entry.request_id,
    action: entry.action || "command",
    latency_ms: Math.max(0, Math.round(entry.latency_ms || 0)),
    created_at: entry.created_at || Date.now(),
  });
  return write(KEYS.latencies, list.slice(0, MAX_LATENCIES));
}

export function clearLatencies() {
  return write(KEYS.latencies, []);
}

export function getLatencyTests() {
  return read(KEYS.latencyTests, []);
}

export function addLatencyTest(test) {
  const list = getLatencyTests();
  list.unshift({
    id: makeId(),
    started_at: test.started_at,
    finished_at: test.finished_at || Date.now(),
    sent: test.sent || 0,
    acked: test.acked || 0,
    lost: test.lost || 0,
    min: test.min ?? null,
    avg: test.avg ?? null,
    max: test.max ?? null,
    p95: test.p95 ?? null,
  });
  return write(KEYS.latencyTests, list.slice(0, MAX_LATENCY_TESTS));
}

export function clearLatencyTests() {
  return write(KEYS.latencyTests, []);
}

export function getTestSessions() {
  return read(KEYS.testSessions, []);
}

export function addTestSession(session) {
  const list = getTestSessions();
  list.unshift(session);
  return write(KEYS.testSessions, list.slice(0, MAX_TEST_SESSIONS));
}

export function deleteTestSession(id) {
  return write(
    KEYS.testSessions,
    getTestSessions().filter((s) => s.id !== id),
  );
}

export function clearTestSessions() {
  return write(KEYS.testSessions, []);
}

export function getActiveSession() {
  return read(KEYS.activeSession, null);
}

export function saveActiveSession(session) {
  return write(KEYS.activeSession, session);
}

export function clearActiveSession() {
  return write(KEYS.activeSession, null);
}
