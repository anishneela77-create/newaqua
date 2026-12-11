/**
 * Aqua Guard - Live Dashboard Controller
 */

import { isFirebaseConfigured } from "./firebase-config.js";
import { observeAuthState, signOutUser, updateUserProfile } from "./auth.js";
import {
  listenConnectionStatus,
  listenTelemetry,
  listenSettings,
  listenRequests,
  listenHistory,
  listenHouseholds,
  updateWaterLimit,
  updateHouseholdLimit,
  setDemoConsumption,
  setPumpCommand,
  submitWaterRequest,
  reviewWaterRequest,
  getCurrentMonthKey
} from "./database.js";
import { renderDailyChart, renderMonthlyChart } from "./charts.js";
import { sendWhatsAppAlert } from "./whatsapp-config.js";

const ADMIN_EMAILS = [
  "anish@aquaguard.com",
  "rithwika@aquaguard.com",
  "lasya@aquaguard.com"
];

function isAdminUser() {
  if (currentProfile?.role === "owner" || currentProfile?.role === "admin") return true;
  if (currentUser?.email && ADMIN_EMAILS.includes(currentUser.email.toLowerCase())) return true;
  return false;
}
let currentUser = null;
let currentProfile = null;
let currentLimit = 0;
let currentConsumption = 0;
let latestHistory = { daily: {}, monthly: {} };
let lastAlertState = "GREEN";

// DOM Elements
const connectionPill = document.getElementById("connectionPill");
const connectionText = document.getElementById("connectionText");
const userRoleBadge = document.getElementById("userRoleBadge");
const userNameDisplay = document.getElementById("userNameDisplay");
const signOutBtn = document.getElementById("signOutBtn");
const configBanner = document.getElementById("configBanner");
const disconnectedBanner = document.getElementById("disconnectedBanner");

// KPIs
const kpiConsumption = document.getElementById("kpiConsumption");
const kpiLimit = document.getElementById("kpiLimit");
const kpiRemaining = document.getElementById("kpiRemaining");
const kpiPumpStatus = document.getElementById("kpiPumpStatus");
const kpiFlowRate = document.getElementById("kpiFlowRate");
const kpiTds = document.getElementById("kpiTds");
const progressFill = document.getElementById("progressFill");
const progressPercent = document.getElementById("progressPercent");
const progressNote = document.getElementById("progressNote");

// Owner Controls
const ownerLimitPanel = document.getElementById("ownerLimitPanel");
const municipalPanel = document.getElementById("municipalPanel");
const municipalTableBody = document.getElementById("municipalTableBody");
const limitForm = document.getElementById("limitForm");
const newLimitInput = document.getElementById("newLimitInput");
const pumpAutoBtn = document.getElementById("pumpAutoBtn");
const pumpOffBtn = document.getElementById("pumpOffBtn");

// Requests
const requestForm = document.getElementById("requestForm");
const requestQuotaInfo = document.getElementById("requestQuotaInfo");
const requestsTableBody = document.getElementById("requestsTableBody");

// History & Charts
const dailyChartCanvas = document.getElementById("dailyChart");
const monthlyChartCanvas = document.getElementById("monthlyChart");
const historyTableBody = document.getElementById("historyTableBody");
const exportCsvBtn = document.getElementById("exportCsvBtn");

function updateConnectionUI(isConnected) {
  if (isConnected) {
    connectionPill.className = "status-pill status-connected";
    connectionText.textContent = "Firebase Connected";
    disconnectedBanner.classList.remove("show");
  } else {
    connectionPill.className = "status-pill status-disconnected";
    connectionText.textContent = "Firebase Disconnected";
    if (isFirebaseConfigured()) {
      disconnectedBanner.classList.add("show");
    }
    // Do not simulate readings when disconnected
    kpiConsumption.textContent = "--";
    kpiFlowRate.textContent = "--";
    kpiTds.textContent = "--";
    kpiPumpStatus.innerHTML = `<span class="badge badge-off">UNKNOWN</span>`;
  }
}

