import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeTheme,
  net,
  powerMonitor,
  protocol,
  screen,
  Tray
} from "electron";
import Store from "electron-store";
import {
  canSaveAntiAddictionSettings,
  getAntiAddictionActionEffect,
  getAntiAddictionDetectionDecision,
  hasAntiAddictionControlChange,
  normalizeAntiAddictionSettings,
  shouldTriggerAntiAddictionOverlay
} from "../shared/antiAddiction";
import { calculateAntiAddictionOverlayBounds } from "../shared/antiAddictionOverlay";
import {
  createEmptyStats,
  DEFAULT_SETTINGS,
  todayKey
} from "../shared/constants";
import { i18n, pick, resolveLanguage } from "../shared/i18n";
import {
  FAT_LOSS_FEEDBACK_AUTO_DISMISS_MS,
  type FatLossReminderKind,
  getFatLossReminderTime,
  hasFatLossTimeConflict,
  isFatLossReminderEnabled,
  nextDailyReminderDueAt,
  normalizeFatLossReminderSettings,
  resolveFatLossReminderMessage
} from "../shared/fatLossReminder";
import { getPetAssetDurationMs, resolvePetAppearanceId } from "../shared/petAppearances";
import {
  canAntiAddictionOverrideBlockingMode,
  canTriggerBreakReminder,
  canTriggerFocusWarning,
  canTriggerHydrationReminder
} from "../shared/reminderGuards";
import { canTransientFeedbackResume } from "../shared/transientFeedback";
import type {
  ActiveWindowInfo,
  AntiAddictionAction,
  AppSnapshot,
  BlockingMode,
  DistractionStatus,
  DemoTrigger,
  PetFacing,
  PetState,
  Settings,
  StatsHistory,
  SpeechBubble,
  TodayStats
} from "../shared/types";
import {
  ANTI_ADDICTION_CHECK_INTERVAL_MS,
  ANTI_ADDICTION_OVERLAY_MARGIN_PX,
  APP_NAME,
  BREAK_RUN_DURATION_MS,
  BREAK_RUN_TICK_MS,
  DISTRACTION_CHECK_INTERVAL_MS,
  DISTRACTION_WARNING_COOLDOWN_MS,
  IS_DEV,
  PET_WINDOW,
  PRELOAD_PATH,
  RENDERER_HTML_PATH,
  SETTINGS_WINDOW,
  STORE_NAME
} from "./config";
import { classifyDistraction, isPermissionError, readActiveWindow } from "./distraction";
import { createTrayImage } from "./trayIcon";

type PetPosition = {
  x: number;
  y: number;
};

type StoreSchema = {
  settings: Settings;
  stats: TodayStats;
  statsHistory: StatsHistory;
  petPosition?: PetPosition;
};

app.setName(APP_NAME);

const FALLBACK_FEEDBACK_DURATION_MS: Partial<Record<PetState, number>> = {
  happy: 5_000,
  breakDone: 2_300,
  sad: 4_300,
  drinking: 4_600,
  hydrationDone: 5_000,
  focusDone: 2_900
};

const store = new Store<StoreSchema>({
  name: STORE_NAME,
  defaults: {
    settings: DEFAULT_SETTINGS,
    stats: createEmptyStats(),
    statsHistory: {}
  }
});

let petWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let antiAddictionWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let petState: PetState = "idle";
let petFacing: PetFacing = "right";
let blockingMode: BlockingMode = null;
let focusActive = false;
let focusStartedAt: number | null = null;
let breakRunTimer: NodeJS.Timeout | null = null;
let breakRunCountdownTimer: NodeJS.Timeout | null = null;
let breakRunMovementTimer: NodeJS.Timeout | null = null;
let breakTimer: NodeJS.Timeout | null = null;
let hydrationTimer: NodeJS.Timeout | null = null;
let lunchFatLossTimer: NodeJS.Timeout | null = null;
let dinnerFatLossTimer: NodeJS.Timeout | null = null;
let focusTimer: NodeJS.Timeout | null = null;
let distractionTimer: NodeJS.Timeout | null = null;
let distractionStartupTimer: NodeJS.Timeout | null = null;
let antiAddictionTimer: NodeJS.Timeout | null = null;
let breakDueAt: number | null = null;
let hydrationDueAt: number | null = null;
let lunchFatLossDueAt: number | null = null;
let dinnerFatLossDueAt: number | null = null;
let focusEndsAt: number | null = null;
let bubbleTimer: NodeJS.Timeout | null = null;
let dragTimer: NodeJS.Timeout | null = null;
let dragSafetyTimer: NodeJS.Timeout | null = null;
let breakRunVelocity: PetPosition = { x: 0, y: 0 };
let breakRunFormatter: ((seconds: number) => string) | null = null;
let nextBreakRunTurnAt = 0;
let breakMutedToday = false;
let antiAddictionCooldownUntil: number | null = null;
let antiAddictionAllowedCycleStartAt: number | null = null;
let antiAddictionOverlayOpen = false;
let antiAddictionChecking = false;
let appIsQuitting = false;
let dragOffset: PetPosition = { x: 0, y: 0 };
let distractionStatus: DistractionStatus = {
  state: "idle",
  activeApp: "",
  activeWindowTitle: "",
  matchedRule: null,
  lastCheckedAt: null,
  lastWarningAt: null,
  error: null
};

function getSettings(): Settings {
  const stored = store.get("settings");
  return normalizeAntiAddictionSettings(
    normalizeFatLossReminderSettings({
      ...DEFAULT_SETTINGS,
      ...stored,
      language: resolveLanguage(stored.language),
      petAppearanceId: resolvePetAppearanceId(stored.petAppearanceId)
    })
  );
}

function text(): ReturnType<typeof i18n> {
  return i18n(getSettings().language);
}

