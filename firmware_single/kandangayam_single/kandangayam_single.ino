#include <WiFi.h>
#include <WebServer.h>
#include <DHT.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
// ================= WIFI =================
#define WIFI_SSID "NAMA_WIFI_KAMU"
#define WIFI_PASSWORD "PASSWORD_WIFI_KAMU"

// ================= MQTT (EMQX PUBLIC BROKER) =================
// ESP32 memakai TCP 1883, browser memakai WSS 8084/mqtt.
#define MQTT_HOST "broker.emqx.io"
#define MQTT_PORT 1883
#define MQTT_USER ""
#define MQTT_PASSWORD ""

// ================= DEVICE =================
#define DEVICE_ID "kandang-01"
#define MQTT_TOPIC_BASE "coop/kandang-01"

// ================= PIN =================
#define DHT_PIN 4
#define DHT_TYPE DHT11
#define RELAY_PIN 17
#define RELAY_ACTIVE_LOW 1

// ================= AMBANG AUTO (DEFAULT) =================
#define TEMP_ON_DEFAULT 35.0
#define TEMP_OFF_DEFAULT 33.0

// ================= INTERVAL =================
#define SENSOR_INTERVAL_MS 2500
#define TELEMETRY_INTERVAL_MS 5000
#define MQTT_RECONNECT_MS 5000
#define WIFI_RECONNECT_MS 10000

// ================= PIN & SENSOR =================
DHT dht(DHT_PIN, DHT_TYPE);
WebServer server(80);
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
Preferences prefs;

const int RELAY_ON  = RELAY_ACTIVE_LOW ? LOW : HIGH;
const int RELAY_OFF = RELAY_ACTIVE_LOW ? HIGH : LOW;

// ================= STATE =================
float temperature = NAN;
float humidity = NAN;
bool fanOn = false;
bool autoMode = false; // mulai MANUAL agar aman
bool sensorOk = false;
bool webStarted = false;
float tempOn = TEMP_ON_DEFAULT;
float tempOff = TEMP_OFF_DEFAULT;
String pendingRequestId = "";

unsigned long lastSensorRead = 0;
unsigned long lastTelemetry = 0;
unsigned long lastWifiAttempt = 0;
unsigned long lastMqttAttempt = 0;
unsigned long lastSerialReport = 0;

const unsigned long SERIAL_REPORT_MS = 10000;
int lastWifiLogged = -1;
int lastMqttLogged = -1;

String topicOf(const char* suffix) { return String(MQTT_TOPIC_BASE) + "/" + suffix; }

void publishStatus();
void publishTelemetry(bool force = false);

// ================= PREFERENCES =================
void loadThresholds() {
  prefs.begin("coop", true);
  tempOn = prefs.getFloat("tempOn", TEMP_ON_DEFAULT);
  tempOff = prefs.getFloat("tempOff", TEMP_OFF_DEFAULT);
  prefs.end();

  if (!(tempOn > tempOff)) {
    tempOn = TEMP_ON_DEFAULT;
    tempOff = TEMP_OFF_DEFAULT;
  }
}

void saveThresholds() {
  prefs.begin("coop", false);
  prefs.putFloat("tempOn", tempOn);
  prefs.putFloat("tempOff", tempOff);
  prefs.end();
}

// ================= SERIAL LOG =================
const char* fanText() { return fanOn ? "ON" : "OFF"; }
const char* modeText() { return autoMode ? "OTOMATIS" : "MANUAL"; }
const char* sensorText() { return sensorOk ? "OK" : "GAGAL"; }

void printBootBanner() {
  Serial.println();
  Serial.println("==================================================");
  Serial.println("  SISTEM MONITORING KANDANG AYAM");
  Serial.println("==================================================");
  Serial.printf("  Device   : %s\n", DEVICE_ID);
  Serial.printf("  Topik    : %s\n", MQTT_TOPIC_BASE);
  Serial.printf("  DHT11    : GPIO %d\n", DHT_PIN);
  Serial.printf("  Relay    : GPIO %d (%s)\n", RELAY_PIN,
                RELAY_ACTIVE_LOW ? "aktif-LOW" : "aktif-HIGH");
  Serial.printf("  Ambang   : ON >= %.1f C | OFF <= %.1f C\n", tempOn, tempOff);
  Serial.println("==================================================");
}

