/**
 * 5 Distinct High-Resolution Landscape A4 Certificate Templates for Driving Schools.
 */

export const CERTIFICATE_TEMPLATES = [
  {
    id: "royal-navy-gold",
    name: "Royal Navy & Gold",
    tagline: "Classic academic gold-foil frame on ivory",
    accent: "#b48628",
    secondary: "#172554",
    swatches: ["#172554", "#d4af37", "#fffdf7"],
    isDark: false,
  },
  {
    id: "modern-terracotta",
    name: "Driving Pro Terracotta",
    tagline: "Modern obsidian & terracotta ribbons",
    accent: "#c1552c",
    secondary: "#1e222d",
    swatches: ["#c1552c", "#1e222d", "#ffffff"],
    isDark: false,
  },
  {
    id: "emerald-crest",
    name: "Emerald Excellence",
    tagline: "Deep forest green & bronze heritage seal",
    accent: "#065f46",
    secondary: "#b45309",
    swatches: ["#065f46", "#d97706", "#f8fafc"],
    isDark: false,
  },
  {
    id: "rto-heritage",
    name: "RTO Saffron Heritage",
    tagline: "Official saffron & navy training format",
    accent: "#ea580c",
    secondary: "#1e3a8a",
    swatches: ["#ea580c", "#1e3a8a", "#fffaf0"],
    isDark: false,
  },
  {
    id: "midnight-executive",
    name: "Midnight Gold Executive",
    tagline: "Sleek dark slate with metallic gold accents",
    accent: "#eab308",
    secondary: "#0f172a",
    swatches: ["#0f172a", "#eab308", "#1e293b"],
    isDark: true,
  },
];

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapTextLines(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawGoldSeal(ctx, cx, cy, r, primaryColor, innerTextColor = "#ffffff") {
  ctx.save();
  // Ribbons
  ctx.fillStyle = primaryColor;
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy + r * 0.55);
  ctx.lineTo(cx - 32, cy + r + 34);
  ctx.lineTo(cx - 14, cy + r + 24);
  ctx.lineTo(cx - 4, cy + r + 36);
  ctx.lineTo(cx + 2, cy + r * 0.65);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + 20, cy + r * 0.55);
  ctx.lineTo(cx + 32, cy + r + 34);
  ctx.lineTo(cx + 14, cy + r + 24);
  ctx.lineTo(cx + 4, cy + r + 36);
  ctx.lineTo(cx - 2, cy + r * 0.65);
  ctx.closePath();
  ctx.fill();

  // Scalloped seal points
  const spikes = 22;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.87;
    const angle = (i * Math.PI) / spikes;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = primaryColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = innerTextColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = innerTextColor;
  ctx.font = "bold 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("VERIFIED", cx, cy - 3);
  ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText("GRADUATE", cx, cy + 12);
  ctx.restore();
}

