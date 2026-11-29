import { stripUnsafeChars } from "./validation";

export interface ParsedErpSubject {
  courseCode: string;
  courseName: string;
  facultyName: string;
  openingPresent: number;
  openingAbsent: number;
  openingOdMl: number;
  openingNotEntered: number;
  erpTotalCount: number | null;
  excludeFromOverall: boolean;
  warning: string | null;
}

const MAX_ERP_PASTE_CHARS = 200_000;
const MAX_ERP_SUBJECTS = 50;
const MAX_OPENING_COUNT = 500;
const COURSE_CODE_RE = /^[A-Z]{2,5}\d{3,6}[A-Z]?$/i;
const INT_RE = /^\d+$/;
const NUM_RE = /^\d+(?:\.\d+)?$/;

function cleanCell(value: string): string {
  return stripUnsafeChars(value).replace(/\s+/g, " ").trim();
}

function cleanFaculty(value: string): string {
  return cleanCell(value).replace(/,\s*/g, ", ");
}

function parseTsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === "\t") {
      row.push(cleanCell(cell));
      cell = "";
    } else if (ch === "\n") {
      row.push(cleanCell(cell));
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cleanCell(cell));
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function parseIntCell(value: string | undefined): number {
  if (!value) return 0;
  const parsed = Number.parseInt(value.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, MAX_OPENING_COUNT);
}

function buildWarning(
  present: number,
  absent: number,
  odMl: number,
  notEntered: number,
  erpTotalCount: number | null
): string | null {
  if (present === 0 && absent > 0 && notEntered === absent) {
    return "ERP shows Absent = Not Entered (possible unentered lab)";
  }
  if (erpTotalCount !== null && present > erpTotalCount) {
    return "ERP Present exceeds ERP Total Count - imported clean Present count";
  }
  if (present === 0 && absent === 0 && odMl === 0 && notEntered === 0) {
    return "No classes recorded in ERP";
  }
  return null;
}

function parseTabbedRow(cells: string[]): ParsedErpSubject | null {
  const joined = cells.join(" ").toLowerCase();
  if (
    joined.includes("course code") ||
    joined.includes("present count") ||
    joined.includes("sr. no")
  ) {
    return null;
  }

  let codeIdx = -1;
  if (cells[0] && COURSE_CODE_RE.test(cells[0])) {
    codeIdx = 0;
  } else if (cells[1] && COURSE_CODE_RE.test(cells[1])) {
    codeIdx = 1;
  }
  if (codeIdx === -1) return null;

  const courseCode = cleanCell(cells[codeIdx]).slice(0, 32).toUpperCase();
  const courseName = cleanCell(cells[codeIdx + 1] ?? "").slice(0, 120);
  if (!courseName) return null;

  // Expected ERP columns after courseName:
  // [Total Sessions (numeric)], Faculty Name, Present, Absent, Leaves Applied, Not Entered, Total Count, Pct, Pct+OD
  let cursor = codeIdx + 2;
  if (cells[cursor] !== undefined && INT_RE.test(cells[cursor])) {
    cursor += 1; // skip Total Sessions
  }

  const facultyName = cleanFaculty(cells[cursor] ?? "").slice(0, 120);
  cursor += 1;

  const openingPresent = parseIntCell(cells[cursor]);
  const openingAbsent = parseIntCell(cells[cursor + 1]);
  const openingOdMl = parseIntCell(cells[cursor + 2]);
  const openingNotEntered = parseIntCell(cells[cursor + 3]);
  const rawTotal = cells[cursor + 4];
  const erpTotalCount =
    rawTotal !== undefined && INT_RE.test(rawTotal)
      ? parseIntCell(rawTotal)
      : null;

  return {
    courseCode,
    courseName,
    facultyName,
    openingPresent,
    openingAbsent,
    openingOdMl,
    openingNotEntered,
    erpTotalCount,
    excludeFromOverall: false,
    warning: buildWarning(
      openingPresent,
      openingAbsent,
      openingOdMl,
      openingNotEntered,
      erpTotalCount
    ),
  };
}

function parseWhitespaceLines(raw: string): ParsedErpSubject[] {
  const results: ParsedErpSubject[] = [];
  const lines = raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (lower.includes("course code") || lower.includes("present count")) {
      continue;
    }
    const tokens = line.split(/\s+/);
    let codeIdx = -1;
    if (tokens[0] && COURSE_CODE_RE.test(tokens[0])) codeIdx = 0;
    else if (tokens[1] && COURSE_CODE_RE.test(tokens[1])) codeIdx = 1;
    if (codeIdx === -1) continue;

    // Collect trailing numeric tokens (typically 7 numbers: P, A, Leaves, NE, Total, Pct, Pct+OD)
    let numStart = tokens.length;
    while (numStart > codeIdx + 1 && NUM_RE.test(tokens[numStart - 1])) {
      numStart -= 1;
    }
    const nums = tokens.slice(numStart);
    if (nums.length < 4) continue;

    const middle = tokens.slice(codeIdx + 1, numStart);
    // Split middle on first integer token (Total Sessions) if present
    const sessionsIdx = middle.findIndex((t) => INT_RE.test(t));
    const courseName = cleanCell(
      sessionsIdx > 0
        ? middle.slice(0, sessionsIdx).join(" ")
        : middle.join(" ")
    ).slice(0, 120);
    const facultyName =
      sessionsIdx > 0
        ? cleanFaculty(middle.slice(sessionsIdx + 1).join(" ")).slice(0, 120)
        : "";
    if (!courseName) continue;

    const openingPresent = parseIntCell(nums[0]);
    const openingAbsent = parseIntCell(nums[1]);
    const openingOdMl = parseIntCell(nums[2]);
    const openingNotEntered = parseIntCell(nums[3]);
    const erpTotalCount = nums[4] !== undefined ? parseIntCell(nums[4]) : null;

    results.push({
      courseCode: cleanCell(tokens[codeIdx]).slice(0, 32).toUpperCase(),
      courseName,
      facultyName,
      openingPresent,
      openingAbsent,
      openingOdMl,
      openingNotEntered,
      erpTotalCount,
      excludeFromOverall: false,
      warning: buildWarning(
        openingPresent,
        openingAbsent,
        openingOdMl,
        openingNotEntered,
        erpTotalCount
      ),
    });
  }

  return results;
}

/**
 * Parses rows copied from the college ERP attendance table (tab-separated from browser,
 * including quoted multi-line course/faculty cells, or whitespace-separated fallback).
 */
export function parseErpTableText(raw: string): ParsedErpSubject[] {
  const bounded = stripUnsafeChars(raw).slice(0, MAX_ERP_PASTE_CHARS).trim();
  if (!bounded) return [];

  if (bounded.includes("\t")) {
    const tsvRows = parseTsvRows(bounded);
    const parsed: ParsedErpSubject[] = [];
    for (const row of tsvRows) {
      const item = parseTabbedRow(row);
      if (item) {
        parsed.push(item);
        if (parsed.length >= MAX_ERP_SUBJECTS) break;
      }
    }
    if (parsed.length > 0) return parsed;
  }

  return parseWhitespaceLines(bounded).slice(0, MAX_ERP_SUBJECTS);
}
