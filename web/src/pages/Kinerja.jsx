import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCoop } from "../context/useCoop";
import { useToast } from "../components/toastContext";
import ExportButtons from "../components/ExportButtons";
import RefreshButton from "../components/RefreshButton";
import Icon from "../components/Icon";
import {
  RANGE_OPTIONS,
  buildReport,
  formatDuration,
  timeLabel,
} from "../lib/metrics";
import {
  HISTORY_HEADERS,
  HOURLY_HEADERS,
  LATENCY_TEST_HEADERS,
  downloadCsv,
  downloadPdf,
  historyRows,
  hourlyRows,
  latencyTestRows,
  makeFilename,
} from "../lib/export";

const TOOLTIP_STYLE = {
  background: "#0d1727",
  border: "1px solid #263a56",
  borderRadius: 10,
  color: "#eff5ff",
  fontSize: 12,
};

const GRID_STROKE = "#24324a";

function sessionDuration(session) {
  if (session.duration_ms != null) return formatDuration(session.duration_ms);
  return formatDuration((session.ended_at || Date.now()) - session.started_at);
}

export default function Kinerja() {
  const {
    history,
    alerts,
    latencies,
    latencyTest,
    latencyTests,
    testSessions,
    activeSession,
    device,
    settings,
    simulation,
    startTestSession,
    stopTestSession,
    deleteTestSession,
    clearTestSessions,
    runLatencyTest,
    clearLatencies,
    clearLatencyTests,
  } = useCoop();
  const { toast } = useToast();
  const [rangeKey, setRangeKey] = useState("24h");
  const [sessionName, setSessionName] = useState("");
  const [sessionNotes, setSessionNotes] = useState("");
  const [latencyCount, setLatencyCount] = useState(5);
  const [nowTick, setNowTick] = useState(0);

  const report = useMemo(
    () => buildReport(history, { rangeKey, alerts, latencies }),
    [history, rangeKey, alerts, latencies],
  );

  useEffect(() => {
    if (!activeSession) return undefined;
    const tick = () => setNowTick(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeSession]);

  const latencySeries = useMemo(
    () =>
      latencies
        .filter(
          (entry) =>
            entry.created_at >= report.from && entry.created_at <= report.to,
        )
        .slice(-60)
        .reverse()
        .map((entry) => ({
          time: timeLabel(entry.created_at),
          latency: entry.latency_ms,
          action: entry.action,
        })),
    [latencies, report.from, report.to],
  );

  const activeSamples = activeSession
    ? history.filter((row) => row.created_at >= activeSession.started_at).length
    : 0;
  const tempOn = device?.temp_on ?? settings.tempOn;
  const tempOff = device?.temp_off ?? settings.tempOff;
  const rangeLabel =
    RANGE_OPTIONS.find((option) => option.key === rangeKey)?.label || "24 Jam";

  function exportCsv() {
    if (!report.rows.length) return false;
    return downloadCsv({
      filename: makeFilename("kinerja-sampel", "csv", device?.device_id),
      headers: HISTORY_HEADERS,
      rows: historyRows(report.rows),
    });
  }

  async function exportPdf() {
    if (!report.rows.length) return false;
    const summary = [
      [
        "Periode",
        `${timeLabel(report.from, true)} - ${timeLabel(report.to, true)}`,
      ],
      ["Rentang", rangeLabel],
      ["Jumlah sampel", String(report.rows.length)],
      ["Completeness", `${report.quality.completeness ?? 0}%`],
      [
        "Suhu avg / min / max",
        `${report.temp.avg ?? "--"} / ${report.temp.min ?? "--"} / ${report.temp.max ?? "--"} C`,
      ],
      [
        "Kelembapan avg / min / max",
        `${report.hum.avg ?? "--"} / ${report.hum.min ?? "--"} / ${report.hum.max ?? "--"} %`,
      ],
      [
        "Kipas ON",
        `${report.fan.fanOnPct ?? 0}% (${formatDuration(report.fan.onMs)})`,
      ],
      ["Mode otomatis", `${report.fan.autoPct ?? 0}%`],
      ["Sensor error", String(report.sensorErrors)],
      ["RSSI rata-rata", report.rssi.avg == null ? "--" : `${report.rssi.avg} dBm`],
      [
        "Alert",
        `${report.alertInfo.total} total / ${report.alertInfo.unread} belum dibaca`,
      ],
      [
        "Latensi perintah",
        report.latency.avg == null
          ? "belum ada data"
          : `${report.latency.avg} ms avg / ${report.latency.max} ms max`,
      ],
      ["Korelasi suhu-kelembapan", String(report.correlation)],
    ];
    return downloadPdf({
      filename: makeFilename("kinerja", "pdf", device?.device_id),
      title: "Laporan Uji Kinerja Kandang Ayam",
      subtitle: `${device?.device_id || "kandang-01"} - dibuat ${new Date().toLocaleString("id-ID")}`,
      summary,
      sections: [
        {
          title: "Ringkasan per Jam",
          headers: HOURLY_HEADERS,
          rows: hourlyRows(report.hourly),
        },
        {
          title: "Sampel Terbaru",
          headers: HISTORY_HEADERS,
          rows: historyRows(report.rows.slice(-200)),
        },
        {
          title: "Riwayat Tes Latensi",
          headers: LATENCY_TEST_HEADERS,
          rows: latencyTestRows(latencyTests),
        },
      ],
    });
  }

  function exportHourlyCsv() {
    if (!report.hourly.length) return false;
    return downloadCsv({
      filename: makeFilename("kinerja-per-jam", "csv", device?.device_id),
      headers: HOURLY_HEADERS,
      rows: hourlyRows(report.hourly),
    });
  }

  function exportLatencyCsv() {
    if (!latencyTests.length) return false;
    return downloadCsv({
      filename: makeFilename("tes-latensi", "csv", device?.device_id),
      headers: LATENCY_TEST_HEADERS,
      rows: latencyTestRows(latencyTests),
    });
  }

  function handleStartSession(event) {
    event.preventDefault();
    const result = startTestSession({
      name: sessionName,
      notes: sessionNotes,
    });
    if (!result.ok) {
      toast(result.message, "error");
      return;
    }
    setSessionName("");
    setSessionNotes("");
    toast("Sesi pengujian dimulai. Data akan dihitung sampai sesi dihentikan.", "success");
  }

  function handleStopSession() {
    const result = stopTestSession();
    if (!result.ok) {
      toast(result.message, "error");
      return;
    }
    toast(
      `Sesi "${result.session.name}" disimpan dengan ${result.session.summary.samples} sampel.`,
      "success",
    );
  }

  function handleDeleteSession(session) {
    if (!window.confirm(`Hapus sesi "${session.name}"?`)) return;
    deleteTestSession(session.id);
    toast("Sesi pengujian dihapus.", "success");
  }

  function handleClearSessions() {
    if (!window.confirm("Hapus semua sesi pengujian?")) return;
    clearTestSessions();
    toast("Semua sesi pengujian dihapus.", "success");
  }

  function handleLatencyTest() {
    const result = runLatencyTest(Number(latencyCount));
    if (!result.ok) {
      toast(result.message, "error");
      return;
    }
    toast(`Tes latensi dimulai (${latencyCount} permintaan).`, "info");
  }

  function handleClearLatency() {
    if (!window.confirm("Hapus semua data latensi dan riwayat tes?")) return;
    clearLatencies();
    clearLatencyTests();
    toast("Data latensi dihapus.", "success");
  }

  return (
    <div className="stack">
      <section className="card hero-main">
        <div className="toolbar">
          <div>
            <p className="eyebrow">Uji Kinerja</p>
            <h3>Analisis Data Pengujian</h3>
            <p className="muted">
              Ringkasan performa sensor, kipas, koneksi, alert, dan latensi
              perintah pada rentang waktu yang dipilih.
            </p>
          </div>
          <div className="toolbar-group">
            <RefreshButton label />
            <ExportButtons
              onCsv={exportCsv}
              onPdf={exportPdf}
              disabled={report.rows.length === 0}
              csvLabel="CSV Sampel"
            />
          </div>
        </div>
        <div className="range-tabs" style={{ marginTop: 16 }}>
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={rangeKey === option.key ? "btn selected" : "btn"}
              onClick={() => setRangeKey(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="muted small">
          Riwayat memakai sampel 10 detik dengan maksimal 5000 titik. Rentang
          panjang akan menampilkan data yang tersedia.
        </p>
      </section>

      {activeSession ? (
        <div className="session-banner">
          <div className="session-info">
            <strong>{activeSession.name}</strong>
            <span>
              Mulai {new Date(activeSession.started_at).toLocaleString("id-ID")}{" "}
              - durasi{" "}
              {formatDuration((nowTick || activeSession.started_at) - activeSession.started_at)} -{" "}
              {activeSamples} sampel
            </span>
            {activeSession.notes ? <span>{activeSession.notes}</span> : null}
          </div>
          <button type="button" className="btn off" onClick={handleStopSession}>
            <Icon name="stop" size={16} />
            Stop &amp; Simpan
          </button>
        </div>
      ) : (
        <section className="card">
          <p className="label">Mulai Sesi Pengujian</p>
          <form className="grid2" onSubmit={handleStartSession}>
            <label className="field">
              Nama sesi
              <input
                value={sessionName}
                onChange={(event) => setSessionName(event.target.value)}
                placeholder="Contoh: Uji kipas 24 jam"
              />
            </label>
            <label className="field">
              Catatan
              <input
                value={sessionNotes}
                onChange={(event) => setSessionNotes(event.target.value)}
                placeholder="Opsional"
              />
            </label>
            <div className="actions" style={{ marginTop: 0 }}>
              <button className="btn primary" type="submit">
                <Icon name="play" size={16} />
                Mulai Sesi
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="metric-grid">
        <div className="metric-card">
          <p className="metric-label">Sampel</p>
          <div className="metric-value">{report.rows.length}</div>
          <p className="metric-meta">
            Completeness {report.quality.completeness ?? 0}% - gap{" "}
            {report.quality.gaps} - hilang {report.quality.missing}
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">
            <Icon name="thermometer" size={14} /> Suhu
          </p>
          <div className="metric-value">
            {report.temp.avg ?? "--"}
            <small>°C</small>
          </div>
          <p className="metric-meta">
            Min {report.temp.min ?? "--"} / Max {report.temp.max ?? "--"} -
            std {report.temp.stddev ?? "--"}
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">
            <Icon name="droplets" size={14} /> Kelembapan
          </p>
          <div className="metric-value">
            {report.hum.avg ?? "--"}
            <small>%</small>
          </div>
          <p className="metric-meta">
            Min {report.hum.min ?? "--"} / Max {report.hum.max ?? "--"} - std{" "}
            {report.hum.stddev ?? "--"}
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Kipas ON</p>
          <div className="metric-value">
            {report.fan.fanOnPct ?? 0}
            <small>%</small>
          </div>
          <p className="metric-meta">
            {formatDuration(report.fan.onMs)} - {report.fan.fanSwitches} switch
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Mode Otomatis</p>
          <div className="metric-value">
            {report.fan.autoPct ?? 0}
            <small>%</small>
          </div>
          <p className="metric-meta">
            {report.fan.modeSwitches} perpindahan mode
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Sensor &amp; RSSI</p>
          <div className="metric-value">
            {report.sensorOkPct ?? 0}
            <small>% OK</small>
          </div>
          <p className="metric-meta">
            {report.sensorErrors} error - RSSI {report.rssi.avg ?? "--"} dBm
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Alert</p>
          <div className="metric-value">{report.alertInfo.total}</div>
          <p className="metric-meta">
            {report.alertInfo.unread} belum dibaca -{" "}
            {report.alertInfo.counts.length} jenis
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Latensi Perintah</p>
          <div className="metric-value">
            {report.latency.avg ?? "--"}
            <small>ms</small>
          </div>
          <p className="metric-meta">
            Min {report.latency.min ?? "--"} / Max {report.latency.max ?? "--"} -
            P95 {report.latency.p95 ?? "--"}
          </p>
        </div>
      </section>

      <section className="chart-grid">
        <div className="chart-card" style={{ gridColumn: "1 / -1" }}>
          <div className="chart-head">
            <div>
              <p className="chart-title">Suhu &amp; Kelembapan</p>
              <p className="chart-sub">
                Garis putus-putus menunjukkan ambang auto dan alert
              </p>
            </div>
            <Icon name="activity" size={18} />
          </div>
          {report.chartRows.length === 0 ? (
            <div className="empty">Belum ada data pada rentang ini.</div>
          ) : (
            <div className="chart-box tall">
              <ResponsiveContainer>
                <ComposedChart data={report.chartRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis dataKey="time" fontSize={11} minTickGap={28} />
                  <YAxis
                    yAxisId="left"
                    fontSize={11}
                    label={{
                      value: "Suhu (C)",
                      angle: -90,
                      position: "insideLeft",
                      fill: "#93a8c2",
                      fontSize: 10,
                    }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    fontSize={11}
                    label={{
                      value: "Hum (%)",
                      angle: 90,
                      position: "insideRight",
                      fill: "#93a8c2",
                      fontSize: 10,
                    }}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(label, payload) =>
                      payload?.[0]?.payload?.fullTime || label
                    }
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
                  <ReferenceLine
                    y={Number(settings.humHigh)}
                    yAxisId="right"
                    stroke="#ff7272"
                    strokeDasharray="4 4"
                  />
                  <ReferenceLine
                    y={Number(settings.humLow)}
                    yAxisId="right"
                    stroke="#68a7ff"
                    strokeDasharray="4 4"
                  />
                  <Line
                    type="monotone"
                    dataKey="temperature"
                    yAxisId="left"
                    stroke="#68a7ff"
                    strokeWidth={2.2}
                    dot={false}
                    name="Suhu °C"
                  />
                  <Line
                    type="monotone"
                    dataKey="humidity"
                    yAxisId="right"
                    stroke="#42d392"
                    strokeWidth={2.2}
                    dot={false}
                    name="Kelembapan %"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Timeline Kipas &amp; Mode</p>
              <p className="chart-sub">ON/OFF sepanjang rentang data</p>
            </div>
            <Icon name="fan" size={18} />
          </div>
          {report.chartRows.length === 0 ? (
            <div className="empty">Belum ada data.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer>
                <AreaChart data={report.chartRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis dataKey="time" fontSize={11} minTickGap={28} />
                  <YAxis
                    domain={[0, 1]}
                    ticks={[0, 1]}
                    fontSize={11}
                    tickFormatter={(value) => (value ? "ON" : "OFF")}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Area
                    type="stepAfter"
                    dataKey="fanValue"
                    name="Kipas"
                    stroke="#42d392"
                    fill="#42d392"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                  <Area
                    type="stepAfter"
                    dataKey="autoValue"
                    name="Auto"
                    stroke="#68a7ff"
                    fill="#68a7ff"
                    fillOpacity={0.1}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Rata-rata per Jam</p>
              <p className="chart-sub">Suhu dan kelembapan agregat</p>
            </div>
            <Icon name="clock" size={18} />
          </div>
          {report.hourly.length === 0 ? (
            <div className="empty">Belum ada data.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer>
                <ComposedChart data={report.hourly}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis dataKey="label" fontSize={10} minTickGap={20} />
                  <YAxis yAxisId="left" fontSize={11} />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    fontSize={11}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Bar
                    yAxisId="left"
                    dataKey="tempAvg"
                    name="Suhu avg"
                    fill="#68a7ff"
                    radius={[5, 5, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="humAvg"
                    name="Hum avg"
                    stroke="#42d392"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Histogram Suhu</p>
              <p className="chart-sub">Distribusi kemunculan per 1°C</p>
            </div>
            <Icon name="thermometer" size={18} />
          </div>
          {report.tempHist.length === 0 ? (
            <div className="empty">Belum ada data suhu.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer>
                <BarChart data={report.tempHist}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis dataKey="label" fontSize={10} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Sampel" fill="#ffb454" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Histogram Kelembapan</p>
              <p className="chart-sub">Distribusi kemunculan per 5%</p>
            </div>
            <Icon name="droplets" size={18} />
          </div>
          {report.humHist.length === 0 ? (
            <div className="empty">Belum ada data kelembapan.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer>
                <BarChart data={report.humHist}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis dataKey="label" fontSize={10} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Sampel" fill="#42d392" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Sebaran Suhu vs Kelembapan</p>
              <p className="chart-sub">
                Korelasi Pearson: {report.correlation}
              </p>
            </div>
            <Icon name="activity" size={18} />
          </div>
          {report.scatter.length === 0 ? (
            <div className="empty">Belum ada pasangan data.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer>
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis
                    type="number"
                    dataKey="temperature"
                    name="Suhu"
                    unit="°C"
                    fontSize={11}
                  />
                  <YAxis
                    type="number"
                    dataKey="humidity"
                    name="Kelembapan"
                    unit="%"
                    fontSize={11}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Scatter
                    data={report.scatter}
                    name="Sampel"
                    fill="#68a7ff"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Distribusi Alert</p>
              <p className="chart-sub">Jumlah alert per jenis</p>
            </div>
            <Icon name="bell" size={18} />
          </div>
          {report.alertInfo.counts.length === 0 ? (
            <div className="empty">Tidak ada alert pada rentang ini.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer>
                <BarChart data={report.alertInfo.counts} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis type="number" allowDecimals={false} fontSize={11} />
                  <YAxis
                    type="category"
                    dataKey="type"
                    width={100}
                    fontSize={10}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    dataKey="count"
                    name="Alert"
                    fill="#ff7272"
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="chart-card">
          <div className="chart-head">
            <div>
              <p className="chart-title">Latensi Perintah</p>
              <p className="chart-sub">Round-trip perintah ke ESP32</p>
            </div>
            <Icon name="clock" size={18} />
          </div>
          {latencySeries.length === 0 ? (
            <div className="empty">
              Belum ada data latensi. Jalankan tes latensi di bawah.
            </div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer>
                <BarChart data={latencySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis dataKey="time" fontSize={10} minTickGap={20} />
                  <YAxis fontSize={11} unit=" ms" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    dataKey="latency"
                    name="Latensi"
                    fill="#b07cff"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section className="grid2">
        <div className="card">
          <div className="section-head">
            <p className="label">Uji Latensi MQTT</p>
            {latencyTest?.running ? (
              <span className="badge warn">Berjalan</span>
            ) : (
              <span className="badge ok">Siap</span>
            )}
          </div>
          <p className="muted small">
            Kirim beberapa permintaan status dan ukur waktu balasan telemetri.
            Memerlukan perangkat asli, bukan mode simulasi.
          </p>
          <div className="actions">
            <label className="field" style={{ minWidth: 130 }}>
              Jumlah permintaan
              <select
                value={latencyCount}
                onChange={(event) =>
                  setLatencyCount(Number(event.target.value))
                }
              >
                <option value={3}>3</option>
                <option value={5}>5</option>
                <option value={10}>10</option>
              </select>
            </label>
            <button
              type="button"
              className="btn primary"
              onClick={handleLatencyTest}
              disabled={simulation || !!latencyTest?.running}
            >
              <Icon name="play" size={16} />
              Mulai Tes
            </button>
            <button
              type="button"
              className="btn off"
              onClick={handleClearLatency}
            >
              <Icon name="trash" size={16} />
              Reset Latensi
            </button>
          </div>
          {simulation && (
            <p className="muted small">
              Matikan mode simulasi untuk mengukur latensi perangkat.
            </p>
          )}
          {latencyTest && (
            <div className="info-list" style={{ marginTop: 14 }}>
              <div>
                <span className="muted small">Dikirim / diterima / hilang</span>
                <strong>
                  {latencyTest.sent} / {latencyTest.acked} /{" "}
                  {latencyTest.lost}
                </strong>
              </div>
              <div>
                <span className="muted small">Min / avg / max</span>
                <strong>
                  {latencyTest.min ?? "--"} / {latencyTest.avg ?? "--"} /{" "}
                  {latencyTest.max ?? "--"} ms
                </strong>
              </div>
              <div>
                <span className="muted small">P95</span>
                <strong>{latencyTest.p95 ?? "--"} ms</strong>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="section-head">
            <p className="label">Ringkasan Data</p>
            <span className="badge">{rangeLabel}</span>
          </div>
          <div className="info-list">
            <div>
              <span className="muted small">Data pertama</span>
              <strong>{timeLabel(report.from, true)}</strong>
            </div>
            <div>
              <span className="muted small">Data terakhir</span>
              <strong>{timeLabel(report.to, true)}</strong>
            </div>
            <div>
              <span className="muted small">Gap terbesar</span>
              <strong>{formatDuration(report.quality.maxGapMs)}</strong>
            </div>
            <div>
              <span className="muted small">Sampel diharapkan</span>
              <strong>{report.quality.expected}</strong>
            </div>
            <div>
              <span className="muted small">Sampel aktual</span>
              <strong>{report.quality.actual}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <p className="label">Ringkasan per Jam</p>
          <button
            type="button"
            className="btn small"
            onClick={exportHourlyCsv}
            disabled={report.hourly.length === 0}
          >
            <Icon name="download" size={14} />
            CSV per Jam
          </button>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Jam</th>
                <th>Sampel</th>
                <th>Suhu avg</th>
                <th>Suhu min</th>
                <th>Suhu max</th>
                <th>Hum avg</th>
                <th>Hum min</th>
                <th>Hum max</th>
                <th>Kipas ON</th>
                <th>Sensor error</th>
                <th>Alert</th>
              </tr>
            </thead>
            <tbody>
              {report.hourly.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td>{row.samples}</td>
                  <td>{row.tempAvg ?? "--"}</td>
                  <td>{row.tempMin ?? "--"}</td>
                  <td>{row.tempMax ?? "--"}</td>
                  <td>{row.humAvg ?? "--"}</td>
                  <td>{row.humMin ?? "--"}</td>
                  <td>{row.humMax ?? "--"}</td>
                  <td>{row.fanOnPct ?? 0}%</td>
                  <td>{row.sensorErrors}</td>
                  <td>{row.alerts}</td>
                </tr>
              ))}
              {report.hourly.length === 0 && (
                <tr>
                  <td colSpan="11" className="empty">
                    Belum ada data.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <p className="label">Sampel Terbaru</p>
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
              {report.rows
                .slice(-50)
                .reverse()
                .map((row) => (
                  <tr key={row.id}>
                    <td>{timeLabel(row.created_at, true)}</td>
                    <td>{row.temperature ?? "--"}°C</td>
                    <td>{row.humidity ?? "--"}%</td>
                    <td>{row.fanOn ? "ON" : "OFF"}</td>
                    <td>{row.autoMode ? "Auto" : "Manual"}</td>
                    <td>{row.sensorOk === false ? "Error" : "OK"}</td>
                    <td>{row.rssi ?? "--"} dBm</td>
                  </tr>
                ))}
              {report.rows.length === 0 && (
                <tr>
                  <td colSpan="7" className="empty">
                    Belum ada data.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <p className="label">Sesi Pengujian</p>
          <div className="toolbar-group">
            <span className="muted small">
              {testSessions.length} sesi tersimpan
            </span>
            <button
              type="button"
              className="btn small off"
              onClick={handleClearSessions}
              disabled={testSessions.length === 0}
            >
              <Icon name="trash" size={14} />
              Hapus Semua
            </button>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Mulai</th>
                <th>Durasi</th>
                <th>Sampel</th>
                <th>Suhu avg</th>
                <th>Hum avg</th>
                <th>Kipas ON</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {testSessions.map((session) => (
                <tr key={session.id}>
                  <td>
                    <strong>{session.name}</strong>
                    {session.notes ? (
                      <div className="muted small">{session.notes}</div>
                    ) : null}
                  </td>
                  <td>{timeLabel(session.started_at, true)}</td>
                  <td>{sessionDuration(session)}</td>
                  <td>{session.summary?.samples ?? "--"}</td>
                  <td>
                    {session.summary?.tempAvg == null
                      ? "--"
                      : `${session.summary.tempAvg}°C`}
                  </td>
                  <td>
                    {session.summary?.humAvg == null
                      ? "--"
                      : `${session.summary.humAvg}%`}
                  </td>
                  <td>
                    {session.summary?.fanOnPct == null
                      ? "--"
                      : `${session.summary.fanOnPct}%`}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn small off"
                      onClick={() => handleDeleteSession(session)}
                    >
                      <Icon name="trash" size={13} />
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
              {testSessions.length === 0 && (
                <tr>
                  <td colSpan="8" className="empty">
                    Belum ada sesi pengujian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <p className="label">Riwayat Tes Latensi</p>
          <button
            type="button"
            className="btn small"
            onClick={exportLatencyCsv}
            disabled={latencyTests.length === 0}
          >
            <Icon name="download" size={14} />
            CSV Latensi
          </button>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Dikirim</th>
                <th>Diterima</th>
                <th>Hilang</th>
                <th>Min</th>
                <th>Avg</th>
                <th>Max</th>
                <th>P95</th>
              </tr>
            </thead>
            <tbody>
              {latencyTests.map((test) => (
                <tr key={test.id}>
                  <td>{timeLabel(test.started_at, true)}</td>
                  <td>{test.sent}</td>
                  <td>{test.acked}</td>
                  <td>{test.lost}</td>
                  <td>{test.min ?? "--"} ms</td>
                  <td>{test.avg ?? "--"} ms</td>
                  <td>{test.max ?? "--"} ms</td>
                  <td>{test.p95 ?? "--"} ms</td>
                </tr>
              ))}
              {latencyTests.length === 0 && (
                <tr>
                  <td colSpan="8" className="empty">
                    Belum ada tes latensi.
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
