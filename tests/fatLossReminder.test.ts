import assert from "node:assert/strict";
import test from "node:test";

import {
  hasFatLossTimeConflict,
  nextDailyReminderDueAt,
  normalizeFatLossReminderMessage,
  normalizeReminderTime,
  resolveFatLossReminderMessage
} from "../src/shared/fatLossReminder.js";
import { I18N } from "../src/shared/i18n.js";
import { canTransientFeedbackResume } from "../src/shared/transientFeedback.js";

test("detects conflict when lunch and dinner fat loss reminders share the same enabled time", () => {
  assert.equal(
    hasFatLossTimeConflict({
      lunchFatLossReminderEnabled: true,
      lunchFatLossReminderHour: 12,
      lunchFatLossReminderMinute: 30,
      dinnerFatLossReminderEnabled: true,
      dinnerFatLossReminderHour: 12,
      dinnerFatLossReminderMinute: 30
    }),
    true
  );
});

test("allows the same draft time when only one fat loss reminder is enabled", () => {
  assert.equal(
    hasFatLossTimeConflict({
      lunchFatLossReminderEnabled: true,
      lunchFatLossReminderHour: 12,
      lunchFatLossReminderMinute: 30,
      dinnerFatLossReminderEnabled: false,
      dinnerFatLossReminderHour: 12,
      dinnerFatLossReminderMinute: 30
    }),
    false
  );
});

test("schedules a daily reminder for today when the target time is still ahead", () => {
  const now = new Date("2026-05-09T11:15:00");
  const dueAt = nextDailyReminderDueAt(now, { hour: 12, minute: 0 });

  assert.equal(new Date(dueAt).toISOString(), new Date("2026-05-09T12:00:00").toISOString());
});

test("schedules a daily reminder for tomorrow when the target time has already passed", () => {
  const now = new Date("2026-05-09T19:15:00");
  const dueAt = nextDailyReminderDueAt(now, { hour: 18, minute: 0 });

  assert.equal(new Date(dueAt).toISOString(), new Date("2026-05-10T18:00:00").toISOString());
});

test("schedules a daily reminder for tomorrow when the target time equals now", () => {
  const now = new Date("2026-05-09T18:00:00");
  const dueAt = nextDailyReminderDueAt(now, { hour: 18, minute: 0 });

  assert.equal(new Date(dueAt).toISOString(), new Date("2026-05-10T18:00:00").toISOString());
});

test("normalizes reminder time into valid hour and minute ranges", () => {
  assert.deepEqual(normalizeReminderTime({ hour: 26.8, minute: -4 }), {
    hour: 23,
    minute: 0
  });
});

test("keeps the required Chinese fat loss reminder copy", () => {
  assert.equal(
    I18N["zh-CN"].settings.fatLossTimeConflict,
    "午饭攻坚和晚饭攻坚时间不能相同哦"
  );
  assert.equal(I18N["zh-CN"].bubble.fatLossReminder, "该吃饭了，你想不想吃减脂餐呀？");
  assert.equal(I18N["zh-CN"].settings.customFatLossReminderMessage, "自定义提醒内容");
  assert.equal(
    I18N["zh-CN"].settings.customFatLossReminderMessagePlaceholder,
    "如果不录入，会使用默认文案"
  );
  assert.equal(I18N["zh-CN"].actions.fatLossConfirm, "我可以");
  assert.equal(I18N["zh-CN"].actions.fatLossLater, "下次吧");
});

test("normalizes custom fat loss reminder message to at most 30 characters", () => {
  assert.equal(normalizeFatLossReminderMessage("  今天认真吃减脂餐  "), "今天认真吃减脂餐");
  assert.equal(
    normalizeFatLossReminderMessage("12345678901234567890123456789012345"),
    "123456789012345678901234567890"
  );
});

test("resolves custom fat loss reminder message before falling back to default copy", () => {
  assert.equal(
    resolveFatLossReminderMessage({ fatLossReminderMessage: "今天吃清淡一点" }, "默认文案"),
    "今天吃清淡一点"
  );
  assert.equal(resolveFatLossReminderMessage({ fatLossReminderMessage: "   " }, "默认文案"), "默认文案");
});

test("does not let stale transient feedback hide an active fat loss reminder", () => {
  assert.equal(canTransientFeedbackResume("fatLoss", false), false);
  assert.equal(canTransientFeedbackResume(null, false), true);
});
