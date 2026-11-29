import { describe, expect, it } from "vitest";
import { parseErpTableText } from "../erp-parser";

describe("ERP table parser", () => {
  it("parses tab-separated ERP rows including wrapped quoted cells, headers, and footer totals", () => {
    const sample = [
      "Sr.\tCourse\tCourse Name\tTotal\tFaculty Name\tPresent\tAbsent\tLeaves\tAttendance Not\tTotal\tPercentage\tAttendance(%)",
      "No.\tCode\t\tSessions\t\tCount\tCount\tApplied\tEntered\tCount\t\t(Present + OD/ML)",
      '1\tCS24205\t"COMPUTER\nORGANIZATION AND\nARCHITECTURE"\t70\t"Dr.Dheeraj\nBhardwaj"\t30\t5\t0\t0\t35\t85.71\t0',
      '2\tCS24201\t"DATA STRUCTURE AND\nALGORITHMS"\t60\t"Mr.Santosh Kumar\nSharma"\t29\t6\t0\t0\t35\t82.86\t0',
      '8\tCS24203\t"MATHEMATICS FOR\nCOMPUTER SCIENCE"\t70\t"Dr.Gurminder\nSingh Malhotra"\t31\t3\t0\t1\t34\t91.18\t0',
      "\t\t\t\t\t219\t29\t0\t1\t248\t88.31\t0",
    ].join("\n");

    const parsed = parseErpTableText(sample);
    expect(parsed).toHaveLength(3);

    expect(parsed[0]).toMatchObject({
      courseCode: "CS24205",
      courseName: "COMPUTER ORGANIZATION AND ARCHITECTURE",
      facultyName: "Dr.Dheeraj Bhardwaj",
      openingPresent: 30,
      openingAbsent: 5,
      openingOdMl: 0,
      openingNotEntered: 0,
      warning: null,
    });

    expect(parsed[2]).toMatchObject({
      courseCode: "CS24203",
      openingPresent: 31,
      openingAbsent: 3,
      openingNotEntered: 1,
    });
  });

  it("flags ERP anomalies from erp-attendance2.png and erp-attendance3.png", () => {
    const sample = [
      "3\tME24101\tBASICS OF MECHANICAL ENGINEERING\t70\tMr.Vikas Sangwan\t0\t0\t0\t0\t0\t0.00\t0",
      "1\tEE24101\tBASICS OF ELECTRICAL ENGINEERING\t120\tMr.Gaurav Jain,Mr.PRAVIR YADAV\t30\t4\t0\t1\t34\t88.24\t88.24",
      "4\tEE24102\tELECTRICAL ENGINEERING LAB\t120\tMr.PRAVIR YADAV,Dr.Prashant Singh Rathore\t0\t11\t0\t11\t11\t0.00\t0",
      "8\tPH24102\tPHYSICS LAB\t120\tDr.Dheeraj Bhardwaj\t12\t0\t0\t1\t11\t100.00\t0",
    ].join("\n");

    const parsed = parseErpTableText(sample);
    expect(parsed).toHaveLength(4);

    // Zero-entry subject warning
    expect(parsed[0].warning).toContain("No classes recorded");
    // Multi-faculty spacing normalized
    expect(parsed[1].facultyName).toBe("Mr.Gaurav Jain, Mr.PRAVIR YADAV");
    // EE24102 anomaly (A === NE && P === 0)
    expect(parsed[2].warning).toContain("Absent = Not Entered");
    // PH24102 anomaly (P > Total Count)
    expect(parsed[3].openingPresent).toBe(12);
    expect(parsed[3].warning).toContain("Present exceeds ERP Total Count");
  });

  it("parses space-separated lines without Sr. No. as a fallback", () => {
    const raw =
      "CS24202 DATA STRUCTURE AND ALGORITHMS LAB 70 Prateek Sharma 8 2 0 0 10 80.00 80.00";
    const parsed = parseErpTableText(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      courseCode: "CS24202",
      courseName: "DATA STRUCTURE AND ALGORITHMS LAB",
      facultyName: "Prateek Sharma",
      openingPresent: 8,
      openingAbsent: 2,
      openingOdMl: 0,
      openingNotEntered: 0,
    });
  });
});
