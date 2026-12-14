import prisma from "../../config/database.js";

const DEMO_DURATION_DAYS = 15;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Calculates remaining trial days from a start timestamp using full elapsed days.
 */
export function calculateTrialStatus(startDateValue, now = new Date(), durationDays = DEMO_DURATION_DAYS) {
  const startTime = new Date(startDateValue).getTime();
  if (Number.isNaN(startTime)) {
    return { remainingDays: 0, isExpired: true };
  }

  const elapsedMs = Math.max(0, now.getTime() - startTime);
  const elapsedDays = Math.floor(elapsedMs / MS_PER_DAY);
  const remainingDays = Math.max(0, durationDays - elapsedDays);

  return {
    remainingDays,
    isExpired: remainingDays <= 0,
  };
}

export async function getDemoStatus(req, res) {
  try {
    let demo = await prisma.demoStatus.findFirst({});

    if (!demo) {
      demo = await prisma.demoStatus.create({
        data: {
          isDemo: true,
          startDate: new Date(),
        }
      });
    }

    if (!demo.isDemo) {
      return res.status(200).json({
        success: true,
        isDemo: false,
        isExpired: false,
        remainingDays: 0
      });
    }

    const { remainingDays, isExpired } = calculateTrialStatus(demo.startDate);

    return res.status(200).json({
      success: true,
      isDemo: demo.isDemo,
      startDate: demo.startDate,
      remainingDays,
      isExpired,
    });
  } catch (error) {
    console.error("Error fetching demo status:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}
