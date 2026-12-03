import { useMemo, useState } from "react";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCoop } from "../context/useCoop";

function fmtTime(ts) {
  if (!ts) return "--";
  return new Date(ts).toLocaleString("id-ID");
}

export default function Dashboard() {
  const {
    device,
    history,
    mqttStatus,
    settings,
    simulation,
    setSimulation,
    sendCommand,
  } = useCoop();
  const [error, setError] = useState("");

  function command(body) {
    setError("");
    const ok = sendCommand(body);
    if (!ok) {
      setError("Perintah gagal: MQTT belum terhubung. Coba lagi sebentar.");
    }
  }

  const chart = useMemo(
    () =>
      history.slice(-60).map((r) => ({
        time: new Date(r.created_at).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        suhu: r.temperature,
        hum: r.humidity,
      })),
    [history],
  );

  const online = !!device?.online;
  const fanOn = !!device?.fanOn;
  const autoMode = !!device?.autoMode;
  const temp = device?.temperature;
  const hum = device?.humidity;
  const mqttOk = mqttStatus === "connected";

  return (
    <div className="stack">
      {simulation && (
        <div className="sim-banner">
          Mode simulasi aktif — data suhu/kelembapan palsu, perintah tidak
          dikirim ke perangkat.
        </div>
      )}

      <section className="hero-grid">
        <div className="card hero-main">
          <p className="eyebrow">Dashboard Utama</p>
          <h3>Kandang Ayam IoT</h3>
          <p className="muted">
            Monitoring realtime dan kontrol kipas kandang via MQTT publik.
          </p>
          <div className="pill-row">
            <div className="status-pill">
              <span className={online ? "dot online" : "dot"} />
              {online ? "ESP32 Online" : "ESP32 Offline"}
            </div>
            <div className="status-pill">
              <span className={mqttOk ? "dot online" : "dot"} />
              {mqttOk ? "MQTT Browser Terhubung" : "MQTT Browser Terputus"}
            </div>
          </div>
          <label className="check-row sim-toggle">
            <input
              type="checkbox"
              checked={simulation}
              onChange={(e) => setSimulation(e.target.checked)}
            />
            Mode simulasi (tanpa hardware)
          </label>
        </div>

        <div className="card stat-card">
          <p className="label">Suhu</p>
          <div className="value">
            {temp == null ? "--" : Number(temp).toFixed(1)}
            <span className="unit">°C</span>
          </div>
          <p className="muted small">
            Auto ON {device?.temp_on ?? settings.tempOn}°C / OFF{" "}
            {device?.temp_off ?? settings.tempOff}°C
          </p>
        </div>

        <div className="card stat-card">
          <p className="label">Kelembapan</p>
          <div className="value">
            {hum == null ? "--" : Number(hum).toFixed(1)}
            <span className="unit">%</span>
          </div>
          <p className="muted small">
            Sensor: {device?.sensorOk ? "Normal" : "Error"}
          </p>
        </div>
      </section>

      <section className="grid2">
        <div className="card">
          <p className="label">Kontrol Kipas</p>
          <div className="fan-status">
            <span className={fanOn ? "dot online" : "dot"} />
            <strong>{fanOn ? "KIPAS MENYALA" : "KIPAS MATI"}</strong>
          </div>
          <p className="muted small">
            Mode: {autoMode ? "Otomatis" : "Manual"}
          </p>
          <div className="actions">
            <button
              className={autoMode ? "btn selected" : "btn"}
              onClick={() => command({ mode: "auto" })}
            >
              Mode Otomatis
            </button>
            <button
              className={!autoMode ? "btn selected" : "btn"}
              onClick={() => command({ mode: "manual" })}
            >
              Mode Manual
            </button>
          </div>
          <div className="actions">
            <button
              className="btn on"
              disabled={autoMode}
              onClick={() => command({ mode: "manual", fan: "on" })}
            >
              Nyalakan
            </button>
            <button
              className="btn off"
              disabled={autoMode}
              onClick={() => command({ mode: "manual", fan: "off" })}
            >
              Matikan
            </button>
          </div>
          {autoMode && (
            <p className="muted small">
              Tombol ON/OFF dinonaktifkan saat mode otomatis.
            </p>
          )}
          {error && <p className="error">{error}</p>}
        </div>

        <div className="card">
          <p className="label">Info Device</p>
          <div className="info-list">
            <div>
              <span className="muted small">Device ID</span>
              <strong>{device?.device_id || "kandang-01"}</strong>
            </div>
            <div>
              <span className="muted small">IP ESP32</span>
              <strong>{device?.wifi_ip || "--"}</strong>
            </div>
            <div>
              <span className="muted small">RSSI</span>
              <strong>{device?.rssi ?? "--"} dBm</strong>
            </div>
            <div>
              <span className="muted small">Last Seen</span>
              <strong>{fmtTime(device?.last_seen)}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <p className="label">Tren 6 Jam Terakhir</p>
          <span className="muted small">
            Sumber: riwayat lokal browser (sampel 1 menit)
          </span>
        </div>
        <div style={{ width: "100%", height: 280 }}>
          <ResponsiveContainer>
            <LineChart data={chart}>
              <XAxis dataKey="time" stroke="#7e93ad" fontSize={12} />
              <YAxis stroke="#7e93ad" fontSize={12} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="suhu"
                stroke="#68a7ff"
                strokeWidth={2.5}
                dot={false}
                name="Suhu °C"
              />
              <Line
                type="monotone"
                dataKey="hum"
                stroke="#42d392"
                strokeWidth={2.5}
                dot={false}
                name="Kelembapan %"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
