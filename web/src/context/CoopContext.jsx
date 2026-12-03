import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import mqtt from "mqtt";
import {
  COMMAND_ACK_TIMEOUT_MS,
  DEVICE_ID,
  HISTORY_INTERVAL_MS,
  MQTT_URL,
  REFRESH_TIMEOUT_MS,
  TOPIC_BASE,
  TOPICS,
} from "../lib/config";
import { buildReport, stats as valueStats } from "../lib/metrics";
import * as store from "../lib/store";
import { CoopContext } from "./coopContextStore";

function latencyTestView(test) {
  return {
    running: test.running,
    sent: test.sent,
    acked: test.acked,
    lost: Math.max(0, test.sent - test.acked),
    latencies: [...test.latencies],
    startedAt: test.startedAt,
    count: test.count,
  };
}

function actionFromPayload(payload) {
  if (payload.request === "status") return "refresh";
  if (payload.mode) return `mode:${payload.mode}`;
  if (payload.fan) return `fan:${payload.fan}`;
  if (payload.tempOn !== undefined || payload.tempOff !== undefined) {
    return "threshold";
  }
  return "command";
}

const EMPTY_DEVICE = {
  device_id: DEVICE_ID,
  temperature: null,
  humidity: null,
  fanOn: false,
  autoMode: false,
  sensorOk: true,
  online: false,
  wifi_ip: null,
  rssi: null,
  temp_on: store.DEFAULT_SETTINGS.tempOn,
  temp_off: store.DEFAULT_SETTINGS.tempOff,
  last_seen: null,
};

