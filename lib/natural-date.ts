import type { TaskPriority } from "./schemas";

export interface ParsedQuickTask {
  title: string;
  dueDate: Date | null;
  priority: TaskPriority;
  projectName: string | null;
  tags: string[];
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function endOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(23, 59, 0, 0);
  return next;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function setTime(date: Date, hours: number, minutes: number): Date {
  const next = new Date(date);
  next.setHours(hours, minutes, 0, 0);
  return next;
}

interface DateMatch {
  date: Date | null;
  hasTime: boolean;
  rest: string;
}

function matchTime(text: string, baseDate: Date): { date: Date; matched: string } | null {
  const noon = /\b(?:at\s+)?noon\b/i.exec(text);
  if (noon) return { date: setTime(baseDate, 12, 0), matched: noon[0] };

  const midnight = /\b(?:at\s+)?midnight\b/i.exec(text);
  if (midnight) return { date: setTime(baseDate, 23, 59), matched: midnight[0] };

  const ampm = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text);
  if (ampm) {
    let hours = Number(ampm[1]);
    const minutes = ampm[2] ? Number(ampm[2]) : 0;
    const suffix = ampm[3].toLowerCase();
    if (hours >= 1 && hours <= 12 && minutes <= 59) {
      if (suffix === "pm" && hours !== 12) hours += 12;
      if (suffix === "am" && hours === 12) hours = 0;
      return { date: setTime(baseDate, hours, minutes), matched: ampm[0] };
    }
  }

  const colon = /\b(?:at\s+)?(\d{1,2}):(\d{2})\b/.exec(text);
  if (colon) {
    const hours = Number(colon[1]);
    const minutes = Number(colon[2]);
    if (hours <= 23 && minutes <= 59) {
      return { date: setTime(baseDate, hours, minutes), matched: colon[0] };
    }
  }

  return null;
}

function extractDate(text: string, now: Date): DateMatch {
  const today = startOfDay(now);

  let match: RegExpExecArray | null;
  let found: Date | null = null;
  let rest = text;

  // Explicit ISO date: 2026-12-31
  match = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(rest);
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (!Number.isNaN(date.getTime())) {
      found = date;
      rest = rest.replace(match[0], " ");
    }
  }

  // in N days / weeks
  if (!found) {
    match = /\bin\s+(\d+)\s+(days?|weeks?)\b/i.exec(rest);
    if (match) {
      const count = Number(match[1]);
      const days = /week/i.test(match[2]) ? count * 7 : count;
      found = addDays(today, days);
      rest = rest.replace(match[0], " ");
    }
  }

  // today / tonight / tomorrow
  if (!found) {
    match = /\b(today|tonight|tomorrow|tmr)\b/i.exec(rest);
    if (match) {
      const word = match[1].toLowerCase();
      if (word === "tomorrow" || word === "tmr") {
        found = addDays(today, 1);
      } else {
        found = today;
      }
      rest = rest.replace(match[0], " ");
    }
  }

  // next week
  if (!found) {
    match = /\bnext\s+week\b/i.exec(rest);
    if (match) {
      found = addDays(today, 7);
      rest = rest.replace(match[0], " ");
    }
  }

  // weekday names
  if (!found) {
    match = /\b(next\s+)?(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)\b/i.exec(
      rest
    );
    if (match) {
      const target = WEEKDAYS[match[2].toLowerCase()];
      const current = now.getDay();
      let diff = (target - current + 7) % 7;
      if (match[1]) {
        diff += 7;
      }
      found = addDays(today, diff);
      rest = rest.replace(match[0], " ");
    }
  }

  // Month day (e.g. "Dec 20" or "20 Dec")
  if (!found) {
    const monthNames = Object.keys(MONTHS).join("|");
    match = new RegExp(
      `\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`,
      "i"
    ).exec(rest);
    if (!match) {
      match = new RegExp(
        `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})\\.?\\b`,
        "i"
      ).exec(rest);
      if (match) {
        const day = Number(match[1]);
        const month = MONTHS[match[2].toLowerCase()];
        if (day >= 1 && day <= 31) {
          let date = new Date(now.getFullYear(), month, day);
          if (date < today) date = new Date(now.getFullYear() + 1, month, day);
          found = date;
          rest = rest.replace(match[0], " ");
        }
      }
    } else {
      const month = MONTHS[match[1].toLowerCase()];
      const day = Number(match[2]);
      if (day >= 1 && day <= 31) {
        let date = new Date(now.getFullYear(), month, day);
        if (date < today) date = new Date(now.getFullYear() + 1, month, day);
        found = date;
        rest = rest.replace(match[0], " ");
      }
    }
  }

  const baseDate = found ?? today;
  const time = matchTime(rest, baseDate);

  if (time) {
    let due = time.date;
    if (!found && due.getTime() < now.getTime()) {
      due = addDays(due, 1);
    }
    return {
      date: due,
      hasTime: true,
      rest: rest.replace(time.matched, " "),
    };
  }

  if (found) {
    return { date: endOfDay(found), hasTime: false, rest };
  }

  return { date: null, hasTime: false, rest };
}

/**
 * Parses quick-add task input, e.g.
 * "Pay rent tomorrow 5pm !high #Work @errand"
 */
export function parseQuickAdd(input: string, now: Date = new Date()): ParsedQuickTask {
  let rest = input.trim();
  let priority: TaskPriority = "medium";
  let projectName: string | null = null;
  const tags: string[] = [];

  rest = rest.replace(/\s+/g, " ");

  // Priority markers: !low, !medium, !high
  rest = rest.replace(/!\s*(low|medium|med|high)\b/gi, (_full, value: string) => {
    const normalized = value.toLowerCase();
    priority =
      normalized === "low" ? "low" : normalized === "high" ? "high" : "medium";
    return " ";
  });

  // Project marker: #Project (first one wins)
  rest = rest.replace(/#([\p{L}\p{N}_.-]+)/gu, (_full, name: string) => {
    if (!projectName) projectName = name;
    return " ";
  });

  // Tags: @tag
  rest = rest.replace(/@([\p{L}\p{N}_.-]+)/gu, (_full, tag: string) => {
    if (!tags.includes(tag) && tags.length < 10) tags.push(tag);
    return " ";
  });

  rest = rest.replace(/\s+/g, " ").trim();

  const dateMatch = extractDate(rest, now);
  const title = dateMatch.rest.replace(/\s+/g, " ").trim() || input.trim();

  return {
    title,
    dueDate: dateMatch.date,
    priority,
    projectName,
    tags,
  };
}

export function isValidDate(value: Date | null): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}