function setSettings(next: Settings): void {
  const previous = getSettings();
  const normalized = normalizeAntiAddictionSettings(
    normalizeFatLossReminderSettings({
      ...next,
      language: resolveLanguage(next.language),
      petAppearanceId: resolvePetAppearanceId(next.petAppearanceId)
    })
  );
  if (hasFatLossTimeConflict(normalized) || !canSaveAntiAddictionSettings(normalized)) {
    sendToAll("settings:updated", getSettings());
    return;
  }
  store.set("settings", normalized);
  sendToAll("settings:updated", normalized);
  settingsWindow?.setTitle(`${APP_NAME} ${text().menu.settings}`);
  const antiAddictionControlChanged = hasAntiAddictionControlChange(previous, normalized);
  if (antiAddictionControlChanged || !normalized.antiAddictionEnabled) {
    resetAntiAddictionRuntimeState({ closeOverlay: !normalized.antiAddictionEnabled });
  }
  scheduleReminderTimers();
  scheduleDistractionDetection();
  scheduleAntiAddictionDetection();
  updateTrayMenu();
}

function getStatsHistory(): StatsHistory {
  return store.get("statsHistory", {});
}

function isSameStats(left: TodayStats | undefined, right: TodayStats): boolean {
  return Boolean(
    left &&
      left.date === right.date &&
      left.breaksTaken === right.breaksTaken &&
      left.watersLogged === right.watersLogged &&
      left.focusMinutes === right.focusMinutes &&
      left.focusWarnings === right.focusWarnings
  );
}

function saveStatsToHistory(stats: TodayStats): void {
  if (!stats.date) return;
  const history = getStatsHistory();
  if (isSameStats(history[stats.date], stats)) return;
  store.set("statsHistory", {
    ...history,
    [stats.date]: stats
  });
}

function getStats(): TodayStats {
  const today = todayKey();
  const stats = store.get("stats", createEmptyStats());
  if (stats.date !== today) {
    saveStatsToHistory(stats);
    const current = getStatsHistory()[today] ?? createEmptyStats(today);
    store.set("stats", current);
    saveStatsToHistory(current);
    return current;
  }
  saveStatsToHistory(stats);
  return stats;
}

function updateStats(mutator: (stats: TodayStats) => TodayStats): void {
  const next = mutator(getStats());
  store.set("stats", next);
  saveStatsToHistory(next);
  sendToAll("stats:updated", next);
}

function resetTodayStats(): void {
  breakMutedToday = false;
  const reset = createEmptyStats();
  store.set("stats", reset);
  saveStatsToHistory(reset);
  sendToAll("stats:updated", reset);
}

function snapshot(): AppSnapshot {
  return {
    settings: getSettings(),
    stats: getStats(),
    statsHistory: getStatsHistory(),
    timers: {
      breakDueAt,
      hydrationDueAt,
      lunchFatLossDueAt,
      dinnerFatLossDueAt,
      focusEndsAt
    },
    distraction: distractionStatus,
    petState,
    petFacing,
    blockingMode,
    dogVisible: Boolean(petWindow?.isVisible()),
    focusActive
  };
}

function sendToPet<T>(channel: string, payload?: T): void {
  if (!petWindow || petWindow.isDestroyed()) return;
  petWindow.webContents.send(channel, payload);
}

function sendToAll<T>(channel: string, payload?: T): void {
  sendToPet(channel, payload);
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.webContents.send(channel, payload);
  }
  if (antiAddictionWindow && !antiAddictionWindow.isDestroyed()) {
    antiAddictionWindow.webContents.send(channel, payload);
  }
}

function publishSnapshot(): void {
  sendToAll("app:snapshot", snapshot());
}

function setPetState(next: PetState): void {
  petState = next;
  sendToAll("pet:set-state", next);
}

function setPetFacing(next: PetFacing): void {
  if (petFacing === next) return;
  petFacing = next;
  publishSnapshot();
}

function feedbackDurationMs(state: PetState): number {
  return (
    getPetAssetDurationMs(getSettings().petAppearanceId, state) ??
    FALLBACK_FEEDBACK_DURATION_MS[state] ??
    5_000
  );
}

function showBubble(bubble: SpeechBubble): void {
  if (bubbleTimer) clearTimeout(bubbleTimer);
  sendToPet("pet:show-bubble", bubble);
  if (bubble.autoDismissMs) {
    bubbleTimer = setTimeout(() => hideBubble(), bubble.autoDismissMs);
  }
}

function hideBubble(): void {
  if (bubbleTimer) {
    clearTimeout(bubbleTimer);
    bubbleTimer = null;
  }
  sendToPet("pet:hide-bubble");
}

function antiAddictionDecision(now: Date, currentSettings = getSettings()) {
  return getAntiAddictionDetectionDecision(now, {
    settings: currentSettings,
    overlayOpen: antiAddictionOverlayOpen,
    cooldownUntil: antiAddictionCooldownUntil,
    allowedCycleStartAt: antiAddictionAllowedCycleStartAt,
    blockingMode
  });
}

function prepareForAntiAddictionOverlay(): boolean {
  if (!canAntiAddictionOverrideBlockingMode(blockingMode)) return false;

  const interruptedMode = blockingMode;
  hideBubble();

  if (interruptedMode) {
    blockingMode = null;
    setPetState(focusActive ? "focusGuard" : "idle");
    if (
      interruptedMode === "break" ||
      interruptedMode === "hydration" ||
      interruptedMode === "fatLoss"
    ) {
      scheduleReminderTimers();
    } else {
      publishSnapshot();
    }
  }

  return true;
}

function tryShowAntiAddictionOverlayForActiveWindow(
  activeWindow: ActiveWindowInfo,
  now: Date,
  currentSettings = getSettings(),
  updateStatusOnMiss = false
): boolean {
  const decision = antiAddictionDecision(now, currentSettings);
  if (!decision.shouldReadActiveWindow) return false;

  const match = shouldTriggerAntiAddictionOverlay(activeWindow, currentSettings);
  if (updateStatusOnMiss || match) {
    setDistractionStatus({
      state: "watching",
      activeApp: activeWindow.appName,
      activeWindowTitle: activeWindow.windowTitle,
      matchedRule: match ? `${match.kind}:${match.rule}` : null,
      lastCheckedAt: now.getTime(),
      error: null
    });
  }
  if (!match || !prepareForAntiAddictionOverlay()) return false;

  showAntiAddictionOverlay();
  return true;
}

function rendererUrl(route: "pet" | "settings" | "anti-addiction"): string {
  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (devServer) return `${devServer}#${route}`;
  return RENDERER_HTML_PATH;
}

function loadRenderer(win: BrowserWindow, route: "pet" | "settings" | "anti-addiction"): void {
  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (devServer) {
    void win.loadURL(rendererUrl(route));
    return;
  }
  void win.loadFile(rendererUrl(route), { hash: route });
}

