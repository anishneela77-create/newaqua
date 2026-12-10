/**
 * Aqua Guard - Green API WhatsApp Alerts Configuration
 *
 * Setup at https://green-api.com/:
 * 1. Create a free Developer instance and scan the QR code with WhatsApp.
 * 2. Paste your idInstance, apiTokenInstance, and target phone number (with country code, no +) below.
 */

export const greenApiConfig = {
  idInstance: "710722834692",
  apiTokenInstance: "fe346eecec624b96a3589127925545670a999bd624894504b0",
  targetPhone: "91XXXXXXXXXX" // e.g. 919876543210
};

export function isGreenApiConfigured() {
  return (
    greenApiConfig.idInstance !== "YOUR_ID_INSTANCE" &&
    greenApiConfig.apiTokenInstance !== "YOUR_API_TOKEN_INSTANCE" &&
    !greenApiConfig.targetPhone.includes("X")
  );
}

/**
 * Send a WhatsApp alert via Green API.
 */
export async function sendWhatsAppAlert(message) {
  if (!isGreenApiConfigured()) return;
  const url = `https://api.green-api.com/waInstance${greenApiConfig.idInstance}/sendMessage/${greenApiConfig.apiTokenInstance}`;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chatId: `${greenApiConfig.targetPhone}@c.us`,
        message
      })
    });
  } catch (err) {
    console.warn("Green API WhatsApp alert failed:", err);
  }
}
