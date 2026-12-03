import { useState } from "react";
import { useCoop } from "../context/useCoop";
import { useToast } from "../components/toastContext";
import ExportButtons from "../components/ExportButtons";
import Icon from "../components/Icon";
import {
  SCHEDULE_HEADERS,
  downloadCsv,
  downloadPdf,
  makeFilename,
  scheduleRows,
} from "../lib/export";

const empty = {
  title: "",
  type: "pakan",
  time: "06:00",
  notes: "",
  enabled: true,
  days: [],
};

export default function Jadwal() {
  const {
    schedules,
    device,
    addSchedule,
    updateSchedule,
    deleteSchedule,
  } = useCoop();
  const { toast } = useToast();
  const [form, setForm] = useState(empty);

  function submit(event) {
    event.preventDefault();
    if (!form.title.trim()) {
      toast("Judul jadwal wajib diisi.", "error");
      return;
    }
    addSchedule(form);
    setForm(empty);
    toast("Jadwal berhasil disimpan.", "success");
  }

  function toggle(item) {
    updateSchedule(item.id, { enabled: !item.enabled });
    toast(
      item.enabled ? "Jadwal dinonaktifkan." : "Jadwal diaktifkan.",
      "success",
    );
  }

  function remove(item) {
    if (!window.confirm(`Hapus jadwal "${item.title}"?`)) return;
    deleteSchedule(item.id);
    toast("Jadwal berhasil dihapus.", "success");
  }

  function exportCsv() {
    if (!schedules.length) return false;
    return downloadCsv({
      filename: makeFilename("jadwal", "csv", device?.device_id),
      headers: SCHEDULE_HEADERS,
      rows: scheduleRows(schedules),
    });
  }

  async function exportPdf() {
    if (!schedules.length) return false;
    return downloadPdf({
      filename: makeFilename("jadwal", "pdf", device?.device_id),
      title: "Laporan Jadwal Kandang Ayam",
      subtitle: `${device?.device_id || "kandang-01"} - dibuat ${new Date().toLocaleString("id-ID")}`,
      summary: [
        ["Total jadwal", String(schedules.length)],
        [
          "Jadwal aktif",
          String(schedules.filter((item) => item.enabled).length),
        ],
      ],
      sections: [
        {
          title: "Daftar Jadwal",
          headers: SCHEDULE_HEADERS,
          rows: scheduleRows(schedules),
        },
      ],
    });
  }

  return (
    <div className="stack">
      <section className="card hero-main">
        <p className="eyebrow">Jadwal &amp; Reminder</p>
        <h3>Rutinitas Kandang</h3>
        <p className="muted">
          Jadwal disimpan di browser ini. Reminder muncul saat web sedang
          dibuka dan waktunya tiba.
        </p>
        <div className="actions">
          <ExportButtons
            onCsv={exportCsv}
            onPdf={exportPdf}
            disabled={schedules.length === 0}
          />
        </div>
      </section>

      <section className="grid2">
        <form className="card stack" onSubmit={submit}>
          <p className="label">Tambah Jadwal</p>
          <label className="field">
            Judul
            <input
              value={form.title}
              onChange={(event) =>
                setForm({ ...form, title: event.target.value })
              }
              placeholder="Contoh: Pakan pagi"
            />
          </label>
          <label className="field">
            Tipe
            <select
              value={form.type}
              onChange={(event) =>
                setForm({ ...form, type: event.target.value })
              }
            >
              <option value="pakan">Pakan</option>
              <option value="minum">Minum</option>
              <option value="vaksin">Vaksin</option>
              <option value="kebersihan">Kebersihan</option>
              <option value="cek_suhu">Cek Suhu</option>
              <option value="lainnya">Lainnya</option>
            </select>
          </label>
          <label className="field">
            Jam
            <input
              type="time"
              value={form.time}
              onChange={(event) =>
                setForm({ ...form, time: event.target.value })
              }
            />
          </label>
          <label className="field">
            Catatan
            <input
              value={form.notes}
              onChange={(event) =>
                setForm({ ...form, notes: event.target.value })
              }
              placeholder="Opsional"
            />
          </label>
          <div className="actions">
            <button className="btn primary" type="submit">
              <Icon name="check" size={16} />
              Simpan Jadwal
            </button>
          </div>
        </form>

        <div className="card">
          <p className="label">Cara Kerja</p>
          <div className="info-list">
            <div>
              <span className="muted small">Penyimpanan</span>
              <strong>localStorage browser</strong>
            </div>
            <div>
              <span className="muted small">Reminder</span>
              <strong>Alert + log saat web terbuka</strong>
            </div>
            <div>
              <span className="muted small">Jangkauan</span>
              <strong>Per-browser / per-perangkat</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <p className="label">Daftar Jadwal</p>
        <div className="list">
          {schedules.map((item) => (
            <div key={item.id} className="list-item">
              <div>
                <strong>{item.title}</strong>
                <p className="muted small">
                  {item.type} - {item.time} -{" "}
                  {item.enabled ? "Aktif" : "Nonaktif"}
                </p>
                {item.notes && <p className="muted small">{item.notes}</p>}
              </div>
              <div className="actions" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => toggle(item)}
                >
                  <Icon name={item.enabled ? "stop" : "play"} size={15} />
                  {item.enabled ? "Nonaktifkan" : "Aktifkan"}
                </button>
                <button
                  type="button"
                  className="btn off"
                  onClick={() => remove(item)}
                >
                  <Icon name="trash" size={15} />
                  Hapus
                </button>
              </div>
            </div>
          ))}
          {schedules.length === 0 && (
            <p className="muted small">Belum ada jadwal.</p>
          )}
        </div>
      </section>
    </div>
  );
}
