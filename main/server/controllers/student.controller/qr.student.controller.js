import prisma, { als } from "../../config/database.js";
import { getWhatsAppSendingBlockReason } from "../../config/whatsappPolicy.js";
import { getStudentMeta, saveStudentPhoto } from "../../services/studentMetaService.js";
import {
  buildStudentCardCode,
  buildStudentIdCardWhatsAppText,
  buildStudentQrPayload,
  buildWhatsAppShareUrl,
  parseQrScanInput,
  sendStudentIdCardViaCloudApi,
  verifyStudentQrSignature,
} from "../../services/studentQrService.js";

function getSystemId(req) {
  return als.getStore() || req.headers["x-system-id"] || null;
}

async function fetchFullStudentForIdCard(where) {
  return prisma.student.findFirst({
    where,
    include: {
      instructor: {
        select: { id: true, name: true, mobile: true },
      },
      car: {
        select: { id: true, name: true, car_Number: true, transmission: true },
      },
    },
  });
}

export async function getStudentIdCard(req, res) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ status: false, message: "Student ID is required." });
    }

    const student = await fetchFullStudentForIdCard({ id });
    if (!student) {
      return res.status(404).json({ status: false, message: "Student not found." });
    }

    const systemId = getSystemId(req) || student.systemID || null;
    const [schoolSetup, schedule, attendanceRows, tokenRecord, pkg] = await Promise.all([
      prisma.schoolSetUp.findFirst(),
      prisma.schedule.findFirst({ where: { student_id: student.id } }),
      prisma.studentAttendance.findMany({
        where: { studentId: student.id },
        orderBy: { date: "asc" },
      }),
      prisma.whatsAppToken.findFirst({
        select: {
          accessToken: true,
          phoneNumberId: true,
          switchOffMode: true,
          status: true,
          displayPhoneNumber: true,
        },
      }),
      student.packageId
        ? prisma.package.findFirst({
            where: { id: student.packageId },
            select: { duration: true, name: true },
          })
        : Promise.resolve(null),
    ]);

    const { cardCode, signature, qrPayload } = buildStudentQrPayload({
      student,
      systemId,
    });

    let rawDuration = Number(pkg?.duration || 0);
    if ((!rawDuration || rawDuration <= 0) && student.Course_Start_date && student.Course_End_Date) {
      const diffDays = Math.round(
        (new Date(student.Course_End_Date).getTime() - new Date(student.Course_Start_date).getTime()) /
          (1000 * 60 * 60 * 24)
      );
      if (diffDays > 0) rawDuration = diffDays;
    }
    const courseDays = Math.max(7, Math.min(45, rawDuration || 21));

    const batchTime = schedule?.Batch_time || null;
    const shareText = buildStudentIdCardWhatsAppText({
      student,
      cardCode,
      schoolSetup,
      batchTime,
    });
    const whatsappUrl = buildWhatsAppShareUrl(student.mobile, shareText);

    const presentDays = attendanceRows.filter((r) => r.status === "PRESENT").length;
    const meta = getStudentMeta(student.id, systemId);

    return res.status(200).json({
      status: true,
      data: {
        student: {
          ...student,
          batch_time: batchTime,
          courseDays,
        },
        school: schoolSetup || { school_name: "Driving School" },
        cardCode,
        courseDays,
        attendanceRecords: attendanceRows.map((r) => ({
          id: r.id,
          date: r.date,
          status: r.status,
          note: r.note || "",
        })),
        signature,
        qrPayload,
        shareText,
        whatsappUrl,
        meta: {
          documents: meta.documents,
          milestonesCount: Object.values(meta.skills || {}).filter(Boolean).length,
          presentDays,
          totalAttendanceRecords: attendanceRows.length,
          photoDataUrl: meta.photoDataUrl || null,
        },
        photoDataUrl: meta.photoDataUrl || null,
        whatsappCloudReady: Boolean(
          tokenRecord?.accessToken &&
            tokenRecord?.phoneNumberId &&
            !tokenRecord?.switchOffMode
        ),
        whatsappSwitchOff: Boolean(tokenRecord?.switchOffMode),
      },
    });
  } catch (error) {
    console.error("Error generating student QR ID card:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to generate student QR identity card",
    });
  }
}

