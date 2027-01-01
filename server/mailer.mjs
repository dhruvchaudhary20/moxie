/**
 * Optional email (Resend), SMS (Twilio), and Expo Push delivery helpers.
 * Never fakes delivery — reports `{ delivered: false, reason }` honestly when
 * provider environment variables are not configured on the server.
 */

export async function sendEmail({ to, subject, text, html, fetchImpl = fetch }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Moxie <onboarding@resend.dev>";
  if (!apiKey) return { delivered: false, reason: "email_not_configured" };
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });
    if (!res.ok) return { delivered: false, reason: `resend_${res.status}` };
    return { delivered: true };
  } catch {
    return { delivered: false, reason: "network_error" };
  }
}

export async function sendSms({ to, body, fetchImpl = fetch }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from)
    return { delivered: false, reason: "sms_not_configured" };
  try {
    const auth = Buffer.from(`${sid}:${token}`).toString("base64");
    const params = new URLSearchParams({ To: to, From: from, Body: body });
    const res = await fetchImpl(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      },
    );
    if (!res.ok) return { delivered: false, reason: `twilio_${res.status}` };
    return { delivered: true };
  } catch {
    return { delivered: false, reason: "network_error" };
  }
}

export async function sendExpoPush(messages, fetchImpl = fetch) {
  const valid = messages.filter(
    (m) =>
      typeof m.to === "string" &&
      (m.to.startsWith("ExponentPushToken[") ||
        m.to.startsWith("ExpoPushToken[")),
  );
  if (valid.length === 0) return { delivered: 0 };
  try {
    const res = await fetchImpl("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(valid),
    });
    if (!res.ok) return { delivered: 0 };
    return { delivered: valid.length };
  } catch {
    return { delivered: 0 };
  }
}
