/**
 * Aqua Guard - Consumption History Charts (Chart.js)
 */

let dailyChartInstance = null;
let monthlyChartInstance = null;

/**
 * Render or update the Daily Water Consumption bar chart.
 */
export function renderDailyChart(canvasEl, dailyData = {}) {
  if (!canvasEl || typeof Chart === "undefined") return;

  const entries = Object.entries(dailyData).sort(([a], [b]) => a.localeCompare(b));
  const labels = entries.map(([date]) => date);
  const consumption = entries.map(([, v]) => Number(v.consumptionLitres || 0));
  const limits = entries.map(([, v]) => Number(v.limitLitres || 0));

  if (dailyChartInstance) {
    dailyChartInstance.destroy();
  }

  dailyChartInstance = new Chart(canvasEl, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Consumption (L)",
          data: consumption,
          backgroundColor: "#0284c7",
          borderRadius: 6
        },
        {
          label: "Daily Limit (L)",
          data: limits,
          type: "line",
          borderColor: "#0a192f",
          borderWidth: 2,
          pointRadius: 3,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "top" }
      },
      scales: {
        y: { beginAtZero: true, title: { display: true, text: "Litres" } }
      }
    }
  });
}

/**
 * Render or update the Monthly Water Consumption line chart.
 */
export function renderMonthlyChart(canvasEl, monthlyData = {}) {
  if (!canvasEl || typeof Chart === "undefined") return;

  const entries = Object.entries(monthlyData).sort(([a], [b]) => a.localeCompare(b));
  const labels = entries.map(([month]) => month);
  const consumption = entries.map(([, v]) => Number(v.consumptionLitres || 0));

  if (monthlyChartInstance) {
    monthlyChartInstance.destroy();
  }

  monthlyChartInstance = new Chart(canvasEl, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Monthly Consumption (L)",
          data: consumption,
          borderColor: "#0ea5e9",
          backgroundColor: "rgba(14, 165, 233, 0.15)",
          borderWidth: 2.5,
          fill: true,
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "top" }
      },
      scales: {
        y: { beginAtZero: true, title: { display: true, text: "Litres" } }
      }
    }
  });
}
