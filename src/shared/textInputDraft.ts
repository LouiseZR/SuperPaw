export type TextInputDraftChange = {
  draftValue: string;
  committedValue: string | null;
};

export function resolveTextInputDraftChange(
  value: string,
  {
    isComposing,
    normalize
  }: {
    isComposing: boolean;
    normalize: (value: string) => string;
  }
): TextInputDraftChange {
  if (isComposing) {
    return {
      draftValue: value,
      committedValue: null
    };
  }

  const committedValue = normalize(value);
  return {
    draftValue: committedValue,
    committedValue
  };
}
