import assert from "node:assert/strict";
import test from "node:test";

import {
  ANTI_ADDICTION_ACK_RECHECK_MS,
  ANTI_ADDICTION_DEFAULT_WARNING_MESSAGE,
  ANTI_ADDICTION_SNOOZE_MS,
  canSaveAntiAddictionSettings,
  classifyAntiAddiction,
  getAntiAddictionActionEffect,
  getAntiAddictionCycleStartAt,
  getAntiAddictionDetectionDecision,
  getNextAntiAddictionCycleStartAt,
  getNextAntiAddictionStartAt,
  hasAntiAddictionControlChange,
  hasAntiAddictionTimeConflict,
  isDateWithinAntiAddictionRange,
  isTimeWithinAntiAddictionRange,
  normalizeAntiAddictionRules,
  normalizeAntiAddictionSettings,
  normalizeAntiAddictionWarningMessage,
  resolveAntiAddictionWarningMessage,
  shouldTriggerAntiAddictionOverlay
} from "../src/shared/antiAddiction.js";
import { DEFAULT_SETTINGS } from "../src/shared/constants.js";
import { I18N } from "../src/shared/i18n.js";
import type { Settings } from "../src/shared/types.js";

function settings(overrides: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    antiAddictionEnabled: true,
    antiAddictionBlockedApps: [],
    antiAddictionBlockedKeywords: [],
    ...overrides
  };
}

test("default anti-addiction settings are disabled with an independent empty rule set", () => {
  assert.equal(DEFAULT_SETTINGS.antiAddictionEnabled, false);
  assert.equal(DEFAULT_SETTINGS.antiAddictionStartHour, 22);
  assert.equal(DEFAULT_SETTINGS.antiAddictionStartMinute, 0);
  assert.equal(DEFAULT_SETTINGS.antiAddictionEndHour, 23);
  assert.equal(DEFAULT_SETTINGS.antiAddictionEndMinute, 0);
  assert.deepEqual(DEFAULT_SETTINGS.antiAddictionBlockedApps, []);
  assert.deepEqual(DEFAULT_SETTINGS.antiAddictionBlockedKeywords, []);
  assert.notEqual(DEFAULT_SETTINGS.antiAddictionBlockedApps, DEFAULT_SETTINGS.distractionBlockedApps);
  assert.notEqual(
    DEFAULT_SETTINGS.antiAddictionBlockedKeywords,
    DEFAULT_SETTINGS.distractionBlockedKeywords
  );
  assert.equal(DEFAULT_SETTINGS.antiAddictionWarningMessage, "");
});

test("detects whether a local time is inside a same-day anti-addiction range", () => {
  const start = { hour: 9, minute: 0 };
  const end = { hour: 18, minute: 0 };

  assert.equal(isTimeWithinAntiAddictionRange({ hour: 9, minute: 0 }, start, end), true);
  assert.equal(isTimeWithinAntiAddictionRange({ hour: 12, minute: 30 }, start, end), true);
  assert.equal(isTimeWithinAntiAddictionRange({ hour: 18, minute: 0 }, start, end), false);
  assert.equal(isTimeWithinAntiAddictionRange({ hour: 8, minute: 59 }, start, end), false);
});

test("detects whether a local time is inside an overnight anti-addiction range", () => {
  const start = { hour: 22, minute: 0 };
  const end = { hour: 1, minute: 0 };

  assert.equal(isTimeWithinAntiAddictionRange({ hour: 23, minute: 30 }, start, end), true);
  assert.equal(isTimeWithinAntiAddictionRange({ hour: 0, minute: 30 }, start, end), true);
  assert.equal(isTimeWithinAntiAddictionRange({ hour: 12, minute: 0 }, start, end), false);
});

