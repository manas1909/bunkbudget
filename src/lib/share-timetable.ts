import { z } from "zod";
import { stripUnsafeChars, timeStringSchema } from "./validation";
import type { WorkspaceState } from "./repository";

const MAX_ENCODED_TOKEN_LENGTH = 16_384;
const MAX_DECODED_BYTES = 65_536;

function cleanSharedText(maxLen: number) {
  return z
    .string()
    .transform((v) => stripUnsafeChars(v).trim())
    .pipe(z.string().max(maxLen));
}

function cleanRequiredSharedText(maxLen: number, message: string) {
  return z
    .string()
    .transform((v) => stripUnsafeChars(v).trim())
    .pipe(z.string().min(1, message).max(maxLen));
}

export const sharedSubjectSchema = z.object({
  courseCode: cleanRequiredSharedText(32, "Course code is required"),
  courseName: cleanRequiredSharedText(120, "Course name is required"),
  facultyName: cleanSharedText(120).optional().default(""),
  plannedSessions: z.number().int().min(1).max(500).nullable().optional().default(null),
  excludeFromOverall: z.boolean().optional().default(false),
});

export const sharedSlotSchema = z.object({
  subjectIndex: z.number().int().min(0).max(49),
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
  slotLabel: cleanSharedText(40).optional().default("Lecture"),
  sessionCount: z.number().int().min(1).max(6).optional().default(1),
});

export const sharedTimetableSchema = z
  .object({
    name: cleanRequiredSharedText(80, "Semester name is required"),
    academicYear: cleanSharedText(40).optional().default(""),
    subjects: z.array(sharedSubjectSchema).min(1).max(50),
    slots: z.array(sharedSlotSchema).max(200),
  })
  .superRefine((data, ctx) => {
    for (let i = 0; i < data.slots.length; i += 1) {
      if (data.slots[i].subjectIndex >= data.subjects.length) {
        ctx.addIssue({
          code: "custom",
          message: `Timetable slot ${i + 1} references missing subject`,
          path: ["slots", i, "subjectIndex"],
        });
      }
    }
  });

export type SharedSubject = z.infer<typeof sharedSubjectSchema>;
export type SharedSlot = z.infer<typeof sharedSlotSchema>;
export type SharedTimetablePayload = z.infer<typeof sharedTimetableSchema>;

type CompactTuple = [
  1,
  string,
  string,
  Array<[string, string, string, number | null, 0 | 1]>,
  Array<[number, number, string, string, string, number]>
];

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) {
    throw new Error("Invalid share link characters");
  }
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const full = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  if (typeof atob === "function") {
    const binary = atob(full);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(full, "base64"));
}

async function compressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const cs = new CompressionStream("deflate-raw");
    const bufferPromise = new Response(cs.readable).arrayBuffer();
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buffer = await bufferPromise;
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(input: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error(
      "This browser cannot open compressed timetable links. Please update your browser."
    );
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  const writePromise = (async () => {
    await writer.write(new Uint8Array(input));
    await writer.close();
  })().catch(() => {});

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_DECODED_BYTES) {
        await reader.cancel();
        throw new Error("Timetable link payload exceeds size limit");
      }
      chunks.push(value);
    }
  }
  await writePromise;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function packTuple(payload: SharedTimetablePayload): CompactTuple {
  return [
    1,
    payload.name.trim(),
    payload.academicYear.trim(),
    payload.subjects.map((s) => [
      s.courseCode.trim().toUpperCase(),
      s.courseName.trim(),
      (s.facultyName ?? "").trim(),
      s.plannedSessions ?? null,
      s.excludeFromOverall ? 1 : 0,
    ]),
    payload.slots.map((sl) => [
      sl.subjectIndex,
      sl.dayOfWeek,
      sl.startTime.trim(),
      (sl.endTime ?? "").trim(),
      (sl.slotLabel ?? "Lecture").trim() || "Lecture",
      sl.sessionCount ?? 1,
    ]),
  ];
}

function unpackTuple(raw: unknown): SharedTimetablePayload {
  if (!Array.isArray(raw) || raw.length !== 5 || raw[0] !== 1) {
    throw new Error("Unsupported or corrupted timetable link format");
  }
  const [, name, academicYear, rawSubjects, rawSlots] = raw as CompactTuple;
  if (!Array.isArray(rawSubjects) || !Array.isArray(rawSlots)) {
    throw new Error("Invalid timetable link structure");
  }

  const normalized = {
    name,
    academicYear,
    subjects: rawSubjects.map((item) => {
      if (!Array.isArray(item) || item.length < 5) {
        throw new Error("Invalid subject entry in timetable link");
      }
      return {
        courseCode: item[0],
        courseName: item[1],
        facultyName: item[2],
        plannedSessions: item[3],
        excludeFromOverall: Boolean(item[4]),
      };
    }),
    slots: rawSlots.map((item) => {
      if (!Array.isArray(item) || item.length < 6) {
        throw new Error("Invalid slot entry in timetable link");
      }
      return {
        subjectIndex: item[0],
        dayOfWeek: item[1],
        startTime: item[2],
        endTime: item[3],
        slotLabel: item[4],
        sessionCount: item[5],
      };
    }),
  };

  return sharedTimetableSchema.parse(normalized);
}