function clampBoundsToWorkArea(bounds: Electron.Rectangle): Electron.Rectangle {
  const center = {
    x: bounds.x + Math.round(bounds.width / 2),
    y: bounds.y + Math.round(bounds.height / 2)
  };
  const workArea = screen.getDisplayNearestPoint(center).workArea;
  return {
    ...bounds,
    x: Math.min(Math.max(bounds.x, workArea.x), workArea.x + workArea.width - bounds.width),
    y: Math.min(Math.max(bounds.y, workArea.y), workArea.y + workArea.height - bounds.height)
  };
}

function initialPetBounds(): Electron.Rectangle {
  const workArea = screen.getPrimaryDisplay().workArea;
  const stored = store.get("petPosition");
  const fallback = {
    width: PET_WINDOW.width,
    height: PET_WINDOW.height,
    x: Math.round(workArea.x + workArea.width / 2 - PET_WINDOW.width / 2),
    y: workArea.y + workArea.height - PET_WINDOW.height
  };

  if (!stored) return fallback;
  return clampBoundsToWorkArea({
    ...fallback,
    x: stored.x,
    y: stored.y
  });
}

function persistPetPosition(): void {
  if (!petWindow || petWindow.isDestroyed()) return;
  const bounds = petWindow.getBounds();
  store.set("petPosition", { x: bounds.x, y: bounds.y });
}

function createPetWindow(): void {
  const bounds = initialPetBounds();
  petWindow = new BrowserWindow({
    width: PET_WINDOW.width,
    height: PET_WINDOW.height,
    x: bounds.x,
    y: bounds.y,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    show: false,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: "#00000000",
    alwaysOnTop: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: !IS_DEV
    }
  });

  petWindow.setAlwaysOnTop(true, process.platform === "darwin" ? "floating" : "normal");
  if (process.platform === "darwin") {
    petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
  loadRenderer(petWindow, "pet");
  petWindow.once("ready-to-show", () => {
    petWindow?.showInactive();
    updateTrayMenu();
    publishSnapshot();
  });
  petWindow.on("show", () => {
    updateTrayMenu();
    publishSnapshot();
  });
  petWindow.on("hide", () => {
    stopPetDrag();
    updateTrayMenu();
    publishSnapshot();
  });
  petWindow.on("closed", () => {
    stopPetDrag();
    petWindow = null;
    updateTrayMenu();
    publishSnapshot();
  });
}

function ensurePetWindowVisible(): void {
  if (!petWindow || petWindow.isDestroyed()) createPetWindow();
  if (petWindow && !petWindow.isVisible()) petWindow.showInactive();
  updateTrayMenu();
  publishSnapshot();
}

function createSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: SETTINGS_WINDOW.width,
    height: SETTINGS_WINDOW.height,
    title: `${APP_NAME} ${text().menu.settings}`,
    resizable: true,
    minWidth: SETTINGS_WINDOW.width,
    maxWidth: SETTINGS_WINDOW.width,
    minHeight: 400,
    show: false,
    backgroundColor: "#faf6ee",
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 14, y: 14 } }
      : {}),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: !IS_DEV
    }
  });

  loadRenderer(settingsWindow, "settings");
  settingsWindow.once("ready-to-show", () => {
    settingsWindow?.show();
    publishSnapshot();
  });
  settingsWindow.on("closed", () => {
    settingsWindow = null;
  });
}

function antiAddictionOverlayBounds(): Electron.Rectangle {
  return calculateAntiAddictionOverlayBounds({
    workArea: screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea,
    margin: ANTI_ADDICTION_OVERLAY_MARGIN_PX,
    minimumWidth: 320,
    minimumHeight: 240
  });
}

function showAntiAddictionOverlay(): void {
  antiAddictionOverlayOpen = true;
  if (antiAddictionWindow && !antiAddictionWindow.isDestroyed()) {
    antiAddictionWindow.show();
    antiAddictionWindow.focus();
    publishSnapshot();
    return;
  }

  const bounds = antiAddictionOverlayBounds();
  antiAddictionWindow = new BrowserWindow({
    ...bounds,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    show: false,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: "#00000000",
    alwaysOnTop: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: !IS_DEV
    }
  });

  antiAddictionWindow.setAlwaysOnTop(true, process.platform === "darwin" ? "screen-saver" : "normal");
  if (process.platform === "darwin") {
    antiAddictionWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
  loadRenderer(antiAddictionWindow, "anti-addiction");
  antiAddictionWindow.once("ready-to-show", () => {
    antiAddictionWindow?.show();
    publishSnapshot();
  });
  antiAddictionWindow.on("closed", () => {
    antiAddictionWindow = null;
    antiAddictionOverlayOpen = false;
    publishSnapshot();
    if (appIsQuitting) return;
    scheduleAntiAddictionDetection();
  });
}

function closeAntiAddictionOverlay(): void {
  antiAddictionOverlayOpen = false;
  if (antiAddictionWindow && !antiAddictionWindow.isDestroyed()) {
    antiAddictionWindow.close();
    return;
  }
  antiAddictionWindow = null;
  publishSnapshot();
}

function resetAntiAddictionRuntimeState(options: { closeOverlay: boolean }): void {
  clearAntiAddictionTimer();
  antiAddictionCooldownUntil = null;
  antiAddictionAllowedCycleStartAt = null;
  if (options.closeOverlay) {
    closeAntiAddictionOverlay();
  }
}

function createTray(): void {
  tray = new Tray(createTrayImage());
  tray.setToolTip(APP_NAME);
  tray.on("click", () => {
    tray?.popUpContextMenu();
  });
  if (process.platform !== "darwin") {
    nativeTheme.on("updated", () => tray?.setImage(createTrayImage()));
  }
  updateTrayMenu();
}

