# Aqua Guard — Smart Borewell Water Management System

Aqua Guard is an IoT-based borewell water management application built with **HTML5, CSS3, JavaScript, Firebase Realtime Database, Firebase Authentication, and ESP32**.

## Project Structure

- `index.html` — Landing page (branding, problem & solution, how it works, features, hardware overview)
- `login.html` — Sign In / Register with Owner and Household User roles
- `dashboard.html` — Live IoT dashboard (consumption, limit, remaining water, pump status, flow rate, TDS, 2/month water increase requests, daily/monthly charts, CSV export)
- `css/variables.css`, `css/styles.css`, `css/dashboard.css` — Modular navy & aquatic-blue stylesheets
- `js/firebase-config.js` — Configurable Firebase credentials
- `js/auth.js` — Firebase Authentication & role management
- `js/database.js` — Firebase Realtime Database listeners & mutations
- `js/charts.js` — Chart.js daily & monthly consumption charts
- `js/dashboard.js` — Dashboard UI controller
- `hardware/aqua_guard_esp32.ino` — ESP32 firmware with offline local water-limit safety enforcement
- `firebase-schema.json` — Firebase Realtime Database schema reference

## Setup Instructions

1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication** (Email/Password) and **Realtime Database**.
3. Copy your Web App credentials into `js/firebase-config.js`.
4. (Optional) Import `firebase-schema.json` into your Realtime Database to initialize the structure.
5. Update Wi-Fi and Firebase URL in `hardware/aqua_guard_esp32.ino` and flash it to your ESP32.
6. Serve the project with any static web server (e.g. VS Code Live Server or `npx serve .`).
