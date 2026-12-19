import prisma, { als } from "../config/database.js";
import {
  createEnquiry,
  deleteEnquiry,
  getReferralAndDiscountSummary,
  listEnquiries,
  updateEnquiry,
} from "../services/crmService.js";

function getSystemId(req) {
  return als.getStore() || req.headers["x-system-id"] || null;
}

export async function getEnquiriesController(req, res) {
  try {
    const systemId = getSystemId(req);
    const { status = "ALL", search = "" } = req.query || {};
    const data = listEnquiries(systemId, { status, search });
    return res.status(200).json({ status: true, data });
  } catch (error) {
    console.error("Error fetching enquiries:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to load enquiries",
    });
  }
}

export async function createEnquiryController(req, res) {
  try {
    const systemId = getSystemId(req);
    const body = req.body || {};

    let resolvedPackageName = body.interestedPackageName || null;
    if (body.interestedPackageId && !resolvedPackageName) {
      const pkg = await prisma.package.findFirst({ where: { id: body.interestedPackageId } });
      if (pkg) resolvedPackageName = pkg.name;
    }

    let resolvedReferrerName = body.referredByName || null;
    if (body.referredByStudentId && !resolvedReferrerName) {
      const refStudent = await prisma.student.findFirst({ where: { id: body.referredByStudentId } });
      if (refStudent) resolvedReferrerName = refStudent.name;
    }

    const enquiry = createEnquiry(
      {
        ...body,
        interestedPackageName: resolvedPackageName,
        referredByName: resolvedReferrerName,
      },
      systemId
    );

    return res.status(201).json({
      status: true,
      message: "Enquiry saved successfully!",
      data: enquiry,
    });
  } catch (error) {
    const isValidation = /required/i.test(error.message || "");
    return res.status(isValidation ? 400 : 500).json({
      status: false,
      message: error.message || "Failed to create enquiry",
    });
  }
}

export async function updateEnquiryController(req, res) {
  try {
    const systemId = getSystemId(req);
    const { id } = req.params;
    const body = req.body || {};

    let resolvedPackageName = body.interestedPackageName;
    if (body.interestedPackageId && !resolvedPackageName) {
      const pkg = await prisma.package.findFirst({ where: { id: body.interestedPackageId } });
      if (pkg) resolvedPackageName = pkg.name;
    }

    let resolvedReferrerName = body.referredByName;
    if (body.referredByStudentId && !resolvedReferrerName) {
      const refStudent = await prisma.student.findFirst({ where: { id: body.referredByStudentId } });
      if (refStudent) resolvedReferrerName = refStudent.name;
    }

    const updated = updateEnquiry(
      id,
      {
        ...body,
        ...(resolvedPackageName !== undefined
          ? { interestedPackageName: resolvedPackageName }
          : {}),
        ...(resolvedReferrerName !== undefined
          ? { referredByName: resolvedReferrerName }
          : {}),
      },
      systemId
    );

    if (!updated) {
      return res.status(404).json({ status: false, message: "Enquiry not found." });
    }

    return res.status(200).json({
      status: true,
      message: "Enquiry updated!",
      data: updated,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to update enquiry",
    });
  }
}

export async function deleteEnquiryController(req, res) {
  try {
    const systemId = getSystemId(req);
    const { id } = req.params;
    const removed = deleteEnquiry(id, systemId);
    if (!removed) {
      return res.status(404).json({ status: false, message: "Enquiry not found." });
    }
    return res.status(200).json({ status: true, message: "Enquiry deleted." });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to delete enquiry",
    });
  }
}

export async function getReferralsController(req, res) {
  try {
    const systemId = getSystemId(req);
    const [summaryData, students, packages] = await Promise.all([
      getReferralAndDiscountSummary(systemId),
      prisma.student.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, mobile: true },
      }),
      prisma.package.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, price: true, duration: true },
      }),
    ]);

    return res.status(200).json({
      status: true,
      data: {
        ...summaryData,
        students,
        packages,
      },
    });
  } catch (error) {
    console.error("Error fetching referral summary:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to load referral and discount summary",
    });
  }
}