function actionMenuItems(): Electron.MenuItemConstructorOptions[] {
  const dogVisible = Boolean(petWindow?.isVisible());
  const labels = text().menu;
  return [
    {
      label: dogVisible ? labels.hideDog : labels.showDog,
      click: () => {
        if (!petWindow) createPetWindow();
        if (!petWindow) return;
        if (petWindow.isVisible()) petWindow.hide();
        else petWindow.showInactive();
        updateTrayMenu();
        sendToAll("app:snapshot", snapshot());
      }
    },
    {
      label: focusActive ? labels.stopFocusMode : labels.startFocusMode,
      click: () => {
        if (focusActive) stopFocusMode(true);
        else startFocusMode();
      }
    },
    ...(app.isPackaged
      ? []
      : [
          { type: "separator" as const },
          { label: labels.demoBreakReminder, click: () => triggerDemo("break") },
          { label: labels.demoHydrationReminder, click: () => triggerDemo("hydration") },
          { label: labels.demoFatLossReminder, click: () => triggerDemo("fatLoss") },
          { label: labels.demoFocusWarning, click: () => triggerDemo("focusWarning") },
          { label: labels.demoAntiAddictionReminder, click: () => triggerDemo("antiAddiction") },
          { label: labels.demoHappyReaction, click: () => triggerDemo("happy") }
        ]),
    { type: "separator" },
    { label: labels.settings, click: createSettingsWindow }
  ];
}