void printLiveStatus() {
  Serial.println();
  Serial.println("--------------------------------------------------");

  if (isnan(temperature)) {
    Serial.println("[DATA] Suhu     : -- C");
  } else {
    Serial.printf("[DATA] Suhu     : %.1f C\n", temperature);
  }

  if (isnan(humidity)) {
    Serial.println("[DATA] Lembap   : -- %");
  } else {
    Serial.printf("[DATA] Lembap   : %.1f %%\n", humidity);
  }

  int level = fanOn ? RELAY_ON : RELAY_OFF;
  Serial.printf("[DATA] Kipas    : %s (GPIO%d=%s)\n",
                fanText(), RELAY_PIN, level == LOW ? "LOW" : "HIGH");
  Serial.printf("[DATA] Mode     : %s\n", modeText());
  Serial.printf("[DATA] Ambang   : ON >= %.1f C | OFF <= %.1f C\n", tempOn, tempOff);
  Serial.printf("[DATA] Sensor   : %s\n", sensorText());

  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[DATA] WiFi     : OK | IP=%s | RSSI=%d dBm\n",
                  WiFi.localIP().toString().c_str(), WiFi.RSSI());
  } else {
    Serial.printf("[DATA] WiFi     : TERPUTUS (status=%d)\n", WiFi.status());
  }

  Serial.printf("[DATA] MQTT     : %s\n", mqtt.connected() ? "OK" : "TERPUTUS");
  Serial.printf("[DATA] Uptime   : %lu detik\n", millis() / 1000);
  Serial.println("--------------------------------------------------");
}

// ================= KONTROL KIPAS =================
void setFan(bool on, const char* source) {
  if (fanOn == on) return;
  fanOn = on;

  int level = on ? RELAY_ON : RELAY_OFF;
  digitalWrite(RELAY_PIN, level);

  char suhu[10];
  char lembap[10];
  if (isnan(temperature)) strcpy(suhu, "--");
  else snprintf(suhu, sizeof(suhu), "%.1f", temperature);
  if (isnan(humidity)) strcpy(lembap, "--");
  else snprintf(lembap, sizeof(lembap), "%.1f", humidity);

  Serial.printf("[KIPAS] %s | sumber=%s | Suhu=%s C | Lembap=%s %% | GPIO%d=%s\n",
                on ? "ON" : "OFF", source, suhu, lembap, RELAY_PIN,
                level == LOW ? "LOW" : "HIGH");
}

// ================= BACA SENSOR =================
void updateSensor() {
  if (millis() - lastSensorRead < SENSOR_INTERVAL_MS) return;
  lastSensorRead = millis();

  bool wasOk = sensorOk;
  float t = dht.readTemperature();
  float h = dht.readHumidity();

  if (!isnan(t) && !isnan(h)) {
    temperature = t;
    humidity = h;
    sensorOk = true;
    if (!wasOk) Serial.println("[SENSOR] OK kembali");
  } else {
    sensorOk = false;
    if (wasOk) Serial.println("[SENSOR] GAGAL baca DHT11! Cek wiring GPIO4 / power.");
  }
}

// ================= MODE OTOMATIS =================
void updateAutomaticMode() {
  if (!autoMode || isnan(temperature)) return;

  if (temperature >= tempOn && !fanOn) {
    setFan(true, "auto-temp-high");
    publishTelemetry(true);
  } else if (temperature <= tempOff && fanOn) {
    setFan(false, "auto-temp-low");
    publishTelemetry(true);
  }
}

