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

const lineDog = (state: PetState, name: string): string => `pet_assets/线条小狗/${state}/${name}`;
const moon = (state: string, name: string): string => `pet_assets/溶溶月/${state}/${name}`;

const STATE_FALLBACKS: Partial<Record<PetState, PetState>> = {
  breakDone: "happy",
  hydrationDone: "happy",
  focusDone: "happy"
};

export const PET_APPEARANCES: Record<PetAppearanceId, PetAppearanceManifest> = {
  lineDog: {
    id: "lineDog",
    label: {
      "zh-CN": "线条小狗",
      en: "Line Dog"
    },
    fallback: {
      path: lineDog("idle", "线条小狗第9弹_甩耳朵.gif"),
      isPlaceholder: true
    },
    states: {
      idle: {
        path: [
          lineDog("idle", "线条小狗第12弹_无聊.gif"),
          lineDog("idle", "线条小狗第12弹_晃脚脚.gif"),
          lineDog("idle", "线条小狗第1弹_摆烂.gif"),
          lineDog("idle", "线条小狗第9弹_甩耳朵.gif")
        ]
      },
      sitting: {
        path: lineDog("idle", "线条小狗第12弹_晃脚脚.gif"),
        isPlaceholder: true
      },
      happy: {
        path: [
          lineDog("happy", "线条小狗第1弹_嗨.gif"),
          lineDog("happy", "线条小狗第1弹_爱你.gif"),
          lineDog("happy", "线条小狗第8弹_好耶.gif")
        ]
      },
      breakPrompt: {
        path: [
          lineDog("breakPrompt", "线条小狗第2弹_激动.gif"),
          lineDog("breakPrompt", "线条小狗第5弹_偷看.gif"),
          lineDog("breakPrompt", "线条小狗第5弹_出去玩.gif")
        ]
      },
      breakRunning: {
        path: [
          lineDog("breakRunning", "线条小狗第1弹_啦啦啦.gif"),
          lineDog("breakRunning", "线条小狗第1弹_来了.gif")
        ]
      },
      breakDone: {
        path: [
          lineDog("breakDone", "线条小狗第11弹_骄傲.gif"),
          lineDog("breakDone", "线条小狗第12弹_送你心心.gif"),
          lineDog("breakDone", "线条小狗第2弹_耶.gif")
        ]
      },
      hydrationPrompt: {
        path: lineDog("hydrationPrompt", "线条小狗第2弹_快点.gif")
      },
      drinking: {
        path: lineDog("drinking", "线条小狗第19弹_喝咖啡.gif")
      },
      hydrationDone: {
        path: lineDog("hydrationDone", "线条小狗第12弹_好棒.gif")
      },
      focusGuard: {
        path: [
          lineDog("focusGuard", "线条小狗第17弹_工作.gif"),
          lineDog("focusGuard", "线条小狗第2弹_努力.gif"),
          lineDog("focusGuard", "线条小狗第9弹_甩耳朵.gif")
        ]
      },
      focusAlert: {
        path: [
          lineDog("focusAlert", "线条小狗第15弹_惊.gif"),
          lineDog("focusAlert", "线条小狗第15弹_疑问.gif"),
          lineDog("focusAlert", "线条小狗第1弹_什么.gif"),
          lineDog("focusAlert", "线条小狗第1弹_哼.gif"),
          lineDog("focusAlert", "线条小狗第3弹_不要.gif")
        ]
      },
      focusDone: {
        path: [
          lineDog("focusDone", "线条小狗第1弹_庆祝.gif"),
          lineDog("focusDone", "线条小狗第2弹_庆祝.gif"),
          lineDog("focusDone", "线条小狗第3弹_好耶.gif")
        ]
      },
      sad: {
        path: [
          lineDog("sad", "线条小狗第13弹_大哭.gif"),
          lineDog("sad", "线条小狗第15弹_呜呜呜.gif"),
          lineDog("sad", "线条小狗第8弹_伤心.gif"),
          lineDog("sad", "线条小狗第8弹_呜呜.gif")
        ]
      },
      sleeping: {
        path: lineDog("sleeping", "线条小狗第12弹_困.gif")
      }
    }
  },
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
  if (value === "lineDog" || value === "moon") return value;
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
