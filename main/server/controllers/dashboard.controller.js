import prisma from "../config/database.js";

export async function getDashboardData(req, res) {
  try {
    // 1. Get all students
    const students = await prisma.student.findMany();
    const activeStudentsCount = students.filter(s => s.Enrollment_status === 'CHOSEN' || s.Enrollment_status === 'ACTIVE').length;

    // 2. Get all schedules (representing today's lessons since they are daily and deleted when expired)
    const schedules = await prisma.schedule.findMany();
    const todayLessonsCount = schedules.length;

    // 3. Get all cars
    const cars = await prisma.car.findMany();
    const totalCarsCount = cars.length;
    // Find cars that are in use (assigned to a schedule)
    const inUseCarIds = new Set(schedules.map(s => s.Car_id).filter(Boolean));
    const availableCarsCount = totalCarsCount - inUseCarIds.size;

    // 4. Get settled (amount paid) and pending (remaining amount) from students
    let totalSettled = 0;
    let totalPending = 0;
    let totalPackageValue = 0;
    
    for (const student of students) {
      totalSettled += student.Amount_paid || 0;
      totalPending += student.remaining_amount || 0;
      totalPackageValue += (student.Total_amount != null ? Number(student.Total_amount) : ((student.Amount_paid || 0) + (student.remaining_amount || 0)));
    }

    // Format for display
    const formatter = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    });
    
    const formattedSettled = formatter.format(totalSettled);
    const formattedPending = formatter.format(totalPending);
    const formattedTotal = formatter.format(totalPackageValue);
    const collectionRate = totalPackageValue > 0 ? Math.round((totalSettled / totalPackageValue) * 100) : 0;

    // 5. Weekly classes activity (derived from StudentAttendance PRESENT records for this week & last week)
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayOfWeek = startOfToday.getDay(); // 0 (Sun) - 6 (Sat)
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const thisWeekStart = new Date(startOfToday);
    thisWeekStart.setDate(startOfToday.getDate() - diffToMonday);
    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(thisWeekStart.getDate() - 7);
    const nextWeekStart = new Date(thisWeekStart);
    nextWeekStart.setDate(thisWeekStart.getDate() + 7);

    const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const thisWeekCounts = [0, 0, 0, 0, 0, 0, 0];
    const lastWeekCounts = [0, 0, 0, 0, 0, 0, 0];

    const attendanceRecords = await prisma.studentAttendance.findMany({
      where: {
        status: "PRESENT",
        date: {
          gte: lastWeekStart,
          lt: nextWeekStart,
        },
      },
      select: { date: true },
    });

    for (const rec of attendanceRecords) {
      const recDate = new Date(rec.date);
      const recDayStart = new Date(recDate.getFullYear(), recDate.getMonth(), recDate.getDate());
      const jsDay = recDayStart.getDay();
      const idx = jsDay === 0 ? 6 : jsDay - 1;
      if (recDayStart >= thisWeekStart) {
        thisWeekCounts[idx] += 1;
      } else if (recDayStart >= lastWeekStart) {
        lastWeekCounts[idx] += 1;
      }
    }

    const weeklyActivity = dayLabels.map((day, i) => ({
      day,
      classes: thisWeekCounts[i],
    }));
    const lastWeekActivity = dayLabels.map((day, i) => ({
      day,
      classes: lastWeekCounts[i],
    }));

    // 6. Enrich today's schedules
    const studentIds = schedules.map(s => s.student_id).filter(Boolean);
    const carIds = schedules.map(s => s.Car_id).filter(Boolean);

    const scheduleStudents = await prisma.student.findMany({
      where: { id: { in: studentIds } },
      include: { instructor: true }
    });

    const scheduleCars = await prisma.car.findMany({
      where: { id: { in: carIds } },
    });

    const studentMap = {};
    scheduleStudents.forEach(s => studentMap[s.id] = s);

    const carMap = {};
    scheduleCars.forEach(c => carMap[c.id] = c);

    const enrichedSchedules = schedules.reduce((acc, schedule) => {
      const student = studentMap[schedule.student_id];
      const car = carMap[schedule.Car_id];

      if (!student) return acc;

      const colors = [
        "bg-blue-100 text-blue-600 dark:bg-blue-900/40",
        "bg-green-100 text-green-600 dark:bg-green-900/40",
        "bg-purple-100 text-purple-600 dark:bg-purple-900/40",
        "bg-orange-100 text-orange-600 dark:bg-orange-900/40"
      ];
      const color = colors[acc.length % colors.length];
      
      const initials = student.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

      let timeParts = schedule.Batch_time ? schedule.Batch_time.split("-") : ["", ""];
      let timeStr = timeParts[0] ? timeParts[0].trim() : "TBD";

      acc.push({
        name: student.name,
        time: timeStr,
        duration: schedule.Duration_time || "1 hr",
        type: student.package_name || "General Course",
        car: car ? car.name : "Unknown",
        initial: initials || "ST",
        color: color
      });

      return acc;
    }, []);

    // 7. WhatsApp Automation & Meta Spend Analytics
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const totalSent = await prisma.messageQueue.count({
      where: { status: "SENT" },
    });

    const monthSent = await prisma.messageQueue.count({
      where: {
        status: "SENT",
        sentAt: { gte: startOfMonth },
      },
    });

    const pendingCount = await prisma.messageQueue.count({
      where: { status: "PENDING" },
    });

    const failedCount = await prisma.messageQueue.count({
      where: { status: "FAILED" },
    });

    // Breakdown by template category & name
    const sentMessages = await prisma.messageQueue.findMany({
      where: { status: "SENT" },
      select: {
        sentAt: true,
        template: {
          select: {
            name: true,
            category: true,
          },
        },
      },
    });

    let utilityCount = 0;
    let marketingCount = 0;
    const templateBreakdown = {};

    for (const msg of sentMessages) {
      const cat = msg.template?.category || "UTILITY";
      if (cat === "MARKETING") {
        marketingCount++;
      } else {
        utilityCount++;
      }
      const tName = msg.template?.name || "other";
      templateBreakdown[tName] = (templateBreakdown[tName] || 0) + 1;
    }

    const token = await prisma.whatsAppToken.findFirst({
      select: {
        safeMode: true,
        switchOffMode: true,
        monthlyBudget: true,
        utilityRate: true,
        wabaId: true,
        phoneNumberId: true,
        displayPhoneNumber: true,
        verifiedName: true,
        status: true,
      },
    });

    // Meta Pricing (Utility rate configurable, typical range ₹0.12 - ₹0.18 INR; Marketing: ₹0.80 INR)
    const utilityRate = token?.utilityRate != null ? Number(token.utilityRate) : 0.15;
    const MARKETING_RATE = 0.80;

    const totalCostINR = (utilityCount * utilityRate + marketingCount * MARKETING_RATE).toFixed(2);

    const monthSentList = sentMessages.filter(
      (m) => m.sentAt && new Date(m.sentAt) >= startOfMonth
    );
    let monthUtility = 0;
    let monthMarketing = 0;
    for (const msg of monthSentList) {
      if (msg.template?.category === "MARKETING") monthMarketing++;
      else monthUtility++;
    }
    const monthCostINR = (monthUtility * utilityRate + monthMarketing * MARKETING_RATE).toFixed(2);

    const whatsappStats = {
      isConnected: Boolean(token && token.status === "ACTIVE"),
      totalSent,
      monthSent,
      pendingCount,
      failedCount,
      utilityCount,
      marketingCount,
      totalCostINR: `₹${totalCostINR}`,
      monthCostINR: `₹${monthCostINR}`,
      templateBreakdown,
      safeMode: token ? Boolean(token.safeMode) : true,
      switchOffMode: token ? Boolean(token.switchOffMode) : false,
      monthlyBudget: Number(token?.monthlyBudget) || 150.0,
      utilityRate,
      monthlyPaymentAllowed: true,
      wabaId: token?.wabaId || null,
      phoneNumberId: token?.phoneNumberId || null,
      displayPhoneNumber: token?.displayPhoneNumber || null,
      verifiedName: token?.verifiedName || null,
    };

    // 8. Dynamic "Needs Attention" action items
    const attentionItems = [];
    const sevenDaysFromNow = new Date(startOfToday);
    sevenDaysFromNow.setDate(startOfToday.getDate() + 7);
    const threeDaysFromNow = new Date(startOfToday);
    threeDaysFromNow.setDate(startOfToday.getDate() + 3);

    const formatShortDate = (d) =>
      new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

    // 8a. Upcoming or overdue vehicle maintenance
    const dueMaintenance = await prisma.maintenanceItem.findMany({
      where: {
        nextServiceDate: {
          lte: sevenDaysFromNow,
        },
      },
      include: {
        car: { select: { name: true, car_Number: true } },
        maintenanceSchedule: {
          include: {
            car: { select: { name: true, car_Number: true } },
          },
        },
      },
      orderBy: { nextServiceDate: "asc" },
      take: 2,
    });

    for (const item of dueMaintenance) {
      const carObj = item.car || item.maintenanceSchedule?.car;
      const carLabel = carObj?.name
        ? `${carObj.name}${carObj.car_Number ? ` (${carObj.car_Number})` : ""}`
        : "Vehicle";
      const serviceType = String(item.type || "SERVICE")
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
      const isOverdue = item.nextServiceDate && new Date(item.nextServiceDate) < startOfToday;

      attentionItems.push({
        id: `maint-${item.id}`,
        severity: isOverdue ? "red" : "yellow",
        title: `${carLabel} ${isOverdue ? "overdue" : "due"} for ${serviceType}`,
        subtitle: item.nextServiceDate
          ? `${isOverdue ? "Due since" : "Scheduled for"} ${formatShortDate(item.nextServiceDate)}`
          : "Maintenance attention required",
        actionLabel: "Schedule Service",
        targetTab: "vehicles",
      });
    }

    // 8b. Pending / overdue student fee payments
    const studentsWithDue = students.filter((s) => (s.remaining_amount || 0) > 0);
    const overdueFeeStudents = studentsWithDue
      .filter((s) => s.reminderDate && new Date(s.reminderDate) <= now)
      .sort((a, b) => new Date(a.reminderDate) - new Date(b.reminderDate));

    if (overdueFeeStudents.length > 0) {
      const top = overdueFeeStudents[0];
      attentionItems.push({
        id: `fee-overdue-${top.id}`,
        severity: "red",
        title:
          overdueFeeStudents.length === 1
            ? `${top.name} has ${formatter.format(top.remaining_amount)} overdue`
            : `${overdueFeeStudents.length} students have overdue fee reminders`,
        subtitle:
          overdueFeeStudents.length === 1
            ? `Reminder due since ${formatShortDate(top.reminderDate)}`
            : `${top.name} (${formatter.format(top.remaining_amount)}) and ${overdueFeeStudents.length - 1} more`,
        actionLabel: "Collect Fee",
        targetTab: "students",
      });
    } else if (studentsWithDue.length > 0) {
      const highestDue = [...studentsWithDue].sort(
        (a, b) => (b.remaining_amount || 0) - (a.remaining_amount || 0)
      )[0];
      attentionItems.push({
        id: "fee-pending",
        severity: "yellow",
        title: `${studentsWithDue.length} student${studentsWithDue.length > 1 ? "s" : ""} with pending fees`,
        subtitle: `${formattedPending} total due (highest: ${highestDue.name} — ${formatter.format(highestDue.remaining_amount)})`,
        actionLabel: "View Fees",
        targetTab: "students",
      });
    }

    // 8c. Upcoming license tests or courses finishing soon
    const upcomingTests = students
      .filter(
        (s) =>
          s.licenseTestDate &&
          new Date(s.licenseTestDate) >= startOfToday &&
          new Date(s.licenseTestDate) <= sevenDaysFromNow &&
          s.licenseTestStatus !== "PASSED"
      )
      .sort((a, b) => new Date(a.licenseTestDate) - new Date(b.licenseTestDate));

    if (upcomingTests.length > 0) {
      attentionItems.push({
        id: "upcoming-tests",
        severity: "blue",
        title: `${upcomingTests.length} RTO license test${upcomingTests.length > 1 ? "s" : ""} this week`,
        subtitle: `Next: ${upcomingTests[0].name} on ${formatShortDate(upcomingTests[0].licenseTestDate)}`,
        actionLabel: "View Students",
        targetTab: "students",
      });
    } else {
      const finishingCourses = students.filter(
        (s) =>
          s.Course_End_Date &&
          new Date(s.Course_End_Date) <= threeDaysFromNow &&
          String(s.Enrollment_status || "").toUpperCase() !== "COMPLETED"
      );
      if (finishingCourses.length > 0) {
        attentionItems.push({
          id: "finishing-courses",
          severity: "blue",
          title: `${finishingCourses.length} student${finishingCourses.length > 1 ? "s" : ""} finishing course`,
          subtitle: `${finishingCourses[0].name}${finishingCourses.length > 1 ? ` and ${finishingCourses.length - 1} more` : ""} ready for completion review`,
          actionLabel: "View Details",
          targetTab: "students",
        });
      }
    }

    // 8d. Failed WhatsApp messages or paused messaging state
    if (failedCount > 0) {
      attentionItems.push({
        id: "wa-failed",
        severity: "red",
        title: `${failedCount} WhatsApp message${failedCount > 1 ? "s" : ""} failed or cancelled`,
        subtitle: "Inspect delivery errors or retry in Message Logs.",
        actionLabel: "View Logs",
        targetTab: "messages",
      });
    } else if (token?.switchOffMode) {
      attentionItems.push({
        id: "wa-switchoff",
        severity: "yellow",
        title: "WhatsApp Switch Off Mode is ON",
        subtitle: "Automated student WhatsApp notifications are paused.",
        actionLabel: "WhatsApp Setup",
        targetTab: "whatsapp",
      });
    } else if (
      token?.safeMode &&
      Number(monthCostINR) >= (Number(token.monthlyBudget) || 150)
    ) {
      attentionItems.push({
        id: "wa-budget",
        severity: "yellow",
        title: "Safe Mode monthly budget reached",
        subtitle: `Spent ₹${monthCostINR} of ₹${Number(token.monthlyBudget) || 150} cap.`,
        actionLabel: "Manage Budget",
        targetTab: "whatsapp",
      });
    }

    res.json({
      success: true,
      data: {
        activeStudents: activeStudentsCount,
        todayLessons: todayLessonsCount,
        availableCars: availableCarsCount,
        totalCars: totalCarsCount,
        settledAmount: formattedSettled,
        pendingAmount: formattedPending,
        totalAmount: formattedTotal,
        collectionRate,
        studentsWithDueCount: studentsWithDue.length,
        weeklyActivity,
        lastWeekActivity,
        todaySchedules: enrichedSchedules,
        whatsappStats,
        attentionItems,
      },
    });

  } catch (error) {
    console.error("Dashboard error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}