// ================= MQTT PUBLISH =================
void publishStatus() {
  if (!mqtt.connected()) return;

  StaticJsonDocument<384> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["online"] = true;
  doc["fanOn"] = fanOn;
  doc["autoMode"] = autoMode;
  doc["sensorOk"] = sensorOk;
  doc["tempOn"] = tempOn;
  doc["tempOff"] = tempOff;
  doc["ip"] = WiFi.localIP().toString();
  doc["rssi"] = WiFi.RSSI();
  doc["uptimeMs"] = (long)millis();

  char buf[384];
  size_t n = serializeJson(doc, buf);
  mqtt.publish(topicOf("status").c_str(), (const uint8_t*)buf, n, true);
}

void publishTelemetry(bool force) {
  unsigned long now = millis();
  if (!force && now - lastTelemetry < TELEMETRY_INTERVAL_MS) return;
  if (!mqtt.connected()) return;
  lastTelemetry = now;

  StaticJsonDocument<512> doc;
  doc["deviceId"] = DEVICE_ID;
  if (isnan(temperature)) doc["temperature"] = nullptr; else doc["temperature"] = temperature;
  if (isnan(humidity)) doc["humidity"] = nullptr; else doc["humidity"] = humidity;
  doc["fanOn"] = fanOn;
  doc["autoMode"] = autoMode;
  doc["sensorOk"] = sensorOk;
  doc["tempOn"] = tempOn;
  doc["tempOff"] = tempOff;
  doc["ip"] = WiFi.localIP().toString();
  doc["rssi"] = WiFi.RSSI();
  doc["uptimeMs"] = (long)millis();
  if (pendingRequestId.length() > 0) {
    doc["requestId"] = pendingRequestId;
    pendingRequestId = "";
  }

  char buf[512];
  size_t n = serializeJson(doc, buf);
  mqtt.publish(topicOf("telemetry").c_str(), (const uint8_t*)buf, n, false);
  publishStatus();
}

// ================= COMMAND =================
void handleCommand(JsonDocument& doc) {
  bool changed = false;
  bool thresholdChanged = false;

  if (doc.containsKey("mode")) {
    const char* mode = doc["mode"] | "";
    if (strcmp(mode, "manual") == 0 && autoMode) {
      autoMode = false;
      Serial.println("[MODE] MANUAL");
      changed = true;
    } else if (strcmp(mode, "auto") == 0 && !autoMode) {
      autoMode = true;
      Serial.println("[MODE] OTOMATIS");
      changed = true;
    }
  }

  if (doc.containsKey("tempOn") || doc.containsKey("tempOff")) {
    float nextOn = doc.containsKey("tempOn") ? doc["tempOn"].as<float>() : tempOn;
    float nextOff = doc.containsKey("tempOff") ? doc["tempOff"].as<float>() : tempOff;
    if (nextOn > nextOff) {
      tempOn = nextOn;
      tempOff = nextOff;
      thresholdChanged = true;
      changed = true;
    }
  }

  // Tombol ON/OFF hanya berlaku saat MANUAL.
  if (!autoMode && doc.containsKey("fan")) {
    const char* fan = doc["fan"] | "";
    if (strcmp(fan, "on") == 0 && !fanOn) {
      setFan(true, "manual-cmd");
      changed = true;
    } else if (strcmp(fan, "off") == 0 && fanOn) {
      setFan(false, "manual-cmd");
      changed = true;
    }
  }

  if (thresholdChanged) {
    saveThresholds();
    Serial.printf("[AMBANG] ON >= %.1f C | OFF <= %.1f C\n", tempOn, tempOff);
  }

  const char* requestId = doc["requestId"] | "";
  const char* request = doc["request"] | "";
  bool requestStatus = strcmp(request, "status") == 0;

  if (requestId[0] != '\0') {
    pendingRequestId = String(requestId);
  }

  if (changed) {
    Serial.printf("[CMD] req=%s mode=%s fanOn=%d auto=%d tempOn=%.1f tempOff=%.1f\n",
                  requestId, autoMode ? "auto" : "manual", fanOn, autoMode, tempOn, tempOff);
    updateAutomaticMode();
  }

  if (changed || requestStatus || pendingRequestId.length() > 0) {
    publishTelemetry(true);
  }
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, payload, length);
  if (err) {
    Serial.println("[MQTT] JSON tidak valid");
    return;
  }
  handleCommand(doc);
}