function drawDecorByTemplate(ctx, templateId, W, H) {
  if (templateId === "royal-navy-gold") {
    ctx.fillStyle = "#fffdf7";
    ctx.fillRect(0, 0, W, H);

    // Outer & inner classic border
    ctx.strokeStyle = "#172554";
    ctx.lineWidth = 14;
    ctx.strokeRect(28, 28, W - 56, H - 56);

    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 4;
    ctx.strokeRect(46, 46, W - 92, H - 92);

    ctx.strokeStyle = "#e6cfa0";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(56, 56, W - 112, H - 112);

    // Gold corner ornaments
    const corners = [
      [56, 56, 1, 1],
      [W - 56, 56, -1, 1],
      [56, H - 56, 1, -1],
      [W - 56, H - 56, -1, -1],
    ];
    ctx.fillStyle = "#d4af37";
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dx * 52, cy);
      ctx.lineTo(cx, cy + dy * 52);
      ctx.closePath();
      ctx.fill();
    }

    return {
      bg: "#fffdf7",
      schoolColor: "#172554",
      titleColor: "#172554",
      nameColor: "#b48628",
      bodyColor: "#334155",
      mutedColor: "#64748b",
      ruleColor: "#d4af37",
      pillBg: "#fef9c3",
      pillBorder: "#eab308",
      pillText: "#854d0e",
      sealColor: "#d4af37",
      sealText: "#172554",
      titleFont: "bold 56px Georgia, 'Times New Roman', serif",
      nameFont: "bold 54px Georgia, 'Times New Roman', serif",
    };
  }

  if (templateId === "modern-terracotta") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Top-left and bottom-right architectural ribbons
    ctx.fillStyle = "#1e222d";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(420, 0);
    ctx.lineTo(0, 260);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#c1552c";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(290, 0);
    ctx.lineTo(0, 175);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#1e222d";
    ctx.beginPath();
    ctx.moveTo(W, H);
    ctx.lineTo(W - 420, H);
    ctx.lineTo(W, H - 260);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#c1552c";
    ctx.beginPath();
    ctx.moveTo(W, H);
    ctx.lineTo(W - 290, H);
    ctx.lineTo(W, H - 175);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 42, W - 84, H - 84);

    return {
      bg: "#ffffff",
      schoolColor: "#c1552c",
      titleColor: "#1e222d",
      nameColor: "#c1552c",
      bodyColor: "#334155",
      mutedColor: "#64748b",
      ruleColor: "#c1552c",
      pillBg: "#fff7ed",
      pillBorder: "#fdba74",
      pillText: "#9a3412",
      sealColor: "#c1552c",
      sealText: "#ffffff",
      titleFont: "800 50px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      nameFont: "bold 52px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    };
  }

  if (templateId === "emerald-crest") {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(46, 46, W - 92, H - 92);

    ctx.strokeStyle = "#065f46";
    ctx.lineWidth = 10;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(52, 52, W - 104, H - 104);

    // Top emerald arch bar
    ctx.fillStyle = "#065f46";
    ctx.fillRect(W / 2 - 220, 36, 440, 18);

    return {
      bg: "#ffffff",
      schoolColor: "#065f46",
      titleColor: "#064e3b",
      nameColor: "#b45309",
      bodyColor: "#334155",
      mutedColor: "#64748b",
      ruleColor: "#065f46",
      pillBg: "#ecfdf5",
      pillBorder: "#6ee7b7",
      pillText: "#065f46",
      sealColor: "#065f46",
      sealText: "#fef3c7",
      titleFont: "bold 52px Georgia, 'Times New Roman', serif",
      nameFont: "bold 52px Georgia, 'Times New Roman', serif",
    };
  }

  if (templateId === "rto-heritage") {
    ctx.fillStyle = "#fffaf0";
    ctx.fillRect(0, 0, W, H);

    // Tricolor inspired accent bars top & bottom
    ctx.fillStyle = "#ea580c";
    ctx.fillRect(36, 36, W - 72, 14);
    ctx.fillStyle = "#1e3a8a";
    ctx.fillRect(36, H - 50, W - 72, 14);

    ctx.strokeStyle = "#1e3a8a";
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    ctx.strokeStyle = "#fb923c";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(52, 58, W - 104, H - 116);

    return {
      bg: "#fffaf0",
      schoolColor: "#ea580c",
      titleColor: "#1e3a8a",
      nameColor: "#ea580c",
      bodyColor: "#1e293b",
      mutedColor: "#475569",
      ruleColor: "#1e3a8a",
      pillBg: "#eff6ff",
      pillBorder: "#93c5fd",
      pillText: "#1e3a8a",
      sealColor: "#1e3a8a",
      sealText: "#ffffff",
      titleFont: "bold 50px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      nameFont: "bold 52px Georgia, 'Times New Roman', serif",
    };
  }

  // Template 5: midnight-executive
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "rgba(234, 179, 8, 0.08)");
  grad.addColorStop(0.5, "rgba(15, 23, 42, 0)");
  grad.addColorStop(1, "rgba(234, 179, 8, 0.10)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "#eab308";
  ctx.lineWidth = 5;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(50, 50, W - 100, H - 100);

  return {
    bg: "#0f172a",
    schoolColor: "#facc15",
    titleColor: "#f8fafc",
    nameColor: "#facc15",
    bodyColor: "#cbd5e1",
    mutedColor: "#94a3b8",
    ruleColor: "#eab308",
    pillBg: "#1e293b",
    pillBorder: "#eab308",
    pillText: "#fde047",
    sealColor: "#eab308",
    sealText: "#0f172a",
    titleFont: "800 50px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    nameFont: "bold 52px Georgia, 'Times New Roman', serif",
  };
}

