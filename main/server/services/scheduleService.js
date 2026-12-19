import prisma from "../config/database.js";

export const DEFAULT_SLOT_CAPACITY = 5;

export const STANDARD_BATCH_SLOTS = [
  "07:00 AM - 08:00 AM",
  "08:00 AM - 09:00 AM",
  "09:00 AM - 10:00 AM",
  "10:00 AM - 11:00 AM",
  "11:00 AM - 12:00 PM",
  "12:00 PM - 01:00 PM",
  "01:00 PM - 02:00 PM",
  "02:00 PM - 03:00 PM",
  "03:00 PM - 04:00 PM",
  "04:00 PM - 05:00 PM",
  "05:00 PM - 06:00 PM",
  "06:00 PM - 07:00 PM",
  "07:00 PM - 08:00 PM",
  "08:00 PM - 09:00 PM",
];

export function parseTimeToMinutes(timeStr) {
  const match = String(timeStr || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

export function parseBatchTimeRange(batchTime) {
  if (!batchTime || typeof batchTime !== "string") return null;
  const parts = batchTime.split("-");
  if (parts.length !== 2) return null;
  const start = parseTimeToMinutes(parts[0]);
  const end = parseTimeToMinutes(parts[1]);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

export function doBatchTimesOverlap(slotA, slotB) {
  if (!slotA || !slotB) return false;
  const normA = String(slotA).trim().toLowerCase();
  const normB = String(slotB).trim().toLowerCase();
  if (normA === normB) return true;

  const rangeA = parseBatchTimeRange(slotA);
  const rangeB = parseBatchTimeRange(slotB);
  if (!rangeA || !rangeB) return false;
  return rangeA.start < rangeB.end && rangeB.start < rangeA.end;
}

export function isStudentCourseActiveOnDate(student, targetDate = new Date()) {
  if (!student) return false;
  const status = String(student.Enrollment_status || "").trim().toLowerCase();
  if (status === "completed" || status === "cancelled") return false;

  const checkDay = new Date(targetDate);
  checkDay.setHours(0, 0, 0, 0);

  if (student.Course_End_Date) {
    const endDay = new Date(student.Course_End_Date);
    endDay.setHours(23, 59, 59, 999);
    if (endDay < checkDay) return false;
  } else if (student.Course_Start_date) {
    const fallbackEnd = new Date(student.Course_Start_date);
    fallbackEnd.setDate(fallbackEnd.getDate() + 20);
    fallbackEnd.setHours(23, 59, 59, 999);
    if (fallbackEnd < checkDay) return false;
  }

  return true;
}

export function doCourseDateRangesOverlap(studentAStart, studentAEnd, studentB) {
  if (!studentAStart || !studentB?.Course_Start_date) return true;
  const aStart = new Date(studentAStart);
  const aEnd = studentAEnd ? new Date(studentAEnd) : new Date(aStart.getTime() + 30 * 86400000);
  const bStart = new Date(studentB.Course_Start_date);
  const bEnd = studentB.Course_End_Date
    ? new Date(studentB.Course_End_Date)
    : new Date(bStart.getTime() + 30 * 86400000);

  aStart.setHours(0, 0, 0, 0);
  aEnd.setHours(23, 59, 59, 999);
  bStart.setHours(0, 0, 0, 0);
  bEnd.setHours(23, 59, 59, 999);

  return aStart <= bEnd && bStart <= aEnd;
}

export async function getActiveScheduleEntries(targetDate = new Date()) {
  const schedules = await prisma.schedule.findMany();
  if (schedules.length === 0) return [];

  const studentIds = [...new Set(schedules.map((s) => s.student_id).filter(Boolean))];
  const carIds = [...new Set(schedules.map((s) => s.Car_id).filter(Boolean))];

  const [students, cars] = await Promise.all([
    prisma.student.findMany({
      where: { id: { in: studentIds } },
      include: { instructor: true, car: true },
    }),
    prisma.car.findMany({
      where: { id: { in: carIds } },
    }),
  ]);

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const carMap = new Map(cars.map((c) => [c.id, c]));

  return schedules
    .map((sch) => {
      const student = studentMap.get(sch.student_id);
      if (!student || !isStudentCourseActiveOnDate(student, targetDate)) {
        return null;
      }
      const effectiveCarId = sch.Car_id || student.Assigned_car_id || null;
      const car = (effectiveCarId && carMap.get(effectiveCarId)) || student.car || null;
      return {
        scheduleId: sch.id,
        batchTime: sch.Batch_time,
        duration: sch.Duration_time,
        studentId: student.id,
        studentName: student.name,
        studentMobile: student.mobile,
        carId: effectiveCarId,
        carName: car?.name || null,
        carNumber: car?.car_Number || null,
        instructorId: student.Assigned_Instructor || null,
        instructorName: student.instructor?.name || null,
        student,
      };
    })
    .filter(Boolean);
}

/**
 * Checks whether assigning a student to a time slot / vehicle / instructor
 * exceeds batch capacity (default 5 students per slot).
 */
export async function checkSlotConflicts({
  batchTime,
  carId = null,
  instructorId = null,
  excludeStudentId = null,
  startDate = null,
  endDate = null,
  referenceDate = new Date(),
  maxCapacity = DEFAULT_SLOT_CAPACITY,
} = {}) {
  const capacity = Math.max(1, Number(maxCapacity) || DEFAULT_SLOT_CAPACITY);

  if (!batchTime || (!carId && !instructorId)) {
    return {
      hasConflict: false,
      capacity,
      vehicleCount: 0,
      instructorCount: 0,
      vehicleConflicts: [],
      instructorConflicts: [],
      message: null,
    };
  }

  const activeEntries = await getActiveScheduleEntries(
    startDate ? new Date(startDate) : referenceDate
  );

  const vehicleBookings = [];
  const instructorBookings = [];

  for (const entry of activeEntries) {
    if (excludeStudentId && entry.studentId === excludeStudentId) continue;
    if (!doBatchTimesOverlap(batchTime, entry.batchTime)) continue;
    if (startDate && !doCourseDateRangesOverlap(startDate, endDate, entry.student)) {
      continue;
    }

    if (carId && entry.carId === carId) {
      vehicleBookings.push({
        type: "vehicle",
        studentId: entry.studentId,
        studentName: entry.studentName,
        batchTime: entry.batchTime,
        carId: entry.carId,
        carName: entry.carName,
      });
    }

    if (instructorId && entry.instructorId === instructorId) {
      instructorBookings.push({
        type: "instructor",
        studentId: entry.studentId,
        studentName: entry.studentName,
        batchTime: entry.batchTime,
        instructorId: entry.instructorId,
        instructorName: entry.instructorName,
      });
    }
  }

  const isVehicleFull = Boolean(carId) && vehicleBookings.length >= capacity;
  const isInstructorFull = Boolean(instructorId) && instructorBookings.length >= capacity;

  const messages = [];
  if (isVehicleFull) {
    const first = vehicleBookings[0];
    messages.push(
      `Vehicle ${first?.carName || "selected car"} batch is full (${vehicleBookings.length}/${capacity} students) for ${batchTime}.`
    );
  }
  if (isInstructorFull) {
    const first = instructorBookings[0];
    messages.push(
      `Instructor ${first?.instructorName || "selected instructor"} batch is full (${instructorBookings.length}/${capacity} students) for ${batchTime}.`
    );
  }

  return {
    hasConflict: isVehicleFull || isInstructorFull,
    capacity,
    vehicleCount: vehicleBookings.length,
    instructorCount: instructorBookings.length,
    vehicleConflicts: isVehicleFull ? vehicleBookings : [],
    instructorConflicts: isInstructorFull ? instructorBookings : [],
    vehicleBookings,
    instructorBookings,
    message: messages.length > 0 ? messages.join(" ") : null,
  };
}
