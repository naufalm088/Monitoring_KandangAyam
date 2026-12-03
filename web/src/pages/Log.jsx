import { useCoop } from "../context/useCoop";

export default function Log() {
  const { logs, clearLogs } = useCoop();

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
          <button className="btn off" onClick={clearLogs}>
            Hapus Log
          </button>
        </div>
      </section>

      <section className="card">
        <div className="list">
          {logs.map((l) => (
            <div key={l.id} className="list-item">
              <div>
                <div className="pill-row">
                  <span className="badge">{l.action}</span>
                  <span className="muted small">{l.source}</span>
                </div>
                <pre className="log-pre">
                  {JSON.stringify(l.detail || {}, null, 2)}
                </pre>
                <p className="muted small">
                  {new Date(l.created_at).toLocaleString("id-ID")}
                </p>
              </div>
            </div>
          ))}
          {logs.length === 0 && (
            <p className="muted small">Belum ada log.</p>
          )}
        </div>
      </section>
    </div>
  );
}