export async function verifyStudentQrCard(req, res) {
  try {
    const { code, markAttendance = false, date } = req.body || {};
    const parsed = parseQrScanInput(code);

    if (!parsed) {
      return res.status(400).json({
        status: false,
        message: "Please scan a QR code or enter a Student Card ID (e.g. SD-XXXXXXXX).",
      });
    }

    const systemId = getSystemId(req);
    let student = null;
    let signatureVerified = null;

    if (parsed.kind === "signed_qr") {
      student = await fetchFullStudentForIdCard({ id: parsed.studentId });
      if (student) {
        const effectiveSystemId = systemId || student.systemID || null;
        signatureVerified = verifyStudentQrSignature({
          student,
          signature: parsed.signature,
          systemId: effectiveSystemId,
        });
        if (!signatureVerified) {
          return res.status(403).json({
            status: false,
            message: "QR Identity signature mismatch. Card may be tampered or from another school.",
          });
        }
      }
    } else if (parsed.kind === "student_id") {
      student = await fetchFullStudentForIdCard({ id: parsed.studentId });
    } else if (parsed.kind === "card_code") {
      const candidates = await prisma.student.findMany({
        include: {
          instructor: { select: { id: true, name: true, mobile: true } },
          car: { select: { id: true, name: true, car_Number: true, transmission: true } },
        },
      });
      student =
        candidates.find(
          (s) =>
            buildStudentCardCode(s.id).toLowerCase() === `sd-${parsed.prefix}`
        ) || null;
    } else {
      student = await fetchFullStudentForIdCard({
        OR: [
          { mobile: { contains: parsed.query } },
          { name: { contains: parsed.query } },
        ],
      });
    }

    if (!student) {
      return res.status(404).json({
        status: false,
        message: "No matching student identity card found in this school.",
      });
    }

    const baseDate = date ? new Date(date) : new Date();
    const startOfDay = new Date(baseDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(baseDate);
    endOfDay.setHours(23, 59, 59, 999);

    let todayAttendance = await prisma.studentAttendance.findFirst({
      where: {
        studentId: student.id,
        date: { gte: startOfDay, lte: endOfDay },
      },
    });

    let attendanceMarkedNow = false;
    if (markAttendance) {
      if (todayAttendance) {
        todayAttendance = await prisma.studentAttendance.update({
          where: { id: todayAttendance.id },
          data: {
            status: "PRESENT",
            note: todayAttendance.note || "QR ID Card Check-In",
          },
        });
      } else {
        todayAttendance = await prisma.studentAttendance.create({
          data: {
            studentId: student.id,
            date: startOfDay,
            status: "PRESENT",
            note: "QR ID Card Check-In",
          },
        });
        attendanceMarkedNow = true;
      }
    }

    const [schedule, attendanceRows] = await Promise.all([
      prisma.schedule.findFirst({ where: { student_id: student.id } }),
      prisma.studentAttendance.findMany({ where: { studentId: student.id } }),
    ]);

    const cardCode = buildStudentCardCode(student.id);
    const meta = getStudentMeta(student.id, systemId || student.systemID || null);

    return res.status(200).json({
      status: true,
      message: markAttendance
        ? `Verified & Marked Present: ${student.name}`
        : `Verified Student ID: ${student.name}`,
      data: {
        verified: true,
        signatureVerified,
        cardCode,
        attendanceMarkedNow,
        todayAttendance,
        presentDays: attendanceRows.filter((r) => r.status === "PRESENT").length,
        student: {
          ...student,
          batch_time: schedule?.Batch_time || null,
          photoDataUrl: meta.photoDataUrl || null,
        },
      },
    });
  } catch (error) {
    console.error("Error verifying student QR ID card:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to verify student QR identity card",
    });
  }
}

