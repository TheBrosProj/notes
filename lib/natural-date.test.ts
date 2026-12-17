import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "./natural-date";

const NOW = new Date(2026, 11, 17, 10, 0, 0); // Thu Dec 17 2026 10:00 local

describe("parseQuickAdd", () => {
  it("parses plain titles", () => {
    const parsed = parseQuickAdd("Write the quarterly update", NOW);
    expect(parsed.title).toBe("Write the quarterly update");
    expect(parsed.dueDate).toBeNull();
    expect(parsed.priority).toBe("medium");
    expect(parsed.projectName).toBeNull();
    expect(parsed.tags).toEqual([]);
  });

  it("parses priorities, projects, tags, and natural due dates", () => {
    const parsed = parseQuickAdd("Pay rent tomorrow 5pm !high #Work @errand", NOW);
    expect(parsed.title).toBe("Pay rent");
    expect(parsed.priority).toBe("high");
    expect(parsed.projectName).toBe("Work");
    expect(parsed.tags).toEqual(["errand"]);
    expect(parsed.dueDate?.getDate()).toBe(18);
    expect(parsed.dueDate?.getHours()).toBe(17);
    expect(parsed.dueDate?.getMinutes()).toBe(0);
  });

  it("defaults date-only due dates to end of day", () => {
    const parsed = parseQuickAdd("Review notes today", NOW);
    expect(parsed.title).toBe("Review notes");
    expect(parsed.dueDate?.getDate()).toBe(17);
    expect(parsed.dueDate?.getHours()).toBe(23);
    expect(parsed.dueDate?.getMinutes()).toBe(59);
  });

  it("understands relative and weekday phrases", () => {
    expect(parseQuickAdd("Call mom in 3 days", NOW).dueDate?.getDate()).toBe(20);
    const friday = parseQuickAdd("Ship demo friday", NOW).dueDate;
    expect(friday?.getDay()).toBe(5);
    expect(friday?.getDate()).toBe(18);
    const nextFriday = parseQuickAdd("Plan offsite next friday", NOW).dueDate;
    expect(nextFriday?.getDay()).toBe(5);
    expect(nextFriday?.getDate()).toBe(25);
  });

  it("parses explicit dates and 24h times", () => {
    const parsed = parseQuickAdd("Renew passport 2027-01-05 09:30", NOW);
    expect(parsed.title).toBe("Renew passport");
    expect(parsed.dueDate?.getFullYear()).toBe(2027);
    expect(parsed.dueDate?.getMonth()).toBe(0);
    expect(parsed.dueDate?.getDate()).toBe(5);
    expect(parsed.dueDate?.getHours()).toBe(9);
    expect(parsed.dueDate?.getMinutes()).toBe(30);
  });

  it("rolls a time-only due date to tomorrow when it already passed", () => {
    const parsed = parseQuickAdd("Standup 9am", NOW);
    expect(parsed.title).toBe("Standup");
    expect(parsed.dueDate?.getDate()).toBe(18);
    expect(parsed.dueDate?.getHours()).toBe(9);
  });

  it("parses month-day phrases and bumps past dates to next year", () => {
    const parsed = parseQuickAdd("Birthday Dec 20", NOW);
    expect(parsed.title).toBe("Birthday");
    expect(parsed.dueDate?.getMonth()).toBe(11);
    expect(parsed.dueDate?.getDate()).toBe(20);
    expect(parsed.dueDate?.getFullYear()).toBe(2026);
    const past = parseQuickAdd("Anniversary Jan 2", NOW);
    expect(past.dueDate?.getFullYear()).toBe(2027);
  });
});