function updateApplicationMenu(): void {
  const labels = text().menu;
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: APP_NAME,
      submenu: [
        ...actionMenuItems(),
        { type: "separator" },
        { role: "quit", label: labels.quit }
      ]
    },
    { role: "editMenu" },
    { role: "windowMenu" }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function updateTrayMenu(): void {
  updateApplicationMenu();
  if (!tray) return;
  const labels = text().menu;
  const template: Electron.MenuItemConstructorOptions[] = [
    { label: APP_NAME, enabled: false },
    { type: "separator" },
    ...actionMenuItems(),
    { type: "separator" },
    {
      label: labels.quit,
      click: () => {
        app.quit();
      }
    }
  ];
  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function showPetContextMenu(): void {
  const labels = text().menu;
  const template: Electron.MenuItemConstructorOptions[] = [
    { label: labels.settings, click: createSettingsWindow },
    {
      label: focusActive ? labels.stopFocusMode : labels.startFocusMode,
      click: () => {
        if (focusActive) stopFocusMode(false);
        else startFocusMode();
      }
    },
    ...(app.isPackaged
      ? []
      : [
          { type: "separator" as const },
          { label: labels.demoBreakReminder, click: () => triggerDemo("break") },
          { label: labels.demoHydrationReminder, click: () => triggerDemo("hydration") },
          { label: labels.demoFatLossReminder, click: () => triggerDemo("fatLoss") },
          { label: labels.demoFocusWarning, click: () => triggerDemo("focusWarning") },
          { label: labels.demoAntiAddictionReminder, click: () => triggerDemo("antiAddiction") },
          { label: labels.demoHappyReaction, click: () => triggerDemo("happy") }
        ]),
    { type: "separator" },
    {
      label: labels.hideDog,
      click: () => {
        petWindow?.hide();
        updateTrayMenu();
        sendToAll("app:snapshot", snapshot());
      }
    }
  ];

  Menu.buildFromTemplate(template).popup({ window: petWindow ?? undefined });
}

function movePetWithCursor(): void {
  if (!petWindow || petWindow.isDestroyed()) return;
  const cursor = screen.getCursorScreenPoint();
  const bounds = clampBoundsToWorkArea({
    width: PET_WINDOW.width,
    height: PET_WINDOW.height,
    x: cursor.x - dragOffset.x,
    y: cursor.y - dragOffset.y
  });
  petWindow.setBounds(bounds);
}

function startPetDrag(offset: { offsetX: number; offsetY: number }): void {
  if (blockingMode === "breakRun" || !petWindow || petWindow.isDestroyed()) return;
  dragOffset = {
    x: Math.min(Math.max(Math.round(offset.offsetX), 0), PET_WINDOW.width),
    y: Math.min(Math.max(Math.round(offset.offsetY), 0), PET_WINDOW.height)
  };
  if (dragTimer) clearInterval(dragTimer);
  if (dragSafetyTimer) clearTimeout(dragSafetyTimer);
  movePetWithCursor();
  dragTimer = setInterval(movePetWithCursor, 16);
  dragSafetyTimer = setTimeout(stopPetDrag, 15_000);
}

function stopPetDrag(): void {
  const wasDragging = Boolean(dragTimer || dragSafetyTimer);
  if (dragTimer) {
    clearInterval(dragTimer);
    dragTimer = null;
  }
  if (dragSafetyTimer) {
    clearTimeout(dragSafetyTimer);
    dragSafetyTimer = null;
  }
  if (wasDragging) {
    persistPetPosition();
    sendToAll("app:snapshot", snapshot());
  }
}

function clearBreakRunTimers(): void {
  if (breakRunTimer) {
    clearTimeout(breakRunTimer);
    breakRunTimer = null;
  }
  if (breakRunCountdownTimer) {
    clearInterval(breakRunCountdownTimer);
    breakRunCountdownTimer = null;
  }
  if (breakRunMovementTimer) {
    clearInterval(breakRunMovementTimer);
    breakRunMovementTimer = null;
  }
}

function showBreakRunCountdown(endsAt: number): void {
  const labels = text();
  const remainingSeconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  const formatter = breakRunFormatter ?? pick(labels.bubble.breakRun);
  showBubble({
    id: "break-run",
    message: formatter(remainingSeconds),
    actions: [{ id: "break-run:done", label: labels.actions.breakRunDone, kind: "primary" }]
  });
}

function chooseBreakRunVelocity(): PetPosition {
  const speed = 3.5 + Math.random() * 2.9;
  const angle = Math.random() * Math.PI * 2;
  return {
    x: Math.cos(angle) * speed,
    y: Math.sin(angle) * speed
  };
}

function movePetForBreakRun(): void {
  if (!petWindow || petWindow.isDestroyed() || !petWindow.isVisible()) return;

  const bounds = petWindow.getBounds();
  const workArea = screen.getDisplayNearestPoint({
    x: bounds.x + Math.round(bounds.width / 2),
    y: bounds.y + Math.round(bounds.height / 2)
  }).workArea;
  const now = Date.now();
  const minX = workArea.x + 8;
  const maxX = workArea.x + workArea.width - PET_WINDOW.width - 8;
  const minY = workArea.y + 8;
  const maxY = workArea.y + workArea.height - PET_WINDOW.height - 8;

  if (now >= nextBreakRunTurnAt && Math.random() < 0.45) {
    breakRunVelocity = chooseBreakRunVelocity();
  }

  let nextX = bounds.x + breakRunVelocity.x;
  let nextY = bounds.y + breakRunVelocity.y;

  if (nextX <= minX) {
    nextX = minX;
    breakRunVelocity.x = Math.abs(breakRunVelocity.x);
  }
  if (nextX >= maxX) {
    nextX = maxX;
    breakRunVelocity.x = -Math.abs(breakRunVelocity.x);
  }
  if (nextY <= minY) {
    nextY = minY;
    breakRunVelocity.y = Math.abs(breakRunVelocity.y);
  }
  if (nextY >= maxY) {
    nextY = maxY;
    breakRunVelocity.y = -Math.abs(breakRunVelocity.y);
  }

  if (now >= nextBreakRunTurnAt) {
    nextBreakRunTurnAt = now + 350 + Math.round(Math.random() * 850);
  }

  setPetFacing(breakRunVelocity.x >= 0 ? "right" : "left");
  petWindow.setBounds({
    ...bounds,
    x: Math.round(nextX),
    y: Math.round(nextY)
  });
}

function finishBreakRun(): void {
  clearBreakRunTimers();
  breakRunFormatter = null;
  blockingMode = null;
  hideBubble();
  showBubble({ id: "break-run-complete", message: pick(text().bubble.breakRunComplete), autoDismissMs: 2200 });
  setPetState("breakDone");
  const durationMs = feedbackDurationMs("breakDone");
  setTimeout(() => {
    if (!blockingMode && !focusActive) {
      setPetState("idle");
      scheduleReminderTimers();
      scheduleAntiAddictionDetection();
    }
  }, durationMs);
  publishSnapshot();
}

function startBreakRun(): void {
  ensurePetWindowVisible();
  clearBreakRunTimers();
  blockingMode = "breakRun";
  breakDueAt = null;
  breakRunFormatter = pick(text().bubble.breakRun);
  breakRunVelocity = chooseBreakRunVelocity();
  nextBreakRunTurnAt = Date.now();
  setPetState("breakRunning");
  setPetFacing(breakRunVelocity.x >= 0 ? "right" : "left");
  const endsAt = Date.now() + BREAK_RUN_DURATION_MS;
  showBreakRunCountdown(endsAt);
  breakRunCountdownTimer = setInterval(() => showBreakRunCountdown(endsAt), 1000);
  breakRunMovementTimer = setInterval(movePetForBreakRun, BREAK_RUN_TICK_MS);
  breakRunTimer = setTimeout(finishBreakRun, BREAK_RUN_DURATION_MS);
  publishSnapshot();
}

function clearFatLossReminderTimer(kind: FatLossReminderKind): void {
  if (kind === "lunch") {
    if (lunchFatLossTimer) clearTimeout(lunchFatLossTimer);
    lunchFatLossTimer = null;
    lunchFatLossDueAt = null;
    return;
  }

  if (dinnerFatLossTimer) clearTimeout(dinnerFatLossTimer);
  dinnerFatLossTimer = null;
  dinnerFatLossDueAt = null;
}

function setFatLossReminderTimer(
  kind: FatLossReminderKind,
  timer: NodeJS.Timeout | null,
  dueAt: number | null
): void {
  if (kind === "lunch") {
    lunchFatLossTimer = timer;
    lunchFatLossDueAt = dueAt;
    return;
  }

  dinnerFatLossTimer = timer;
  dinnerFatLossDueAt = dueAt;
}

function scheduleFatLossReminder(kind: FatLossReminderKind, currentSettings = getSettings()): void {
  clearFatLossReminderTimer(kind);
  if (hasFatLossTimeConflict(currentSettings) || !isFatLossReminderEnabled(currentSettings, kind)) {
    return;
  }

  const now = Date.now();
  const dueAt = nextDailyReminderDueAt(
    new Date(now),
    getFatLossReminderTime(currentSettings, kind)
  );
  const timer = setTimeout(() => triggerFatLossReminder(kind, false), Math.max(0, dueAt - now));
  setFatLossReminderTimer(kind, timer, dueAt);
}

function scheduleReminderTimers(): void {
  if (breakTimer) clearTimeout(breakTimer);
  if (hydrationTimer) clearTimeout(hydrationTimer);
  clearFatLossReminderTimer("lunch");
  clearFatLossReminderTimer("dinner");
  breakDueAt = null;
  hydrationDueAt = null;

  const settings = getSettings();
  if (settings.breakReminderEnabled && !breakMutedToday) {
    breakDueAt = Date.now() + settings.breakIntervalMinutes * 60 * 1000;
    breakTimer = setTimeout(
      () => triggerBreakReminder(false),
      settings.breakIntervalMinutes * 60 * 1000
    );
  }
  if (settings.hydrationReminderEnabled) {
    hydrationDueAt = Date.now() + settings.hydrationIntervalMinutes * 60 * 1000;
    hydrationTimer = setTimeout(
      () => triggerHydrationReminder(false),
      settings.hydrationIntervalMinutes * 60 * 1000
    );
  }
  scheduleFatLossReminder("lunch", settings);
  scheduleFatLossReminder("dinner", settings);
  publishSnapshot();
}

function setDistractionStatus(partial: Partial<DistractionStatus>): void {
  distractionStatus = { ...distractionStatus, ...partial };
  publishSnapshot();
}

async function checkDistractionNow(): Promise<void> {
  const settings = getSettings();
  if (!settings.distractionDetectionEnabled) return;

  try {
    const active = await readActiveWindow();
    const matchedRule = classifyDistraction(active, settings);
    const now = Date.now();

    setDistractionStatus({
      state: "watching",
      activeApp: active.appName,
      activeWindowTitle: active.windowTitle,
      matchedRule,
      lastCheckedAt: now,
      error: null
    });

    if (!focusActive || blockingMode === "focusWarning") return;
    if (!matchedRule) return;
    if (
      distractionStatus.lastWarningAt &&
      now - distractionStatus.lastWarningAt < DISTRACTION_WARNING_COOLDOWN_MS
    ) {
      return;
    }

    const antiAddictionTriggered = tryShowAntiAddictionOverlayForActiveWindow(
      active,
      new Date(now)
    );
    if (
      !canTriggerFocusWarning({
        blockingMode,
        antiAddictionOverlayOpen,
        antiAddictionTriggered
      })
    ) {
      return;
    }

    setDistractionStatus({ lastWarningAt: now });
    triggerFocusWarning(matchedRule.replace(/^(app|keyword):/, ""));
  } catch (error) {
    setDistractionStatus({
      state: isPermissionError(error) ? "permission-needed" : "error",
      error: error instanceof Error ? error.message : String(error),
      lastCheckedAt: Date.now()
    });
  }
}

function scheduleDistractionDetection(): void {
  if (distractionTimer) {
    clearInterval(distractionTimer);
    distractionTimer = null;
  }
  if (distractionStartupTimer) {
    clearTimeout(distractionStartupTimer);
    distractionStartupTimer = null;
  }

  const settings = getSettings();
  if (!settings.distractionDetectionEnabled) {
    setDistractionStatus({
      state: "idle",
      matchedRule: null,
      error: null
    });
    return;
  }

  setDistractionStatus({
    state: process.platform === "darwin" ? "watching" : "unsupported",
    error: process.platform === "darwin" ? null : text().system.unsupportedDistraction
  });

  if (process.platform !== "darwin") return;

  const firstCheckDelay = focusActive ? Math.max(0, settings.distractionGraceSeconds * 1000) : 0;
  distractionStartupTimer = setTimeout(() => {
    void checkDistractionNow();
    distractionTimer = setInterval(() => void checkDistractionNow(), DISTRACTION_CHECK_INTERVAL_MS);
  }, firstCheckDelay);
}

function clearAntiAddictionTimer(): void {
  if (antiAddictionTimer) {
    clearTimeout(antiAddictionTimer);
    antiAddictionTimer = null;
  }
}

function setAntiAddictionTimer(dueAt: number): void {
  clearAntiAddictionTimer();
  const delayMs = Math.max(0, dueAt - Date.now());
  antiAddictionTimer = setTimeout(() => {
    antiAddictionTimer = null;
    void checkAntiAddictionNow();
  }, delayMs);
}

function scheduleAntiAddictionDetection(): void {
  if (appIsQuitting) return;
  clearAntiAddictionTimer();
  const settings = getSettings();
  if (!settings.antiAddictionEnabled || !canSaveAntiAddictionSettings(settings)) {
    resetAntiAddictionRuntimeState({ closeOverlay: !settings.antiAddictionEnabled });
    return;
  }

  if (process.platform !== "darwin") {
    setDistractionStatus({
      state: "unsupported",
      error: text().system.unsupportedDistraction
    });
    return;
  }

  const decision = antiAddictionDecision(new Date(), settings);

  if (decision.state === "ready") {
    setAntiAddictionTimer(Date.now());
    return;
  }
  if (decision.nextCheckAt) {
    setAntiAddictionTimer(decision.nextCheckAt);
  }
}

async function checkAntiAddictionNow(): Promise<void> {
  if (antiAddictionChecking) return;
  const settings = getSettings();
  const decision = antiAddictionDecision(new Date(), settings);
  if (!decision.shouldReadActiveWindow) {
    scheduleAntiAddictionDetection();
    return;
  }
  if (process.platform !== "darwin") {
    setDistractionStatus({
      state: "unsupported",
      error: text().system.unsupportedDistraction
    });
    return;
  }

  antiAddictionChecking = true;
  try {
    const active = await readActiveWindow();
    const latestSettings = getSettings();
    const now = new Date();
    const latestDecision = antiAddictionDecision(now, latestSettings);
    if (!latestDecision.shouldReadActiveWindow) {
      scheduleAntiAddictionDetection();
      return;
    }

    if (tryShowAntiAddictionOverlayForActiveWindow(active, now, latestSettings, true)) {
      return;
    }

    setAntiAddictionTimer(Date.now() + ANTI_ADDICTION_CHECK_INTERVAL_MS);
  } catch (error) {
    const latestDecision = antiAddictionDecision(new Date());
    if (!latestDecision.shouldReadActiveWindow) {
      scheduleAntiAddictionDetection();
      return;
    }

    setDistractionStatus({
      state: isPermissionError(error) ? "permission-needed" : "error",
      error: error instanceof Error ? error.message : String(error),
      lastCheckedAt: Date.now()
    });
    setAntiAddictionTimer(Date.now() + ANTI_ADDICTION_CHECK_INTERVAL_MS);
  } finally {
    antiAddictionChecking = false;
  }
}

function resumeLongTermState(): void {
  blockingMode = null;
  hideBubble();
  if (focusActive) {
    setPetState("focusGuard");
    sendToAll("app:snapshot", snapshot());
    return;
  }
  setPetState("idle");
  sendToAll("app:snapshot", snapshot());
}

function happyFeedback(message: string | null = pick(text().bubble.woof), after?: () => void): void {
  if (blockingMode) return;
  const durationMs = feedbackDurationMs("happy");
  const returnState = focusActive ? "focusGuard" : "idle";
  setPetState("happy");
  if (message) {
    showBubble({ id: "happy", message, autoDismissMs: Math.max(0, durationMs - 100) });
  }
  setTimeout(() => {
    if (!canTransientFeedbackResume(blockingMode, focusActive)) return;
    hideBubble();
    setPetState(returnState);
    after?.();
  }, durationMs);
}

function triggerBreakReminder(fromDemo: boolean): void {
  if (antiAddictionOverlayOpen) {
    if (!fromDemo) scheduleReminderTimers();
    return;
  }
  const hasBlockingReminder = Boolean(blockingMode);
  if (
    !canTriggerBreakReminder({
      blockingMode,
      breakMutedToday,
      focusActive,
      fromDemo
    })
  ) {
    if (!hasBlockingReminder) scheduleReminderTimers();
    return;
  }
  ensurePetWindowVisible();
  blockingMode = "break";
  breakDueAt = null;
  publishSnapshot();
  setPetState("breakPrompt");
  const labels = text();
  showBubble({
    id: "break",
    message: pick(labels.bubble.breakReminder),
    actions: [
      { id: "break:done", label: labels.actions.breakDone, kind: "primary" },
      { id: "break:snooze", label: labels.actions.breakSnooze },
      { id: "break:mute", label: labels.actions.breakMute, kind: "danger" }
    ]
  });
}

function triggerHydrationReminder(fromDemo: boolean): void {
  if (antiAddictionOverlayOpen) {
    if (!fromDemo) scheduleReminderTimers();
    return;
  }
  const hasBlockingReminder = Boolean(blockingMode);
  if (!canTriggerHydrationReminder({ blockingMode, focusActive, fromDemo })) {
    if (!hasBlockingReminder) scheduleReminderTimers();
    return;
  }
  ensurePetWindowVisible();
  blockingMode = "hydration";
  hydrationDueAt = null;
  publishSnapshot();
  setPetState("hydrationPrompt");
  const labels = text();
  showBubble({
    id: "hydration",
    message: pick(labels.bubble.hydrationReminder),
    actions: [
      { id: "hydration:done", label: labels.actions.hydrationDone, kind: "primary" },
      { id: "hydration:snooze", label: labels.actions.hydrationSnooze }
    ]
  });
}

function triggerFatLossReminder(kind: FatLossReminderKind, fromDemo: boolean): void {
  if (antiAddictionOverlayOpen) {
    if (!fromDemo) scheduleFatLossReminder(kind);
    return;
  }
  if (blockingMode || (!fromDemo && focusActive)) {
    scheduleFatLossReminder(kind);
    publishSnapshot();
    return;
  }
  ensurePetWindowVisible();
  blockingMode = "fatLoss";
  clearFatLossReminderTimer(kind);
  publishSnapshot();
  setPetState("hydrationPrompt");
  const labels = text();
  showBubble({
    id: `fat-loss:${kind}`,
    message: resolveFatLossReminderMessage(getSettings(), labels.bubble.fatLossReminder),
    actions: [
      { id: `fat-loss:${kind}:confirm`, label: labels.actions.fatLossConfirm, kind: "primary" },
      { id: `fat-loss:${kind}:later`, label: labels.actions.fatLossLater }
    ]
  });
}

function finishFatLossReminder(kind: FatLossReminderKind, accepted: boolean): void {
  const feedbackState: PetState = accepted ? "happy" : "sad";
  const durationMs = feedbackDurationMs(feedbackState);
  blockingMode = null;
  hideBubble();
  scheduleFatLossReminder(kind);
  sendToAll("app:snapshot", snapshot());
  setPetState(feedbackState);
  showBubble({
    id: accepted ? "fat-loss-accepted" : "fat-loss-later",
    message: accepted ? text().bubble.fatLossAccepted : text().bubble.fatLossLater,
    autoDismissMs: FAT_LOSS_FEEDBACK_AUTO_DISMISS_MS
  });
  setTimeout(() => {
    if (blockingMode) return;
    setPetState(focusActive ? "focusGuard" : "idle");
    sendToAll("app:snapshot", snapshot());
  }, durationMs);
}

function triggerFocusWarning(rule?: string): void {
  if (
    !canTriggerFocusWarning({
      blockingMode,
      antiAddictionOverlayOpen,
      antiAddictionTriggered: false
    })
  ) {
    return;
  }
  ensurePetWindowVisible();
  if (!focusActive) startFocusMode();
  blockingMode = "focusWarning";
  updateStats((stats) => ({ ...stats, focusWarnings: stats.focusWarnings + 1 }));
  setPetState("focusAlert");
  sendToAll("app:snapshot", snapshot());
  const labels = text();
  showBubble({
    id: "focus-warning",
    message: pick(labels.bubble.focusWarning)(rule ?? "?"),
    actions: [
      { id: "focus:back", label: labels.actions.focusBack, kind: "primary" },
      { id: "focus:end", label: labels.actions.focusEnd }
    ]
  });
}

function startFocusMode(): void {
  if (focusActive || blockingMode) return;
  ensurePetWindowVisible();
  const settings = getSettings();
  focusActive = true;
  focusStartedAt = Date.now();
  blockingMode = null;
  setPetState("focusGuard");
  focusEndsAt = Date.now() + settings.focusDurationMinutes * 60 * 1000;
  sendToAll("app:snapshot", snapshot());
  showBubble({
    id: "focus-start",
    message: pick(text().bubble.focusStart)(settings.focusDurationMinutes),
    autoDismissMs: 4500
  });
  if (focusTimer) clearTimeout(focusTimer);
  focusTimer = setTimeout(
    () => stopFocusMode(true),
    settings.focusDurationMinutes * 60 * 1000
  );
  scheduleDistractionDetection();
  updateTrayMenu();
}

function stopFocusMode(completed: boolean): void {
  if (!focusActive) return;
  const startedAt = focusStartedAt ?? Date.now();
  const elapsedMinutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
  focusActive = false;
  focusStartedAt = null;
  blockingMode = null;
  if (focusTimer) {
    clearTimeout(focusTimer);
    focusTimer = null;
  }
  focusEndsAt = null;
  scheduleDistractionDetection();
  updateStats((stats) => ({
    ...stats,
    focusMinutes: stats.focusMinutes + elapsedMinutes
  }));
  sendToAll("app:snapshot", snapshot());
  setPetState("focusDone");
  const durationMs = feedbackDurationMs("focusDone");
  showBubble({
    id: "focus-complete",
    message: completed ? pick(text().bubble.focusComplete) : pick(text().bubble.focusCancelled),
    autoDismissMs: 2800
  });
  setTimeout(() => {
    if (!focusActive && !blockingMode) {
      setPetState("idle");
    }
  }, durationMs);
  updateTrayMenu();
}

function triggerDemo(trigger: DemoTrigger): void {
  if (trigger === "antiAddiction") {
    showAntiAddictionOverlay();
    return;
  }
  ensurePetWindowVisible();
  if (trigger === "break") triggerBreakReminder(true);
  if (trigger === "hydration") triggerHydrationReminder(true);
  if (trigger === "fatLoss") triggerFatLossReminder("lunch", true);
  if (trigger === "focusWarning") triggerFocusWarning("Twitter");
  if (trigger === "happy") happyFeedback(pick(text().bubble.woof));
}

function handleAntiAddictionAction(action: AntiAddictionAction): void {
  const effect = getAntiAddictionActionEffect(action, new Date(), getSettings());
  antiAddictionCooldownUntil = effect.cooldownUntil;
  antiAddictionAllowedCycleStartAt = effect.allowedCycleStartAt;
  closeAntiAddictionOverlay();
  scheduleAntiAddictionDetection();
}

function handleBubbleAction(actionId: string): void {
  const fatLossAction = /^fat-loss:(lunch|dinner):(confirm|later)$/.exec(actionId);
  if (fatLossAction) {
    finishFatLossReminder(
      fatLossAction[1] as FatLossReminderKind,
      fatLossAction[2] === "confirm"
    );
    return;
  }
  if (actionId === "break-run:done") {
    finishBreakRun();
    return;
  }
  if (actionId === "break:done") {
    updateStats((stats) => ({ ...stats, breaksTaken: stats.breaksTaken + 1 }));
    startBreakRun();
    return;
  }
  if (actionId === "break:snooze") {
    resumeLongTermState();
    if (breakTimer) clearTimeout(breakTimer);
    breakDueAt = Date.now() + 10 * 60 * 1000;
    breakTimer = setTimeout(() => triggerBreakReminder(false), 10 * 60 * 1000);
    publishSnapshot();
    return;
  }
  if (actionId === "break:mute") {
    breakMutedToday = true;
    breakDueAt = null;
    blockingMode = null;
    sendToAll("app:snapshot", snapshot());
    setPetState("sad");
    showBubble({ id: "break-muted", message: pick(text().bubble.breakIgnore), autoDismissMs: 2600 });
    setTimeout(resumeLongTermState, feedbackDurationMs("sad"));
    return;
  }
  if (actionId === "hydration:done") {
    const drinkingDurationMs = feedbackDurationMs("drinking");
    const hydrationDoneDurationMs = feedbackDurationMs("hydrationDone");
    updateStats((stats) => ({ ...stats, watersLogged: stats.watersLogged + 1 }));
    blockingMode = null;
    sendToAll("app:snapshot", snapshot());
    setPetState("drinking");
    hideBubble();
    setTimeout(() => {
      if (blockingMode) return;
      setPetState("hydrationDone");
      showBubble({ id: "hydration-complete", message: pick(text().bubble.hydrationDone), autoDismissMs: 1800 });
      setTimeout(() => {
        if (!canTransientFeedbackResume(blockingMode, focusActive)) return;
        setPetState(focusActive ? "focusGuard" : "idle");
        scheduleReminderTimers();
      }, hydrationDoneDurationMs);
    }, drinkingDurationMs);
    return;
  }
  if (actionId === "hydration:snooze") {
    resumeLongTermState();
    if (hydrationTimer) clearTimeout(hydrationTimer);
    hydrationDueAt = Date.now() + 15 * 60 * 1000;
    hydrationTimer = setTimeout(() => triggerHydrationReminder(false), 15 * 60 * 1000);
    publishSnapshot();
    return;
  }
  if (actionId === "focus:back") {
    blockingMode = null;
    sendToAll("app:snapshot", snapshot());
    setPetState("focusGuard");
    showBubble({ id: "focus-back", message: pick(text().bubble.focusBack), autoDismissMs: 1800 });
    setTimeout(() => {
      if (focusActive && !blockingMode) hideBubble();
    }, 1900);
    return;
  }
  if (actionId === "focus:end") {
    stopFocusMode(false);
  }
}

function registerIpc(): void {
  ipcMain.handle("app:get-snapshot", () => snapshot());
  ipcMain.on("pet:clicked", () => {
    if (blockingMode) return;
    happyFeedback(null);
  });
  ipcMain.on("pet:context-menu", showPetContextMenu);
  ipcMain.on("pet:drag-start", (_event, offset: { offsetX: number; offsetY: number }) =>
    startPetDrag(offset)
  );
  ipcMain.on("pet:drag-stop", stopPetDrag);
  ipcMain.on("bubble:action", (_event, actionId: string) => handleBubbleAction(actionId));
  ipcMain.on("settings:update", (_event, partial: Partial<Settings>) => {
    setSettings({ ...getSettings(), ...partial });
  });
  ipcMain.on("demo:trigger", (_event, trigger: DemoTrigger) => triggerDemo(trigger));
  ipcMain.on("anti-addiction:action", (_event, action: AntiAddictionAction) =>
    handleAntiAddictionAction(action)
  );
  ipcMain.on("focus:start", startFocusMode);
  ipcMain.on("focus:stop", () => stopFocusMode(false));
  ipcMain.on("stats:reset-today", resetTodayStats);
}

protocol.registerSchemesAsPrivileged([
  { scheme: "superpaw-asset", privileges: { bypassCSP: true, supportFetchAPI: true } }
]);

app.whenReady().then(() => {
  protocol.handle("superpaw-asset", (request) => {
    let relativePath = "";
    try {
      const url = new URL(request.url);
      relativePath = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    } catch {
      return new Response("Invalid asset URL", { status: 404 });
    }

    const base = app.isPackaged ? process.resourcesPath : process.cwd();
    const assetRoot = resolve(base, "pet_assets");
    const assetPath = resolve(base, relativePath);
    const isInsideAssetRoot = assetPath === assetRoot || assetPath.startsWith(`${assetRoot}${sep}`);

    if (!isInsideAssetRoot) {
      return new Response("Asset not found", { status: 404 });
    }

    return net.fetch(pathToFileURL(assetPath).href);
  });

  getStats();
  registerIpc();
  createPetWindow();
  createTray();
  scheduleReminderTimers();
  scheduleDistractionDetection();
  scheduleAntiAddictionDetection();
  powerMonitor.on("resume", () => {
    scheduleAntiAddictionDetection();
  });
  if (IS_DEV) {
    createSettingsWindow();
  }

  app.on("activate", () => {
    if (!petWindow) createPetWindow();
  });
});

app.on("before-quit", () => {
  appIsQuitting = true;
  for (const timer of [
    breakRunTimer,
    breakRunCountdownTimer,
    breakRunMovementTimer,
    breakTimer,
    hydrationTimer,
    lunchFatLossTimer,
    dinnerFatLossTimer,
    focusTimer,
    distractionTimer,
    distractionStartupTimer,
    antiAddictionTimer,
    bubbleTimer,
    dragTimer,
    dragSafetyTimer
  ]) {
    if (timer) clearTimeout(timer);
  }
});

app.on("window-all-closed", () => {
  // Keep the menu-bar utility alive after the settings window is closed.
});