function updateUsageCalculations() {
  if (!Number.isFinite(currentLimit) || currentLimit <= 0) {
    kpiLimit.textContent = "--";
    kpiRemaining.textContent = "--";
    progressFill.style.width = "0%";
    progressPercent.textContent = "0%";
    return;
  }

  kpiLimit.textContent = `${currentLimit.toFixed(1)} L`;
  const remaining = Math.max(0, currentLimit - currentConsumption);
  kpiRemaining.textContent = `${remaining.toFixed(1)} L`;

  const pct = Math.min(100, (currentConsumption / currentLimit) * 100);
  progressFill.style.width = `${pct.toFixed(1)}%`;
  progressPercent.textContent = `${pct.toFixed(1)}% used`;

  progressFill.classList.remove("warn", "danger");
  if (pct >= 100) {
    progressFill.classList.add("danger");
    progressNote.textContent = "Limit reached — pump automatically stopped.";
  } else if (pct >= 50) {
    progressFill.classList.add("warn");
    progressNote.textContent = "Over 50% of daily water limit used.";
  } else {
    progressNote.textContent = "Within safe daily household quota.";
  }

  // Keep Traffic Signal Hologram synced with consumption vs limit
  const signal = pct >= 100 ? "RED" : pct >= 50 ? "YELLOW" : "GREEN";
  if (signal !== lastAlertState) {
    if (signal === "YELLOW") {
      sendWhatsAppAlert(`⚠️ Aqua Guard Alert (AG001): 50% of your ${currentLimit.toFixed(1)} L water limit has been used (${currentConsumption.toFixed(1)} L).`, currentProfile?.phone);
    } else if (signal === "RED") {
      sendWhatsAppAlert(`🚨 Aqua Guard Alert (AG001): 100% water limit reached (${currentLimit.toFixed(1)} L). Pump has been stopped.`, currentProfile?.phone);
      if ("speechSynthesis" in window) {
        window.speechSynthesis.speak(new SpeechSynthesisUtterance("Alert! Daily water limit reached. Borewell pump stopped."));
      }
    }
    lastAlertState = signal;
  }
  const hologram = kpiPumpStatus.querySelector(".signal-hologram");
  if (hologram) {
    hologram.title = `Traffic Signal: ${signal}`;
    hologram.querySelector(".red")?.classList.toggle("active", signal === "RED");
    hologram.querySelector(".yellow")?.classList.toggle("active", signal === "YELLOW");
    hologram.querySelector(".green")?.classList.toggle("active", signal === "GREEN");
  }
}

function renderRequestsTable(requests) {
  const monthKey = getCurrentMonthKey();
  const userMonthCount = currentUser
    ? requests.filter((r) => r.userId === currentUser.uid && r.monthKey === monthKey).length
    : 0;

  requestQuotaInfo.textContent = `Used ${userMonthCount} of 2 requests this month (${monthKey}).`;

  const isOwner = isAdminUser();
  const visibleRequests = isOwner
    ? requests
    : requests.filter(
        (r) =>
          (currentUser && r.userId === currentUser.uid) ||
          (currentProfile?.householdId && r.userName === currentProfile.householdId)
      );

  if (!visibleRequests.length) {
    requestsTableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--slate-500);">No water increase requests yet.</td></tr>`;
    return;
  }

  requestsTableBody.innerHTML = visibleRequests
    .map((req) => {
      const badgeClass =
        req.status === "approved"
          ? "badge-approved"
          : req.status === "rejected"
          ? "badge-rejected"
          : "badge-pending";

      return `
        <tr>
          <td>${req.userName || req.userEmail || "User"}</td>
          <td>+${Number(req.requestedLitres || 0)} L</td>
          <td>${req.reason || "—"}</td>
          <td>${req.monthKey || "—"}</td>
          <td><span class="badge ${badgeClass}">${req.status}</span></td>
        </tr>
      `;
    })
    .join("");
}

function renderHistoryTable(dailyData = {}) {
  const entries = Object.entries(dailyData).sort(([a], [b]) => b.localeCompare(a));
  if (!entries.length) {
    historyTableBody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--slate-500);">No historical records in Firebase yet.</td></tr>`;
    return;
  }

  historyTableBody.innerHTML = entries
    .map(([date, item]) => {
      return `
        <tr>
          <td>${date}</td>
          <td>${Number(item.consumptionLitres || 0).toFixed(1)} L</td>
          <td>${Number(item.limitLitres || 0).toFixed(1)} L</td>
          <td>${item.avgTdsPpm != null ? `${item.avgTdsPpm} ppm` : "—"}</td>
        </tr>
      `;
    })
    .join("");
}

const updateDetailsModal = document.getElementById("updateDetailsModal");
const updateDetailsForm = document.getElementById("updateDetailsForm");

document.getElementById("updateDetailsBtn")?.addEventListener("click", () => {
  if (!currentUser) return;
  document.getElementById("updPhone").value = currentProfile?.phone || "";
  document.getElementById("updResidents").value = currentProfile?.residents_count || 1;
  updateDetailsModal.style.display = "grid";
});

