import assert from "node:assert/strict";
import test from "node:test";

import { resolveTextInputDraftChange } from "../src/shared/textInputDraft.js";

const normalizeToFiveCharacters = (value: string): string =>
  Array.from(value.trim()).slice(0, 5).join("");

test("keeps IME composition drafts raw until the text is committed", () => {
  assert.deepEqual(
    resolveTextInputDraftChange("zhong", {
      isComposing: true,
      normalize: normalizeToFiveCharacters
    }),
    {
      draftValue: "zhong",
      committedValue: null
    }
  );

  assert.deepEqual(
    resolveTextInputDraftChange("中文输入很长", {
      isComposing: false,
      normalize: normalizeToFiveCharacters
    }),
    {
      draftValue: "中文输入很",
      committedValue: "中文输入很"
    }
  );
});