test("schedules the next anti-addiction start when the current time is outside the active range", () => {
  assert.equal(
    new Date(
      getNextAntiAddictionStartAt(
        new Date("2026-05-18T21:30:00"),
        settings({
          antiAddictionStartHour: 22,
          antiAddictionStartMinute: 0,
          antiAddictionEndHour: 23,
          antiAddictionEndMinute: 0
        })
      ) ?? 0
    ).toISOString(),
    new Date("2026-05-18T22:00:00").toISOString()
  );
  assert.equal(
    new Date(
      getNextAntiAddictionStartAt(
        new Date("2026-05-18T23:30:00"),
        settings({
          antiAddictionStartHour: 22,
          antiAddictionStartMinute: 0,
          antiAddictionEndHour: 23,
          antiAddictionEndMinute: 0
        })
      ) ?? 0
    ).toISOString(),
    new Date("2026-05-19T22:00:00").toISOString()
  );
});

test("treats identical anti-addiction start and end times as an invalid range", () => {
  const invalidSettings = settings({
    antiAddictionStartHour: 22,
    antiAddictionStartMinute: 0,
    antiAddictionEndHour: 22,
    antiAddictionEndMinute: 0
  });

  assert.equal(hasAntiAddictionTimeConflict(invalidSettings), true);
  assert.equal(
    isDateWithinAntiAddictionRange(new Date("2026-05-17T22:30:00"), invalidSettings),
    false
  );
});

test("does not allow saving anti-addiction settings with identical start and end times", () => {
  assert.equal(
    canSaveAntiAddictionSettings(
      settings({
        antiAddictionStartHour: 22,
        antiAddictionStartMinute: 0,
        antiAddictionEndHour: 22,
        antiAddictionEndMinute: 0
      })
    ),
    false
  );
  assert.equal(
    canSaveAntiAddictionSettings(
      settings({
        antiAddictionStartHour: 22,
        antiAddictionStartMinute: 0,
        antiAddictionEndHour: 1,
        antiAddictionEndMinute: 0
      })
    ),
    true
  );
});

test("decides when anti-addiction may read the active window", () => {
  const activeSettings = settings({
    antiAddictionStartHour: 22,
    antiAddictionStartMinute: 0,
    antiAddictionEndHour: 23,
    antiAddictionEndMinute: 0
  });

  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T22:15:00"), {
      settings: settings({ antiAddictionEnabled: false }),
      overlayOpen: false,
      cooldownUntil: null
    }),
    { state: "disabled", nextCheckAt: null, shouldReadActiveWindow: false }
  );
  assert.equal(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T21:30:00"), {
      settings: activeSettings,
      overlayOpen: false,
      cooldownUntil: null
    }).state,
    "outside-range"
  );
  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T22:15:00"), {
      settings: activeSettings,
      overlayOpen: true,
      cooldownUntil: null
    }),
    { state: "overlay-open", nextCheckAt: null, shouldReadActiveWindow: false }
  );
  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T22:15:00"), {
      settings: activeSettings,
      overlayOpen: false,
      cooldownUntil: new Date("2026-05-18T22:15:10").getTime()
    }),
    {
      state: "cooldown",
      nextCheckAt: new Date("2026-05-18T22:15:10").getTime(),
      shouldReadActiveWindow: false
    }
  );
  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T22:15:00"), {
      settings: activeSettings,
      overlayOpen: false,
      cooldownUntil: null
    }),
    {
      state: "ready",
      nextCheckAt: new Date("2026-05-18T22:15:00").getTime(),
      shouldReadActiveWindow: true
    }
  );
});

test("keeps anti-addiction disabled or invalid ranges from reading active windows", () => {
  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T22:15:00"), {
      settings: settings({ antiAddictionEnabled: false }),
      overlayOpen: false,
      cooldownUntil: null,
      allowedCycleStartAt: null,
      blockingMode: null
    }),
    { state: "disabled", nextCheckAt: null, shouldReadActiveWindow: false }
  );
  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T22:15:00"), {
      settings: settings({
        antiAddictionStartHour: 22,
        antiAddictionStartMinute: 0,
        antiAddictionEndHour: 22,
        antiAddictionEndMinute: 0
      }),
      overlayOpen: false,
      cooldownUntil: null,
      allowedCycleStartAt: null,
      blockingMode: null
    }),
    { state: "disabled", nextCheckAt: null, shouldReadActiveWindow: false }
  );
});