document.getElementById("closeDetailsModal")?.addEventListener("click", () => {
  updateDetailsModal.style.display = "none";
});

updateDetailsForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  const newPhone = document.getElementById("updPhone").value.trim();
  const newResidents = Number(document.getElementById("updResidents").value || 1);
  try {
    await updateUserProfile(currentUser.uid, {
      name: currentProfile?.name || currentUser.email,
      phone: newPhone,
      residents_count: newResidents
    });
    currentProfile = { ...currentProfile, phone: newPhone, residents_count: newResidents };
    updateDetailsModal.style.display = "none";
    alert("Details updated!");
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById("resetUsageBtn")?.addEventListener("click", async () => {
  try {
    await setDemoConsumption("AG001", 0, currentLimit || 2);
    lastAlertState = "GREEN";
    await sendWhatsAppAlert(`🔄 Aqua Guard (AG001): Water usage has been reset to 0 L. Pump is ready.`, currentProfile?.phone);
  } catch (err) {
    alert(err.message);
  }
});

// Event Listeners
signOutBtn.addEventListener("click", async () => {
  await signOutUser();
  window.location.href = "login.html";
});

limitForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdminUser()) {
    alert("Only authorized admins/owners can update the water limit.");
    return;
  }
  try {
    await updateWaterLimit(newLimitInput.value, currentProfile.name || currentUser.email);
    newLimitInput.value = "";
  } catch (err) {
    alert(err.message);
  }
});

pumpAutoBtn?.addEventListener("click", async () => {
  if (!isAdminUser()) return;
  await setPumpCommand("AUTO");
});

pumpOffBtn?.addEventListener("click", async () => {
  if (!isAdminUser()) return;
  await setPumpCommand("OFF");
});

document.getElementById("demoGreenBtn")?.addEventListener("click", async () => {
  if (!isAdminUser()) return;
  await setDemoConsumption("AG001", 0);
});

document.getElementById("demoYellowBtn")?.addEventListener("click", async () => {
  if (!isAdminUser()) return;
  const half = (currentLimit > 0 ? currentLimit : 135) * 0.55;
  await setDemoConsumption("AG001", half.toFixed(1));
});

document.getElementById("demoRedBtn")?.addEventListener("click", async () => {
  if (!isAdminUser()) return;
  const full = currentLimit > 0 ? currentLimit : 135;
  await setDemoConsumption("AG001", full);
});

requestForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  const litres = document.getElementById("reqLitres").value;
  const reason = document.getElementById("reqReason").value;
  try {
    await submitWaterRequest({
      userId: currentUser.uid,
      userName: currentProfile?.name || currentUser.email,
      userEmail: currentUser.email,
      requestedLitres: litres,
      reason
    });
    requestForm.reset();
  } catch (err) {
    alert(err.message);
  }
});

requestsTableBody.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn || !isAdminUser()) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  const litres = Number(btn.dataset.litres || 0);
  const decision = action === "approve" ? "approved" : "rejected";

  try {
    await reviewWaterRequest(
      id,
      decision,
      currentProfile?.name || currentUser.email,
      currentLimit,
      litres
    );
  } catch (err) {
    alert(err.message);
  }
});

