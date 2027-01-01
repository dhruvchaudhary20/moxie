/**
 * Optional email (Brevo primary, Resend fallback), SMS (Twilio), and Expo Push helpers.
 * Never fakes delivery — reports `{ delivered: false, reason }` honestly when
 * provider environment variables are not configured on the server.
 */

export async function sendEmail({ to, subject, text, html, fetchImpl = fetch }) {
  const fromRaw = process.env.EMAIL_FROM || "Moxie <no-reply@moxie.app>";
  const fromMatch = fromRaw.match(/^(.*?)<([^>]+)>$/);
  const fromName = fromMatch ? fromMatch[1].trim() || "Moxie" : "Moxie";
  const fromEmail = fromMatch ? fromMatch[2].trim() : fromRaw.trim();

  // Primary: Brevo Transactional Email API (300 free emails/day)
  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    try {
      const res = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: to }],
          subject,
          textContent: text,
          ...(html ? { htmlContent: html } : {}),
        }),
      });
      if (!res.ok) return { delivered: false, reason: `brevo_${res.status}` };
      return { delivered: true, provider: "brevo" };
    } catch {
      return { delivered: false, reason: "brevo_network_error" };
    }
  }

  // Fallback: Resend API
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromRaw,
          to: [to],
          subject,
          text,
          ...(html ? { html } : {}),
        }),
      });
      if (!res.ok) return { delivered: false, reason: `resend_${res.status}` };
      return { delivered: true, provider: "resend" };
    } catch {
      return { delivered: false, reason: "resend_network_error" };
    }
  }

  return { delivered: false, reason: "email_not_configured" };
}

export async function sendSms({ to, body, fetchImpl = fetch }) {
  // Primary: Brevo Transactional SMS API (uses existing BREVO_API_KEY; requires SMS credits & DLT/sender approval in some countries)
  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    const recipient = String(to || "").replace(/\D/g, "");
    const senderRaw = String(process.env.BREVO_SMS_SENDER || "Moxie")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 11);
    const sender = senderRaw || "Moxie";
    if (recipient.length >= 8) {
      try {
        const res = await fetchImpl("https://api.brevo.com/v3/transactionalSMS/send", {
          method: "POST",
          signal: AbortSignal.timeout(10000),
          headers: {
            "api-key": brevoKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            sender,
            recipient,
            content: body,
            type: "transactional",
            tag: "moxieOtp",
          }),
        });
        if (res.ok) return { delivered: true, provider: "brevo_sms" };
        const errData = await res.json().catch(() => ({}));
        const code = String(errData?.code || "").toLowerCase();
        const msg = String(errData?.message || "").toLowerCase();
        if (code.includes("credit") || msg.includes("credit") || res.status === 402) {
          return { delivered: false, reason: "brevo_sms_no_credits" };
        }
        if (res.status === 401 || res.status === 403) {
          return { delivered: false, reason: "brevo_sms_not_enabled" };
        }
        // Only fall through to Twilio if configured; otherwise return Brevo's status
        if (
          !process.env.TWILIO_ACCOUNT_SID ||
          !process.env.TWILIO_AUTH_TOKEN ||
          !process.env.TWILIO_FROM_NUMBER
        ) {
          return { delivered: false, reason: `brevo_sms_${res.status}` };
        }
      } catch {
        if (
          !process.env.TWILIO_ACCOUNT_SID ||
          !process.env.TWILIO_AUTH_TOKEN ||
          !process.env.TWILIO_FROM_NUMBER
        ) {
          return { delivered: false, reason: "brevo_sms_network_error" };
        }
      }
    }
  }

  // Fallback: Twilio SMS API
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
    return { delivered: true, provider: "twilio" };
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