test("is ready on startup when currently inside the anti-addiction window", () => {
  const activeSettings = settings({
    antiAddictionStartHour: 22,
    antiAddictionStartMinute: 0,
    antiAddictionEndHour: 23,
    antiAddictionEndMinute: 0
  });

  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T22:30:00"), {
      settings: activeSettings,
      overlayOpen: false,
      cooldownUntil: null,
      allowedCycleStartAt: null,
      blockingMode: null
    }),
    {
      state: "ready",
      nextCheckAt: new Date("2026-05-18T22:30:00").getTime(),
      shouldReadActiveWindow: true
    }
  );
});

test("does not trigger anti-addiction when both rule lists are empty", () => {
  assert.equal(
    shouldTriggerAntiAddictionOverlay(
      { appName: "Steam", windowTitle: "YouTube - shorts" },
      settings({ antiAddictionBlockedApps: [], antiAddictionBlockedKeywords: [] })
    ),
    null
  );
});

test("maps anti-addiction actions to ack, snooze, and allow runtime effects", () => {
  const activeSettings = settings({
    antiAddictionStartHour: 22,
    antiAddictionStartMinute: 0,
    antiAddictionEndHour: 23,
    antiAddictionEndMinute: 0
  });
  const now = new Date("2026-05-18T22:15:00");

  assert.deepEqual(getAntiAddictionActionEffect("ack", now, activeSettings), {
    cooldownUntil: now.getTime() + ANTI_ADDICTION_ACK_RECHECK_MS,
    allowedCycleStartAt: null
  });
  assert.deepEqual(getAntiAddictionActionEffect("snooze", now, activeSettings), {
    cooldownUntil: now.getTime() + ANTI_ADDICTION_SNOOZE_MS,
    allowedCycleStartAt: null
  });
  assert.deepEqual(getAntiAddictionActionEffect("allow", now, activeSettings), {
    cooldownUntil: null,
    allowedCycleStartAt: new Date("2026-05-18T22:00:00").getTime()
  });
});

test("treats snooze as a 10 minute anti-addiction cooldown", () => {
  const activeSettings = settings({
    antiAddictionStartHour: 22,
    antiAddictionStartMinute: 0,
    antiAddictionEndHour: 23,
    antiAddictionEndMinute: 0
  });
  const now = new Date("2026-05-18T22:15:00");
  const effect = getAntiAddictionActionEffect("snooze", now, activeSettings);

  assert.deepEqual(
    getAntiAddictionDetectionDecision(now, {
      settings: activeSettings,
      overlayOpen: false,
      cooldownUntil: effect.cooldownUntil,
      allowedCycleStartAt: null,
      blockingMode: null
    }),
    {
      state: "cooldown",
      nextCheckAt: now.getTime() + ANTI_ADDICTION_SNOOZE_MS,
      shouldReadActiveWindow: false
    }
  );
  assert.deepEqual(
    getAntiAddictionDetectionDecision(
      new Date(now.getTime() + ANTI_ADDICTION_SNOOZE_MS),
      {
        settings: activeSettings,
        overlayOpen: false,
        cooldownUntil: effect.cooldownUntil,
        allowedCycleStartAt: null,
        blockingMode: null
      }
    ),
    {
      state: "ready",
      nextCheckAt: now.getTime() + ANTI_ADDICTION_SNOOZE_MS,
      shouldReadActiveWindow: true
    }
  );
});