export function CoopProvider({ children }) {
  const clientRef = useRef(null);
  const [mqttStatus, setMqttStatus] = useState("connecting");
  const [device, setDevice] = useState(
    () => store.getDeviceState() || EMPTY_DEVICE,
  );
  const [history, setHistory] = useState(() => store.getHistory());
  const [alerts, setAlerts] = useState(() => store.getAlerts());
  const [logs, setLogs] = useState(() => store.getLogs());
  const [schedules, setSchedules] = useState(() => store.getSchedules());
  const [settings, setSettings] = useState(() => store.getSettings());
  const [latencies, setLatencies] = useState(() => store.getLatencies());
  const [latencyTests, setLatencyTests] = useState(() =>
    store.getLatencyTests(),
  );
  const [latencyTest, setLatencyTest] = useState(null);
  const [testSessions, setTestSessions] = useState(() =>
    store.getTestSessions(),
  );
  const [activeSession, setActiveSession] = useState(() =>
    store.getActiveSession(),
  );
  const [refreshPending, setRefreshPending] = useState(false);
  const [lastRefreshAt, setLastRefreshAt] = useState(
    () => store.getDeviceState()?.last_seen || null,
  );

  const settingsRef = useRef(settings);
  const simulationRef = useRef(!!settings.simulation);
  const schedulesRef = useRef(schedules);
  const deviceRef = useRef(device);
  const wasOnlineRef = useRef(!!device.online);
  const lastHistoryRef = useRef(0);
  const alertCooldownRef = useRef({});
  const pendingCommandsRef = useRef(new Map());
  const pendingRefreshRef = useRef(null);
  const refreshResolveRef = useRef(null);
  const refreshTimerRef = useRef(null);
  const latencyTestRef = useRef(null);
  const latencyTestTimersRef = useRef([]);

  useEffect(() => {
    settingsRef.current = settings;
    simulationRef.current = !!settings.simulation;
  }, [settings]);

  useEffect(() => {
    schedulesRef.current = schedules;
  }, [schedules]);

  useEffect(() => {
    deviceRef.current = device;
  }, [device]);

  useEffect(
    () => () => {
      clearTimeout(refreshTimerRef.current);
      latencyTestTimersRef.current.forEach(clearTimeout);
    },
    [],
  );

  const finishRefresh = useCallback((ok, message = "") => {
    const resolve = refreshResolveRef.current;
    refreshResolveRef.current = null;
    pendingRefreshRef.current = null;
    clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = null;
    setRefreshPending(false);
    if (resolve) {
      resolve(ok ? { ok: true } : { ok: false, message });
    }
  }, []);

  const handleCommandAck = useCallback(
    (requestId, now) => {
      if (!requestId) return;
      const pending = pendingCommandsRef.current.get(requestId);
      if (pending) {
        const latencyMs = Math.max(
          0,
          Math.round(performance.now() - pending.sentAt),
        );
        pendingCommandsRef.current.delete(requestId);
        setLatencies(
          store.addLatency({
            request_id: requestId,
            action: pending.action,
            latency_ms: latencyMs,
            created_at: now,
          }),
        );
        const test = latencyTestRef.current;
        if (test?.running && test.sentIds.has(requestId)) {
          test.acked += 1;
          test.latencies.push(latencyMs);
          setLatencyTest(latencyTestView(test));
        }
      }
      if (pendingRefreshRef.current === requestId) {
        finishRefresh(true);
      }
    },
    [finishRefresh],
  );

  const pushAlert = useCallback((type, message, value = null) => {
    if (!settingsRef.current.alertsEnabled) return;
    const now = Date.now();
    const cooldown = type === "offline" ? 60 * 1000 : 5 * 60 * 1000;
    if (now - (alertCooldownRef.current[type] || 0) < cooldown) return;
    alertCooldownRef.current[type] = now;
    setAlerts(store.addAlert({ type, message, value }));
    setLogs(store.addLog("alert", { type, message, value }, "system"));
  }, []);

  const applyTelemetry = useCallback(
    (payload) => {
      const now = Date.now();
      setLastRefreshAt(now);
      handleCommandAck(payload.requestId, now);
      const next = {
        device_id: payload.deviceId || DEVICE_ID,
        temperature:
          typeof payload.temperature === "number"
            ? payload.temperature
            : null,
        humidity:
          typeof payload.humidity === "number" ? payload.humidity : null,
        fanOn: !!payload.fanOn,
        autoMode: !!payload.autoMode,
        sensorOk: payload.sensorOk !== false,
        online: true,
        wifi_ip: payload.ip || null,
        rssi: typeof payload.rssi === "number" ? payload.rssi : null,
        temp_on:
          typeof payload.tempOn === "number"
            ? payload.tempOn
            : settingsRef.current.tempOn,
        temp_off:
          typeof payload.tempOff === "number"
            ? payload.tempOff
            : settingsRef.current.tempOff,
        last_seen: now,
      };

      wasOnlineRef.current = true;
      setDevice(next);
      store.saveDeviceState(next);

      if (now - lastHistoryRef.current >= HISTORY_INTERVAL_MS) {
        lastHistoryRef.current = now;
        setHistory(
          store.appendHistory(
            {
              id: now,
              created_at: now,
              temperature: next.temperature,
              humidity: next.humidity,
              fanOn: next.fanOn,
              autoMode: next.autoMode,
              sensorOk: next.sensorOk,
              rssi: next.rssi,
            },
            HISTORY_INTERVAL_MS - 1000,
          ),
        );
      }

      const s = settingsRef.current;
      if (!next.sensorOk) {
        pushAlert("sensor", "Sensor DHT gagal dibaca / data tidak valid");
      }
      if (next.temperature != null && next.temperature >= s.tempHigh) {
        pushAlert(
          "temp_high",
          `Suhu tinggi terdeteksi: ${next.temperature.toFixed(1)}°C`,
          next.temperature,
        );
      }
      if (next.humidity != null && next.humidity >= s.humHigh) {
        pushAlert(
          "hum_high",
          `Kelembapan tinggi: ${next.humidity.toFixed(1)}%`,
          next.humidity,
        );
      }
      if (next.humidity != null && next.humidity <= s.humLow) {
        pushAlert(
          "hum_low",
          `Kelembapan rendah: ${next.humidity.toFixed(1)}%`,
          next.humidity,
        );
      }
    },
    [pushAlert, handleCommandAck],
  );

  const applyStatus = useCallback(
    (payload) => {
      const now = Date.now();
      const online = payload.online !== false;
      handleCommandAck(payload.requestId, now);
      if (online) setLastRefreshAt(now);

      setDevice((prev) => {
        const base = prev || EMPTY_DEVICE;
        const next = {
          ...base,
          online,
          fanOn:
            payload.fanOn !== undefined ? !!payload.fanOn : base.fanOn,
          autoMode:
            payload.autoMode !== undefined
              ? !!payload.autoMode
              : base.autoMode,
          sensorOk:
            payload.sensorOk !== undefined
              ? !!payload.sensorOk
              : base.sensorOk,
          wifi_ip: payload.ip || base.wifi_ip || null,
          temp_on:
            payload.tempOn ?? base.temp_on ?? settingsRef.current.tempOn,
          temp_off:
            payload.tempOff ?? base.temp_off ?? settingsRef.current.tempOff,
          last_seen: online ? now : base.last_seen,
        };
        store.saveDeviceState(next);
        return next;
      });

      if (online && !wasOnlineRef.current) {
        setLogs(store.addLog("device_online", { ip: payload.ip }, "mqtt"));
      }
      if (!online && wasOnlineRef.current) {
        pushAlert("offline", "Perangkat terputus / offline");
      }
      wasOnlineRef.current = online;
    },
    [pushAlert, handleCommandAck],
  );

  useEffect(() => {
    const client = mqtt.connect(MQTT_URL, {
      reconnectPeriod: 3000,
      connectTimeout: 8000,
      clean: true,
    });
    clientRef.current = client;

    client.on("connect", () => {
      setMqttStatus("connected");
      client.subscribe([TOPICS.telemetry, TOPICS.status], { qos: 0 });
      setLogs(
        store.addLog(
          "mqtt_connect",
          { url: MQTT_URL, topic: TOPIC_BASE },
          "web",
        ),
      );
    });
    client.on("reconnect", () => setMqttStatus("connecting"));
    client.on("close", () => setMqttStatus("disconnected"));
    client.on("error", () => setMqttStatus("error"));
    client.on("message", (topic, buf) => {
      if (simulationRef.current) return;
      let payload;
      try {
        payload = JSON.parse(buf.toString());
      } catch {
        return;
      }
      if (topic === TOPICS.telemetry) applyTelemetry(payload);
      else if (topic === TOPICS.status) applyStatus(payload);
    });

    return () => {
      client.end(true);
      clientRef.current = null;
    };
  }, [applyTelemetry, applyStatus]);

  useEffect(() => {
    const timer = setInterval(() => {
      const prev = deviceRef.current;
      if (!prev?.last_seen) return;
      if (prev.online && Date.now() - prev.last_seen > 20000) {
        const next = { ...prev, online: false };
        setDevice(next);
        store.saveDeviceState(next);
        wasOnlineRef.current = false;
        pushAlert("offline", "Perangkat tidak mengirim data (>20 detik)");
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [pushAlert]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const hhmm = now.toTimeString().slice(0, 5);
      const date = now.toISOString().slice(0, 10);
      let nextSchedules = schedulesRef.current;
      let changed = false;

      for (const s of nextSchedules) {
        if (!s.enabled || s.time !== hhmm || s.last_run_date === date) {
          continue;
        }
        nextSchedules = store.markScheduleRun(s.id, date);
        changed = true;
        pushAlert("schedule", `Pengingat: ${s.title} (${s.type})`);
        setLogs(
          store.addLog(
            "schedule_due",
            { id: s.id, title: s.title, time: s.time },
            "scheduler",
          ),
        );
      }

      if (changed) {
        schedulesRef.current = nextSchedules;
        setSchedules(nextSchedules);
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [pushAlert]);

  const runSimulationTick = useCallback(() => {
    const now = Date.now();
    const temp = +(
      31 +
      Math.sin(now / 60000) * 4 +
      (Math.random() - 0.5)
    ).toFixed(1);
    const hum = +(
      68 +
      Math.sin(now / 90000) * 9 +
      (Math.random() - 0.5) * 2
    ).toFixed(1);

    applyTelemetry({
      deviceId: DEVICE_ID,
      temperature: temp,
      humidity: hum,
      fanOn: temp >= settingsRef.current.tempOn,
      autoMode: true,
      sensorOk: true,
      tempOn: settingsRef.current.tempOn,
      tempOff: settingsRef.current.tempOff,
      ip: "127.0.0.1 (simulasi)",
      rssi: -55,
    });
  }, [applyTelemetry]);

  useEffect(() => {
    if (!settings.simulation) return undefined;
    runSimulationTick();
    const timer = setInterval(runSimulationTick, 5000);
    return () => clearInterval(timer);
  }, [settings.simulation, runSimulationTick]);

  const publish = useCallback((payload, options = {}) => {
    const client = clientRef.current;
    if (!client || !client.connected) {
      if (options.log !== false) {
        setLogs(store.addLog("command_failed", payload, "web"));
      }
      return null;
    }

    const now = Date.now();
    const nowPerf = performance.now();
    for (const [id, pending] of pendingCommandsRef.current) {
      if (nowPerf - pending.sentAt > COMMAND_ACK_TIMEOUT_MS) {
        pendingCommandsRef.current.delete(id);
      }
    }

    const requestId = `${now}-${Math.random().toString(36).slice(2, 7)}`;
    const cmd = {
      ...payload,
      requestId,
      source: "web",
      ts: now,
    };
    pendingCommandsRef.current.set(requestId, {
      sentAt: nowPerf,
      action: options.action || actionFromPayload(payload),
    });
    client.publish(TOPICS.command, JSON.stringify(cmd), { qos: 1 });
    if (options.log !== false) {
      setLogs(store.addLog("command_sent", cmd, "web"));
    }
    return requestId;
  }, []);

  const sendCommand = useCallback(
    (payload) => {
      const requestId = publish(payload);
      if (requestId) {
        setDevice((prev) => ({
          ...prev,
          autoMode: payload.mode
            ? payload.mode === "auto"
            : prev.autoMode,
          fanOn: payload.fan ? payload.fan === "on" : prev.fanOn,
        }));
      }
      return !!requestId;
    },
    [publish],
  );

  const requestRefresh = useCallback(() => {
    if (simulationRef.current) {
      runSimulationTick();
      setLastRefreshAt(Date.now());
      return Promise.resolve({ ok: true, simulated: true });
    }
    if (refreshResolveRef.current) {
      return Promise.resolve({
        ok: false,
        message: "Refresh sedang berjalan.",
      });
    }
    const client = clientRef.current;
    if (!client || !client.connected) {
      return Promise.resolve({
        ok: false,
        message: "MQTT belum terhubung.",
      });
    }
    const requestId = publish(
      { request: "status" },
      { log: false, action: "refresh" },
    );
    if (!requestId) {
      return Promise.resolve({
        ok: false,
        message: "Gagal mengirim permintaan refresh.",
      });
    }
    pendingRefreshRef.current = requestId;
    setRefreshPending(true);
    return new Promise((resolve) => {
      refreshResolveRef.current = resolve;
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        if (pendingRefreshRef.current === requestId) {
          finishRefresh(false, "ESP32 tidak merespons dalam 5 detik.");
        }
      }, REFRESH_TIMEOUT_MS);
    });
  }, [publish, runSimulationTick, finishRefresh]);

  const runLatencyTest = useCallback(
    (count = 5, gapMs = 700) => {
      if (simulationRef.current) {
        return {
          ok: false,
          message: "Matikan mode simulasi untuk tes latensi perangkat.",
        };
      }
      if (latencyTestRef.current?.running) {
        return { ok: false, message: "Tes latensi sedang berjalan." };
      }
      const client = clientRef.current;
      if (!client || !client.connected) {
        return { ok: false, message: "MQTT belum terhubung." };
      }

      const test = {
        running: true,
        sent: 0,
        acked: 0,
        latencies: [],
        sentIds: new Set(),
        startedAt: Date.now(),
        count,
      };
      latencyTestRef.current = test;
      setLatencyTest(latencyTestView(test));
      latencyTestTimersRef.current = [];

      for (let index = 0; index < count; index += 1) {
        const timer = setTimeout(() => {
          const current = latencyTestRef.current;
          if (!current?.running) return;
          const requestId = publish(
            { request: "status" },
            { log: false, action: "latency-test" },
          );
          if (requestId) {
            current.sent += 1;
            current.sentIds.add(requestId);
            setLatencyTest(latencyTestView(current));
          }
        }, index * gapMs);
        latencyTestTimersRef.current.push(timer);
      }

      const finishTimer = setTimeout(() => {
        const current = latencyTestRef.current;
        if (!current?.running) return;
        current.running = false;
        const finishedAt = Date.now();
        const latency = valueStats(current.latencies);
        const record = {
          started_at: current.startedAt,
          finished_at: finishedAt,
          sent: current.sent,
          acked: current.acked,
          lost: Math.max(0, current.sent - current.acked),
          min: latency.min,
          avg: latency.avg,
          max: latency.max,
          p95: latency.p95,
        };
        setLatencyTests(store.addLatencyTest(record));
        setLatencyTest({
          ...latencyTestView(current),
          running: false,
          ...record,
        });
        latencyTestRef.current = null;
        latencyTestTimersRef.current = [];
      }, count * gapMs + 5000);
      latencyTestTimersRef.current.push(finishTimer);

      return { ok: true };
    },
    [publish],
  );

  const clearLatencies = useCallback(() => {
    const list = store.clearLatencies();
    setLatencies(list);
    return list;
  }, []);

  const clearLatencyTests = useCallback(() => {
    const list = store.clearLatencyTests();
    setLatencyTests(list);
    return list;
  }, []);

  const startTestSession = useCallback((data = {}) => {
    if (store.getActiveSession()) {
      return { ok: false, message: "Sesi pengujian sudah berjalan." };
    }
    const now = Date.now();
    const session = {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      name:
        String(data.name || "").trim() ||
        `Sesi ${new Date(now).toLocaleString("id-ID")}`,
      notes: String(data.notes || "").trim(),
      started_at: now,
      started_device: deviceRef.current ? { ...deviceRef.current } : null,
    };
    store.saveActiveSession(session);
    setActiveSession(session);
    setLogs(
      store.addLog(
        "test_session_start",
        { id: session.id, name: session.name },
        "web",
      ),
    );
    return { ok: true, session };
  }, []);

  const stopTestSession = useCallback(() => {
    const active = store.getActiveSession();
    if (!active) {
      return { ok: false, message: "Tidak ada sesi pengujian aktif." };
    }
    const endedAt = Date.now();
    const rows = store
      .getHistory()
      .filter((row) => row.created_at >= active.started_at);
    const report = buildReport(rows, {
      rangeKey: "all",
      alerts: store.getAlerts(),
      latencies: store.getLatencies(),
    });
    const session = {
      ...active,
      ended_at: endedAt,
      duration_ms: endedAt - active.started_at,
      summary: {
        samples: report.rows.length,
        completeness: report.quality.completeness,
        tempAvg: report.temp.avg,
        tempMin: report.temp.min,
        tempMax: report.temp.max,
        humAvg: report.hum.avg,
        humMin: report.hum.min,
        humMax: report.hum.max,
        fanOnPct: report.fan.fanOnPct,
        autoPct: report.fan.autoPct,
        sensorErrors: report.sensorErrors,
        alertCount: report.alertInfo.total,
        latencyAvg: report.latency.avg,
      },
    };
    const list = store.addTestSession(session);
    store.clearActiveSession();
    setTestSessions(list);
    setActiveSession(null);
    setLogs(
      store.addLog(
        "test_session_stop",
        { id: session.id, name: session.name, samples: report.rows.length },
        "web",
      ),
    );
    return { ok: true, session };
  }, []);

  const deleteTestSession = useCallback((id) => {
    const list = store.deleteTestSession(id);
    setTestSessions(list);
    return list;
  }, []);

  const clearTestSessions = useCallback(() => {
    const list = store.clearTestSessions();
    setTestSessions(list);
    return list;
  }, []);

  const updateSettings = useCallback(
    (patch) => {
      const next = store.saveSettings(patch);
      setSettings(next);
      setLogs(store.addLog("settings_update", patch, "web"));

      const cmd = {};
      if (patch.tempOn !== undefined) cmd.tempOn = Number(patch.tempOn);
      if (patch.tempOff !== undefined) cmd.tempOff = Number(patch.tempOff);
      if (Object.keys(cmd).length) publish(cmd);
      return next;
    },
    [publish],
  );

  const setSimulation = useCallback(
    (enabled) => {
      updateSettings({ simulation: !!enabled });
    },
    [updateSettings],
  );

  const addSchedule = useCallback((data) => {
    const list = store.addSchedule(data);
    setSchedules(list);
    setLogs(store.addLog("schedule_add", data, "web"));
    return list;
  }, []);

  const updateSchedule = useCallback((id, patch) => {
    const list = store.updateSchedule(id, patch);
    setSchedules(list);
    setLogs(store.addLog("schedule_update", { id, ...patch }, "web"));
    return list;
  }, []);

  const deleteSchedule = useCallback((id) => {
    const list = store.deleteSchedule(id);
    setSchedules(list);
    setLogs(store.addLog("schedule_delete", { id }, "web"));
    return list;
  }, []);

  const markAlertRead = useCallback(
    (id) => setAlerts(store.markAlertRead(id)),
    [],
  );
  const markAllAlertsRead = useCallback(
    () => setAlerts(store.markAllAlertsRead()),
    [],
  );
  const clearAlerts = useCallback(() => setAlerts(store.clearAlerts()), []);
  const clearLogs = useCallback(() => setLogs(store.clearLogs()), []);
  const clearHistory = useCallback(() => {
    lastHistoryRef.current = 0;
    setHistory(store.clearHistory());
  }, []);

  const value = useMemo(
    () => ({
      mqttStatus,
      device,
      history,
      alerts,
      logs,
      schedules,
      settings,
      simulation: !!settings.simulation,
      latencies,
      latencyTest,
      latencyTests,
      testSessions,
      activeSession,
      refreshPending,
      lastRefreshAt,
      sendCommand,
      requestRefresh,
      runLatencyTest,
      clearLatencies,
      clearLatencyTests,
      startTestSession,
      stopTestSession,
      deleteTestSession,
      clearTestSessions,
      updateSettings,
      setSimulation,
      addSchedule,
      updateSchedule,
      deleteSchedule,
      markAlertRead,
      markAllAlertsRead,
      clearAlerts,
      clearLogs,
      clearHistory,
    }),
    [
      mqttStatus,
      device,
      history,
      alerts,
      logs,
      schedules,
      settings,
      latencies,
      latencyTest,
      latencyTests,
      testSessions,
      activeSession,
      refreshPending,
      lastRefreshAt,
      sendCommand,
      requestRefresh,
      runLatencyTest,
      clearLatencies,
      clearLatencyTests,
      startTestSession,
      stopTestSession,
      deleteTestSession,
      clearTestSessions,
      updateSettings,
      setSimulation,
      addSchedule,
      updateSchedule,
      deleteSchedule,
      markAlertRead,
      markAllAlertsRead,
      clearAlerts,
      clearLogs,
      clearHistory,
    ],
  );

  return <CoopContext.Provider value={value}>{children}</CoopContext.Provider>;
}
