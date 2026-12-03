import { useState } from "react";
import { useCoop } from "../context/useCoop";

const empty = {
  title: "",
  type: "pakan",
  time: "06:00",
  notes: "",
  enabled: true,
  days: [],
};

export default function Jadwal() {
  const { schedules, addSchedule, updateSchedule, deleteSchedule } = useCoop();
  const [form, setForm] = useState(empty);

  function submit(e) {
    e.preventDefault();
    if (!form.title.trim()) return;
    addSchedule(form);
    setForm(empty);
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
      </section>

      <section className="grid2">
        <form className="card stack" onSubmit={submit}>
          <p className="label">Tambah Jadwal</p>
          <label className="field">
            Judul
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Pakan pagi"
            />
          </label>
          <label className="field">
            Tipe
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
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
              onChange={(e) => setForm({ ...form, time: e.target.value })}
            />
          </label>
          <label className="field">
            Catatan
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Opsional"
            />
          </label>
          <div className="actions">
            <button className="btn primary" type="submit">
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
          {schedules.map((it) => (
            <div key={it.id} className="list-item">
              <div>
                <strong>{it.title}</strong>
                <p className="muted small">
                  {it.type} • {it.time} • {it.enabled ? "Aktif" : "Nonaktif"}
                </p>
                {it.notes && <p className="muted small">{it.notes}</p>}
              </div>
              <div className="actions">
                <button
                  className="btn"
                  onClick={() =>
                    updateSchedule(it.id, { enabled: !it.enabled })
                  }
                >
                  {it.enabled ? "Nonaktifkan" : "Aktifkan"}
                </button>
                <button
                  className="btn off"
                  onClick={() => deleteSchedule(it.id)}
                >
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
