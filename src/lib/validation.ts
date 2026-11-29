import { z } from "zod";

export const attendanceStatusSchema = z.enum([
  "PRESENT",
  "ABSENT",
  "OD_ML",
  "NOT_ENTERED",
  "CANCELLED",
]);

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM format");

export const updateSettingsSchema = z
  .object({
    minPercentage: z.number().int().min(1).max(100).optional(),
    targetPercentage: z.number().int().min(1).max(100).optional(),
    includeOdMl: z.boolean().optional(),
    theme: z.enum(["light", "dark"]).optional(),
    activeSemesterId: z.number().int().positive().nullable().optional(),
  })
  .refine(
    (data) => {
      if (
        data.minPercentage !== undefined &&
        data.targetPercentage !== undefined
      ) {
        return data.targetPercentage >= data.minPercentage;
      }
      return true;
    },
    {
      message: "Target percentage must be greater than or equal to minimum",
      path: ["targetPercentage"],
    }
  );

export const createSemesterSchema = z.object({
  name: z.string().trim().min(1, "Semester name is required").max(80),
  academicYear: z.string().trim().max(40).optional().default(""),
});

export const updateSemesterSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  academicYear: z.string().trim().max(40).optional(),
  isArchived: z.boolean().optional(),
});

export const sessionCountSchema = z.number().int().min(1).max(6).optional().default(1);

export const createSubjectSchema = z.object({
  semesterId: z.number().int().positive(),
  courseCode: z.string().trim().min(1, "Course code is required").max(32),
  courseName: z.string().trim().min(1, "Course name is required").max(120),
  facultyName: z.string().trim().max(120).optional().default(""),
  plannedSessions: z.number().int().min(1).max(500).nullable().optional(),
  excludeFromOverall: z.boolean().optional().default(false),
  openingPresent: z.number().int().min(0).max(500).optional().default(0),
  openingAbsent: z.number().int().min(0).max(500).optional().default(0),
  openingOdMl: z.number().int().min(0).max(500).optional().default(0),
  openingNotEntered: z.number().int().min(0).max(500).optional().default(0),
});

export const bulkCreateSubjectsSchema = z.object({
  semesterId: z.number().int().positive(),
  subjects: z.array(createSubjectSchema.omit({ semesterId: true })).min(1).max(50),
});

export const updateSubjectSchema = z.object({
  courseCode: z.string().trim().min(1).max(32).optional(),
  courseName: z.string().trim().min(1).max(120).optional(),
  facultyName: z.string().trim().max(120).optional(),
  plannedSessions: z.number().int().min(1).max(500).nullable().optional(),
  excludeFromOverall: z.boolean().optional(),
  openingPresent: z.number().int().min(0).max(500).optional(),
  openingAbsent: z.number().int().min(0).max(500).optional(),
  openingOdMl: z.number().int().min(0).max(500).optional(),
  openingNotEntered: z.number().int().min(0).max(500).optional(),
});

export const createTimetableSlotSchema = z.object({
  semesterId: z.number().int().positive(),
  subjectId: z.number().int().positive(),
  dayOfWeek: z.number().int().min(1).max(6),
  startTime: timeStringSchema,
  endTime: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
      "End time must be empty or HH:MM"
    )
    .optional()
    .default(""),
  slotLabel: z.string().trim().max(40).optional().default("Lecture"),
  sessionCount: sessionCountSchema,
});

export const createLogSchema = z.object({
  subjectId: z.number().int().positive(),
  timetableSlotId: z.number().int().positive().nullable().optional(),
  logDate: dateStringSchema,
  slotLabel: z.string().trim().max(60).optional().default(""),
  status: attendanceStatusSchema,
  sessionCount: z.number().int().min(1).max(6).optional(),
  note: z.string().trim().max(500).optional().default(""),
});

export const updateLogSchema = z.object({
  logDate: dateStringSchema.optional(),
  slotLabel: z.string().trim().max(60).optional(),
  status: attendanceStatusSchema.optional(),
  sessionCount: z.number().int().min(1).max(6).optional(),
  note: z.string().trim().max(500).optional(),
});

export const bulkMarkPresentSchema = z.object({
  semesterId: z.number().int().positive(),
  logDate: dateStringSchema,
  dayOfWeek: z.number().int().min(1).max(6),
});

export const backupPayloadSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  settings: z.object({
    minPercentage: z.number().int().min(1).max(100),
    targetPercentage: z.number().int().min(1).max(100),
    includeOdMl: z.boolean(),
    theme: z.enum(["light", "dark"]),
    activeSemesterId: z.number().int().positive().nullable(),
  }),
  semesters: z.array(
    z.object({
      id: z.number().int().positive(),
      name: z.string().min(1).max(80),
      academicYear: z.string().max(40),
      isArchived: z.boolean(),
      createdAt: z.string(),
    })
  ),
  subjects: z.array(
    z.object({
      id: z.number().int().positive(),
      semesterId: z.number().int().positive(),
      courseCode: z.string().min(1).max(32),
      courseName: z.string().min(1).max(120),
      facultyName: z.string().max(120),
      plannedSessions: z.number().int().min(1).max(500).nullable(),
      excludeFromOverall: z.boolean().optional().default(false),
      openingPresent: z.number().int().min(0).max(500),
      openingAbsent: z.number().int().min(0).max(500),
      openingOdMl: z.number().int().min(0).max(500),
      openingNotEntered: z.number().int().min(0).max(500),
      createdAt: z.string(),
    })
  ),
  timetableSlots: z.array(
    z.object({
      id: z.number().int().positive(),
      semesterId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      dayOfWeek: z.number().int().min(1).max(6),
      startTime: z.string(),
      endTime: z.string(),
      slotLabel: z.string(),
      sessionCount: z.number().int().min(1).max(6).optional().default(1),
    })
  ),
  attendanceLogs: z.array(
    z.object({
      id: z.number().int().positive(),
      semesterId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      timetableSlotId: z.number().int().positive().nullable(),
      logDate: dateStringSchema,
      slotLabel: z.string(),
      status: attendanceStatusSchema,
      sessionCount: z.number().int().min(1).max(6).optional().default(1),
      note: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
    })
  ),
});
