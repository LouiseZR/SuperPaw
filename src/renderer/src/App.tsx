import type { JSX } from "react";
import { i18n } from "../../shared/i18n";
import { AntiAddictionOverlayView } from "./components/AntiAddictionOverlayView";
import { PetView } from "./components/PetView";
import { SettingsView } from "./components/SettingsView";
import { superpawApi } from "./superpawApi";

function PreloadUnavailable(): JSX.Element {
  const labels = i18n("zh-CN").settings;
  return (
    <main className="settings-shell">
      <header>
        <p className="eyebrow">SuperPaw</p>
        <h1>{labels.preloadUnavailable}</h1>
      </header>
      <section className="settings-section">
        <p className="diagnostic-copy">{labels.preloadCopy}</p>
      </section>
    </main>
  );
}

export default function App(): JSX.Element {
  if (!superpawApi()) return <PreloadUnavailable />;

  const route = window.location.hash.replace("#", "");
  if (route === "settings") return <SettingsView />;
  if (route === "anti-addiction") return <AntiAddictionOverlayView />;
  return <PetView />;
}
