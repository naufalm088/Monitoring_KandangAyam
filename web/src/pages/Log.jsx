import { useMemo, useState } from "react";
import { useCoop } from "../context/useCoop";
import { useToast } from "../components/toastContext";
import ExportButtons from "../components/ExportButtons";
import Icon from "../components/Icon";
import {
  LOG_HEADERS,
  downloadCsv,
  downloadPdf,
  logRows,
  makeFilename,
} from "../lib/export";

export default function Log() {
  const { logs, device, clearLogs } = useCoop();
  const { toast } = useToast();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return logs;
    return logs.filter((log) =>
      JSON.stringify(log).toLowerCase().includes(needle),
    );
  }, [logs, query]);

  function exportCsv() {
    if (!filtered.length) return false;
    return downloadCsv({
      filename: makeFilename("log", "csv", device?.device_id),
      headers: LOG_HEADERS,
      rows: logRows(filtered),
    });
  }

  async function exportPdf() {
    if (!filtered.length) return false;
    return downloadPdf({
      filename: makeFilename("log", "pdf", device?.device_id),
      title: "Laporan Log Aktivitas",
      subtitle: `${device?.device_id || "kandang-01"} - dibuat ${new Date().toLocaleString("id-ID")}`,
      summary: [
        ["Total log", String(logs.length)],
        ["Ditampilkan", String(filtered.length)],
        ["Filter", query.trim() || "tidak ada"],
      ],
      sections: [
        {
          title: "Log Aktivitas",
          headers: LOG_HEADERS,
          rows: logRows(filtered).slice(-500),
        },
      ],
    });
  }

  function handleClear() {
    if (!window.confirm("Hapus semua log aktivitas?")) return;
    clearLogs();
    toast("Log aktivitas berhasil dihapus.", "success");
  }

  return (
    <div className="stack">
      <section className="card hero-main">
        <p className="eyebrow">Log Aktivitas</p>
        <h3>Audit Sistem</h3>
        <p className="muted">
          Mencatat perintah, alert, status device, dan perubahan
          jadwal/pengaturan di browser ini.
        </p>
        <div className="actions">
          <ExportButtons
            onCsv={exportCsv}
            onPdf={exportPdf}
            disabled={filtered.length === 0}
          />
          <button type="button" className="btn off" onClick={handleClear}>
            <Icon name="trash" size={16} />
            Hapus Log
          </button>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <p className="label">Pencarian Log</p>
          <span className="muted small">
            {filtered.length} dari {logs.length} log
          </span>
        </div>
        <label className="field">
          Cari aksi, sumber, atau detail
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Contoh: command_sent atau mqtt"
          />
        </label>
      </section>

      <section className="card">
        <div className="list">
          {filtered.map((log) => (
            <div key={log.id} className="list-item">
              <div>
                <div className="pill-row">
                  <span className="badge">{log.action}</span>
                  <span className="muted small">{log.source}</span>
                </div>
                <pre className="log-pre">
                  {JSON.stringify(log.detail || {}, null, 2)}
                </pre>
                <p className="muted small">
                  {new Date(log.created_at).toLocaleString("id-ID")}
                </p>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="muted small">
              {logs.length === 0
                ? "Belum ada log."
                : "Tidak ada log yang cocok dengan pencarian."}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
