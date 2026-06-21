import { describe, expect, it } from "vitest";
import { hasTimeConflict, parseSimSchedule, parseTimeroom } from "./schedule";

describe("parseTimeroom", () => {
  it("parses weekday and periods", () => {
    expect(parseTimeroom("星期一/7,8")).toEqual([
      { day: "一", period: "7" },
      { day: "一", period: "8" }
    ]);
  });

  it("removes classroom labels", () => {
    expect(parseTimeroom("四/2,3,4[ST019]")).toEqual([
      { day: "四", period: "2" },
      { day: "四", period: "3" },
      { day: "四", period: "4" }
    ]);
  });

  it("parses multiple day blocks", () => {
    expect(parseTimeroom("一/1,2 三/7,8")).toEqual([
      { day: "一", period: "1" },
      { day: "一", period: "2" },
      { day: "三", period: "7" },
      { day: "三", period: "8" }
    ]);
  });
});

describe("parseSimSchedule", () => {
  it("extracts slots from simSchedule courses", () => {
    const rawValue = JSON.stringify({
      year: 115,
      term: 1,
      courses: {
        "1008": { timeroom: "三/6,7,8" },
        "0997": { timeroom: "四/2,3,4[ST019]" }
      }
    });

    expect(parseSimSchedule(rawValue)).toEqual([
      { day: "三", period: "6" },
      { day: "三", period: "7" },
      { day: "三", period: "8" },
      { day: "四", period: "2" },
      { day: "四", period: "3" },
      { day: "四", period: "4" }
    ]);
  });
});

describe("hasTimeConflict", () => {
  it("detects overlapping day and period", () => {
    expect(
      hasTimeConflict(parseTimeroom("三/7,8"), parseTimeroom("三/6,7,8"))
    ).toBe(true);
  });

  it("ignores same period on different days", () => {
    expect(hasTimeConflict(parseTimeroom("一/7"), parseTimeroom("三/7"))).toBe(
      false
    );
  });
});
