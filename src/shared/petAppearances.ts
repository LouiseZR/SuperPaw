import type { Language, PetAppearanceId, PetState } from "./types";

export type PetAssetDefinition = {
  path: string | string[];
  isPlaceholder?: boolean;
  replayIntervalMs?: number;
};

export type PetAppearanceManifest = {
  id: PetAppearanceId;
  label: Record<Language, string>;
  fallback: PetAssetDefinition;
  states: Partial<Record<PetState, PetAssetDefinition>>;
};

const moon = (state: string, name: string): string => `pet_assets/溶溶月/${state}/${name}`;

const STATE_FALLBACKS: Partial<Record<PetState, PetState>> = {
  breakDone: "happy",
  hydrationDone: "happy",
  focusDone: "happy"
};

export const PET_APPEARANCES: Record<PetAppearanceId, PetAppearanceManifest> = {
  moon: {
    id: "moon",
    label: {
      "zh-CN": "溶溶月",
      en: "Moon"
    },
    fallback: {
      path: moon("idle", "静止尾巴右新.gif"),
      isPlaceholder: true
    },
    states: {
      idle: {
        path: [
          moon("idle", "静止尾巴右新.gif"),
          moon("idle", "静止尾巴左新.gif")
        ]
      },
      sitting: {
        path: moon("sitting", "鱼眼镜头.gif")
      },
      happy: {
        path: moon("happy", "打滚.gif")
      },
      breakPrompt: {
        path: moon("breakPrompt", "靠近.gif")
      },
      breakRunning: {
        path: moon("breakRunning", "卧倒.gif")
      },
      breakDone: {
        path: moon("breakDone", "抬手站立.gif")
      },
      hydrationPrompt: {
        path: moon("hydrationPrompt", "抬手站立.gif")
      },
      drinking: {
        path: moon("drinking", "鱼眼镜头.gif")
      },
      hydrationDone: {
        path: moon("happy", "打滚.gif"),
        isPlaceholder: true
      },
      focusGuard: {
        path: moon("focusGuard", "专注模式.gif")
      },
      focusAlert: {
        path: moon("forcusAlert", "专注.gif")
      },
      focusDone: {
        path: moon("breakDone", "抬手站立.gif"),
        isPlaceholder: true
      },
      sad: {
        path: moon("sad", "卧倒.gif")
      },
      sleeping: {
        path: moon("sad", "卧倒.gif"),
        isPlaceholder: true
      }
    }
  }
};

export function resolvePetAppearanceId(value: unknown): PetAppearanceId {
  if (value === "moon") return value;
  return "moon";
}

export function petAppearanceOptions(language: Language): Array<{ value: PetAppearanceId; label: string }> {
  return Object.values(PET_APPEARANCES).map((appearance) => ({
    value: appearance.id,
    label: appearance.label[language]
  }));
}

export function getPetAssetDefinition(
  appearanceId: PetAppearanceId,
  state: PetState
): PetAssetDefinition {
  const appearance = PET_APPEARANCES[appearanceId];
  const fallbackState = STATE_FALLBACKS[state];
  return (
    appearance.states[state] ??
    (fallbackState ? appearance.states[fallbackState] : undefined) ??
    appearance.fallback
  );
}
