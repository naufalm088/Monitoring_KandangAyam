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
import { useToast } from "../components/toastContext";
import ExportButtons from "../components/ExportButtons";
import RefreshButton from "../components/RefreshButton";
import Icon from "../components/Icon";
import { downsample, stats, timeLabel } from "../lib/metrics";
import {
  HISTORY_HEADERS,
  downloadCsv,
  downloadPdf,
  historyRows,
  makeFilename,
} from "../lib/export";

export default function Riwayat() {
  const { history, clearHistory, device } = useCoop();
  const { toast } = useToast();
  const [hours, setHours] = useState(24);

  const rows = useMemo(() => {
    if (history.length === 0) return [];
    const latest = history[history.length - 1].created_at;
    const from = latest - hours * 60 * 60 * 1000;
    return history.filter((row) => row.created_at >= from);
  }, [history, hours]);

  const data = useMemo(
    () =>
      downsample(rows, 320).map((row) => ({
        ...row,
        time: timeLabel(row.created_at, true),
      })),
    [rows],
  );

  const temp = useMemo(
    () => stats(rows.map((row) => row.temperature)),
    [rows],
  );
  const hum = useMemo(() => stats(rows.map((row) => row.humidity)), [rows]);

  function exportCsv() {
    if (!rows.length) return false;
    return downloadCsv({
      filename: makeFilename("riwayat", "csv", device?.device_id),
      headers: HISTORY_HEADERS,
      rows: historyRows(rows),
    });
  }

  async function exportPdf() {
    if (!rows.length) return false;
    return downloadPdf({
      filename: makeFilename("riwayat", "pdf", device?.device_id),
      title: "Laporan Riwayat Kandang Ayam",
      subtitle: `${device?.device_id || "kandang-01"} - ${hours} jam terakhir - dibuat ${new Date().toLocaleString("id-ID")}`,
      summary: [
        ["Rentang", `${hours} jam`],
        ["Jumlah sampel", String(rows.length)],
        ["Suhu rata-rata", temp.avg == null ? "--" : `${temp.avg} C`],
        [
          "Suhu min / max",
          temp.min == null ? "--" : `${temp.min} / ${temp.max} C`,
        ],
        [
          "Kelembapan rata-rata",
          hum.avg == null ? "--" : `${hum.avg} %`,
        ],
        [
          "Kelembapan min / max",
          hum.min == null ? "--" : `${hum.min} / ${hum.max} %`,
        ],
      ],
      sections: [
        {
          title: "Sampel Riwayat",
          headers: HISTORY_HEADERS,
          rows: historyRows(rows).slice(-500),
        },
      ],
    });
  }

  function handleClear() {
    if (!window.confirm("Hapus semua riwayat di browser ini?")) return;
    clearHistory();
    toast("Riwayat berhasil dihapus.", "success");
  }

  return (
    <div className="stack">
      <section className="card hero-main">
        <p className="eyebrow">Riwayat &amp; Grafik</p>
        <h3>Data Historis Kandang</h3>
        <p className="muted">
          Riwayat disimpan di browser ini (localStorage), sampel setiap 10
          detik, maksimal 5000 titik atau sekitar 14 jam data penuh.
        </p>
        <div className="actions">
          <RefreshButton label />
          {[6, 24, 72, 168].map((value) => (
            <button
              key={value}
              type="button"
              className={hours === value ? "btn selected" : "btn"}
              onClick={() => setHours(value)}
            >
              {value < 24 ? `${value} Jam` : `${value / 24} Hari`}
            </button>
          ))}
          <ExportButtons
            onCsv={exportCsv}
            onPdf={exportPdf}
            disabled={rows.length === 0}
          />
          <button type="button" className="btn off" onClick={handleClear}>
            <Icon name="trash" size={16} />
            Hapus Riwayat
          </button>
        </div>
      </section>

      <section className="metric-grid">
        <div className="metric-card card-photo photo-bg-3">
          <p className="metric-label">Sampel</p>
          <div className="metric-value">{rows.length}</div>
          <p className="metric-meta">Data pada rentang {hours} jam</p>
        </div>
        <div className="metric-card card-photo photo-bg-4">
          <p className="metric-label">Suhu rata-rata</p>
          <div className="metric-value">
            {temp.avg ?? "--"}
            <small>°C</small>
          </div>
          <p className="metric-meta">
            Min {temp.min ?? "--"} / Max {temp.max ?? "--"} °C
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Kelembapan rata-rata</p>
          <div className="metric-value">
            {hum.avg ?? "--"}
            <small>%</small>
          </div>
          <p className="metric-meta">
            Min {hum.min ?? "--"} / Max {hum.max ?? "--"} %
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Standar deviasi</p>
          <div className="metric-value">
            {temp.stddev ?? "--"}
            <small>°C</small>
          </div>
          <p className="metric-meta">
            Kelembapan: {hum.stddev ?? "--"} %
          </p>
        </div>
      </section>

      <section className="grid2">
        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Grafik Suhu</p>
              <p className="chart-sub">Satuan derajat Celsius</p>
            </div>
            <Icon name="thermometer" size={18} />
          </div>
          {data.length === 0 ? (
            <div className="empty">Belum ada data pada rentang ini.</div>
          ) : (
            <div className="chart-box">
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
          )}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Grafik Kelembapan</p>
              <p className="chart-sub">Satuan persen</p>
            </div>
            <Icon name="droplets" size={18} />
          </div>
          {data.length === 0 ? (
            <div className="empty">Belum ada data pada rentang ini.</div>
          ) : (
            <div className="chart-box">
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
          )}
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <p className="label">Sampel Terakhir</p>
          <span className="muted small">
            Ditampilkan 20 sampel terbaru
          </span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Suhu</th>
                <th>Kelembapan</th>
                <th>Kipas</th>
                <th>Mode</th>
                <th>Sensor</th>
                <th>RSSI</th>
              </tr>
            </thead>
            <tbody>
              {data
                .slice(-20)
                .reverse()
                .map((row) => (
                  <tr key={row.id}>
                    <td>{row.time}</td>
                    <td>{row.temperature ?? "--"}°C</td>
                    <td>{row.humidity ?? "--"}%</td>
                    <td>{row.fanOn ? "ON" : "OFF"}</td>
                    <td>{row.autoMode ? "Auto" : "Manual"}</td>
                    <td>{row.sensorOk === false ? "Error" : "OK"}</td>
                    <td>{row.rssi ?? "--"} dBm</td>
                  </tr>
                ))}
              {data.length === 0 && (
                <tr>
                  <td colSpan="7" className="muted small">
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
