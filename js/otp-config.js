/**
 * Aqua Guard - EmailJS Configuration for 6-Digit OTP Emails
 *
 * Setup (Free at https://www.emailjs.com/):
 * 1. Create an EmailJS account and connect your Gmail / email service.
 * 2. Create an Email Template with variables: {{to_email}}, {{otp_code}}, {{app_name}}
 * 3. Paste your Public Key, Service ID, and Template ID below.
 */

export const emailJsConfig = {
  publicKey: "YOUR_EMAILJS_PUBLIC_KEY",
  serviceId: "YOUR_EMAILJS_SERVICE_ID",
  templateId: "YOUR_EMAILJS_TEMPLATE_ID"
};

export function isEmailJsConfigured() {
  return (
    emailJsConfig.publicKey !== "YOUR_EMAILJS_PUBLIC_KEY" &&
    emailJsConfig.serviceId !== "YOUR_EMAILJS_SERVICE_ID" &&
    emailJsConfig.templateId !== "YOUR_EMAILJS_TEMPLATE_ID"
  );
}
