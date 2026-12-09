/*
 * Aqua Guard - Municipal Office (Admin) ESP32 Firmware
 *
 * Reads household telemetry (water consumption, limit, trafficSignal, TDS)
 * from Firebase Realtime Database and drives a Traffic Signal LED module
 * at the Municipal Office dashboard.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>

const char* WIFI_SSID = "dattu laptop";
const char* WIFI_PASSWORD = "13241324";
const char* FIREBASE_DB_URL = "https://newaqua-e1498-default-rtdb.asia-southeast1.firebasedatabase.app";

// Traffic Signal Module Pins
#define LED_RED    13
#define LED_GREEN  14
#define LED_YELLOW 25

void setTrafficSignal(const String& signal) {
  digitalWrite(LED_GREEN, signal == "GREEN" ? HIGH : LOW);
  digitalWrite(LED_YELLOW, signal == "YELLOW" ? HIGH : LOW);
  digitalWrite(LED_RED, signal == "RED" ? HIGH : LOW);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  setTrafficSignal("GREEN");

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Municipal ESP32 connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nConnected.");
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    WiFiClientSecure client;
    client.setInsecure();
    HTTPClient http;
    String url = String(FIREBASE_DB_URL) + "/households/AG001.json";
    http.begin(client, url);
    int code = http.GET();
    if (code == 200) {
      String payload = http.getString();
      String signal = "GREEN";
      if (payload.indexOf("\"RED\"") >= 0) signal = "RED";
      else if (payload.indexOf("\"YELLOW\"") >= 0) signal = "YELLOW";

      setTrafficSignal(signal);
      Serial.printf("[Municipal] Signal: %s | Data: %s\n", signal.c_str(), payload.c_str());
    }
    http.end();
  }
  delay(3000);
}
