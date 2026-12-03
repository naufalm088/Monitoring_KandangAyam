function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value).replace(/"/g, '""');
  return /[",\r\n]/.test(text) ? `"${text}"` : text;
}

export function makeFilename(prefix, extension, deviceId = "kandang-01") {
  const date = new Date().toISOString().slice(0, 10);
  const safeDevice = String(deviceId || "kandang-01").replace(
    /[^a-zA-Z0-9-_]/g,
    "-",
  );
  return `${prefix}-${safeDevice}-${date}.${extension}`;
}

export function downloadCsv({ filename, headers, rows }) {
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ];
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
}

export async function downloadPdf({
  filename,
  title,
  subtitle,
  summary = [],
  sections = [],
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 42;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(24, 38, 58);
  doc.text(title, 40, y);

  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90, 105, 125);
  doc.text(subtitle, 40, y);

  y += 22;
  doc.setTextColor(30, 45, 65);

  if (summary.length) {
    autoTable(doc, {
      startY: y,
      head: [["Metrik", "Nilai"]],
      body: summary,
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [38, 61, 94], textColor: 255 },
      margin: { left: 40, right: 40 },
    });
    y = doc.lastAutoTable.finalY + 20;
  }

  for (const section of sections) {
    if (!section.rows?.length) continue;
    if (y > pageHeight - 90) {
      doc.addPage();
      y = 40;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 45, 65);
    doc.text(section.title, 40, y);
    y += 8;
    autoTable(doc, {
      startY: y,
      head: [section.headers],
      body: section.rows,
      theme: "striped",
      styles: {
        fontSize: 8,
        cellPadding: 4,
        overflow: "linebreak",
      },
      headStyles: { fillColor: [55, 88, 130], textColor: 255 },
      margin: { left: 40, right: 40 },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  const pageCount = doc.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(130, 140, 155);
    doc.text(
      `Halaman ${page} dari ${pageCount}`,
      pageWidth - 40,
      pageHeight - 22,
      { align: "right" },
    );
  }

  doc.save(filename);
  return true;
}

function localTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleString("id-ID");
}

function isoTime(ts) {
  if (!ts) return "";
  return new Date(ts).toISOString();
}

export const HISTORY_HEADERS = [
  "Waktu ISO",
  "Waktu lokal",
  "Suhu (C)",
  "Kelembapan (%)",
  "Kipas",
  "Mode",
  "Sensor",
  "RSSI (dBm)",
];

export function historyRows(rows) {
  return rows.map((row) => [
    isoTime(row.created_at),
    localTime(row.created_at),
    row.temperature ?? "",
    row.humidity ?? "",
    row.fanOn ? "ON" : "OFF",
    row.autoMode ? "Auto" : "Manual",
    row.sensorOk === false ? "Error" : "OK",
    row.rssi ?? "",
  ]);
}

export const ALERT_HEADERS = [
  "Waktu",
  "Tipe",
  "Pesan",
  "Nilai",
  "Status",
];

export function alertRows(alerts) {
  return alerts.map((alert) => [
    localTime(alert.created_at),
    alert.type,
    alert.message,
    alert.value ?? "",
    alert.read ? "Dibaca" : "Baru",
  ]);
}

export const LOG_HEADERS = ["Waktu", "Aksi", "Sumber", "Detail"];

export function logRows(logs) {
  return logs.map((log) => [
    localTime(log.created_at),
    log.action,
    log.source,
    JSON.stringify(log.detail || {}),
  ]);
}

export const SCHEDULE_HEADERS = [
  "Judul",
  "Tipe",
  "Jam",
  "Status",
  "Catatan",
  "Terakhir dijalankan",
];

export function scheduleRows(schedules) {
  return schedules.map((schedule) => [
    schedule.title,
    schedule.type,
    schedule.time,
    schedule.enabled ? "Aktif" : "Nonaktif",
    schedule.notes || "",
    schedule.last_run_date || "",
  ]);
}

export const HOURLY_HEADERS = [
  "Jam",
  "Sampel",
  "Suhu avg",
  "Suhu min",
  "Suhu max",
  "Hum avg",
  "Hum min",
  "Hum max",
  "Kipas ON (%)",
  "Sensor error",
  "Alert",
];

export function hourlyRows(hourly) {
  return hourly.map((row) => [
    row.label,
    row.samples,
    row.tempAvg ?? "",
    row.tempMin ?? "",
    row.tempMax ?? "",
    row.humAvg ?? "",
    row.humMin ?? "",
    row.humMax ?? "",
    row.fanOnPct ?? "",
    row.sensorErrors,
    row.alerts,
  ]);
}

export const LATENCY_TEST_HEADERS = [
  "Waktu",
  "Dikirim",
  "Diterima",
  "Hilang",
  "Min (ms)",
  "Avg (ms)",
  "Max (ms)",
  "P95 (ms)",
];

export function latencyTestRows(tests) {
  return tests.map((test) => [
    localTime(test.started_at),
    test.sent,
    test.acked,
    test.lost,
    test.min ?? "",
    test.avg ?? "",
    test.max ?? "",
    test.p95 ?? "",
  ]);
}
