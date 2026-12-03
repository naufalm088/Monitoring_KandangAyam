export const MQTT_URL =
  import.meta.env.VITE_MQTT_URL || "wss://broker.emqx.io:8084/mqtt";

export const TOPIC_BASE =
  import.meta.env.VITE_TOPIC_BASE || "coop/kandang-01";

export const DEVICE_ID =
  import.meta.env.VITE_DEVICE_ID || "kandang-01";

export const TOPICS = {
  telemetry: `${TOPIC_BASE}/telemetry`,
  status: `${TOPIC_BASE}/status`,
  command: `${TOPIC_BASE}/command`,
};

export const HISTORY_INTERVAL_MS = 10000;
export const REFRESH_TIMEOUT_MS = 5000;
export const COMMAND_ACK_TIMEOUT_MS = 15000;
