import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCoop } from "../context/useCoop";
import { useToast } from "../components/toastContext";
import RefreshButton from "../components/RefreshButton";
import Icon from "../components/Icon";
import { downsample, filterRowsByRange, timeLabel } from "../lib/metrics";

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
  const { toast } = useToast();
  const [busy, setBusy] = useState("");

  function command(body, key) {
    if (busy) return;
    setBusy(key);
    const ok = sendCommand(body);
    if (!ok) {
      toast("Perintah gagal: MQTT belum terhubung.", "error");
    } else {
      toast("Perintah dikirim ke ESP32.", "success");
    }
    setTimeout(() => setBusy(""), 1000);
  }

  const chart = useMemo(
    () =>
      downsample(filterRowsByRange(history, "6h"), 180).map((row) => ({
        time: timeLabel(row.created_at),
        suhu: row.temperature,
        hum: row.humidity,
      })),
    [history],
  );

  const online = !!device?.online;
  const fanOn = !!device?.fanOn;
  const autoMode = !!device?.autoMode;
  const temp = device?.temperature;
  const hum = device?.humidity;
  const mqttOk = mqttStatus === "connected";
  const tempOn = device?.temp_on ?? settings.tempOn;
  const tempOff = device?.temp_off ?? settings.tempOff;

  return (
    <div className="stack">
      {simulation && (
        <div className="sim-banner">
          Mode simulasi aktif - data suhu/kelembapan palsu, perintah tidak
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
              <Icon name="wifi" size={15} />
              {online ? "ESP32 Online" : "ESP32 Offline"}
            </div>
            <div className="status-pill">
              <span className={mqttOk ? "dot online" : "dot"} />
              <Icon name="activity" size={15} />
              {mqttOk ? "MQTT Browser Terhubung" : "MQTT Browser Terputus"}
            </div>
          </div>
          <div className="actions">
            <RefreshButton label />
            <Link className="btn" to="/kinerja">
              <Icon name="activity" size={17} />
              Lihat Kinerja
            </Link>
          </div>
          <label className="check-row sim-toggle">
            <input
              type="checkbox"
              checked={simulation}
              onChange={(event) => {
                setSimulation(event.target.checked);
                toast(
                  event.target.checked
                    ? "Mode simulasi aktif."
                    : "Mode simulasi nonaktif.",
                  "info",
                );
              }}
            />
            Mode simulasi (tanpa hardware)
          </label>
        </div>

        <div className="card stat-card card-photo photo-bg-1">
          <p className="label">
            <Icon name="thermometer" size={16} />
            Suhu
          </p>
          <div className="value">
            {temp == null ? "--" : Number(temp).toFixed(1)}
            <span className="unit">A�C</span>
          </div>
          <p className="muted small">
            Auto ON {tempOn}A�C / OFF {tempOff}A�C
          </p>
        </div>

        <div className="card stat-card card-photo photo-bg-2">
          <p className="label">
            <Icon name="droplets" size={16} />
            Kelembapan
          </p>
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
            <Icon name="fan" size={18} />
            <span className={fanOn ? "dot online" : "dot"} />
            <strong>{fanOn ? "KIPAS MENYALA" : "KIPAS MATI"}</strong>
          </div>
          <p className="muted small">
            Mode: {autoMode ? "Otomatis" : "Manual"}
          </p>
          <div className="actions">
            <button
              type="button"
              className={autoMode ? "btn selected" : "btn"}
              onClick={() => command({ mode: "auto" }, "auto")}
              disabled={!!busy}
              aria-busy={busy === "auto"}
            >
              <Icon name="activity" size={16} />
              Mode Otomatis
            </button>
            <button
              type="button"
              className={!autoMode ? "btn selected" : "btn"}
              onClick={() => command({ mode: "manual" }, "manual")}
              disabled={!!busy}
              aria-busy={busy === "manual"}
            >
              <Icon name="settings" size={16} />
              Mode Manual
            </button>
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn on"
              disabled={autoMode || !!busy}
              onClick={() => command({ mode: "manual", fan: "on" }, "on")}
              aria-busy={busy === "on"}
            >
              <Icon name="fan" size={16} />
              Nyalakan
            </button>
            <button
              type="button"
              className="btn off"
              disabled={autoMode || !!busy}
              onClick={() => command({ mode: "manual", fan: "off" }, "off")}
              aria-busy={busy === "off"}
            >
              <Icon name="stop" size={16} />
              Matikan
            </button>
          </div>
          {autoMode && (
            <p className="muted small">
              Tombol ON/OFF dinonaktifkan saat mode otomatis.
            </p>
          )}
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
            Sampel 10 detik, ditampilkan maksimal 180 titik
          </span>
        </div>
        {chart.length === 0 ? (
          <div className="empty">
            Belum ada data history. Pastikan ESP32 online atau aktifkan mode
            simulasi.
          </div>
        ) : (
          <div style={{ width: "100%", height: 300 }}>
            <ResponsiveContainer>
              <LineChart data={chart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#24324a" />
                <XAxis dataKey="time" stroke="#7e93ad" fontSize={12} />
                <YAxis
                  yAxisId="left"
                  stroke="#7e93ad"
                  fontSize={12}
                  domain={["auto", "auto"]}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#7e93ad"
                  fontSize={12}
                  domain={["auto", "auto"]}
                />
                <Tooltip
                  contentStyle={{
                    background: "#0d1727",
                    border: "1px solid #263a56",
                    borderRadius: 10,
                    color: "#eff5ff",
                  }}
                />
                <Legend />
                <ReferenceLine
                  y={Number(tempOn)}
                  yAxisId="left"
                  stroke="#ffb454"
                  strokeDasharray="4 4"
                  label={{ value: "ON", fill: "#ffb454", fontSize: 10 }}
                />
                <ReferenceLine
                  y={Number(tempOff)}
                  yAxisId="left"
                  stroke="#42d392"
                  strokeDasharray="4 4"
                  label={{ value: "OFF", fill: "#42d392", fontSize: 10 }}
                />
                <Line
                  type="monotone"
                  dataKey="suhu"
                  yAxisId="left"
                  stroke="#68a7ff"
                  strokeWidth={2.5}
                  dot={false}
                  name="Suhu °C"
                />
                <Line
                  type="monotone"
                  dataKey="hum"
                  yAxisId="right"
                  stroke="#42d392"
                  strokeWidth={2.5}
                  dot={false}
                  name="Kelembapan %"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