// ================= WEB API =================
void handleStatus() {
  String json = "{";
  json += "\"temperature\":";
  json += isnan(temperature) ? "null" : String(temperature, 1);
  json += ",\"humidity\":";
  json += isnan(humidity) ? "null" : String(humidity, 1);
  json += ",\"fanOn\":";
  json += fanOn ? "true" : "false";
  json += ",\"autoMode\":";
  json += autoMode ? "true" : "false";
  json += ",\"sensorOk\":";
  json += sensorOk ? "true" : "false";
  json += ",\"tempOn\":";
  json += String(tempOn, 1);
  json += ",\"tempOff\":";
  json += String(tempOff, 1);
  json += ",\"wifi\":";
  json += WiFi.status() == WL_CONNECTED ? "true" : "false";
  json += ",\"ip\":\"";
  json += WiFi.localIP().toString();
  json += "\"}";

  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json", json);
}

void handleControl() {
  StaticJsonDocument<256> doc;
  if (server.hasArg("mode")) doc["mode"] = server.arg("mode");
  if (server.hasArg("fan")) doc["fan"] = server.arg("fan");
  if (server.hasArg("tempOn")) doc["tempOn"] = server.arg("tempOn").toFloat();
  if (server.hasArg("tempOff")) doc["tempOff"] = server.arg("tempOff").toFloat();
  doc["requestId"] = "web-local";

  handleCommand(doc);
  server.send(200, "application/json", "{\"ok\":true}");
}

