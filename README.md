# Sistem Monitoring dan Pengendalian Suhu serta Kelembapan Kandang Ayam Berbasis IoT

Proyek UAS IoT: ESP32 membaca suhu/kelembapan DHT11, mengendalikan kipas melalui
relay, dan terhubung ke dashboard web melalui MQTT publik EMQX.

## Fitur

- Monitoring suhu dan kelembapan realtime.
- Kontrol kipas ON/OFF dari jarak jauh (mode Manual).
- Mode Otomatis dengan histeresis suhu (default 35°C ON / 33°C OFF).
- Dashboard web React: Dashboard, Riwayat, Kinerja, Alert, Jadwal, Log, Pengaturan.
- Tombol refresh status perangkat (request MQTT + acknowledgment `requestId`).
- Halaman Kinerja: metrik reliabilitas, statistik kipas, chart, sesi uji, dan
  tes latensi/rintangan paket.
- Ekspor data ke CSV dan PDF (jsPDF + autotable).
- Riwayat/alert/jadwal/log disimpan di `localStorage` browser; sampel telemetry
  disimpan tiap 10 detik, maksimal 5000 titik (sekitar 14 jam terakhir).
- Mode simulasi untuk demo tanpa hardware.
- Web dashboard lokal ESP32 sebagai cadangan (akses via IP perangkat), tanpa emoji.

## Arsitektur

```
ESP32 (DHT11 + Relay)
  ├── WebServer lokal (dashboard bawaan)
  └── MQTT TCP 1883 ──> broker.emqx.io
                             │
Web React (Vercel) ── WSS 8084/mqtt
  └── localStorage
```

## Struktur Folder

```
.
├── kandangayam/
│   ├── kandangayam.ino        # firmware dua file (web + MQTT)
│   ├── config.example.h       # template konfigurasi (aman untuk repo)
│   └── config.h               # lokal, TIDAK di-commit (berisi WiFi asli)
├── firmware_single/
│   └── kandangayam_single/
│       └── kandangayam_single.ino   # versi satu file, konfigurasi placeholder
├── upload_esp32/              # lokal, TIDAK di-commit (kredensial asli)
│   └── kandangayam_upload/
│       └── kandangayam_upload.ino
├── web/                       # React + Vite (deploy Vercel)
│   ├── src/
│   ├── vercel.json
│   └── README-DEPLOY.md
└── .gitignore
```

## Upload ke ESP32

### Opsi A — Firmware dua file (disarankan)

1. Copy `kandangayam/config.example.h` menjadi `kandangayam/config.h`, lalu isi
   `WIFI_SSID`, `WIFI_PASSWORD`, dan topik MQTT.
2. Buka `kandangayam/kandangayam.ino` di Arduino IDE.
3. Board: **ESP32 Dev Module**. Libraries: DHT sensor library, Adafruit Unified
   Sensor, PubSubClient, ArduinoJson.
4. Upload, lalu buka Serial Monitor 115200.

### Opsi B — Firmware satu file

1. Buka `firmware_single/kandangayam_single/kandangayam_single.ino`.
2. Isi `WIFI_SSID` dan `WIFI_PASSWORD` di bagian atas file.
3. Upload dengan library dan board yang sama.

Untuk upload cepat dengan kredensial asli dari perangkat ini, gunakan file lokal
`upload_esp32/kandangayam_upload/kandangayam_upload.ino` (tidak di-commit).

> **Penting:** fitur refresh dan tes latensi di web membutuhkan firmware terbaru
> yang mendukung `{ "request": "status" }` dan mengembalikan `requestId` pada
> telemetry. Upload ulang firmware setelah memperbarui web.

## Web — Lokal & Vercel

```bash
cd web
npm install
copy .env.example .env
npm run dev
```

Build produksi:

```bash
npm run build
```

Deploy Vercel dari repo GitHub:

1. Import repo `Monitoring_KandangAyam` di Vercel.
2. Set **Root Directory** = `web`.
3. Environment variables:
   - `VITE_MQTT_URL` = `wss://broker.emqx.io:8084/mqtt`
   - `VITE_TOPIC_BASE` = `coop/kandang-01`
   - `VITE_DEVICE_ID` = `kandang-01`
4. Deploy.

Detail lengkap: [`web/README-DEPLOY.md`](web/README-DEPLOY.md).

## Kontrol Kipas dari Jarak Jauh

1. Pastikan ESP32 online ke WiFi yang punya internet.
2. Buka link Vercel dari HP (boleh pakai data seluler).
3. Pilih **Mode Manual**.
4. Tekan **Nyalakan** / **Matikan**.
5. Status kipas berubah pada telemetry berikutnya (sekitar 5 detik).

Tombol ON/OFF dinonaktifkan saat mode Otomatis. Ubah ke Manual terlebih dahulu.

## Topik MQTT

| Topik | Arah | Isi |
| --- | --- | --- |
| `coop/kandang-01/telemetry` | ESP32 → web | suhu, kelembapan, status kipas/mode, `requestId` (ack) |
| `coop/kandang-01/status` | ESP32 → web | status online (retained + LWT) |
| `coop/kandang-01/command` | web → ESP32 | `{mode, fan, tempOn, tempOff, request}` + `requestId` |

Permintaan `{ "request": "status" }` memaksa ESP32 mengirim telemetry segera dan
mengembalikan `requestId` yang sama satu kali sebagai acknowledgment.

## Catatan Keamanan

- `config.h` berisi kredensial WiFi dan tidak di-commit.
- Broker EMQX publik bersifat anonim; siapa pun yang tahu topik bisa
  subscribe/publish. Gunakan prefix topik unik untuk produksi.
- Web demo tidak memakai login; siapa pun yang tahu link bisa mengontrol kipas.