test("allows the current same-day anti-addiction cycle until the next cycle starts", () => {
  const activeSettings = settings({
    antiAddictionStartHour: 22,
    antiAddictionStartMinute: 0,
    antiAddictionEndHour: 23,
    antiAddictionEndMinute: 0
  });
  const now = new Date("2026-05-18T22:15:00");
  const allowedCycleStartAt = getAntiAddictionActionEffect(
    "allow",
    now,
    activeSettings
  ).allowedCycleStartAt;

  assert.equal(
    getAntiAddictionCycleStartAt(now, activeSettings),
    new Date("2026-05-18T22:00:00").getTime()
  );
  assert.equal(
    getNextAntiAddictionCycleStartAt(now, activeSettings),
    new Date("2026-05-19T22:00:00").getTime()
  );
  assert.deepEqual(
    getAntiAddictionDetectionDecision(now, {
      settings: activeSettings,
      overlayOpen: false,
      cooldownUntil: null,
      allowedCycleStartAt,
      blockingMode: null
    }),
    {
      state: "allowed",
      nextCheckAt: new Date("2026-05-19T22:00:00").getTime(),
      shouldReadActiveWindow: false
    }
  );
  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-19T22:00:00"), {
      settings: activeSettings,
      overlayOpen: false,
      cooldownUntil: null,
      allowedCycleStartAt,
      blockingMode: null
    }),
    {
      state: "ready",
      nextCheckAt: new Date("2026-05-19T22:00:00").getTime(),
      shouldReadActiveWindow: true
    }
  );
});

test("allows the current overnight anti-addiction cycle from the previous day start", () => {
  const overnightSettings = settings({
    antiAddictionStartHour: 22,
    antiAddictionStartMinute: 0,
    antiAddictionEndHour: 1,
    antiAddictionEndMinute: 0
  });
  const now = new Date("2026-05-19T00:30:00");
  const allowedCycleStartAt = getAntiAddictionActionEffect(
    "allow",
    now,
    overnightSettings
  ).allowedCycleStartAt;

  assert.equal(allowedCycleStartAt, new Date("2026-05-18T22:00:00").getTime());
  assert.deepEqual(
    getAntiAddictionDetectionDecision(now, {
      settings: overnightSettings,
      overlayOpen: false,
      cooldownUntil: null,
      allowedCycleStartAt,
      blockingMode: null
    }),
    {
      state: "allowed",
      nextCheckAt: new Date("2026-05-19T22:00:00").getTime(),
      shouldReadActiveWindow: false
    }
  );
});

test("does not read active windows while break run is active", () => {
  const activeSettings = settings({
    antiAddictionStartHour: 22,
    antiAddictionStartMinute: 0,
    antiAddictionEndHour: 23,
    antiAddictionEndMinute: 0
  });

  assert.deepEqual(
    getAntiAddictionDetectionDecision(new Date("2026-05-18T22:15:00"), {
      settings: activeSettings,
      overlayOpen: false,
      cooldownUntil: null,
      allowedCycleStartAt: null,
      blockingMode: "breakRun"
    }),
    { state: "break-run", nextCheckAt: null, shouldReadActiveWindow: false }
  );
});

test("detects anti-addiction control changes without treating warning copy as control state", () => {
  const base = settings({
    antiAddictionBlockedApps: ["Steam"],
    antiAddictionBlockedKeywords: ["YouTube"],
    antiAddictionWarningMessage: "No"
  });

  assert.equal(
    hasAntiAddictionControlChange(base, settings({ ...base, antiAddictionEnabled: false })),
    true
  );
  assert.equal(
    hasAntiAddictionControlChange(base, settings({ ...base, antiAddictionStartMinute: 30 })),
    true
  );
  assert.equal(
    hasAntiAddictionControlChange(base, settings({ ...base, antiAddictionBlockedApps: ["Steam", "Bilibili"] })),
    true
  );
  assert.equal(
    hasAntiAddictionControlChange(base, settings({ ...base, antiAddictionWarningMessage: "Stop" })),
    false
  );
  assert.equal(
    hasAntiAddictionControlChange(base, settings({ ...base, petAppearanceId: "moon" })),
    false
  );
});

