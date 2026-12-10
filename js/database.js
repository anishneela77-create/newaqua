/**
 * Aqua Guard - Firebase Realtime Database Service
 *
 * All telemetry, settings, requests, and history come directly from Firebase.
 * No simulated or hardcoded fallback readings are generated when disconnected.
 */

import {
  ref,
  onValue,
  set,
  push,
  update,
  get,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { db, isFirebaseConfigured } from "./firebase-config.js";

/**
 * Listen to Firebase Realtime Database connection status (.info/connected).
 */
export function listenConnectionStatus(callback) {
  if (!isFirebaseConfigured() || !db) {
    callback(false);
    return () => {};
  }
  const connectedRef = ref(db, ".info/connected");
  return onValue(connectedRef, (snap) => {
    callback(snap.val() === true);
  });
}

/**
 * Listen to all households at /households (for Municipal Office / Admin Dashboard).
 */
export function listenHouseholds(callback) {
  if (!isFirebaseConfigured() || !db) return () => {};
  return onValue(ref(db, "households"), (snap) => {
    callback(snap.exists() ? snap.val() : {});
  });
}

/**
 * Update a specific household's daily_limit_litres (Admin / Municipal only).
 */
export async function updateHouseholdLimit(householdId, limitLitres) {
  if (!isFirebaseConfigured() || !db) {
    throw new Error("Firebase is not configured.");
  }
  const parsed = Number(limitLitres);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("Water limit must be a positive number.");
  }
  await update(ref(db, `households/${householdId}`), {
    daily_limit_litres: parsed
  });
}

/**
 * Listen to live hardware telemetry for a household (defaults to AG001) at /households/{id}.
 */
export function listenTelemetry(callback, householdId = "AG001") {
  if (!isFirebaseConfigured() || !db) return () => {};
  return onValue(ref(db, `households/${householdId}`), (snap) => {
    if (!snap.exists()) {
      callback(null);
      return;
    }
    const h = snap.val();
    const used = Number(h.daily_used_litres || 0);
    const limit = Number(h.daily_limit_litres || 0);
    const pct = limit > 0 ? (used / limit) * 100 : 0;
    const signal = pct >= 100 ? "RED" : pct >= 50 ? "YELLOW" : "GREEN";
    callback({
      currentConsumptionLitres: used,
      dailyLimitLitres: limit,
      flowRateLpm: Number(h.flow_rate_lpm || 0),
      tdsPpm: Number(h.current_tds || 0),
      pumpStatus: h.pump_status === true && used < limit ? "ON" : "OFF",
      trafficSignal: signal
    });
  });
}

/**
 * Listen to household water limit settings at /settings.
 */
export function listenSettings(callback) {
  if (!isFirebaseConfigured() || !db) return () => {};
  return onValue(ref(db, "settings"), (snap) => {
    callback(snap.exists() ? snap.val() : null);
  });
}

/**
 * Listen to water increase requests at /limit_requests.
 */
export function listenRequests(callback) {
  if (!isFirebaseConfigured() || !db) return () => {};
  return onValue(ref(db, "limit_requests"), (snap) => {
    if (!snap.exists()) {
      callback([]);
      return;
    }
    const raw = snap.val();
    const list = Object.entries(raw).map(([id, val]) => ({
      id,
      userId: val.userId || null,
      householdId: val.household_id || "AG001",
      userName: val.userName || val.household_id || val.userEmail || "Household",
      requestedLitres: val.additional_litres ?? val.requestedLitres ?? 0,
      reason: val.reason || "—",
      monthKey: val.monthKey || "—",
      status: val.status || "pending",
      createdAt: val.created_at || val.createdAt || 0,
      reviewedBy: val.reviewedBy || (val.resolved_at ? "Admin" : null)
    }));
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    callback(list);
  });
}

/**
 * Listen to daily and monthly consumption history at /history.
 */
