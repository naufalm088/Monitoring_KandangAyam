# Sistem Monitoring Kandang Ayam — Web + MQTT

Dashboard React untuk monitoring suhu/kelembapan dan kontrol kipas kandang
via MQTT publik EMQX. Riwayat, alert, jadwal, log, dan pengaturan disimpan di
`localStorage` browser.

## 1. Jalankan lokal

```bash
cd F:\UAS_IOT\web
npm install
copy .env.example .env
npm run dev
```

Buka `http://localhost:5173`.

## 2. Build produksi

```bash
npm run build
npm run preview
```

Hasil build ada di folder `dist`.

## 3. Deploy ke Vercel

### Opsi A — Dashboard Vercel (paling mudah)

1. Buka https://vercel.com/new dan login.
2. Import repo GitHub `Monitoring_KandangAyam`.
   - Jika memakai folder lokal: jalankan `npx vercel` di folder `web`.
3. Set **Root Directory** = `web` (karena `package.json` ada di folder ini).
4. Framework terdeteksi **Vite**. Pastikan:
   - Build Command: `npm run build`
   - Output Directory: `dist`
5. Tambahkan Environment Variables (Production & Preview):
   - `VITE_MQTT_URL` = `wss://broker.emqx.io:8084/mqtt`
   - `VITE_TOPIC_BASE` = `coop/kandang-01`
   - `VITE_DEVICE_ID` = `kandang-01`
6. Deploy. Buka link `https://<project>.vercel.app`.

`vercel.json` sudah menangani rewrite React Router agar halaman
`/riwayat`, `/alert`, dll tidak 404.

### Opsi B — Vercel CLI

```bash
cd F:\UAS_IOT\web
npm install -g vercel
vercel login
vercel
vercel --prod
```

Saat ditanya, gunakan default Vite (`dist`). Tambahkan env yang sama lewat
dashboard Vercel atau `vercel env add`.

## 4. Firmware ESP32

Firmware dua file ada di `kandangayam/kandangayam.ino` dan
`kandangayam/config.h`. Versi satu file untuk upload cepat:
`upload_esp32/kandangayam_upload/kandangayam_upload.ino` (lokal, tidak di-commit)
atau `firmware_single/kandangayam_single/kandangayam_single.ino` (placeholder).

1. Install library Arduino IDE:
   - DHT sensor library (Adafruit)
   - Adafruit Unified Sensor
   - PubSubClient (Nick O'Leary)
   - ArduinoJson (Benoit Blanchon)
2. Sesuaikan `config.h`:
   - `WIFI_SSID`, `WIFI_PASSWORD`
   - `MQTT_HOST` = `broker.emqx.io`, `MQTT_PORT` = `1883`
   - `DEVICE_ID`, `MQTT_TOPIC_BASE` (harus sama dengan env web)
   - `RELAY_PIN` (default 17, aktif-LOW)
3. Upload ke ESP32. Buka Serial Monitor 115200.
4. Web lokal ESP32 tetap bisa dibuka via IP yang tampil di Serial Monitor.

## 5. Topik MQTT

| Topik | Arah | Isi |
| --- | --- | --- |
| `coop/kandang-01/telemetry` | ESP32 → web | suhu, kelembapan, status kipas/mode |
| `coop/kandang-01/status` | ESP32 → web | status online (retained + LWT) |
| `coop/kandang-01/command` | web → ESP32 | `{mode, fan, tempOn, tempOff}` |

Contoh perintah manual:

```json
{ "mode": "manual", "fan": "on" }
```

Contoh ubah ambang auto:

```json
{ "tempOn": 35, "tempOff": 33 }
```

## 6. Uji cepat dengan MQTTX

- Broker: `broker.emqx.io`
- WebSocket: `wss://broker.emqx.io:8084/mqtt`
- Subscribe: `coop/kandang-01/telemetry`
- Publish ke: `coop/kandang-01/command`

## 7. Uji Kontrol Kipas Jarak Jauh

1. Upload firmware dan pastikan Serial Monitor menampilkan `[MQTT] connected`.
2. Deploy web ke Vercel dan buka linknya dari HP menggunakan **data seluler**
   (bukan WiFi yang sama dengan ESP32).
3. Pastikan indikator **ESP32 Online** dan **MQTT Terhubung** menyala.
4. Pilih **Mode Manual**, lalu tekan **Nyalakan** / **Matikan**.
5. Dalam ±5 detik status kipas dan relay harus berubah.
6. Jika gagal, cek topik di `config.h` harus sama dengan `VITE_TOPIC_BASE`
   di Vercel, dan ESP32 punya akses internet.

## Catatan

- Broker publik EMQX bersifat anonim. Gunakan prefix topik unik jika perlu
  (ubah `MQTT_TOPIC_BASE` di `config.h` dan `VITE_TOPIC_BASE` di Vercel).
- Riwayat/alert/jadwal/log tersimpan per-browser. Jadwal hanya berjalan saat
  web dibuka.
- Tombol kontrol terbuka untuk siapa pun yang tahu link (mode demo).
