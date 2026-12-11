/*
 * Aqua Guard - Municipal Office (Admin) ESP32 Firmware
 *
 * Reads household AG001 telemetry from Firebase Realtime Database
 * and drives the Municipal Office Traffic Signal LEDs (and optional 16x2 I2C LCD).
 *
 * Wiring:
 * - Traffic Signal: Red -> GPIO 13, Green -> GPIO 14, Yellow -> GPIO 25, GND -> GND
 * - Optional I2C LCD (16x2): SDA -> GPIO 21, SCL -> GPIO 22, VCC -> 5V, GND -> GND
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>

// Set to true if you attach a 16x2 I2C LCD (requires LiquidCrystal_I2C library)
#define USE_LCD false
#if USE_LCD
  #include <Wire.h>
  #include <LiquidCrystal_I2C.h>
  LiquidCrystal_I2C lcd(0x27, 16, 2);
#endif

const char* WIFI_SSID = "DESKTOP-9CFSVRE 4739";
const char* WIFI_PASSWORD = "Lv741&84";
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

String extractJsonValue(const String& json, const String& key) {
  int idx = json.indexOf("\"" + key + "\":");
  if (idx < 0) return "";
  int start = json.indexOf(":", idx) + 1;
  int end = json.indexOf(",", start);
  if (end < 0) end = json.indexOf("}", start);
  String val = json.substring(start, end);
  val.replace("\"", "");
  val.trim();
  return val;
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  setTrafficSignal("GREEN");

#if USE_LCD
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Aqua Guard Admin");
  lcd.setCursor(0, 1);
  lcd.print("Connecting WiFi");
#endif

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Municipal ESP32 connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nConnected! IP: " + WiFi.localIP().toString());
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
      String used = extractJsonValue(payload, "daily_used_litres");
      String tds = extractJsonValue(payload, "current_tds");
      String signal = extractJsonValue(payload, "traffic_signal");
      if (signal == "") signal = "GREEN";

      setTrafficSignal(signal);
      Serial.printf("[Municipal] AG001 | Used: %s L | TDS: %s ppm | Signal: %s\n",
                    used.c_str(), tds.c_str(), signal.c_str());

#if USE_LCD
      lcd.clear();
      lcd.setCursor(0, 0);
      lcd.print("AG001:" + used + "L " + signal);
      lcd.setCursor(0, 1);
      lcd.print("TDS: " + tds + " ppm");
#endif
    }
    http.end();
  }
  delay(3000);
}