test("resolves empty anti-addiction warning copy to the default message", () => {
  assert.equal(ANTI_ADDICTION_DEFAULT_WARNING_MESSAGE, "No,no,no");
  assert.equal(
    resolveAntiAddictionWarningMessage(settings({ antiAddictionWarningMessage: "" })),
    "No,no,no"
  );
  assert.equal(
    resolveAntiAddictionWarningMessage(settings({ antiAddictionWarningMessage: "   " })),
    "No,no,no"
  );
});

test("normalizes anti-addiction warning copy to at most 30 unicode characters", () => {
  assert.equal(
    normalizeAntiAddictionWarningMessage("  123456789012345678901234567890123456789012345  "),
    "123456789012345678901234567890"
  );
  assert.equal(
    normalizeAntiAddictionWarningMessage("🐾".repeat(31)),
    "🐾".repeat(30)
  );
  assert.equal(
    normalizeAntiAddictionWarningMessage("今天不要再刷啦".repeat(7)),
    Array.from("今天不要再刷啦".repeat(7)).slice(0, 30).join("")
  );
});

test("normalizes anti-addiction rules by trimming blanks and deduplicating case-insensitively", () => {
  assert.deepEqual(
    normalizeAntiAddictionRules([" Steam ", "", "steam", "YouTube", " youtube "]),
    ["Steam", "YouTube"]
  );
});

test("normalizes persisted anti-addiction settings without reusing focus rules", () => {
  const normalized = normalizeAntiAddictionSettings(
    settings({
      antiAddictionEnabled: 1 as unknown as boolean,
      antiAddictionStartHour: 27,
      antiAddictionStartMinute: -5,
      antiAddictionEndHour: 8.8,
      antiAddictionEndMinute: 90,
      antiAddictionBlockedApps: [" Steam ", "steam", "  "],
      antiAddictionBlockedKeywords: [" YouTube ", "youtube"],
      antiAddictionWarningMessage: "  123456789012345678901234567890123456789012345  ",
      distractionBlockedApps: ["FocusApp"],
      distractionBlockedKeywords: ["focus"]
    })
  );

  assert.equal(normalized.antiAddictionEnabled, true);
  assert.equal(normalized.antiAddictionStartHour, 23);
  assert.equal(normalized.antiAddictionStartMinute, 0);
  assert.equal(normalized.antiAddictionEndHour, 8);
  assert.equal(normalized.antiAddictionEndMinute, 59);
  assert.deepEqual(normalized.antiAddictionBlockedApps, ["Steam"]);
  assert.deepEqual(normalized.antiAddictionBlockedKeywords, ["YouTube"]);
  assert.equal(normalized.antiAddictionWarningMessage, "123456789012345678901234567890");
  assert.deepEqual(normalized.distractionBlockedApps, ["FocusApp"]);
  assert.deepEqual(normalized.distractionBlockedKeywords, ["focus"]);
});

