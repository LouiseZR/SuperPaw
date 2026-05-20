import type { Language, PetAppearanceId, PetState } from "./types";

export type PetAssetDefinition = {
  path: string | string[];
  isPlaceholder?: boolean;
  replayIntervalMs?: number;
  durationMs?: number;
};

export type PetAppearanceManifest = {
  id: PetAppearanceId;
  label: Record<Language, string>;
  fallback: PetAssetDefinition;
  states: Partial<Record<PetState, PetAssetDefinition>>;
};

const moon = (state: string, name: string): string => `pet_assets/溶溶月/${state}/${name}`;
const zhang = (state: string, name: string): string => `pet_assets/张壮实/${state}/${name}`;

const STATE_FALLBACKS: Partial<Record<PetState, PetState>> = {
  breakDone: "happy",
  hydrationDone: "happy",
  antiAddictionAlert: "focusAlert",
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
        path: moon("happy", "打滚.gif"),
        durationMs: 5_000
      },
      breakPrompt: {
        path: moon("breakPrompt", "靠近.gif")
      },
      breakRunning: {
        path: moon("breakRunning", "卧倒.gif")
      },
      breakDone: {
        path: moon("breakDone", "抬手站立.gif"),
        durationMs: 1_500
      },
      hydrationPrompt: {
        path: moon("hydrationPrompt", "抬手站立.gif")
      },
      drinking: {
        path: moon("drinking", "鱼眼镜头.gif"),
        durationMs: 4_200
      },
      hydrationDone: {
        path: moon("happy", "打滚.gif"),
        isPlaceholder: true,
        durationMs: 5_000
      },
      focusGuard: {
        path: moon("focusGuard", "专注模式.gif")
      },
      focusAlert: {
        path: moon("forcusAlert", "专注.gif")
      },
      focusDone: {
        path: moon("breakDone", "抬手站立.gif"),
        isPlaceholder: true,
        durationMs: 1_500
      },
      sad: {
        path: moon("sad", "卧倒.gif"),
        durationMs: 4_200
      },
      sleeping: {
        path: moon("sad", "卧倒.gif"),
        isPlaceholder: true
      }
    }
  },
  zhangZhuangshi: {
    id: "zhangZhuangshi",
    label: {
      "zh-CN": "张壮实",
      en: "Zhang Zhuangshi"
    },
    fallback: {
      path: zhang("idle", "左昏睡1s8.gif"),
      isPlaceholder: true
    },
    states: {
      idle: {
        path: zhang("idle", "左昏睡1s8.gif")
      },
      sitting: {
        path: zhang("sitting", "小壮睡觉右3s3.gif")
      },
      happy: {
        path: zhang("happy", "扭屁股2s6.gif"),
        durationMs: 2_200
      },
      breakPrompt: {
        path: zhang("breakPrompt", "鱼眼5s27.gif")
      },
      breakRunning: {
        path: zhang("breakRunning", "打滚4s4.gif")
      },
      breakDone: {
        path: zhang("breakDone", "打滚4s4.gif"),
        durationMs: 4_100
      },
      hydrationPrompt: {
        path: zhang("hydrationPrompt", "打滚6s4.gif")
      },
      drinking: {
        path: zhang("drinking", "鱼眼5s27.gif"),
        durationMs: 5_800
      },
      hydrationDone: {
        path: zhang("happy", "扭屁股2s6.gif"),
        isPlaceholder: true,
        durationMs: 2_200
      },
      focusGuard: {
        path: zhang("focusGuard", "站立6s22.gif")
      },
      focusAlert: {
        path: zhang("forcusAlert", "贴近屏幕1s28.gif")
      },
      focusDone: {
        path: zhang("happy", "扭屁股2s6.gif"),
        isPlaceholder: true,
        durationMs: 2_200
      },
      sad: {
        path: zhang("sad", "走两步躺倒3s27.gif"),
        durationMs: 3_900
      },
      sleeping: {
        path: zhang("sitting", "小壮睡觉右3s3.gif"),
        isPlaceholder: true
      }
    }
  }
};

export function resolvePetAppearanceId(value: unknown): PetAppearanceId {
  if (value === "moon") return value;
  if (value === "zhangZhuangshi") return value;
  return "moon";
}

export function petAppearanceOptions(language: Language): Array<{ value: PetAppearanceId; label: string }> {
  return Object.values(PET_APPEARANCES).map((appearance) => ({
    value: appearance.id,
    label: appearance.label[language]
  }));
}

export function getPetAppearanceLabel(appearanceId: PetAppearanceId, language: Language): string {
  return PET_APPEARANCES[resolvePetAppearanceId(appearanceId)]?.label[language] ?? "SuperPaw";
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

export function getPetAssetDurationMs(
  appearanceId: PetAppearanceId,
  state: PetState
): number | undefined {
  return getPetAssetDefinition(appearanceId, state).durationMs;
}
