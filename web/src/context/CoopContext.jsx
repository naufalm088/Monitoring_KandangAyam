import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import mqtt from "mqtt";
import { DEVICE_ID, MQTT_URL, TOPIC_BASE, TOPICS } from "../lib/config";
import * as store from "../lib/store";
import { CoopContext } from "./coopContextStore";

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

  const settingsRef = useRef(settings);
  const simulationRef = useRef(!!settings.simulation);
  const schedulesRef = useRef(schedules);
  const deviceRef = useRef(device);
  const wasOnlineRef = useRef(!!device.online);
  const lastHistoryRef = useRef(0);
  const alertCooldownRef = useRef({});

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

      if (now - lastHistoryRef.current >= 60000) {
        lastHistoryRef.current = now;
        setHistory(
          store.appendHistory({
            id: now,
            created_at: now,
            temperature: next.temperature,
            humidity: next.humidity,
            fanOn: next.fanOn,
            autoMode: next.autoMode,
          }),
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
    [pushAlert],
  );

  const applyStatus = useCallback(
    (payload) => {
      const now = Date.now();
      const online = payload.online !== false;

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
    [pushAlert],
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

  useEffect(() => {
    if (!settings.simulation) return;

    const tick = () => {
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
    };

    tick();
    const timer = setInterval(tick, 5000);
    return () => clearInterval(timer);
  }, [settings.simulation, applyTelemetry]);

  const publish = useCallback((payload) => {
    const client = clientRef.current;
    if (!client || !client.connected) {
      setLogs(store.addLog("command_failed", payload, "web"));
      return false;
    }
    const cmd = {
      ...payload,
      requestId: String(Date.now()),
      source: "web",
      ts: Date.now(),
    };
    client.publish(TOPICS.command, JSON.stringify(cmd), { qos: 1 });
    setLogs(store.addLog("command_sent", cmd, "web"));
    return true;
  }, []);

  const sendCommand = useCallback(
    (payload) => {
      const ok = publish(payload);
      if (ok) {
        setDevice((prev) => ({
          ...prev,
          autoMode: payload.mode
            ? payload.mode === "auto"
            : prev.autoMode,
          fanOn: payload.fan ? payload.fan === "on" : prev.fanOn,
        }));
      }
      return ok;
    },
    [publish],
  );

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
      sendCommand,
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
      sendCommand,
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
