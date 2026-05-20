import { useEffect, useMemo, useRef, useState } from "react";
import type { JSX, ReactNode } from "react";
import {
  canSaveAntiAddictionSettings,
  hasAntiAddictionTimeConflict,
  normalizeAntiAddictionWarningMessage
} from "../../../shared/antiAddiction";
import {
  hasFatLossTimeConflict,
  normalizeFatLossReminderMessage,
  normalizeReminderTime
} from "../../../shared/fatLossReminder";
import { i18n, LANGUAGE_OPTIONS, resolveLanguage } from "../../../shared/i18n";
import { petAppearanceOptions, resolvePetAppearanceId } from "../../../shared/petAppearances";
import { resolveTextInputDraftChange } from "../../../shared/textInputDraft";
import type { DemoTrigger, PetAppearanceId, Settings } from "../../../shared/types";
import { getPetAsset } from "../assets";
import { distractionHelp, formatDistractionState, formatTimer, formatTimestamp, localeFor } from "../format";
import { useNow, useSnapshot } from "../hooks";

type SettingsCopy = ReturnType<typeof i18n>["settings"];

function Row({
  label,
  hint,
  className,
  control
}: {
  label: string;
  hint?: string;
  className?: string;
  control: JSX.Element;
}): JSX.Element {
  return (
    <div className={`pref-row${className ? ` ${className}` : ""}`}>
      <div className="pref-row__label">
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </div>
      <div className="pref-row__control">{control}</div>
    </div>
  );
}

