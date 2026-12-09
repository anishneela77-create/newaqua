/**
 * Aqua Guard - Firebase Configuration
 *
 * Replace the placeholder values below with your actual Firebase project credentials
 * from the Firebase Console (Project Settings -> General -> Your apps -> Web app).
 *
 * Uses Firebase v10 modular SDK via CDN.
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCUWJkCpvwLuNxnrn0i2wniFI_tChlVL5Y",
  authDomain: "newaqua-e1498.firebaseapp.com",
  databaseURL: "https://newaqua-e1498-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "newaqua-e1498",
  storageBucket: "newaqua-e1498.firebasestorage.app",
  messagingSenderId: "695378324253",
  appId: "1:695378324253:web:2cebaf0eb808679fb0cff4",
  measurementId: "G-1K7MF3JVNZ"
};

/**
 * Checks whether the user has replaced the placeholder Firebase credentials.
 * @returns {boolean}
 */
export function isFirebaseConfigured() {
  return (
    firebaseConfig.apiKey !== "YOUR_API_KEY" &&
    !firebaseConfig.databaseURL.includes("YOUR_PROJECT_ID") &&
    firebaseConfig.projectId !== "YOUR_PROJECT_ID"
  );
}

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured()) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
}

export { app, auth, db };
