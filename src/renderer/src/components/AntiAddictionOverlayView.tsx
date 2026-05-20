import type { JSX } from "react";
import { resolveAntiAddictionWarningMessage } from "../../../shared/antiAddiction";
import { i18n, resolveLanguage } from "../../../shared/i18n";
import { getPetAppearanceLabel, resolvePetAppearanceId } from "../../../shared/petAppearances";
import type { AntiAddictionAction } from "../../../shared/types";
import { getPetAsset } from "../assets";
import { useSnapshot } from "../hooks";

export function AntiAddictionOverlayView(): JSX.Element {
  const snapshot = useSnapshot();
  const settings = snapshot.settings;
  const language = resolveLanguage(settings.language);
  const labels = i18n(language);
  const appearanceId = resolvePetAppearanceId(settings.petAppearanceId);
  const asset = getPetAsset(appearanceId, "antiAddictionAlert");
  const petName = getPetAppearanceLabel(appearanceId, language) || "SuperPaw";
  const line = `${petName}：${resolveAntiAddictionWarningMessage(settings)}`;

  function choose(action: AntiAddictionAction): void {
    window.superpaw.antiAddictionAction(action);
  }

  return (
    <main className="anti-addiction-overlay" aria-label={labels.settings.antiAddiction}>
      <section className="anti-addiction-stage">
        <img
          className="anti-addiction-pet"
          draggable={false}
          src={asset.src}
          alt={labels.settings.antiAddiction}
        />
      </section>
      <section className="anti-addiction-controls">
        <p className="anti-addiction-line">{line}</p>
        <div className="anti-addiction-actions">
          <button type="button" onClick={() => choose("ack")}>
            {labels.actions.antiAddictionAck}
          </button>
          <button type="button" onClick={() => choose("snooze")}>
            {labels.actions.antiAddictionSnooze}
          </button>
          <button type="button" onClick={() => choose("allow")}>
            {labels.actions.antiAddictionAllow}
          </button>
        </div>
      </section>
    </main>
  );
}
