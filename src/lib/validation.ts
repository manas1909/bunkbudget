import { z } from "zod";

const UNSAFE_TEXT_CHARS_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

export function stripUnsafeChars(value: string): string {
  return value.replace(UNSAFE_TEXT_CHARS_RE, "");
}

function cleanOptionalText(maxLen: number) {
  return z
    .string()
    .transform((v) => stripUnsafeChars(v).trim())
    .pipe(z.string().max(maxLen));
}

function cleanRequiredText(maxLen: number, message: string) {
  return z
    .string()
    .transform((v) => stripUnsafeChars(v).trim())
    .pipe(z.string().min(1, message).max(maxLen));
}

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

export const endTimeStringSchema = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
    "End time must be empty or HH:MM"
  );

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
  name: cleanRequiredText(80, "Semester name is required"),
  academicYear: cleanOptionalText(40).optional().default(""),
});

export const updateSemesterSchema = z.object({
  name: cleanRequiredText(80, "Semester name is required").optional(),
  academicYear: cleanOptionalText(40).optional(),
  isArchived: z.boolean().optional(),
});

export const sessionCountSchema = z
  .number()
  .int()
  .min(1)
  .max(6)
  .optional()
  .default(1);

export const createSubjectSchema = z.object({
  semesterId: z.number().int().positive(),
  courseCode: cleanRequiredText(32, "Course code is required"),
  courseName: cleanRequiredText(120, "Course name is required"),
  facultyName: cleanOptionalText(120).optional().default(""),
  plannedSessions: z.number().int().min(1).max(500).nullable().optional(),
  excludeFromOverall: z.boolean().optional().default(false),
  openingPresent: z.number().int().min(0).max(500).optional().default(0),
  openingAbsent: z.number().int().min(0).max(500).optional().default(0),
  openingOdMl: z.number().int().min(0).max(500).optional().default(0),
  openingNotEntered: z.number().int().min(0).max(500).optional().default(0),
});

export const bulkCreateSubjectsSchema = z.object({
  semesterId: z.number().int().positive(),
  subjects: z
    .array(createSubjectSchema.omit({ semesterId: true }))
    .min(1)
    .max(50),
});

export const updateSubjectSchema = z.object({
  courseCode: cleanRequiredText(32, "Course code is required").optional(),
  courseName: cleanRequiredText(120, "Course name is required").optional(),
  facultyName: cleanOptionalText(120).optional(),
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
  endTime: endTimeStringSchema.optional().default(""),
  slotLabel: cleanOptionalText(40).optional().default("Lecture"),
  sessionCount: sessionCountSchema,
});

export const updateTimetableSlotSchema = z.object({
  subjectId: z.number().int().positive().optional(),
  dayOfWeek: z.number().int().min(1).max(6).optional(),
  startTime: timeStringSchema.optional(),
  endTime: endTimeStringSchema.optional(),
  slotLabel: cleanOptionalText(40).optional(),
  sessionCount: z.number().int().min(1).max(6).optional(),
});

export const createLogSchema = z.object({
  subjectId: z.number().int().positive(),
  timetableSlotId: z.number().int().positive().nullable().optional(),
  logDate: dateStringSchema,
  slotLabel: cleanOptionalText(60).optional().default(""),
  status: attendanceStatusSchema,
  sessionCount: z.number().int().min(1).max(6).optional(),
  note: cleanOptionalText(500).optional().default(""),
});

export const updateLogSchema = z.object({
  logDate: dateStringSchema.optional(),
  slotLabel: cleanOptionalText(60).optional(),
  status: attendanceStatusSchema.optional(),
  sessionCount: z.number().int().min(1).max(6).optional(),
  note: cleanOptionalText(500).optional(),
});

export const bulkMarkPresentSchema = z.object({
  semesterId: z.number().int().positive(),
  logDate: dateStringSchema,
  dayOfWeek: z.number().int().min(1).max(6),
});

