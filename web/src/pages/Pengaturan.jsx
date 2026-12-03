import { useState } from "react";
import { Link } from "react-router-dom";
import { useCoop } from "../context/useCoop";
import { useToast } from "../components/toastContext";
import Icon from "../components/Icon";

export default function Pengaturan() {
  const {
    device,
    settings,
    updateSettings,
    simulation,
    setSimulation,
    mqttStatus,
  } = useCoop();
  const { toast } = useToast();
  const [form, setForm] = useState(settings);

  function save(event) {
    event.preventDefault();
    updateSettings({
      tempHigh: Number(form.tempHigh),
      humHigh: Number(form.humHigh),
      humLow: Number(form.humLow),
      tempOn: Number(form.tempOn),
      tempOff: Number(form.tempOff),
      alertsEnabled: !!form.alertsEnabled,
    });
    toast("Pengaturan tersimpan dan ambang dikirim ke ESP32.", "success");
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
        <div className="actions">
          <Link className="btn" to="/kinerja">
            <Icon name="activity" size={17} />
            Buka Halaman Kinerja
          </Link>
        </div>
      </section>

      <section className="grid2">
        <div className="card card-photo photo-bg-1">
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
          <p className="muted small">
            Tombol refresh dan tes latensi memerlukan firmware terbaru yang
            mendukung perintah status.
          </p>
        </div>

        <form className="card stack" onSubmit={save}>
          <p className="label">Ambang Alert</p>
          <label className="field">
            Suhu tinggi (°C)
            <input
              type="number"
              step="0.1"
              value={form.tempHigh}
              onChange={(event) =>
                setForm({ ...form, tempHigh: event.target.value })
              }
            />
          </label>
          <label className="field">
            Kelembapan tinggi (%)
            <input
              type="number"
              step="0.1"
              value={form.humHigh}
              onChange={(event) =>
                setForm({ ...form, humHigh: event.target.value })
              }
            />
          </label>
          <label className="field">
            Kelembapan rendah (%)
            <input
              type="number"
              step="0.1"
              value={form.humLow}
              onChange={(event) =>
                setForm({ ...form, humLow: event.target.value })
              }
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
              onChange={(event) =>
                setForm({ ...form, tempOn: event.target.value })
              }
            />
          </label>
          <label className="field">
            Kipas OFF saat suhu ≤ (°C)
            <input
              type="number"
              step="0.1"
              value={form.tempOff}
              onChange={(event) =>
                setForm({ ...form, tempOff: event.target.value })
              }
            />
          </label>

          <label className="check-row">
            <input
              type="checkbox"
              checked={!!form.alertsEnabled}
              onChange={(event) =>
                setForm({ ...form, alertsEnabled: event.target.checked })
              }
            />
            Aktifkan alert
          </label>

          <div className="actions">
            <button className="btn primary" type="submit">
              <Icon name="check" size={16} />
              Simpan
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