// ================= DASHBOARD LOKAL =================
const char PAGE[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#101827">
<title>Sistem Monitoring Kandang Ayam</title>
<style>
:root {
  --bg:#0b1220; --panel:#151f30; --line:#29384d;
  --text:#f3f6fc; --muted:#9baac0; --green:#42d392;
  --blue:#68a7ff; --red:#ff7272; --orange:#ffb454;
}
* {box-sizing:border-box}
body {
  margin:0; padding:22px; min-height:100vh;
  background:radial-gradient(ellipse at top left,#1a3047,var(--bg) 58%);
  color:var(--text); font-family:Arial, sans-serif;
}
.container {max-width:900px; margin:auto}
header {
  display:flex; justify-content:space-between; align-items:center;
  gap:12px; flex-wrap:wrap; margin-bottom:22px;
}
.brand {display:flex; align-items:center; gap:12px}
.logo {
  width:48px;height:48px;border-radius:14px;background:#193e35;
  display:grid;place-items:center;font-size:25px
}
h1 {font-size:21px;margin:0}
.subtitle {font-size:12px;color:var(--muted);margin-top:5px}
.connection {
  border:1px solid var(--line);border-radius:30px;padding:9px 13px;
  color:var(--muted);font-size:12px
}
.dot {display:inline-block;width:8px;height:8px;border-radius:50%;
  background:var(--orange);margin-right:7px}
.dot.online {background:var(--green)}
.intro,.card {
  background:var(--panel);border:1px solid var(--line);border-radius:18px;
  padding:21px;margin-bottom:16px
}
.intro {background:linear-gradient(120deg,#1c3445,#151f30)}
.intro h2 {margin:0 0 8px;font-size:24px}
.intro p {margin:0;color:var(--muted);line-height:1.6;font-size:14px}
.grid {display:grid;grid-template-columns:1fr 1fr;gap:16px}
.card {margin:0;min-width:0}
.card-title {font-size:15px;color:var(--muted);margin:0 0 15px}
.value {font-size:40px;font-weight:bold;margin:8px 0}
.unit {font-size:16px;color:var(--muted);font-weight:normal}
.small {font-size:12px;color:var(--muted)}
.bar {height:6px;background:#29384d;border-radius:10px;margin-top:15px;overflow:hidden}
.fill {height:100%;width:0;background:var(--blue);transition:width .3s}
.control {grid-column:1/-1}
.mode-row,.fan-row {display:flex;gap:10px;flex-wrap:wrap}
button {
  border:1px solid var(--line);border-radius:11px;padding:13px 17px;
  color:var(--text);background:#253348;font-weight:bold;cursor:pointer;
  font-size:13px
}
button.selected {background:var(--blue);border-color:var(--blue);color:#07182e}
button.on {background:var(--green);border-color:var(--green);color:#09251b}
button.off {background:#3b2931;border-color:#70404b}
button:disabled {opacity:.35;cursor:not-allowed}
.statusbox {
  display:flex;align-items:center;gap:12px;padding:16px;
  border-radius:13px;background:#101a29;margin:15px 0
}
.status-light {width:13px;height:13px;border-radius:50%;background:var(--red)}
.status-light.on {background:var(--green);box-shadow:0 0 12px #42d39280}
.status-text {font-size:23px;font-weight:bold}
.section-label {font-size:13px;font-weight:bold;margin:19px 0 10px}
.info {
  margin-top:14px;padding:13px;border-radius:11px;background:#101a29;
  color:var(--muted);font-size:12px;line-height:1.7
}
footer {text-align:center;color:var(--muted);font-size:12px;margin:20px 0}
@media(max-width:600px) {
  body {padding:15px}
  .grid {grid-template-columns:1fr}
  .control {grid-column:auto}
  .value {font-size:35px}
  button {flex:1}
}
</style>
</head>
<body>
<div class="container">
  <header>
    <div class="brand">
      <div class="logo">KA</div>
      <div><h1>Kandang Ayam IoT</h1><div class="subtitle">SISTEM MONITORING &amp; PENGENDALIAN</div></div>
    </div>
    <div class="connection"><span id="dot" class="dot"></span><span id="connection">Menghubungkan...</span></div>
  </header>

  <section class="intro">
    <h2>Monitoring Kandang Ayam</h2>
    <p>Pantau suhu dan kelembapan kandang serta kendalikan kipas melalui ESP32.</p>
  </section>

  <div class="grid">
    <section class="card">
      <h3 class="card-title">SUHU KANDANG</h3>
      <div class="value"><span id="temp">--</span> <span class="unit">°C</span></div>
      <div class="small" id="tempNote">Menunggu data sensor</div>
      <div class="bar"><div class="fill" id="tempBar"></div></div>
    </section>

    <section class="card">
      <h3 class="card-title">KELEMBAPAN UDARA</h3>
      <div class="value"><span id="hum">--</span> <span class="unit">%</span></div>
      <div class="small">Data sensor DHT11</div>
      <div class="bar"><div class="fill" id="humBar"></div></div>
    </section>

    <section class="card control">
      <h3 class="card-title">PENGATURAN KIPAS</h3>

      <div class="section-label">1. PILIH MODE PENGOPERASIAN</div>
      <div class="mode-row">
        <button id="manualBtn" onclick="setMode('manual')">MANUAL</button>
        <button id="autoBtn" onclick="setMode('auto')">OTOMATIS</button>
      </div>

      <div class="info" id="modeInfo">
        Mode Manual: kipas dikendalikan langsung menggunakan tombol ON dan OFF.
      </div>

      <div class="section-label">2. KONTROL KIPAS (KHUSUS MODE MANUAL)</div>
      <div class="statusbox">
        <span id="fanLight" class="status-light"></span>
        <span class="status-text" id="fanStatus">KIPAS MATI</span>
      </div>
      <div class="fan-row">
        <button id="onBtn" class="on" onclick="setFan('on')">NYALAKAN KIPAS</button>
        <button id="offBtn" class="off" onclick="setFan('off')">MATIKAN KIPAS</button>
      </div>

      <div class="info" id="fanInfo">
        Status kipas menunjukkan perintah yang dikirim ESP32 ke relay.
      </div>
    </section>
  </div>

  <footer>
    Sistem Monitoring Kandang Ayam · ESP32 Web Dashboard<br>
    Alamat perangkat: <span id="ip">--</span>
  </footer>
</div>

<script>
let commandBusy = false;

async function refreshStatus() {
  try {
    const response = await fetch('/api/status', {cache:'no-store'});
    if (!response.ok) throw new Error('Gagal membaca status');
    const data = await response.json();

    document.getElementById('dot').classList.toggle('online', data.wifi);
    document.getElementById('connection').textContent =
      data.wifi ? 'ESP32 Terhubung' : 'Wi-Fi Terputus';

    document.getElementById('temp').textContent =
      data.temperature === null ? '--' : data.temperature.toFixed(1);
    document.getElementById('hum').textContent =
      data.humidity === null ? '--' : data.humidity.toFixed(1);

    document.getElementById('tempNote').textContent =
      data.temperature === null ? 'Sensor belum terbaca' :
      data.temperature >= data.tempOn ? 'Suhu mencapai batas kipas otomatis' : 'Sensor berjalan normal';

    document.getElementById('tempBar').style.width =
      data.temperature === null ? '0%' :
      Math.max(0, Math.min(100, data.temperature / 50 * 100)) + '%';
    document.getElementById('humBar').style.width =
      data.humidity === null ? '0%' :
      Math.max(0, Math.min(100, data.humidity)) + '%';

    document.getElementById('fanStatus').textContent =
      data.fanOn ? 'KIPAS MENYALA' : 'KIPAS MATI';
    document.getElementById('fanLight').classList.toggle('on', data.fanOn);

    document.getElementById('manualBtn').classList.toggle('selected', !data.autoMode);
    document.getElementById('autoBtn').classList.toggle('selected', data.autoMode);

    document.getElementById('onBtn').disabled = data.autoMode;
    document.getElementById('offBtn').disabled = data.autoMode;

    document.getElementById('modeInfo').textContent = data.autoMode
      ? 'Mode Otomatis aktif: kipas ON saat suhu ≥ ' + data.tempOn + '°C dan OFF saat suhu ≤ ' + data.tempOff + '°C. Tombol ON/OFF manual dinonaktifkan.'
      : 'Mode Manual aktif: gunakan tombol NYALAKAN KIPAS atau MATIKAN KIPAS untuk mengontrol kipas.';

    document.getElementById('fanInfo').textContent = data.autoMode
      ? 'Kipas sedang dikendalikan otomatis berdasarkan pembacaan suhu DHT11.'
      : 'Kipas sedang menunggu perintah dari tombol ON atau OFF.';

    document.getElementById('ip').textContent = data.ip || '--';
  } catch (error) {
    document.getElementById('connection').textContent = 'Koneksi terputus';
    document.getElementById('dot').classList.remove('online');
  }
}

async function sendCommand(query) {
  if (commandBusy) return;
  commandBusy = true;
  try {
    const response = await fetch('/api/control?' + query, {method:'POST'});
    if (!response.ok) throw new Error('Perintah gagal');
  } catch (error) {
    document.getElementById('connection').textContent = 'Perintah gagal dikirim';
  } finally {
    commandBusy = false;
    await refreshStatus();
  }
}

function setMode(mode) {
  sendCommand('mode=' + mode);
}
function setFan(state) {
  sendCommand('mode=manual&fan=' + state);
}

refreshStatus();
setInterval(refreshStatus, 2000);
</script>
</body>
</html>
)rawliteral";

// ================= WIFI & MQTT RECONNECT =================
void ensureWifi() {
  wl_status_t st = WiFi.status();

  if (st == WL_CONNECTED) {
    lastWifiAttempt = millis();
    if (lastWifiLogged != WL_CONNECTED) {
      Serial.printf("[WIFI] OK | IP=%s | RSSI=%d dBm\n",
                    WiFi.localIP().toString().c_str(), WiFi.RSSI());
    }
    lastWifiLogged = WL_CONNECTED;
    return;
  }

  if (lastWifiLogged == WL_CONNECTED) {
    Serial.printf("[WIFI] TERPUTUS (status=%d), mencoba ulang...\n", st);
  }
  lastWifiLogged = st;

  unsigned long now = millis();
  if (now - lastWifiAttempt < WIFI_RECONNECT_MS) return;
  lastWifiAttempt = now;

  Serial.printf("[WIFI] reconnect ke %s (status=%d)\n", WIFI_SSID, st);
  if (!WiFi.reconnect()) {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }
}

void ensureMqtt() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (mqtt.connected()) return;

  unsigned long now = millis();
  if (now - lastMqttAttempt < MQTT_RECONNECT_MS) return;
  lastMqttAttempt = now;

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setBufferSize(1024);

  String clientId = String(DEVICE_ID) + "-" + String((uint32_t)ESP.getEfuseMac(), HEX);
  String willTopic = topicOf("status");
  String willPayload = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"online\":false}";

  bool ok;
  if (strlen(MQTT_USER) > 0) {
    ok = mqtt.connect(clientId.c_str(), MQTT_USER, MQTT_PASSWORD,
                      willTopic.c_str(), 1, true, willPayload.c_str());
  } else {
    ok = mqtt.connect(clientId.c_str(), willTopic.c_str(), 1, true, willPayload.c_str());
  }

  if (ok) {
    if (lastMqttLogged != 1) {
      Serial.printf("[MQTT] OK | %s:%d | topik=%s\n",
                    MQTT_HOST, MQTT_PORT, MQTT_TOPIC_BASE);
    }
    lastMqttLogged = 1;
    mqtt.subscribe(topicOf("command").c_str(), 1);
    publishStatus();
    publishTelemetry(true);
  } else {
    int rc = mqtt.state();
    if (lastMqttLogged != rc) {
      Serial.printf("[MQTT] GAGAL rc=%d (broker %s:%d)\n", rc, MQTT_HOST, MQTT_PORT);
    }
    lastMqttLogged = rc;
  }
}

// ================= WEB SERVER =================
void startWebIfNeeded() {
  if (webStarted || WiFi.status() != WL_CONNECTED) return;

  server.on("/", HTTP_GET, []() {
    server.send_P(200, "text/html", PAGE);
  });
  server.on("/api/status", HTTP_GET, handleStatus);
  server.on("/api/control", HTTP_POST, handleControl);
  server.on("/api/control", HTTP_GET, handleControl);
  server.begin();
  webStarted = true;

  Serial.print("[WEB] http://");
  Serial.println(WiFi.localIP());
}

// ================= SETUP =================
void setup() {
  Serial.begin(115200);
  delay(200);

  loadThresholds();
  printBootBanner();

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF);
  fanOn = false;
  autoMode = false;

  dht.begin();

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.persistent(false);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print("[WIFI] connecting");
  unsigned long wifiStart = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - wifiStart < 15000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() != WL_CONNECTED) {
    Serial.printf("[WIFI] belum terhubung (status=%d), mencoba ulang...\n", WiFi.status());
  }

  startWebIfNeeded();

  Serial.println("[BOOT] Sistem Monitoring Kandang Ayam siap");
}

// ================= LOOP =================
void loop() {
  ensureWifi();
  startWebIfNeeded();
  if (webStarted) server.handleClient();
  ensureMqtt();
  if (mqtt.connected()) mqtt.loop();

  updateSensor();
  updateAutomaticMode();
  publishTelemetry(false);

  if (millis() - lastSerialReport >= SERIAL_REPORT_MS) {
    lastSerialReport = millis();
    printLiveStatus();
  }
}
