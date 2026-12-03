import { useState } from "react";
import { useCoop } from "../context/useCoop";
import { useToast } from "../components/toastContext";
import ExportButtons from "../components/ExportButtons";
import Icon from "../components/Icon";
import {
  ALERT_HEADERS,
  alertRows,
  downloadCsv,
  downloadPdf,
  makeFilename,
} from "../lib/export";

export default function Alert() {
  const {
    alerts,
    device,
    settings,
    updateSettings,
    markAlertRead,
    markAllAlertsRead,
    clearAlerts,
  } = useCoop();
  const { toast } = useToast();
  const [form, setForm] = useState(settings);

  function save(event) {
    event.preventDefault();
    updateSettings({
      tempHigh: Number(form.tempHigh),
      humHigh: Number(form.humHigh),
      humLow: Number(form.humLow),
      alertsEnabled: !!form.alertsEnabled,
    });
    toast("Pengaturan alert disimpan.", "success");
  }

  function exportCsv() {
    if (!alerts.length) return false;
    return downloadCsv({
      filename: makeFilename("alert", "csv", device?.device_id),
      headers: ALERT_HEADERS,
      rows: alertRows(alerts),
    });
  }

  async function exportPdf() {
    if (!alerts.length) return false;
    return downloadPdf({
      filename: makeFilename("alert", "pdf", device?.device_id),
      title: "Laporan Alert Kandang Ayam",
      subtitle: `${device?.device_id || "kandang-01"} - dibuat ${new Date().toLocaleString("id-ID")}`,
      summary: [
        ["Total alert", String(alerts.length)],
        ["Belum dibaca", String(alerts.filter((item) => !item.read).length)],
      ],
      sections: [
        {
          title: "Daftar Alert",
          headers: ALERT_HEADERS,
          rows: alertRows(alerts).slice(-500),
        },
      ],
    });
  }

  function handleClear() {
    if (!window.confirm("Hapus semua alert di browser ini?")) return;
    clearAlerts();
    toast("Semua alert dihapus.", "success");
  }

  function handleMarkAll() {
    markAllAlertsRead();
    toast("Semua alert ditandai sudah dibaca.", "success");
  }

  function handleMarkOne(id) {
    markAlertRead(id);
    toast("Alert ditandai sudah dibaca.", "success");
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
        <div className="actions">
          <ExportButtons
            onCsv={exportCsv}
            onPdf={exportPdf}
            disabled={alerts.length === 0}
          />
        </div>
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
              Simpan Ambang
            </button>
          </div>
        </form>

        <div className="card">
          <div className="section-head">
            <p className="label">Ringkasan</p>
            <button type="button" className="btn" onClick={handleMarkAll}>
              <Icon name="check" size={16} />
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
              <strong>{alerts.filter((item) => !item.read).length}</strong>
            </div>
          </div>
          <div className="actions">
            <button type="button" className="btn off" onClick={handleClear}>
              <Icon name="trash" size={16} />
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
          {alerts.map((item) => (
            <div key={item.id} className="list-item">
              <div>
                <div className="pill-row">
                  <span className={`badge ${item.read ? "" : "warn"}`}>
                    {item.type}
                  </span>
                  {!item.read && <span className="badge danger">baru</span>}
                </div>
                <p>{item.message}</p>
                <p className="muted small">
                  {new Date(item.created_at).toLocaleString("id-ID")}
                  {item.value != null ? ` - nilai: ${item.value}` : ""}
                </p>
              </div>
              {!item.read && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => handleMarkOne(item.id)}
                >
                  <Icon name="check" size={15} />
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
