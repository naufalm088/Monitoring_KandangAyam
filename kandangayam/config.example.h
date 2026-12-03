#pragma once

// Salin file ini menjadi config.h lalu isi kredensial Anda.
// File config.h tidak di-commit ke GitHub (lihat .gitignore).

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
