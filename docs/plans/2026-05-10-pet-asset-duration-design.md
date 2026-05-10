# 宠物素材注册与 GIF 时长控制技术方案

## Summary

SuperPaw 的状态推进应继续由业务语义控制，不能依赖 GIF 自己发出播放完成事件。浏览器 `<img>` 播放 GIF 没有可靠的 ended 事件，而且很多桌宠 GIF 会无限循环。

本方案注册 `张壮实` 宠物，并把短反馈动画时长放进宠物 manifest。主进程只在短反馈状态读取当前宠物素材时长，避免 `溶溶月` 的硬编码时长截断或拖长其他宠物动画。

## State Timing Rules

不按 GIF 时长推进的状态：

- 长期状态：`idle`、`sitting`、`sleeping`、`focusGuard`
- 阻塞提醒：`breakPrompt`、`hydrationPrompt`、`focusAlert`
- 业务计时：`breakRunning` 仍由 `BREAK_RUN_DURATION_MS` 控制，专注仍由 `focusDurationMinutes` 控制

按当前宠物素材时长回退的短反馈状态：

- `happy`
- `breakDone`
- `sad`
- `drinking`
- `hydrationDone`
- `focusDone`

气泡 `autoDismissMs` 仍作为文案展示时间；动画回退时间和气泡隐藏时间不强行绑定。

## Implementation

`PetAssetDefinition` 增加 `durationMs?: number`。该值表示素材用于短反馈状态时至少展示多久，包含小安全余量。主进程通过 `getPetAssetDurationMs(appearanceId, state)` 获取当前宠物和状态的时长，并沿用现有 fallback 规则。

注册 `zhangZhuangshi`：

- 中文名：`张壮实`
- 英文名：`Zhang Zhuangshi`
- 缺失状态不跨宠物 fallback：
  - `hydrationDone -> happy`
  - `focusDone -> happy`
  - `sleeping -> sitting`

文件名中的 `5s27` 等时长只作为人工标注。代码以 manifest `durationMs` 为准，测试会解析实际 GIF frame delay 校验 manifest 没有短于真实动画。

## Test Plan

- 注册测试：
  - `petAppearanceOptions()` 包含 `张壮实`
  - `resolvePetAppearanceId("zhangZhuangshi")` 返回新 ID
  - 未知宠物仍回退到 `moon`
  - 所有 manifest path 都存在于 `pet_assets`
  - `张壮实` fallback 不跨宠物

- 时长测试：
  - `zhangZhuangshi.drinking === 5800`
  - `zhangZhuangshi.hydrationDone === 2200`
  - `moon.hydrationDone === 5000`
  - `sad`、喝水等短反馈使用当前宠物素材时长

- GIF 校验：
  - 测试内轻量解析 GIF frame delay
  - 对声明了 `durationMs` 的素材，断言 `durationMs >= actualGifMs`
  - 断言 buffer 不超过 `250ms`，防止素材更换后忘记更新 manifest

## Validation

实现完成后运行：

```bash
pnpm test
pnpm typecheck
```
