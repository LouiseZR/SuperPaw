SuperPaw 是一个基于 [PawPal](https://github.com/zebangeth/pawpal) 二次开发的桌面宠物应用，当前内置真实小猫动画资源。

## 功能

- **休息提醒** — 定时提醒你站起来活动一下
- **喝水提醒** — 别忘了喝水
- **减脂提醒** — 支持午饭攻坚和晚饭攻坚，可分别设置时间，并支持自定义提醒内容
- **专注模式** — 检测你当前在用的 app，如果你在刷社交媒体，宠物会来提醒你回去工作
- **宠物外观** — 当前内置布偶猫
- **中文 / English** — 支持中英文切换
- **本地数据** — 所有设置和统计数据保存在本地，不联网

## 安装

### 下载 DMG（推荐）

从 [Releases](../../releases) 页面下载最新的 `.dmg` 文件，拖入 Applications 即可使用。

> 首次打开时 macOS 可能提示"无法验证开发者"，请在 系统设置 → 隐私与安全性 中允许打开。
> 专注模式需要授予 Accessibility 权限。

### 从源码运行

```bash
git clone https://github.com/YOUR_GITHUB_USERNAME/SuperPaw.git
cd SuperPaw
pnpm install
pnpm dev
```

## 构建

```bash
pnpm build        # 编译（含类型检查）
pnpm dist         # 编译 + 打包为 .dmg
```

## 技术栈

- Electron + electron-vite
- React 19 + TypeScript
- electron-store（本地持久化）
- electron-builder（打包分发）

## 项目结构

```
src/main/       主进程：窗口管理、托盘菜单、定时器、持久化、专注检测
src/preload/    IPC 桥接层
src/renderer/   React UI（宠物窗口 + 设置窗口）
src/shared/     共享类型、默认配置、i18n、宠物外观定义
pet_assets/     宠物动画素材（GIF）
```

## 开发路线

- [ ] 更多宠物外观
- [ ] 声音效果
- [ ] 开机自启
- [ ] 多显示器适配优化

## 许可

源代码基于 [MIT License](LICENSE)，并保留上游 PawPal 的版权声明。宠物动画素材有独立的授权说明，详见 [ASSET_LICENSE.md](ASSET_LICENSE.md)。

## 致谢

SuperPaw 基于 [PawPal](https://github.com/zebangeth/pawpal) 二次开发。感谢原项目提供的基础应用结构与交互思路。

---

<details>
<summary><b>English</b></summary>

**A tiny desktop pet that helps you pause before you burn out.**

SuperPaw is a macOS desktop pet app based on [PawPal](https://github.com/zebangeth/pawpal). A transparent, always-on-top pet lives on your screen and gently reminds you to take breaks, drink water, follow meal reminders, and stay focused.

### Features

- **Break reminders** — timed nudges to get up and move
- **Hydration reminders** — don't forget to drink water
- **Fat loss reminders** — separate lunch and dinner push times with custom reminder copy
- **Focus mode** — detects what app you're using; if you're on social media, the pet will nudge you back to work
- **Pet style** — includes the built-in Moon appearance
- **Chinese / English UI**
- **Local-only data** — settings and stats stay on your machine

### Install

Download the latest `.dmg` from [Releases](../../releases), or run from source:

```bash
git clone https://github.com/YOUR_GITHUB_USERNAME/SuperPaw.git
cd SuperPaw
pnpm install
pnpm dev
```

### License

Source code is licensed under the [MIT License](LICENSE), with the upstream PawPal copyright notice retained. Pet animation assets have separate licensing; see [ASSET_LICENSE.md](ASSET_LICENSE.md).

### Acknowledgements

SuperPaw is based on [PawPal](https://github.com/zebangeth/pawpal). Thanks to the original project for the app foundation and interaction model.

</details>
