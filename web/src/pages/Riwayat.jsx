import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCoop } from "../context/useCoop";

export default function Riwayat() {
  const { history, clearHistory } = useCoop();
  const [hours, setHours] = useState(24);

  const rows = useMemo(() => {
    if (history.length === 0) return [];
    const latest = history[history.length - 1].created_at;
    const from = latest - hours * 60 * 60 * 1000;
    return history.filter((r) => r.created_at >= from);
  }, [history, hours]);

  const data = useMemo(
    () =>
      rows.map((r) => ({
        ...r,
        time: new Date(r.created_at).toLocaleString("id-ID", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }),
      })),
    [rows],
  );

  return (
    <div className="stack">
      <section className="card hero-main">
        <p className="eyebrow">Riwayat &amp; Grafik</p>
        <h3>Data Historis Kandang</h3>
        <p className="muted">
          Riwayat disimpan di browser ini (localStorage), sampel setiap 1
          menit, maksimal 2000 titik.
        </p>
        <div className="actions">
          {[6, 24, 72, 168].map((h) => (
            <button
              key={h}
              className={hours === h ? "btn selected" : "btn"}
              onClick={() => setHours(h)}
            >
              {h < 24 ? `${h} Jam` : `${h / 24} Hari`}
            </button>
          ))}
          <button className="btn off" onClick={clearHistory}>
            Hapus Riwayat
          </button>
        </div>
      </section>

      <section className="card">
        <p className="label">Grafik Suhu (°C)</p>
        <div style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#24324a" />
              <XAxis dataKey="time" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="temperature"
                stroke="#68a7ff"
                dot={false}
                strokeWidth={2}
                name="Suhu °C"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card">
        <p className="label">Grafik Kelembapan (%)</p>
        <div style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#24324a" />
              <XAxis dataKey="time" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="humidity"
                stroke="#42d392"
                dot={false}
                strokeWidth={2}
                name="Kelembapan %"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card">
        <p className="label">Sampel Terakhir</p>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Suhu</th>
                <th>Kelembapan</th>
                <th>Kipas</th>
                <th>Mode</th>
              </tr>
            </thead>
            <tbody>
              {data
                .slice(-20)
                .reverse()
                .map((r) => (
                  <tr key={r.id}>
                    <td>{r.time}</td>
                    <td>{r.temperature ?? "--"}°C</td>
                    <td>{r.humidity ?? "--"}%</td>
                    <td>{r.fanOn ? "ON" : "OFF"}</td>
                    <td>{r.autoMode ? "Auto" : "Manual"}</td>
                  </tr>
                ))}
              {data.length === 0 && (
                <tr>
                  <td colSpan="5" className="muted small">
                    Belum ada data history. Pastikan ESP32 online atau aktifkan
                    mode simulasi di Dashboard.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
