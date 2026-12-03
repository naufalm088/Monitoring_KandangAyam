import { useState } from "react";
import { useCoop } from "../context/useCoop";

export default function Pengaturan() {
  const {
    device,
    settings,
    updateSettings,
    simulation,
    setSimulation,
    mqttStatus,
  } = useCoop();
  const [form, setForm] = useState(settings);
  const [msg, setMsg] = useState("");

  function save(e) {
    e.preventDefault();
    updateSettings({
      tempHigh: Number(form.tempHigh),
      humHigh: Number(form.humHigh),
      humLow: Number(form.humLow),
      tempOn: Number(form.tempOn),
      tempOff: Number(form.tempOff),
      alertsEnabled: !!form.alertsEnabled,
    });
    setMsg("Pengaturan tersimpan dan ambang dikirim ke ESP32.");
    setTimeout(() => setMsg(""), 2500);
  }

  return (
    <div className="stack">
      <section className="card hero-main">
        <p className="eyebrow">Pengaturan</p>
        <h3>Konfigurasi Sistem</h3>
        <p className="muted">
          Atur ambang alert dan ambang auto-mode kipas. Ambang auto dikirim ke
          ESP32 dan disimpan di perangkat, sehingga tetap berlaku saat web
          offline.
        </p>
      </section>

      <section className="grid2">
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
              <span className="muted small">Online</span>
              <strong>{device?.online ? "Ya" : "Tidak"}</strong>
            </div>
            <div>
              <span className="muted small">MQTT</span>
              <strong>{mqttStatus}</strong>
            </div>
            <div>
              <span className="muted small">Auto Firmware</span>
              <strong>
                {device?.temp_on ?? settings.tempOn}°C ON /{" "}
                {device?.temp_off ?? settings.tempOff}°C OFF
              </strong>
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

        <form className="card stack" onSubmit={save}>
          <p className="label">Ambang Alert</p>
          <label className="field">
            Suhu tinggi (°C)
            <input
              type="number"
              step="0.1"
              value={form.tempHigh}
              onChange={(e) =>
                setForm({ ...form, tempHigh: e.target.value })
              }
            />
          </label>
          <label className="field">
            Kelembapan tinggi (%)
            <input
              type="number"
              step="0.1"
              value={form.humHigh}
              onChange={(e) =>
                setForm({ ...form, humHigh: e.target.value })
              }
            />
          </label>
          <label className="field">
            Kelembapan rendah (%)
            <input
              type="number"
              step="0.1"
              value={form.humLow}
              onChange={(e) => setForm({ ...form, humLow: e.target.value })}
            />
          </label>

          <p className="label" style={{ marginTop: 6 }}>
            Ambang Auto Kipas
          </p>
          <label className="field">
            Kipas ON saat suhu ≥ (°C)
            <input
              type="number"
              step="0.1"
              value={form.tempOn}
              onChange={(e) => setForm({ ...form, tempOn: e.target.value })}
            />
          </label>
          <label className="field">
            Kipas OFF saat suhu ≤ (°C)
            <input
              type="number"
              step="0.1"
              value={form.tempOff}
              onChange={(e) => setForm({ ...form, tempOff: e.target.value })}
            />
          </label>

          <label className="check-row">
            <input
              type="checkbox"
              checked={!!form.alertsEnabled}
              onChange={(e) =>
                setForm({ ...form, alertsEnabled: e.target.checked })
              }
            />
            Aktifkan alert
          </label>

          <div className="actions">
            <button className="btn primary" type="submit">
              Simpan
            </button>
            {msg && <span className="muted small">{msg}</span>}
          </div>
        </form>
      </section>
    </div>
  );
}