export function buildSharedTimetableFromWorkspace(
  state: WorkspaceState
): SharedTimetablePayload {
  if (!state.activeSemester) {
    throw new Error("No active semester to share");
  }
  if (state.subjects.length === 0) {
    throw new Error("Add at least one subject before sharing your timetable");
  }

  const subjectIndexMap = new Map<number, number>();
  const subjects: SharedSubject[] = state.subjects.map((sub, idx) => {
    subjectIndexMap.set(sub.id, idx);
    return {
      courseCode: sub.courseCode,
      courseName: sub.courseName,
      facultyName: sub.facultyName,
      plannedSessions: sub.plannedSessions,
      excludeFromOverall: sub.excludeFromOverall,
    };
  });

  const slots: SharedSlot[] = [];
  for (const slot of state.timetableSlots) {
    const subjectIndex = subjectIndexMap.get(slot.subjectId);
    if (subjectIndex === undefined) continue;
    slots.push({
      subjectIndex,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      slotLabel: slot.slotLabel,
      sessionCount: slot.sessionCount,
    });
  }

  return sharedTimetableSchema.parse({
    name: state.activeSemester.name,
    academicYear: state.activeSemester.academicYear,
    subjects,
    slots,
  });
}

export async function encodeSharedTimetable(
  payload: SharedTimetablePayload
): Promise<string> {
  const validated = sharedTimetableSchema.parse(payload);
  const json = JSON.stringify(packTuple(validated));
  const rawBytes = new TextEncoder().encode(json);
  if (rawBytes.byteLength > MAX_DECODED_BYTES) {
    throw new Error("Timetable is too large to fit in a share link");
  }

  const compressed = await compressDeflateRaw(rawBytes);
  if (compressed && compressed.byteLength < rawBytes.byteLength) {
    return `v1z.${toBase64Url(compressed)}`;
  }
  return `v1.${toBase64Url(rawBytes)}`;
}

export async function decodeSharedTimetable(
  token: string
): Promise<SharedTimetablePayload> {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > MAX_ENCODED_TOKEN_LENGTH) {
    throw new Error("Invalid or oversized timetable share link");
  }

  let jsonBytes: Uint8Array;
  if (trimmed.startsWith("v1z.")) {
    const compressed = fromBase64Url(trimmed.slice(4));
    jsonBytes = await decompressDeflateRaw(compressed);
  } else if (trimmed.startsWith("v1.")) {
    jsonBytes = fromBase64Url(trimmed.slice(3));
    if (jsonBytes.byteLength > MAX_DECODED_BYTES) {
      throw new Error("Timetable link payload exceeds size limit");
    }
  } else {
    throw new Error("Unrecognized timetable share link version");
  }

  const jsonStr = new TextDecoder().decode(jsonBytes);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error("Corrupted timetable share link");
  }
  return unpackTuple(parsed);
}

export function extractTimetableTokenFromLocation(): string | null {
  if (typeof window === "undefined") return null;

  const hash = window.location.hash;
  if (hash && hash.length > 1) {
    const hashParams = new URLSearchParams(hash.slice(1));
    const fromHash = hashParams.get("tt");
    if (fromHash && fromHash.trim().length > 0) {
      return fromHash.trim();
    }
  }

  const searchParams = new URLSearchParams(window.location.search);
  const fromSearch = searchParams.get("tt");
  if (fromSearch && fromSearch.trim().length > 0) {
    return fromSearch.trim();
  }

  return null;
}

export function clearTimetableTokenFromLocation(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  let changed = false;

  if (url.searchParams.has("tt")) {
    url.searchParams.delete("tt");
    changed = true;
  }

  if (url.hash && url.hash.length > 1) {
    const hashParams = new URLSearchParams(url.hash.slice(1));
    if (hashParams.has("tt")) {
      hashParams.delete("tt");
      const nextHash = hashParams.toString();
      url.hash = nextHash ? `#${nextHash}` : "";
      changed = true;
    }
  }

  if (changed) {
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`
    );
  }
}