exportCsvBtn.addEventListener("click", () => {
  const entries = Object.entries(latestHistory.daily || {}).sort(([a], [b]) => a.localeCompare(b));
  if (!entries.length) {
    alert("No history data available to export.");
    return;
  }
  const rows = [["Date", "Consumption (L)", "Limit (L)", "Avg TDS (ppm)"]];
  entries.forEach(([date, item]) => {
    rows.push([date, item.consumptionLitres || 0, item.limitLitres || 0, item.avgTdsPpm || ""]);
  });
  const csv = rows.map((r) => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `aqua-guard-report-${getCurrentMonthKey()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

// Initialize Auth & Live Listeners
if (!isFirebaseConfigured()) {
  configBanner.classList.add("show");
  updateConnectionUI(false);
} else {
  observeAuthState(({ configured, user, profile }) => {
    if (configured && !user) {
      window.location.href = "login.html";
      return;
    }
    currentUser = user;
    currentProfile = profile;
    if (isAdminUser()) {
      window.location.href = "admin-dashboard.html";
      return;
    }
    userNameDisplay.textContent = profile?.name || user?.email || "User";
    userRoleBadge.textContent = "household";
    if (ownerLimitPanel) ownerLimitPanel.style.display = "none";
    if (municipalPanel) municipalPanel.style.display = "none";

    listenConnectionStatus(updateConnectionUI);

    listenTelemetry((telemetry) => {
      if (!telemetry) return;
      currentConsumption = Number(telemetry.currentConsumptionLitres || 0);
      if (telemetry.dailyLimitLitres > 0) {
        currentLimit = Number(telemetry.dailyLimitLitres);
      }
      kpiConsumption.textContent = `${currentConsumption.toFixed(1)} L`;
      kpiFlowRate.textContent = `${Number(telemetry.flowRateLpm || 0).toFixed(2)} L/min`;
      const tdsVal = Number(telemetry.tdsPpm || 0);
      const tdsQuality = tdsVal <= 300 ? "Safe" : tdsVal <= 500 ? "Moderate" : "Unsafe";
      kpiTds.textContent = `${tdsVal.toFixed(0)} ppm (${tdsQuality})`;

      const isOn = String(telemetry.pumpStatus).toUpperCase() === "ON";
      const signal = String(telemetry.trafficSignal || "GREEN").toUpperCase();
      kpiPumpStatus.innerHTML = `
        <span class="badge ${isOn ? "badge-on" : "badge-off"}">${isOn ? "ON" : "OFF"}</span>
        <div class="signal-hologram" title="Traffic Signal: ${signal}">
          <span class="signal-bulb red ${signal === "RED" ? "active" : ""}"></span>
          <span class="signal-bulb yellow ${signal === "YELLOW" ? "active" : ""}"></span>
          <span class="signal-bulb green ${signal === "GREEN" ? "active" : ""}"></span>
        </div>
      `;
      updateUsageCalculations();
    });

    listenSettings((settings) => {
      if (!settings || currentLimit > 0) return;
      currentLimit = Number(settings.householdLimitLitres || 0);
      updateUsageCalculations();
    });

    listenRequests(renderRequestsTable);

    listenHistory((history) => {
      latestHistory = history || { daily: {}, monthly: {} };
      renderDailyChart(dailyChartCanvas, latestHistory.daily || {});
      renderMonthlyChart(monthlyChartCanvas, latestHistory.monthly || {});
      renderHistoryTable(latestHistory.daily || {});
    });

    listenHouseholds((households) => {
      if (!municipalTableBody) return;
      const entries = Object.entries(households || {});
      if (!entries.length) {
        municipalTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--slate-500);">No households registered in /households yet.</td></tr>`;
        return;
      }
      municipalTableBody.innerHTML = entries
        .map(([id, h]) => {
          const consVal = Number(h.daily_used_litres ?? h.telemetry?.currentConsumptionLitres ?? 0);
          const limVal = Number(h.daily_limit_litres ?? h.settings?.householdLimitLitres ?? 0);
          const cons = consVal.toFixed(1);
          const lim = limVal.toFixed(1);
          const tds = Number(h.current_tds ?? h.telemetry?.tdsPpm ?? 0).toFixed(0);
          const pct = limVal > 0 ? (consVal / limVal) * 100 : 0;
          const sig = String(h.traffic_signal || (pct >= 100 ? "RED" : pct >= 50 ? "YELLOW" : "GREEN")).toUpperCase();
          const sigClass =
            sig === "RED" ? "badge-rejected" : sig === "YELLOW" ? "badge-pending" : "badge-approved";
          const pumpOn = h.pump_status === true || String(h.telemetry?.pumpStatus || "OFF").toUpperCase() === "ON";
          return `
            <tr>
              <td><strong>${id}</strong></td>
              <td>${h.house_number ? `House ${h.house_number} (${h.house_size || ""})` : h.address || "—"}</td>
              <td>${cons} L</td>
              <td>${lim} L</td>
              <td>${tds} ppm</td>
              <td><span class="badge ${sigClass}">${sig}</span></td>
              <td><span class="badge ${pumpOn ? "badge-on" : "badge-off"}">${pumpOn ? "ON" : "OFF"}</span></td>
            </tr>
          `;
        })
        .join("");
    });

    municipalTableBody?.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-household]");
      if (!btn || !isAdminUser()) return;
      const hhId = btn.dataset.household;
      const nextVal = prompt(`Enter new water limit (Litres) for ${hhId}:`, btn.dataset.limit || "500");
      if (nextVal === null) return;
      try {
        await updateHouseholdLimit(hhId, nextVal);
      } catch (err) {
        alert(err.message);
      }
    });
  });
}
