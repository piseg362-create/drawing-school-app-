import crypto from "crypto";

const DEFAULT_QR_SECRET = "school-desk-student-qr-v1";

export function buildStudentCardCode(studentId) {
  const clean = String(studentId || "").replace(/[^a-zA-Z0-9]/g, "");
  return `SD-${clean.slice(0, 8).toUpperCase()}`;
}

export function normalizeMobileDigits(mobile) {
  return String(mobile || "").replace(/\D/g, "");
}

export function formatWhatsAppPhone(mobile) {
  const digits = normalizeMobileDigits(mobile);
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function computeStudentQrSignature(studentId, mobile = "", systemId = null) {
  const secret = process.env.QR_SIGNING_SECRET || DEFAULT_QR_SECRET;
  const normalizedMobile = normalizeMobileDigits(mobile).slice(-10);
  const tenantScope = systemId ? String(systemId) : "default";
  const payload = `${studentId}|${normalizedMobile}|${tenantScope}`;
  return crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
}

export function buildStudentQrPayload({ student, systemId = null }) {
  const cardCode = buildStudentCardCode(student.id);
  const signature = computeStudentQrSignature(student.id, student.mobile, systemId);
  const qrPayload = `SCHOOLDESK:ID:${student.id}:${signature}`;
  return {
    cardCode,
    signature,
    qrPayload,
  };
}

export function parseQrScanInput(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw) return null;

  if (raw.toUpperCase().startsWith("SCHOOLDESK:ID:")) {
    const parts = raw.split(":");
    const studentId = parts[2] || "";
    const signature = (parts[3] || "").toUpperCase();
    if (studentId) {
      return { kind: "signed_qr", studentId, signature, raw };
    }
  }

  const cardMatch = raw.match(/^SD-([A-F0-9]{6,12})$/i);
  if (cardMatch) {
    return { kind: "card_code", prefix: cardMatch[1].toLowerCase(), raw };
  }

  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)) {
    return { kind: "student_id", studentId: raw, raw };
  }

  return { kind: "search", query: raw, raw };
}

export function verifyStudentQrSignature({ student, signature, systemId = null }) {
  if (!student || !signature) return false;
  const expected = computeStudentQrSignature(student.id, student.mobile, systemId);
  if (signature.toUpperCase() === expected) return true;
  // Also allow default-tenant fallback if generated before systemId was attached
  if (systemId) {
    const fallbackExpected = computeStudentQrSignature(student.id, student.mobile, null);
    if (signature.toUpperCase() === fallbackExpected) return true;
  }
  return false;
}

function formatDateReadable(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function buildStudentIdCardWhatsAppText({
  student,
  cardCode,
  schoolSetup,
  batchTime = null,
}) {
  const schoolName = schoolSetup?.school_name || "Driving School";
  const startStr = formatDateReadable(student.Course_Start_date);
  const endStr = formatDateReadable(student.Course_End_Date);
  const remaining = Number(student.remaining_amount || 0);
  const feeLine = remaining <= 0 ? "Paid in Full" : `Paid ₹${student.Amount_paid || 0} (Due: ₹${remaining})`;

  const lines = [
    `🪪 *${schoolName} — Student Identity Card*`,
    ``,
    `Hello *${student.name}*,`,
    `Here are your official digital Student ID Card details:`,
    ``,
    `• *Card ID:* ${cardCode}`,
    `• *Package:* ${student.package_name || "Driving Course"}`,
    `• *Batch Time:* ${batchTime || student.batch_time || "As Scheduled"}`,
    `• *Instructor:* ${student.instructor?.name || "Assigned Trainer"}`,
    `• *Vehicle:* ${student.car?.name || "School Vehicle"}${student.car?.car_Number ? ` (${student.car.car_Number})` : ""}`,
    `• *Validity:* ${startStr} to ${endStr}`,
    `• *Fee Status:* ${feeLine}`,
    ``,
    `Please keep your Student ID Card handy for daily attendance check-in and driving sessions.`,
  ];

  const contactNumber = schoolSetup?.contact_Number || schoolSetup?.contact_phone;
  if (contactNumber) {
    lines.push(``, `📞 Support: ${contactNumber}`);
  }
  lines.push(`— *${schoolName}*`);

  return lines.join("\n");
}

export function buildWhatsAppShareUrl(mobile, messageText) {
  const phone = formatWhatsAppPhone(mobile);
  const encodedText = encodeURIComponent(messageText || "");
  if (!phone) {
    return `https://api.whatsapp.com/send?text=${encodedText}`;
  }
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodedText}`;
}

export function decodePngDataUrl(imageBase64) {
  const raw = String(imageBase64 || "").trim();
  if (!raw) {
    throw new Error("Identity card image data is required.");
  }
  const stripped = raw.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
  const buffer = Buffer.from(stripped, "base64");
  if (!buffer.length) {
    throw new Error("Invalid PNG image payload.");
  }
  return buffer;
}

export async function sendStudentIdCardViaCloudApi({
  tokenRecord,
  recipient,
  imageBase64,
  caption,
  fileName = "student-id-card.png",
  fetchImpl = fetch,
}) {
  if (!tokenRecord?.accessToken || !tokenRecord?.phoneNumberId) {
    throw new Error("WhatsApp Business API credentials are not configured yet.");
  }
  if (tokenRecord.switchOffMode) {
    throw new Error("WhatsApp Switch Off Mode is active. Automated sending is paused.");
  }

  const formattedRecipient = formatWhatsAppPhone(recipient);
  if (!formattedRecipient) {
    throw new Error("Valid student WhatsApp mobile number is required.");
  }

  const buffer = decodePngDataUrl(imageBase64);
  const apiVersion = process.env.META_API_VERSION || "v20.0";
  const baseUrl = `https://graph.facebook.com/${apiVersion}/${tokenRecord.phoneNumberId}`;

  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", "image/png");
  form.append("file", new Blob([buffer], { type: "image/png" }), fileName);

  const uploadRes = await fetchImpl(`${baseUrl}/media`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenRecord.accessToken}`,
    },
    body: form,
  });
  const uploadJson = await uploadRes.json().catch(() => ({}));
  if (!uploadRes.ok || !uploadJson?.id) {
    const errMsg =
      uploadJson?.error?.error_data?.details ||
      uploadJson?.error?.message ||
      "Failed to upload ID card image to WhatsApp Cloud API.";
    const error = new Error(errMsg);
    error.metaError = uploadJson?.error || null;
    throw error;
  }

  const msgRes = await fetchImpl(`${baseUrl}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenRecord.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: formattedRecipient,
      type: "image",
      image: {
        id: uploadJson.id,
        caption: String(caption || "").slice(0, 1024),
      },
    }),
  });
  const msgJson = await msgRes.json().catch(() => ({}));
  if (!msgRes.ok) {
    const errMsg =
      msgJson?.error?.error_data?.details ||
      msgJson?.error?.message ||
      "WhatsApp Cloud API rejected the ID card image message.";
    const error = new Error(errMsg);
    error.metaError = msgJson?.error || null;
    throw error;
  }

  return {
    mediaId: uploadJson.id,
    messageId: msgJson?.messages?.[0]?.id || null,
    status: msgJson?.messages?.[0]?.message_status || "accepted",
  };
}
