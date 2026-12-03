import { useState } from "react";
import { useCoop } from "../context/useCoop";

export default function Alert() {
  const {
    alerts,
    settings,
    updateSettings,
    markAlertRead,
    markAllAlertsRead,
    clearAlerts,
  } = useCoop();
  const [form, setForm] = useState(settings);
  const [msg, setMsg] = useState("");

  function save(e) {
    e.preventDefault();
    updateSettings({
      tempHigh: Number(form.tempHigh),
      humHigh: Number(form.humHigh),
      humLow: Number(form.humLow),
      alertsEnabled: !!form.alertsEnabled,
    });
    setMsg("Pengaturan alert disimpan.");
    setTimeout(() => setMsg(""), 2000);
  }

  return (
    <div className="stack">
      <section className="card hero-main">
        <p className="eyebrow">Alert &amp; Ambang</p>
        <h3>Peringatan Kandang</h3>
        <p className="muted">
          Alert suhu tinggi, kelembapan di luar batas, sensor error, dan device
          offline disimpan di browser ini.
        </p>
      </section>

      <section className="grid2">
        <form className="card stack" onSubmit={save}>
          <p className="label">Ambang Peringatan</p>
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
              Simpan Ambang
            </button>
            {msg && <span className="muted small">{msg}</span>}
          </div>
        </form>

        <div className="card">
          <div className="section-head">
            <p className="label">Ringkasan</p>
            <button className="btn" onClick={markAllAlertsRead}>
              Tandai Semua Dibaca
            </button>
          </div>
          <div className="info-list">
            <div>
              <span className="muted small">Total alert</span>
              <strong>{alerts.length}</strong>
            </div>
            <div>
              <span className="muted small">Belum dibaca</span>
              <strong>{alerts.filter((a) => !a.read).length}</strong>
            </div>
          </div>
          <div className="actions">
            <button className="btn off" onClick={clearAlerts}>
              Hapus Semua Alert
            </button>
          </div>
          <p className="muted small">
            Alert yang sama dibatasi tiap 5 menit agar tidak spam.
          </p>
        </div>
      </section>

      <section className="card">
        <p className="label">Daftar Alert</p>
        <div className="list">
          {alerts.map((a) => (
            <div key={a.id} className="list-item">
              <div>
                <div className="pill-row">
                  <span className={`badge ${a.read ? "" : "warn"}`}>
                    {a.type}
                  </span>
                  {!a.read && <span className="badge danger">baru</span>}
                </div>
                <p>{a.message}</p>
                <p className="muted small">
                  {new Date(a.created_at).toLocaleString("id-ID")}
                  {a.value != null ? ` • nilai: ${a.value}` : ""}
                </p>
              </div>
              {!a.read && (
                <button className="btn" onClick={() => markAlertRead(a.id)}>
                  Tandai baca
                </button>
              )}
            </div>
          ))}
          {alerts.length === 0 && (
            <p className="muted small">Belum ada alert.</p>
          )}
        </div>
      </section>
    </div>
  );
}