export function listenHistory(callback) {
  if (!isFirebaseConfigured() || !db) return () => {};
  return onValue(ref(db, "history"), (snap) => {
    callback(snap.exists() ? snap.val() : { daily: {}, monthly: {} });
  });
}

/**
 * Update the household water limit (Owner only).
 */
export async function updateWaterLimit(limitLitres, updatedBy) {
  if (!isFirebaseConfigured() || !db) {
    throw new Error("Firebase is not configured.");
  }
  const parsed = Number(limitLitres);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("Water limit must be a positive number.");
  }
  await update(ref(db, "settings"), {
    householdLimitLitres: parsed,
    updatedBy,
    updatedAt: serverTimestamp()
  });
}

/**
 * Set demo/test consumption for a household (Admin only).
 */
export async function setDemoConsumption(householdId, usedLitres, limitLitres = 135) {
  if (!isFirebaseConfigured() || !db) {
    throw new Error("Firebase is not configured.");
  }
  const used = Number(usedLitres);
  const limit = Number(limitLitres) || 135;
  const pct = limit > 0 ? (used / limit) * 100 : 0;
  const signal = pct >= 100 ? "RED" : pct >= 50 ? "YELLOW" : "GREEN";
  await update(ref(db, `households/${householdId}`), {
    daily_used_litres: used,
    traffic_signal: signal,
    pump_status: used < limit,
    reset_requested: used === 0
  });
}

/**
 * Send pump control command ('AUTO', 'ON', 'OFF') to /device/control.
 */
export async function setPumpCommand(command) {
  if (!isFirebaseConfigured() || !db) {
    throw new Error("Firebase is not configured.");
  }
  await update(ref(db, "device/control"), {
    pumpCommand: command
  });
}

/**
 * Get current month key in YYYY-MM format.
 */
export function getCurrentMonthKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Submit a water increase request (max 2 per month per user).
 */
export async function submitWaterRequest({ userId, userName, userEmail, requestedLitres, reason }) {
  if (!isFirebaseConfigured() || !db) {
    throw new Error("Firebase is not configured.");
  }
  const litres = Number(requestedLitres);
  if (!Number.isFinite(litres) || litres <= 0) {
    throw new Error("Requested litres must be greater than 0.");
  }

  const monthKey = getCurrentMonthKey();
  const snap = await get(ref(db, "limit_requests"));
  let countThisMonth = 0;
  if (snap.exists()) {
    Object.values(snap.val()).forEach((reqItem) => {
      if (reqItem.userId === userId && reqItem.monthKey === monthKey) {
        countThisMonth += 1;
      }
    });
  }

  if (countThisMonth >= 2) {
    throw new Error("Monthly limit reached: maximum 2 water increase requests allowed per month.");
  }

  const newReqRef = push(ref(db, "limit_requests"));
  await set(newReqRef, {
    userId,
    household_id: "AG001",
    userName,
    userEmail,
    additional_litres: litres,
    reason: reason.trim(),
    monthKey,
    status: "pending",
    created_at: serverTimestamp(),
    reviewedBy: null,
    resolved_at: null
  });
}

/**
 * Approve or reject a water increase request (Admin only).
 * Records the reviewer's email/account and updates daily_limit_litres on approval.
 */
export async function reviewWaterRequest(requestId, decision, reviewerAccount, currentLimit, requestedLitres, householdId = "AG001") {
  if (!isFirebaseConfigured() || !db) {
    throw new Error("Firebase is not configured.");
  }
  const status = decision === "approved" ? "approved" : "rejected";
  await update(ref(db, `limit_requests/${requestId}`), {
    status,
    reviewedBy: reviewerAccount,
    resolved_at: serverTimestamp()
  });

  if (status === "approved") {
    const newLimit = Number(currentLimit || 0) + Number(requestedLitres || 0);
    await update(ref(db, `households/${householdId}`), {
      daily_limit_litres: newLimit
    });
  }
}