test("keeps the required anti-addiction settings copy", () => {
  assert.equal(I18N["zh-CN"].settings.antiAddiction, "防沉迷");
  assert.equal(I18N["zh-CN"].menu.demoAntiAddictionReminder, "演示：防沉迷提醒");
  assert.equal(I18N["zh-CN"].settings.demoAntiAddiction, "防沉迷");
  assert.equal(I18N["zh-CN"].actions.antiAddictionAck, "知道了");
  assert.equal(I18N["zh-CN"].actions.antiAddictionSnooze, "10 分钟后提醒我");
  assert.equal(I18N["zh-CN"].actions.antiAddictionAllow, "让我沉迷吧");
  assert.equal(I18N["zh-CN"].settings.enableAntiAddiction, "开启防沉迷");
  assert.equal(I18N["zh-CN"].settings.antiAddictionStartTime, "开始时间");
  assert.equal(I18N["zh-CN"].settings.antiAddictionEndTime, "结束时间");
  assert.equal(I18N["zh-CN"].settings.antiAddictionBlockedApps, "防沉迷屏蔽应用");
  assert.equal(I18N["zh-CN"].settings.antiAddictionBlockedKeywords, "防沉迷屏蔽关键词");
  assert.equal(I18N["zh-CN"].settings.antiAddictionWarningMessage, "警告语");
  assert.equal(
    I18N["zh-CN"].settings.antiAddictionWarningMessagePlaceholder,
    "如果不录入，会使用 No,no,no"
  );
  assert.equal(
    I18N["zh-CN"].settings.antiAddictionTimeConflict,
    "防沉迷开始时间和结束时间不能相同哦"
  );
  assert.equal(I18N.en.settings.antiAddiction, "Anti-addiction");
  assert.equal(I18N.en.menu.demoAntiAddictionReminder, "Demo: Anti-addiction Alert");
});

test("matches anti-addiction blocked apps against the active app name", () => {
  assert.deepEqual(
    classifyAntiAddiction(
      { appName: "Steam Helper", windowTitle: "Library" },
      settings({ antiAddictionBlockedApps: [" steam "] })
    ),
    { kind: "app", rule: "steam" }
  );
});

test("decides whether active window should trigger the anti-addiction overlay", () => {
  assert.deepEqual(
    shouldTriggerAntiAddictionOverlay(
      { appName: "Steam Helper", windowTitle: "Library" },
      settings({ antiAddictionBlockedApps: ["steam"] })
    ),
    { kind: "app", rule: "steam" }
  );
  assert.equal(
    shouldTriggerAntiAddictionOverlay(
      { appName: "Safari", windowTitle: "Docs" },
      settings({ antiAddictionBlockedApps: ["steam"], antiAddictionBlockedKeywords: ["youtube"] })
    ),
    null
  );
});

test("matches anti-addiction blocked keywords against the window title", () => {
  assert.deepEqual(
    classifyAntiAddiction(
      { appName: "Safari", windowTitle: "YouTube - shorts" },
      settings({ antiAddictionBlockedKeywords: ["youtube"] })
    ),
    { kind: "keyword", rule: "youtube" }
  );
});

test("matches anti-addiction blocked keywords against the active app name", () => {
  assert.deepEqual(
    classifyAntiAddiction(
      { appName: "Bilibili", windowTitle: "Home" },
      settings({ antiAddictionBlockedKeywords: ["bili"] })
    ),
    { kind: "keyword", rule: "bili" }
  );
});

test("matches anti-addiction rules without case sensitivity", () => {
  assert.deepEqual(
    classifyAntiAddiction(
      { appName: "Safari", windowTitle: "TWITCH Stream" },
      settings({ antiAddictionBlockedKeywords: ["twitch"] })
    ),
    { kind: "keyword", rule: "twitch" }
  );
});

test("does not match anti-addiction when rules are empty or only whitespace", () => {
  assert.equal(
    classifyAntiAddiction(
      { appName: "Steam", windowTitle: "Library" },
      settings({ antiAddictionBlockedApps: [], antiAddictionBlockedKeywords: ["   "] })
    ),
    null
  );
});

test("ignores SuperPaw and Electron as anti-addiction active apps", () => {
  const antiAddictionSettings = settings({
    antiAddictionBlockedApps: ["SuperPaw", "Electron"],
    antiAddictionBlockedKeywords: ["settings"]
  });

  assert.equal(
    classifyAntiAddiction(
      { appName: "SuperPaw", windowTitle: "settings" },
      antiAddictionSettings
    ),
    null
  );
  assert.equal(
    classifyAntiAddiction(
      { appName: "Electron", windowTitle: "settings" },
      antiAddictionSettings
    ),
    null
  );
});
