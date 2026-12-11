/*
 * Aqua Guard - ESP32 Smart Borewell Water Management Firmware
 *
 * Hardware:
 * - ESP32 Dev Module
 * - Water Flow Sensor (YF-S201) -> GPIO 27 (Interrupt)
 * - TDS Sensor (Analog)         -> GPIO 34 (ADC1)
 * - 5V Relay Module (Active LOW/HIGH configurable) -> GPIO 26
 *
 * Safety:
 * - The water limit is stored locally in `localLimitLitres`.
 * - Even if Wi-Fi or Firebase disconnects, the ESP32 continues counting
 *   litres and immediately turns OFF the pump relay when the limit is reached.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>

// ---------------- Wi-Fi & Firebase Placeholders ----------------
const char* WIFI_SSID = "DESKTOP-9CFSVRE 4739";
const char* WIFI_PASSWORD = "Lv741&84";
const char* FIREBASE_DB_URL = "https://newaqua-e1498-default-rtdb.asia-southeast1.firebasedatabase.app";
const char* FIREBASE_AUTH_SECRET = ""; // Optional: Database secret or ID token

// ---------------- Pin Definitions ----------------
#define FLOW_SENSOR_PIN 27
#define TDS_SENSOR_PIN  32
#define RELAY_PIN       26
#define LED_RED         13
#define LED_GREEN       14
#define LED_YELLOW      25

// Relay logic (Active-HIGH relay module)
#define PUMP_ON_STATE   HIGH
#define PUMP_OFF_STATE  LOW

// ---------------- State Variables ----------------
volatile unsigned long flowPulseCount = 0;
float currentConsumptionLitres = 0.0;
float localLimitLitres = 135.0; // BIS benchmark (135 L/person/day)
float flowRateLpm = 0.0;
float tdsPpm = 0.0;
bool pumpIsOn = false;
String pumpCommand = "AUTO"; // "AUTO" or "OFF"

unsigned long lastMeasureMs = 0;
unsigned long lastSyncMs = 0;
unsigned long lastDailyResetMs = 0;
const unsigned long TWENTY_FOUR_HOURS_MS = 86400000UL;

volatile unsigned long lastPulseMicros = 0;

void IRAM_ATTR flowPulseISR() {
  unsigned long nowMicros = micros();
  if (nowMicros - lastPulseMicros >= 2000) { // Ignore <2ms EMI noise spikes
    flowPulseCount++;
    lastPulseMicros = nowMicros;
  }
}

void setPumpRelay(bool turnOn) {
  pumpIsOn = turnOn;
  digitalWrite(RELAY_PIN, turnOn ? PUMP_ON_STATE : PUMP_OFF_STATE);
}

String updateTrafficSignal() {
  float pct = (localLimitLitres > 0) ? (currentConsumptionLitres / localLimitLitres) * 100.0 : 0.0;
  String sig = "GREEN";
  if (pct >= 100.0) sig = "RED";
  else if (pct >= 50.0) sig = "YELLOW";

  digitalWrite(LED_GREEN, sig == "GREEN" ? HIGH : LOW);
  digitalWrite(LED_YELLOW, sig == "YELLOW" ? HIGH : LOW);
  digitalWrite(LED_RED, sig == "RED" ? HIGH : LOW);
  return sig;
}

float readTdsPpm() {
  int raw = analogRead(TDS_SENSOR_PIN);
  float voltage = raw * (3.3 / 4095.0);
  // Standard empirical TDS conversion (temperature compensated at ~25C)
  float tds = (133.42 * voltage * voltage * voltage
             - 255.86 * voltage * voltage
             + 857.39 * voltage) * 0.5;
  return tds < 0 ? 0 : tds;
}

void syncWithFirebase() {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;

  // 1. Push live telemetry to /households/AG001.json
  String telemetryUrl = String(FIREBASE_DB_URL) + "/households/AG001.json";
  if (strlen(FIREBASE_AUTH_SECRET) > 0) {
    telemetryUrl += "?auth=" + String(FIREBASE_AUTH_SECRET);
  }

  String sig = updateTrafficSignal();
  String payload = "{";
  payload += "\"daily_used_litres\":" + String(currentConsumptionLitres, 2) + ",";
  payload += "\"flow_rate_lpm\":" + String(flowRateLpm, 2) + ",";
  payload += "\"current_tds\":" + String(round(tdsPpm), 0) + ",";
  payload += "\"pump_status\":" + String(pumpIsOn ? "true" : "false") + ",";
  payload += "\"traffic_signal\":\"" + sig + "\"";
  payload += "}";

  http.begin(client, telemetryUrl);
  http.addHeader("Content-Type", "application/json");
  int httpCode = http.PATCH(payload);
  Serial.printf("[Firebase PATCH %d] Used: %.2f L | Flow: %.2f L/m | TDS: %.0f ppm | Signal: %s\n",
                httpCode, currentConsumptionLitres, flowRateLpm, tdsPpm, sig.c_str());
  http.end();

  // 2. Fetch configured household limit from /households/AG001/daily_limit_litres.json
  String limitUrl = String(FIREBASE_DB_URL) + "/households/AG001/daily_limit_litres.json";
  http.begin(client, limitUrl);
  int code = http.GET();
  if (code == 200) {
    float remoteLimit = http.getString().toFloat();
    if (remoteLimit > 0) {
      localLimitLitres = remoteLimit;
    }
  }
  http.end();

  // 3. Check if website requested a usage reset
  String resetUrl = String(FIREBASE_DB_URL) + "/households/AG001/reset_requested.json";
  http.begin(client, resetUrl);
  if (http.GET() == 200) {
    String req = http.getString();
    req.trim();
    if (req == "true") {
      currentConsumptionLitres = 0.0;
      http.end();
      http.begin(client, String(FIREBASE_DB_URL) + "/households/AG001.json");
      http.addHeader("Content-Type", "application/json");
      http.PATCH("{\"reset_requested\":false,\"daily_used_litres\":0}");
    }
  }
  http.end();

  // 4. Fetch pump command from /device/control/pumpCommand.json
  String cmdUrl = String(FIREBASE_DB_URL) + "/device/control/pumpCommand.json";
  http.begin(client, cmdUrl);
  if (http.GET() == 200) {
    String cmd = http.getString();
    cmd.replace("\"", "");
    cmd.trim();
    if (cmd == "AUTO" || cmd == "OFF") {
      pumpCommand = cmd;
    }
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  setPumpRelay(false);
  updateTrafficSignal();

  pinMode(FLOW_SENSOR_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(FLOW_SENSOR_PIN), flowPulseISR, FALLING);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 10000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("Wi-Fi Connected! IP: ");
    Serial.println(WiFi.localIP());

    // Resume saved daily_used_litres from Firebase so reboots/uploads don't reset it to 0
    WiFiClientSecure client;
    client.setInsecure();
    HTTPClient http;
    http.begin(client, String(FIREBASE_DB_URL) + "/households/AG001/daily_used_litres.json");
    if (http.GET() == 200) {
      float savedUsed = http.getString().toFloat();
      if (savedUsed > 0) {
        currentConsumptionLitres = savedUsed;
      }
    }
    http.end();
  } else {
    Serial.println("Wi-Fi Failed! Check 2.4GHz SSID/password.");
  }
}

void loop() {
  unsigned long now = millis();

  // Measure flow & enforce local safety every 1 second
  if (now - lastMeasureMs >= 1000) {
    detachInterrupt(digitalPinToInterrupt(FLOW_SENSOR_PIN));
    unsigned long pulses = flowPulseCount;
    flowPulseCount = 0;
    attachInterrupt(digitalPinToInterrupt(FLOW_SENSOR_PIN), flowPulseISR, FALLING);

    // YF-S201 calibration: ~7.5 pulses per second = 1 L/min
    flowRateLpm = pulses / 7.5;
    currentConsumptionLitres += (flowRateLpm / 60.0);
    tdsPpm = readTdsPpm();
    lastMeasureMs = now;

    // Independent local safety enforcement (works offline)
    if (currentConsumptionLitres >= localLimitLitres || pumpCommand == "OFF") {
      setPumpRelay(false);
    } else if (pumpCommand == "AUTO") {
      setPumpRelay(true);
    }
    updateTrafficSignal();
  }

  // Sync with Firebase every 3 seconds
  if (now - lastSyncMs >= 3000) {
    syncWithFirebase();
    lastSyncMs = now;
  }

  // Reset daily consumption every 24 hours (not on upload/reboot)
  if (now - lastDailyResetMs >= TWENTY_FOUR_HOURS_MS) {
    currentConsumptionLitres = 0.0;
    lastDailyResetMs = now;
    syncWithFirebase();
  }
}
