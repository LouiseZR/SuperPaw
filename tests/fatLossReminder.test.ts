import assert from "node:assert/strict";
import test from "node:test";

import {
  FAT_LOSS_ACCEPTED_FEEDBACK_DURATION_MS,
  FAT_LOSS_FEEDBACK_AUTO_DISMISS_MS,
  FAT_LOSS_LATER_FEEDBACK_DURATION_MS,
  hasFatLossTimeConflict,
  nextDailyReminderDueAt,
  normalizeReminderTime
} from "../src/shared/fatLossReminder.js";
import { I18N } from "../src/shared/i18n.js";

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
  assert.equal(I18N["zh-CN"].bubble.fatLossAccepted, "太好了 💞");
  assert.equal(I18N["zh-CN"].bubble.fatLossLater, "那好吧 😢");
  assert.equal(I18N["zh-CN"].actions.fatLossConfirm, "我可以");
  assert.equal(I18N["zh-CN"].actions.fatLossLater, "下次吧");
  assert.equal(I18N["zh-CN"].menu.demoFatLossReminder, "演示：攻坚提醒");
  assert.equal(I18N["zh-CN"].settings.demoFatLoss, "攻坚");
});

test("keeps fat loss feedback bubble and per-reaction animation timing within the requested limits", () => {
  assert.equal(FAT_LOSS_FEEDBACK_AUTO_DISMISS_MS, 3_000);
  assert.equal(FAT_LOSS_ACCEPTED_FEEDBACK_DURATION_MS, 5_000);
  assert.equal(FAT_LOSS_LATER_FEEDBACK_DURATION_MS, 4_300);
});