function ToggleControl({
  checked,
  onChange,
  ariaLabel
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      className={`pref-toggle${checked ? " is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="pref-toggle__thumb" />
    </button>
  );
}

function NumberControl({
  value,
  min,
  max,
  unit,
  onChange
}: {
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (next: number) => void;
}): JSX.Element {
  return (
    <div className="pref-stepper">
      <button
        type="button"
        className="pref-stepper__btn"
        aria-label="−"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        −
      </button>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
        }}
      />
      <span className="pref-stepper__unit">{unit}</span>
      <button
        type="button"
        className="pref-stepper__btn"
        aria-label="+"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        +
      </button>
    </div>
  );
}

function TimeControl({
  hour,
  minute,
  labels,
  onChange
}: {
  hour: number;
  minute: number;
  labels: SettingsCopy;
  onChange: (next: { hour: number; minute: number }) => void;
}): JSX.Element {
  function update(next: { hour: number; minute: number }): void {
    onChange(normalizeReminderTime(next));
  }

  return (
    <div className="pref-time">
      <label>
        <input
          aria-label={labels.hourUnit}
          type="number"
          min={0}
          max={23}
          value={hour}
          onChange={(event) => update({ hour: Number(event.target.value), minute })}
        />
        <span>{labels.hourUnit}</span>
      </label>
      <span className="pref-time__separator">:</span>
      <label>
        <input
          aria-label={labels.minuteShortUnit}
          type="number"
          min={0}
          max={59}
          value={minute}
          onChange={(event) => update({ hour, minute: Number(event.target.value) })}
        />
        <span>{labels.minuteShortUnit}</span>
      </label>
    </div>
  );
}

function TextControl({
  value,
  placeholder,
  normalize,
  onChange
}: {
  value: string;
  placeholder: string;
  normalize: (value: string) => string;
  onChange: (next: string) => void;
}): JSX.Element {
  const [draftValue, setDraftValue] = useState(value);
  const isComposingRef = useRef(false);

  useEffect(() => {
    if (!isComposingRef.current) setDraftValue(value);
  }, [value]);

  function applyDraftChange(nextValue: string, isComposing: boolean): void {
    const next = resolveTextInputDraftChange(nextValue, { isComposing, normalize });
    setDraftValue(next.draftValue);
    if (next.committedValue !== null) onChange(next.committedValue);
  }

  return (
    <input
      className="pref-text-input"
      placeholder={placeholder}
      type="text"
      value={draftValue}
      onChange={(event) => applyDraftChange(event.currentTarget.value, isComposingRef.current)}
      onCompositionStart={() => {
        isComposingRef.current = true;
      }}
      onCompositionEnd={(event) => {
        isComposingRef.current = false;
        applyDraftChange(event.currentTarget.value, false);
      }}
      onBlur={(event) => {
        isComposingRef.current = false;
        applyDraftChange(event.currentTarget.value, false);
      }}
    />
  );
}

function SelectControl({
  value,
  options,
  onChange
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}): JSX.Element {
  return (
    <select className="pref-select" value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function ChipsControl({
  value,
  onChange,
  labels
}: {
  value: string[];
  onChange: (next: string[]) => void;
  labels: SettingsCopy;
}): JSX.Element {
  const [draft, setDraft] = useState("");

  function commit(raw: string): void {
    const trimmed = raw.trim().replace(/,$/, "").trim();
    if (!trimmed) return;
    if (value.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...value, trimmed]);
    setDraft("");
  }

  return (
    <div className="pref-chips">
      <div className="pref-chips__list">
        {value.map((entry) => (
          <span key={entry} className="pref-chip">
            {entry}
            <button
              type="button"
              aria-label={labels.removeListItem(entry)}
              onClick={() => onChange(value.filter((item) => item !== entry))}
            >
              ×
            </button>
          </span>
        ))}
        <input
          className="pref-chips__input"
          placeholder={labels.addListItem}
          value={draft}
          onChange={(event) => {
            const next = event.target.value;
            if (next.endsWith(",")) commit(next);
            else setDraft(next);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit(draft);
            }
            if (event.key === "Backspace" && !draft && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={() => commit(draft)}
        />
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  unit
}: {
  label: string;
  value: number;
  unit?: string;
}): JSX.Element {
  return (
    <div className="stat-card">
      <span className="stat-card__label">{label}</span>
      <strong className="stat-card__value">
        {value}
        {unit ? <small>{unit}</small> : null}
      </strong>
    </div>
  );
}

export function SettingsView(): JSX.Element {
  const snapshot = useSnapshot();
  const { settings, stats } = snapshot;
  const [draft, setDraft] = useState(settings);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const now = useNow();
  const savedSettingsKey = JSON.stringify(settings);
  const language = resolveLanguage(draft.language);
  const labels = i18n(language).settings;
  const fatLossTimeConflict = hasFatLossTimeConflict(draft);
  const antiAddictionTimeConflict = hasAntiAddictionTimeConflict(draft);
  const canSaveSettings = !fatLossTimeConflict && canSaveAntiAddictionSettings(draft);

  const petAvatar = useMemo(
    () => getPetAsset(resolvePetAppearanceId(draft.petAppearanceId), "happy"),
    [draft.petAppearanceId]
  );

  useEffect(() => {
    setDraft(settings);
    setSettingsDirty(false);
  }, [savedSettingsKey, settings]);

  useEffect(() => {
    if (!settingsDirty || !canSaveSettings) return;
    const timer = window.setTimeout(() => {
      window.superpaw.updateSettings(draft);
      setSettingsDirty(false);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft, canSaveSettings, settingsDirty]);

  function updateDraft(partial: Partial<Settings>): void {
    setDraft((current) => ({ ...current, ...partial }));
    setSettingsDirty(true);
  }

  return (
    <main className="prefs">
      <header className="prefs__head">
        <img className="prefs__avatar" src={petAvatar.src} alt="" />
        <div className="prefs__intro">
          <p className="prefs__eyebrow">SuperPaw</p>
          <h1 className="prefs__title">{labels.today}</h1>
        </div>
      </header>

      <section className="prefs__stats" aria-label={labels.today}>
        <StatCard label={labels.breaks} value={stats.breaksTaken} unit={labels.countUnit} />
        <StatCard label={labels.waters} value={stats.watersLogged} unit={labels.countUnit} />
        <StatCard label={labels.focusMin} value={stats.focusMinutes} unit={labels.minuteUnit} />
        <StatCard label={labels.warnings} value={stats.focusWarnings} unit={labels.countUnit} />
      </section>

      {!draft.onboardingDismissed ? (
        <aside className="prefs__welcome">
          <p>
            <strong>{labels.welcomeTitle}.</strong> {labels.welcomeCopy}
          </p>
          <button
            type="button"
            className="text-link"
            onClick={() => updateDraft({ onboardingDismissed: true })}
          >
            {labels.dismissWelcome}
          </button>
        </aside>
      ) : null}

      <section className="prefs__group">
        <h2 className="prefs__group-title">{labels.appearance}</h2>
        <Row
          label={labels.language}
          control={
            <SelectControl
              value={language}
              options={[...LANGUAGE_OPTIONS]}
              onChange={(value) => updateDraft({ language: resolveLanguage(value) })}
            />
          }
        />
        <div className="pref-block">
          <span className="pref-block__label">{labels.petAppearance}</span>
          <div className="pet-picker">
            {petAppearanceOptions(language).map((option) => (
              <PetCard
                key={option.value}
                appearanceId={option.value}
                label={option.label}
                selected={resolvePetAppearanceId(draft.petAppearanceId) === option.value}
                onSelect={() =>
                  updateDraft({ petAppearanceId: resolvePetAppearanceId(option.value) })
                }
              />
            ))}
          </div>
        </div>
      </section>

      <section className="prefs__group">
        <h2 className="prefs__group-title">{labels.reminders}</h2>
        <Row
          label={labels.enableBreakReminder}
          className="pref-row--join-next"
          control={
            <ToggleControl
              checked={draft.breakReminderEnabled}
              onChange={(breakReminderEnabled) => updateDraft({ breakReminderEnabled })}
              ariaLabel={labels.enableBreakReminder}
            />
          }
        />
        <Row
          label={labels.breakInterval}
          className="pref-row--joined"
          control={
            <NumberControl
              value={draft.breakIntervalMinutes}
              min={1}
              max={180}
              unit={labels.minuteUnit}
              onChange={(breakIntervalMinutes) => updateDraft({ breakIntervalMinutes })}
            />
          }
        />
        <Row
          label={labels.enableHydrationReminder}
          className="pref-row--join-next"
          control={
            <ToggleControl
              checked={draft.hydrationReminderEnabled}
              onChange={(hydrationReminderEnabled) => updateDraft({ hydrationReminderEnabled })}
              ariaLabel={labels.enableHydrationReminder}
            />
          }
        />
        <Row
          label={labels.hydrationInterval}
          className="pref-row--joined"
          control={
            <NumberControl
              value={draft.hydrationIntervalMinutes}
              min={1}
              max={240}
              unit={labels.minuteUnit}
              onChange={(hydrationIntervalMinutes) => updateDraft({ hydrationIntervalMinutes })}
            />
          }
        />
        <div className="pref-block pref-block--nested-section">
          <h3 className="prefs__group-title prefs__group-title--nested">{labels.fatLossReminder}</h3>
          <Row
            label={labels.customFatLossReminderMessage}
            control={
              <TextControl
                value={draft.fatLossReminderMessage}
                placeholder={labels.customFatLossReminderMessagePlaceholder}
                normalize={normalizeFatLossReminderMessage}
                onChange={(fatLossReminderMessage) => updateDraft({ fatLossReminderMessage })}
              />
            }
          />
          <Row
            label={labels.enableLunchFatLossReminder}
            className="pref-row--join-next"
            control={
              <ToggleControl
                checked={draft.lunchFatLossReminderEnabled}
                onChange={(lunchFatLossReminderEnabled) => updateDraft({ lunchFatLossReminderEnabled })}
                ariaLabel={labels.enableLunchFatLossReminder}
              />
            }
          />
          <Row
            label={labels.lunchFatLossTime}
            className="pref-row--joined"
            control={
              <TimeControl
                hour={draft.lunchFatLossReminderHour}
                minute={draft.lunchFatLossReminderMinute}
                labels={labels}
                onChange={({ hour, minute }) =>
                  updateDraft({
                    lunchFatLossReminderHour: hour,
                    lunchFatLossReminderMinute: minute
                  })
                }
              />
            }
          />
          <Row
            label={labels.enableDinnerFatLossReminder}
            className="pref-row--join-next"
            control={
              <ToggleControl
                checked={draft.dinnerFatLossReminderEnabled}
                onChange={(dinnerFatLossReminderEnabled) => updateDraft({ dinnerFatLossReminderEnabled })}
                ariaLabel={labels.enableDinnerFatLossReminder}
              />
            }
          />
          <Row
            label={labels.dinnerFatLossTime}
            className="pref-row--joined"
            control={
              <TimeControl
                hour={draft.dinnerFatLossReminderHour}
                minute={draft.dinnerFatLossReminderMinute}
                labels={labels}
                onChange={({ hour, minute }) =>
                  updateDraft({
                    dinnerFatLossReminderHour: hour,
                    dinnerFatLossReminderMinute: minute
                  })
                }
              />
            }
          />
          {fatLossTimeConflict ? (
            <p className="pref-alert" role="alert">
              {labels.fatLossTimeConflict}
            </p>
          ) : null}
        </div>
      </section>

      <section className="prefs__group">
        <h2 className="prefs__group-title">{labels.focus}</h2>
        <Row
          label={labels.focusDuration}
          control={
            <NumberControl
              value={draft.focusDurationMinutes}
              min={1}
              max={120}
              unit={labels.minuteUnit}
              onChange={(focusDurationMinutes) => updateDraft({ focusDurationMinutes })}
            />
          }
        />
        <Row
          label={labels.enableDistractionDetection}
          hint={
            draft.distractionDetectionEnabled
              ? labels.detectionFocusHelp
              : labels.detectionOffHelp
          }
          control={
            <ToggleControl
              checked={draft.distractionDetectionEnabled}
              onChange={(distractionDetectionEnabled) => updateDraft({ distractionDetectionEnabled })}
              ariaLabel={labels.enableDistractionDetection}
            />
          }
        />
        {draft.distractionDetectionEnabled ? (
          <>
            <Row
              label={labels.detectionGrace}
              control={
                <NumberControl
                  value={draft.distractionGraceSeconds}
                  min={0}
                  max={120}
                  unit={labels.secondUnit}
                  onChange={(distractionGraceSeconds) => updateDraft({ distractionGraceSeconds })}
                />
              }
            />
            <Row
              label={labels.blockedApps}
              control={
                <ChipsControl
                  value={draft.distractionBlockedApps}
                  labels={labels}
                  onChange={(distractionBlockedApps) => updateDraft({ distractionBlockedApps })}
                />
              }
            />
            <Row
              label={labels.blockedKeywords}
              control={
                <ChipsControl
                  value={draft.distractionBlockedKeywords}
                  labels={labels}
                  onChange={(distractionBlockedKeywords) => updateDraft({ distractionBlockedKeywords })}
                />
              }
            />
          </>
        ) : null}
        <div className="prefs__inline-actions">
          {snapshot.focusActive ? (
            <button type="button" className="pref-button" onClick={window.superpaw.stopFocus}>
              {labels.stopFocus}
            </button>
          ) : (
            <button type="button" className="pref-button is-primary" onClick={window.superpaw.startFocus}>
              {labels.startFocus}
            </button>
          )}
        </div>
      </section>

      <section className="prefs__group">
        <h2 className="prefs__group-title">{labels.antiAddiction}</h2>
        <Row
          label={labels.enableAntiAddiction}
          control={
            <ToggleControl
              checked={draft.antiAddictionEnabled}
              onChange={(antiAddictionEnabled) => updateDraft({ antiAddictionEnabled })}
              ariaLabel={labels.enableAntiAddiction}
            />
          }
        />
        <Row
          label={labels.antiAddictionStartTime}
          className="pref-row--join-next"
          control={
            <TimeControl
              hour={draft.antiAddictionStartHour}
              minute={draft.antiAddictionStartMinute}
              labels={labels}
              onChange={({ hour, minute }) =>
                updateDraft({
                  antiAddictionStartHour: hour,
                  antiAddictionStartMinute: minute
                })
              }
            />
          }
        />
        <Row
          label={labels.antiAddictionEndTime}
          className="pref-row--joined"
          control={
            <TimeControl
              hour={draft.antiAddictionEndHour}
              minute={draft.antiAddictionEndMinute}
              labels={labels}
              onChange={({ hour, minute }) =>
                updateDraft({
                  antiAddictionEndHour: hour,
                  antiAddictionEndMinute: minute
                })
              }
            />
          }
        />
        {antiAddictionTimeConflict ? (
          <p className="pref-alert" role="alert">
            {labels.antiAddictionTimeConflict}
          </p>
        ) : null}
        <Row
          label={labels.antiAddictionBlockedApps}
          control={
            <ChipsControl
              value={draft.antiAddictionBlockedApps}
              labels={labels}
              onChange={(antiAddictionBlockedApps) => updateDraft({ antiAddictionBlockedApps })}
            />
          }
        />
        <Row
          label={labels.antiAddictionBlockedKeywords}
          control={
            <ChipsControl
              value={draft.antiAddictionBlockedKeywords}
              labels={labels}
              onChange={(antiAddictionBlockedKeywords) =>
                updateDraft({ antiAddictionBlockedKeywords })
              }
            />
          }
        />
        <Row
          label={labels.antiAddictionWarningMessage}
          control={
            <TextControl
              value={draft.antiAddictionWarningMessage}
              placeholder={labels.antiAddictionWarningMessagePlaceholder}
              normalize={normalizeAntiAddictionWarningMessage}
              onChange={(antiAddictionWarningMessage) =>
                updateDraft({ antiAddictionWarningMessage })
              }
            />
          }
        />
      </section>

      {!window.superpaw.isPackaged && (
        <section className="prefs__group">
          <h2 className="prefs__group-title">{labels.testTools}</h2>
          <div className="test-tools">
            <DemoChip trigger="break" label={labels.demoBreak} />
            <DemoChip trigger="hydration" label={labels.demoWater} />
            <DemoChip trigger="fatLoss" label={labels.demoFatLoss} />
            <DemoChip trigger="focusWarning" label={labels.demoFocusWarning} />
            <DemoChip trigger="antiAddiction" label={labels.demoAntiAddiction} />
            <DemoChip trigger="happy" label={labels.demoHappy} />
            <button type="button" className="pref-chip-button" onClick={window.superpaw.resetToday}>
              {labels.resetToday}
            </button>
          </div>
        </section>
      )}

      <section className="prefs__group prefs__group--quiet">
        <button
          type="button"
          className="prefs__disclosure"
          onClick={() => setDiagnosticsOpen((open) => !open)}
          aria-expanded={diagnosticsOpen}
        >
          <span>{labels.diagnostics}</span>
          <span className="prefs__disclosure-caret">{diagnosticsOpen ? "▾" : "▸"}</span>
        </button>
        {diagnosticsOpen ? (
          <div className="prefs__diag">
            <DiagGroup title={labels.runtime}>
              <DiagCard label={labels.state} value={snapshot.petState} />
              <DiagCard
                label={labels.mode}
                value={
                  snapshot.focusActive
                    ? labels.focus
                    : labels.idle
                }
              />
              <DiagCard label={labels.reminder} value={snapshot.blockingMode ?? labels.none} />
              <DiagCard
                label={labels.dog}
                value={snapshot.dogVisible ? labels.visible : labels.hidden}
              />
            </DiagGroup>

            <DiagGroup title={labels.distraction}>
              <DiagCard
                label={labels.status}
                value={formatDistractionState(snapshot.distraction.state, labels)}
              />
              <DiagCard
                label={labels.matched}
                value={snapshot.distraction.matchedRule ?? labels.none}
              />
              <DiagCard
                label={labels.app}
                value={snapshot.distraction.activeApp || labels.none}
              />
              <DiagCard
                label={labels.checked}
                value={formatTimestamp(snapshot.distraction.lastCheckedAt, language, labels)}
              />
            </DiagGroup>

            {snapshot.distraction.activeWindowTitle ? (
              <p className="prefs__diag-note">{snapshot.distraction.activeWindowTitle}</p>
            ) : null}
            <p className="prefs__diag-hint">{distractionHelp(snapshot, labels)}</p>

            <DiagGroup title={labels.timers}>
              <DiagCard
                label={labels.break}
                value={formatTimer(snapshot.timers.breakDueAt, now, language, labels)}
              />
              <DiagCard
                label={labels.water}
                value={formatTimer(snapshot.timers.hydrationDueAt, now, language, labels)}
              />
              <DiagCard
                label={labels.lunchFatLoss}
                value={formatTimer(snapshot.timers.lunchFatLossDueAt, now, language, labels)}
              />
              <DiagCard
                label={labels.dinnerFatLoss}
                value={formatTimer(snapshot.timers.dinnerFatLossDueAt, now, language, labels)}
              />
              <DiagCard
                label={labels.focusEnd}
                value={formatTimer(snapshot.timers.focusEndsAt, now, language, labels)}
              />
              <DiagCard
                label={labels.updated}
                value={new Intl.DateTimeFormat(localeFor(language), {
                  hour: "2-digit",
                  minute: "2-digit"
                }).format(now)}
              />
            </DiagGroup>
          </div>
        ) : null}
      </section>
    </main>
  );
}

function PetCard({
  appearanceId,
  label,
  selected,
  onSelect
}: {
  appearanceId: PetAppearanceId;
  label: string;
  selected: boolean;
  onSelect: () => void;
}): JSX.Element {
  const asset = useMemo(() => getPetAsset(appearanceId, "idle"), [appearanceId]);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`pet-card${selected ? " is-selected" : ""}`}
      onClick={onSelect}
    >
      <span className="pet-card__preview">
        <img src={asset.src} alt="" />
      </span>
      <span className="pet-card__name">{label}</span>
    </button>
  );
}

function DemoChip({ trigger, label }: { trigger: DemoTrigger; label: string }): JSX.Element {
  return (
    <button
      type="button"
      className="pref-chip-button"
      onClick={() => window.superpaw.triggerDemo(trigger)}
    >
      {label}
    </button>
  );
}

function DiagGroup({
  title,
  children
}: {
  title: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <section className="diag-group">
      <h3 className="diag-group__title">{title}</h3>
      <div className="diag-group__grid">{children}</div>
    </section>
  );
}

function DiagCard({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="diag-card">
      <span className="diag-card__label">{label}</span>
      <span className="diag-card__value">{value}</span>
    </div>
  );
}