export const backupPayloadSchema = z
  .object({
    version: z.literal(1),
    exportedAt: cleanRequiredText(64, "Invalid backup timestamp"),
    settings: z
      .object({
        minPercentage: z.number().int().min(1).max(100),
        targetPercentage: z.number().int().min(1).max(100),
        includeOdMl: z.boolean(),
        theme: z.enum(["light", "dark"]),
        activeSemesterId: z.number().int().positive().nullable(),
      })
      .refine((s) => s.targetPercentage >= s.minPercentage, {
        message: "Target percentage must be greater than or equal to minimum",
        path: ["targetPercentage"],
      }),
    semesters: z
      .array(
        z.object({
          id: z.number().int().positive(),
          name: cleanRequiredText(80, "Semester name is required"),
          academicYear: cleanOptionalText(40),
          isArchived: z.boolean(),
          createdAt: cleanRequiredText(64, "Invalid semester timestamp"),
        })
      )
      .max(50),
    subjects: z
      .array(
        z.object({
          id: z.number().int().positive(),
          semesterId: z.number().int().positive(),
          courseCode: cleanRequiredText(32, "Course code is required"),
          courseName: cleanRequiredText(120, "Course name is required"),
          facultyName: cleanOptionalText(120),
          plannedSessions: z.number().int().min(1).max(500).nullable(),
          excludeFromOverall: z.boolean().optional().default(false),
          openingPresent: z.number().int().min(0).max(500),
          openingAbsent: z.number().int().min(0).max(500),
          openingOdMl: z.number().int().min(0).max(500),
          openingNotEntered: z.number().int().min(0).max(500),
          createdAt: cleanRequiredText(64, "Invalid subject timestamp"),
        })
      )
      .max(500),
    timetableSlots: z
      .array(
        z.object({
          id: z.number().int().positive(),
          semesterId: z.number().int().positive(),
          subjectId: z.number().int().positive(),
          dayOfWeek: z.number().int().min(1).max(6),
          startTime: timeStringSchema,
          endTime: endTimeStringSchema,
          slotLabel: cleanOptionalText(40),
          sessionCount: z.number().int().min(1).max(6).optional().default(1),
        })
      )
      .max(2000),
    attendanceLogs: z
      .array(
        z.object({
          id: z.number().int().positive(),
          semesterId: z.number().int().positive(),
          subjectId: z.number().int().positive(),
          timetableSlotId: z.number().int().positive().nullable(),
          logDate: dateStringSchema,
          slotLabel: cleanOptionalText(60),
          status: attendanceStatusSchema,
          sessionCount: z.number().int().min(1).max(6).optional().default(1),
          note: cleanOptionalText(500),
          createdAt: cleanRequiredText(64, "Invalid log createdAt timestamp"),
          updatedAt: cleanRequiredText(64, "Invalid log updatedAt timestamp"),
        })
      )
      .max(50000),
  })
  .superRefine((data, ctx) => {
    const semesterIds = new Set<number>();
    for (let i = 0; i < data.semesters.length; i += 1) {
      const sem = data.semesters[i];
      if (semesterIds.has(sem.id)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate semester ID ${sem.id}`,
          path: ["semesters", i, "id"],
        });
      }
      semesterIds.add(sem.id);
    }

    const subjectMap = new Map<number, number>();
    for (let i = 0; i < data.subjects.length; i += 1) {
      const sub = data.subjects[i];
      if (subjectMap.has(sub.id)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate subject ID ${sub.id}`,
          path: ["subjects", i, "id"],
        });
      }
      if (!semesterIds.has(sub.semesterId)) {
        ctx.addIssue({
          code: "custom",
          message: `Subject ${sub.id} references missing semester ${sub.semesterId}`,
          path: ["subjects", i, "semesterId"],
        });
      }
      subjectMap.set(sub.id, sub.semesterId);
    }

    const slotMap = new Map<number, { semesterId: number; subjectId: number }>();
    for (let i = 0; i < data.timetableSlots.length; i += 1) {
      const slot = data.timetableSlots[i];
      if (slotMap.has(slot.id)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate timetable slot ID ${slot.id}`,
          path: ["timetableSlots", i, "id"],
        });
      }
      const subjectSemesterId = subjectMap.get(slot.subjectId);
      if (
        !semesterIds.has(slot.semesterId) ||
        subjectSemesterId === undefined ||
        subjectSemesterId !== slot.semesterId
      ) {
        ctx.addIssue({
          code: "custom",
          message: `Timetable slot ${slot.id} references invalid semester or subject`,
          path: ["timetableSlots", i, "subjectId"],
        });
      }
      slotMap.set(slot.id, {
        semesterId: slot.semesterId,
        subjectId: slot.subjectId,
      });
    }

    const logIds = new Set<number>();
    for (let i = 0; i < data.attendanceLogs.length; i += 1) {
      const log = data.attendanceLogs[i];
      if (logIds.has(log.id)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate attendance log ID ${log.id}`,
          path: ["attendanceLogs", i, "id"],
        });
      }
      logIds.add(log.id);

      const subjectSemesterId = subjectMap.get(log.subjectId);
      if (
        !semesterIds.has(log.semesterId) ||
        subjectSemesterId === undefined ||
        subjectSemesterId !== log.semesterId
      ) {
        ctx.addIssue({
          code: "custom",
          message: `Attendance log ${log.id} references invalid semester or subject`,
          path: ["attendanceLogs", i, "subjectId"],
        });
      }

      if (log.timetableSlotId !== null) {
        const slotRef = slotMap.get(log.timetableSlotId);
        if (!slotRef || slotRef.subjectId !== log.subjectId) {
          ctx.addIssue({
            code: "custom",
            message: `Attendance log ${log.id} references invalid timetable slot ${log.timetableSlotId}`,
            path: ["attendanceLogs", i, "timetableSlotId"],
          });
        }
      }
    }
  });
