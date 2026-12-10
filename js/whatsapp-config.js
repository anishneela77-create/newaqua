/**
 * Aqua Guard - Green API WhatsApp Alerts Configuration
 *
 * Setup at https://green-api.com/:
 * 1. Create a free Developer instance and scan the QR code with WhatsApp.
 * 2. Paste your idInstance, apiTokenInstance, and target phone number (with country code, no +) below.
 */

export const greenApiConfig = {
  idInstance: "710722834692",
  apiTokenInstance: "fe346eecec624b96a3589127925545670a999bd624894504b0"
};

export function isGreenApiConfigured() {
  return (
    greenApiConfig.idInstance !== "YOUR_ID_INSTANCE" &&
    greenApiConfig.apiTokenInstance !== "YOUR_API_TOKEN_INSTANCE"
  );
}

/**
 * Normalize a phone number (strip spaces/+, prepend 91 if 10 digits).
 */
function normalizePhone(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.length === 10 ? `91${digits}` : digits;
}

/**
 * Send a WhatsApp alert via Green API to the logged-in account's phone number only.
 */
export async function sendWhatsAppAlert(message, targetPhone) {
  if (!isGreenApiConfigured()) return;
  const phone = normalizePhone(targetPhone);
  if (!phone) return;
  const url = `https://api.green-api.com/waInstance${greenApiConfig.idInstance}/sendMessage/${greenApiConfig.apiTokenInstance}`;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chatId: `${phone}@c.us`,
        message
      })
    });
  } catch (err) {
    console.warn(`Green API WhatsApp alert failed for ${phone}:`, err);
  }
}