/**
 * Renders a high-resolution (1684 x 1191 px) Landscape A4 Certificate image Data URL.
 */
export async function renderCertificateCanvasDataUrl({
  templateId = "royal-navy-gold",
  student,
  schoolInfo,
  skills = {},
  milestones = [],
  attendanceSummary = null,
  trainerRemarks = "",
  photoDataUrl = null,
  includePhoto = true,
  certificateTitle = "CERTIFICATE OF COMPLETION",
  certificateNumber = "",
  issueDateText = "",
}) {
  const W = 1684;
  const H = 1191;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const theme = drawDecorByTemplate(ctx, templateId, W, H);
  const schoolName = String(schoolInfo?.school_name || "Driving School").toUpperCase();
  const schoolSub = [schoolInfo?.address, schoolInfo?.contact_Number]
    .filter(Boolean)
    .join("  •  ");
  const certNo =
    certificateNumber ||
    `CERT-${String(student?.id || "000000").replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase()}`;
  const issuedStr =
    issueDateText ||
    new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  // Top School Header
  ctx.textAlign = "center";
  ctx.fillStyle = theme.schoolColor;
  ctx.font = "bold 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(schoolName, W / 2, 138, W - 360);

  if (schoolSub) {
    ctx.fillStyle = theme.mutedColor;
    ctx.font = "500 17px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(schoolSub, W / 2, 170, W - 400);
  }

  // Optional Student Photo top-right inside frame
  if (includePhoto && photoDataUrl) {
    try {
      const img = await loadImage(photoDataUrl);
      const px = W - 246;
      const py = 96;
      const pw = 148;
      const ph = 148;

      ctx.save();
      drawRoundedRect(ctx, px, py, pw, ph, 16);
      ctx.clip();
      ctx.drawImage(img, px, py, pw, ph);
      ctx.restore();

      ctx.strokeStyle = theme.ruleColor;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, px, py, pw, ph, 16);
      ctx.stroke();
    } catch {
      // Skip if photo unreadable
    }
  }

  // Decorative Divider under school
  ctx.strokeStyle = theme.ruleColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 220, 198);
  ctx.lineTo(W / 2 + 220, 198);
  ctx.stroke();

  // Main Certificate Title
  ctx.fillStyle = theme.titleColor;
  ctx.font = theme.titleFont;
  ctx.fillText(String(certificateTitle || "CERTIFICATE OF COMPLETION").toUpperCase(), W / 2, 286, W - 280);

  // "This is proudly presented to"
  ctx.fillStyle = theme.mutedColor;
  ctx.font = "italic 24px Georgia, 'Times New Roman', serif";
  ctx.fillText("This certificate is proudly presented to", W / 2, 352);

  // Student Full Name
  ctx.fillStyle = theme.nameColor;
  ctx.font = theme.nameFont;
  ctx.fillText(String(student?.name || "Student Name").toUpperCase(), W / 2, 434, W - 280);

  // Name underline
  ctx.strokeStyle = theme.ruleColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(390, 456);
  ctx.lineTo(W - 390, 456);
  ctx.stroke();

  // Summary Paragraph
  const sessionsAttended = attendanceSummary?.presentCount ?? 0;
  const durationDays = attendanceSummary?.packageDuration
    ? `${attendanceSummary.packageDuration}-Day `
    : "";
  const skillCompletedCount = milestones.filter((m) => Boolean(skills[m.key])).length;
  const vehicleStr = student?.car?.name
    ? ` on ${student.car.name}${student.car.car_Number ? ` (${student.car.car_Number})` : ""}`
    : "";

  const summaryParagraph = `for successfully completing the ${durationDays}"${
    student?.package_name || "Standard Driving"
  }" practical driving training program${vehicleStr}, with ${sessionsAttended} session(s) attended and ${skillCompletedCount} of ${
    milestones.length || 8
  } core road-safety & driving milestones verified.`;

  ctx.fillStyle = theme.bodyColor;
  ctx.font = "500 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const lines = wrapTextLines(ctx, summaryParagraph, W - 360);
  let textY = 516;
  for (const line of lines.slice(0, 4)) {
    ctx.fillText(line, W / 2, textY);
    textY += 36;
  }

  // Verified Skills Chips
  const mastered = milestones.filter((m) => Boolean(skills[m.key]));
  if (mastered.length > 0) {
    const chipStartY = Math.max(textY + 26, 680);
    ctx.fillStyle = theme.mutedColor;
    ctx.font = "bold 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("PRACTICAL SKILLS MASTERED", W / 2, chipStartY);

    ctx.font = "600 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    const chipPadX = 16;
    const chipH = 34;
    const chipGap = 12;

    // Layout chips across 1 or 2 centered rows
    const rowItems = [[], []];
    let currentRow = 0;
    let currentRowW = 0;
    const maxRowW = W - 320;

    for (const m of mastered) {
      const label = `✓ ${m.label}`;
      const w = ctx.measureText(label).width + chipPadX * 2;
      if (currentRow === 0 && currentRowW + w > maxRowW && rowItems[0].length > 0) {
        currentRow = 1;
        currentRowW = 0;
      }
      rowItems[currentRow].push({ label, w });
      currentRowW += w + chipGap;
    }

    rowItems.forEach((row, rIdx) => {
      if (!row.length) return;
      const totalRowW = row.reduce((sum, item) => sum + item.w, 0) + chipGap * (row.length - 1);
      let cursorX = (W - totalRowW) / 2;
      const cy = chipStartY + 22 + rIdx * (chipH + 10);

      for (const item of row) {
        ctx.fillStyle = theme.pillBg;
        drawRoundedRect(ctx, cursorX, cy, item.w, chipH, 17);
        ctx.fill();
        ctx.strokeStyle = theme.pillBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = theme.pillText;
        ctx.textAlign = "center";
        ctx.fillText(item.label, cursorX + item.w / 2, cy + 22);
        cursorX += item.w + chipGap;
      }
    });
  }

  // Trainer Remarks if present
  if (trainerRemarks) {
    ctx.textAlign = "center";
    ctx.fillStyle = theme.mutedColor;
    ctx.font = "italic 19px Georgia, 'Times New Roman', serif";
    ctx.fillText(`"${trainerRemarks}"`, W / 2, 858, W - 360);
  }

  // Footer Row: Date & Cert No (Left), Gold Seal (Center), Signature (Right)
  ctx.textAlign = "left";
  ctx.fillStyle = theme.bodyColor;
  ctx.font = "bold 19px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(`Issue Date: ${issuedStr}`, 140, 1004);
  ctx.fillStyle = theme.mutedColor;
  ctx.font = "600 17px monospace";
  ctx.fillText(`Certificate ID: ${certNo}`, 140, 1038);
  ctx.font = "500 18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(`Instructor: ${student?.instructor?.name || "Authorized Trainer"}`, 140, 1070);

  // Center Seal
  drawGoldSeal(ctx, W / 2, 1012, 54, theme.sealColor, theme.sealText);

  // Right Authorized Signature
  ctx.strokeStyle = theme.ruleColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W - 440, 1018);
  ctx.lineTo(W - 140, 1018);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = theme.titleColor;
  ctx.font = "bold 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText("Authorized Signatory", W - 290, 1048);
  ctx.fillStyle = theme.mutedColor;
  ctx.font = "500 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(schoolInfo?.school_name || "Driving School", W - 290, 1076, 280);

  return canvas.toDataURL("image/png");
}