export async function shareStudentIdCardWhatsApp(req, res) {
  try {
    const { id } = req.params;
    const { mode = "cloud_api", imageBase64, customCaption, fetchImpl } = req.body || {};

    const student = await fetchFullStudentForIdCard({ id });
    if (!student) {
      return res.status(404).json({ status: false, message: "Student not found." });
    }

    const systemId = getSystemId(req) || student.systemID || null;
    const [schoolSetup, schedule] = await Promise.all([
      prisma.schoolSetUp.findFirst(),
      prisma.schedule.findFirst({ where: { student_id: student.id } }),
    ]);

    const { cardCode, qrPayload } = buildStudentQrPayload({ student, systemId });
    const shareText =
      typeof customCaption === "string" && customCaption.trim()
        ? customCaption.trim()
        : buildStudentIdCardWhatsAppText({
            student,
            cardCode,
            schoolSetup,
            batchTime: schedule?.Batch_time || null,
          });
    const whatsappUrl = buildWhatsAppShareUrl(student.mobile, shareText);

    if (mode !== "cloud_api") {
      return res.status(200).json({
        status: true,
        message: "WhatsApp share link generated!",
        data: {
          mode: "whatsapp_web",
          cardCode,
          qrPayload,
          shareText,
          whatsappUrl,
          sentViaCloudApi: false,
        },
      });
    }

    const sendingBlock = await getWhatsAppSendingBlockReason(prisma);
    if (sendingBlock.blocked) {
      return res.status(200).json({
        status: true,
        message: sendingBlock.reason,
        data: {
          mode: "whatsapp_web_fallback",
          cardCode,
          qrPayload,
          shareText,
          whatsappUrl,
          sentViaCloudApi: false,
          fallbackReason: sendingBlock.reason,
        },
      });
    }

    const tokenRecord = await prisma.whatsAppToken.findFirst({
      where: systemId ? { systemID: systemId } : undefined,
    });

    if (!tokenRecord?.accessToken || !tokenRecord?.phoneNumberId) {
      return res.status(200).json({
        status: true,
        message: "WhatsApp Cloud API is not connected; use WhatsApp Web/Desktop share instead.",
        data: {
          mode: "whatsapp_web_fallback",
          cardCode,
          qrPayload,
          shareText,
          whatsappUrl,
          sentViaCloudApi: false,
          fallbackReason: "WhatsApp Business Cloud API credentials are not configured.",
        },
      });
    }

    if (!imageBase64) {
      return res.status(400).json({
        status: false,
        message: "ID card PNG image data is required to send via WhatsApp Cloud API.",
      });
    }

    try {
      const result = await sendStudentIdCardViaCloudApi({
        tokenRecord,
        recipient: student.mobile,
        imageBase64,
        caption: shareText,
        fileName: `${cardCode}-ID-Card.png`,
        fetchImpl: fetchImpl || fetch,
      });

      return res.status(200).json({
        status: true,
        message: `QR Identity Card sent to ${student.name} via WhatsApp Cloud API!`,
        data: {
          mode: "cloud_api",
          cardCode,
          qrPayload,
          shareText,
          whatsappUrl,
          sentViaCloudApi: true,
          mediaId: result.mediaId,
          messageId: result.messageId,
        },
      });
    } catch (cloudErr) {
      return res.status(200).json({
        status: true,
        message: `Cloud API delivery unavailable (${cloudErr.message}). Use WhatsApp Web/Desktop fallback instead.`,
        data: {
          mode: "whatsapp_web_fallback",
          cardCode,
          qrPayload,
          shareText,
          whatsappUrl,
          sentViaCloudApi: false,
          fallbackReason: cloudErr.message,
        },
      });
    }
  } catch (error) {
    console.error("Error sharing student ID card on WhatsApp:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to share student identity card on WhatsApp",
    });
  }
}

export async function updateStudentPhoto(req, res) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ status: false, message: "Student ID is required." });
    }

    const student = await prisma.student.findFirst({ where: { id } });
    if (!student) {
      return res.status(404).json({ status: false, message: "Student not found." });
    }

    const systemId = getSystemId(req) || student.systemID || null;
    const { photoDataUrl = null } = req.body || {};
    const updatedMeta = saveStudentPhoto(student.id, photoDataUrl, systemId);

    return res.status(200).json({
      status: true,
      message: updatedMeta.photoDataUrl
        ? "Student photo updated successfully!"
        : "Student photo removed.",
      data: {
        studentId: student.id,
        photoDataUrl: updatedMeta.photoDataUrl || null,
      },
    });
  } catch (error) {
    const isValidation = /must be a valid|too large/i.test(error.message || "");
    return res.status(isValidation ? 400 : 500).json({
      status: false,
      message: error.message || "Failed to update student photo",
    });
  }
}
