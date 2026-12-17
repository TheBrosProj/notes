import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { apiFetch, type TimerMode } from "@/lib/client/api";
import { auth } from "@/lib/firebase";

export interface TimerSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
}

interface TimerState {
  mode: TimerMode;
  remainingSec: number;
  running: boolean;
  endsAt: number | null;
  completedFocusCount: number;
  taskId: string | null;
  settings: TimerSettings;
}

interface TimerContextValue {
  mode: TimerMode;
  remainingSec: number;
  running: boolean;
  settings: TimerSettings;
  completedFocusCount: number;
  taskId: string | null;
  durationSec: number;
  progress: number;
  notificationPermission: NotificationPermission | "unsupported";
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  skip: () => void;
  switchMode: (mode: TimerMode) => void;
  updateSettings: (patch: Partial<TimerSettings>) => void;
  setTaskId: (taskId: string | null) => void;
  requestNotifications: () => Promise<NotificationPermission | "unsupported">;
}

export const DEFAULT_TIMER_SETTINGS: TimerSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  soundEnabled: true,
  notificationsEnabled: false,
};

export const MODE_LABELS: Record<TimerMode, string> = {
  focus: "Focus",
  short_break: "Short break",
  long_break: "Long break",
};

export function durationForMode(mode: TimerMode, settings: TimerSettings): number {
  if (mode === "short_break") return settings.shortBreakMinutes * 60;
  if (mode === "long_break") return settings.longBreakMinutes * 60;
  return settings.focusMinutes * 60;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const STORAGE_KEY = "focus-timer-v2";

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function sanitizeSettings(raw: Partial<TimerSettings> | undefined): TimerSettings {
  const source = raw ?? {};
  return {
    focusMinutes: clampInt(source.focusMinutes, 1, 120, 25),
    shortBreakMinutes: clampInt(source.shortBreakMinutes, 1, 60, 5),
    longBreakMinutes: clampInt(source.longBreakMinutes, 1, 90, 15),
    longBreakInterval: clampInt(source.longBreakInterval, 2, 12, 4),
    autoStartBreaks: Boolean(source.autoStartBreaks),
    autoStartFocus: Boolean(source.autoStartFocus),
    soundEnabled: source.soundEnabled !== false,
    notificationsEnabled: Boolean(source.notificationsEnabled),
  };
}

function initialState(settings: TimerSettings = DEFAULT_TIMER_SETTINGS): TimerState {
  return {
    mode: "focus",
    remainingSec: durationForMode("focus", settings),
    running: false,
    endsAt: null,
    completedFocusCount: 0,
    taskId: null,
    settings,
  };
}

const TimerContext = createContext<TimerContextValue | undefined>(undefined);

function playGentleChime(kind: "focus" | "break") {
  try {
    const AudioContextClass =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const now = context.currentTime;
    const notes = kind === "focus" ? [523.25, 659.25] : [392, 523.25];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      const start = now + index * 0.22;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.75);
    });
    window.setTimeout(() => {
      void context.close().catch(() => {});
    }, 1800);
  } catch {
    // Audio is a progressive enhancement.
  }
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<TimerState>(() => initialState());
  const stateRef = useRef(state);
  const hydratedRef = useRef(false);
  const completingRef = useRef(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");

  const updateState = useCallback((updater: (previous: TimerState) => TimerState) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  // Restore persisted timer + settings.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TimerState>;
        const settings = sanitizeSettings(parsed.settings);
        const mode: TimerMode =
          parsed.mode === "short_break" || parsed.mode === "long_break"
            ? parsed.mode
            : "focus";
        const maxDuration = durationForMode(mode, settings);
        const remainingSec = clampInt(parsed.remainingSec, 0, maxDuration, maxDuration);
        const endsAt =
          parsed.running && typeof parsed.endsAt === "number" ? parsed.endsAt : null;
        const restored: TimerState = {
          mode,
          remainingSec:
            endsAt !== null
              ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
              : remainingSec,
          running: endsAt !== null && remainingSec > 0,
          endsAt: remainingSec > 0 ? endsAt : null,
          completedFocusCount: clampInt(parsed.completedFocusCount, 0, 999, 0),
          taskId: typeof parsed.taskId === "string" ? parsed.taskId : null,
          settings,
        };
        stateRef.current = restored;
        setState(restored);
      }
    } catch {
      // Ignore corrupt local state.
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  // Persist state.
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage may be unavailable.
    }
  }, [state]);

  useEffect(() => {
    if (typeof Notification === "undefined") {
      setNotificationPermission("unsupported");
    } else {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const completeSession = useCallback(() => {
    if (completingRef.current) return;
    completingRef.current = true;

    const current = stateRef.current;
    const finishedMode = current.mode;
    const finishedDurationMinutes = Math.round(
      durationForMode(finishedMode, current.settings) / 60
    );

    if (auth.currentUser) {
      void apiFetch("/api/focus-sessions", {
        method: "POST",
        body: JSON.stringify({
          mode: finishedMode,
          durationMinutes: finishedDurationMinutes,
          taskId: current.taskId,
        }),
      })
        .then(() => queryClient.invalidateQueries({ queryKey: ["focus-sessions"] }))
        .catch(() => {});
    }

    if (current.settings.soundEnabled) {
      playGentleChime(finishedMode === "focus" ? "focus" : "break");
    }

    if (
      current.settings.notificationsEnabled &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      try {
        if (finishedMode === "focus") {
          new Notification("Focus session complete", {
            body: "Nice work. Take a mindful break.",
          });
        } else {
          new Notification("Break finished", {
            body: "Ready for the next focus session?",
          });
        }
      } catch {
        // Notification errors are non-fatal.
      }
    }

    const isFocus = finishedMode === "focus";
    const completedFocusCount = isFocus
      ? current.completedFocusCount + 1
      : current.completedFocusCount;

    let nextMode: TimerMode;
    if (isFocus) {
      nextMode =
        completedFocusCount % current.settings.longBreakInterval === 0
          ? "long_break"
          : "short_break";
    } else {
      nextMode = "focus";
    }

    const nextDuration = durationForMode(nextMode, current.settings);
    const autoStart = isFocus
      ? current.settings.autoStartBreaks
      : current.settings.autoStartFocus;

    updateState((previous) => ({
      ...previous,
      mode: nextMode,
      remainingSec: nextDuration,
      running: autoStart,
      endsAt: autoStart ? Date.now() + nextDuration * 1000 : null,
      completedFocusCount,
    }));

    completingRef.current = false;
  }, [queryClient, updateState]);

  // Countdown tick, driven by an absolute end timestamp so throttled tabs stay accurate.
  useEffect(() => {
    if (!state.running || state.endsAt === null) return;
    const endsAt = state.endsAt;
    const tick = () => {
      const remainingSec = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      if (remainingSec <= 0) {
        updateState((previous) => ({ ...previous, remainingSec: 0 }));
        completeSession();
        return;
      }
      if (stateRef.current.remainingSec !== remainingSec) {
        updateState((previous) => ({ ...previous, remainingSec }));
      }
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [state.running, state.endsAt, completeSession, updateState]);

  const durationSec = durationForMode(state.mode, state.settings);
  const progress =
    durationSec > 0
      ? Math.min(1, Math.max(0, (durationSec - state.remainingSec) / durationSec))
      : 0;

  // Tab title countdown.
  useEffect(() => {
    const label = MODE_LABELS[state.mode];
    if (state.running) {
      document.title = `${formatClock(state.remainingSec)} · ${label} — Focus`;
    } else if (state.remainingSec < durationSec) {
      document.title = `Paused · ${formatClock(state.remainingSec)} — Focus`;
    } else {
      document.title = "Focus";
    }
  }, [state.running, state.remainingSec, state.mode, durationSec]);

  useEffect(() => {
    return () => {
      document.title = "Focus";
    };
  }, []);

  const start = useCallback(() => {
    updateState((previous) => {
      if (previous.running) return previous;
      const duration = durationForMode(previous.mode, previous.settings);
      const remainingSec = previous.remainingSec > 0 ? previous.remainingSec : duration;
      return {
        ...previous,
        remainingSec,
        running: true,
        endsAt: Date.now() + remainingSec * 1000,
      };
    });
  }, [updateState]);

  const pause = useCallback(() => {
    updateState((previous) => {
      if (!previous.running) return previous;
      const remainingSec =
        previous.endsAt !== null
          ? Math.max(0, Math.ceil((previous.endsAt - Date.now()) / 1000))
          : previous.remainingSec;
      return { ...previous, running: false, endsAt: null, remainingSec };
    });
  }, [updateState]);

  const toggle = useCallback(() => {
    if (stateRef.current.running) pause();
    else start();
  }, [pause, start]);

  const reset = useCallback(() => {
    updateState((previous) => ({
      ...previous,
      running: false,
      endsAt: null,
      remainingSec: durationForMode(previous.mode, previous.settings),
    }));
  }, [updateState]);

  const switchMode = useCallback(
    (mode: TimerMode) => {
      updateState((previous) => ({
        ...previous,
        mode,
        running: false,
        endsAt: null,
        remainingSec: durationForMode(mode, previous.settings),
      }));
    },
    [updateState]
  );

  const skip = useCallback(() => {
    updateState((previous) => {
      const isFocus = previous.mode === "focus";
      const nextMode: TimerMode = isFocus
        ? previous.completedFocusCount > 0 &&
          (previous.completedFocusCount + 1) % previous.settings.longBreakInterval === 0
          ? "long_break"
          : "short_break"
        : "focus";
      const nextDuration = durationForMode(nextMode, previous.settings);
      const autoStart = isFocus
        ? previous.settings.autoStartBreaks
        : previous.settings.autoStartFocus;
      return {
        ...previous,
        mode: nextMode,
        running: autoStart,
        endsAt: autoStart ? Date.now() + nextDuration * 1000 : null,
        remainingSec: nextDuration,
      };
    });
  }, [updateState]);

  const updateSettings = useCallback(
    (patch: Partial<TimerSettings>) => {
      updateState((previous) => {
        const settings = sanitizeSettings({ ...previous.settings, ...patch });
        if (settings.notificationsEnabled && notificationPermission !== "granted") {
          settings.notificationsEnabled = false;
        }
        return {
          ...previous,
          settings,
          remainingSec: previous.running
            ? previous.remainingSec
            : durationForMode(previous.mode, settings),
        };
      });
    },
    [notificationPermission, updateState]
  );

  const setTaskId = useCallback(
    (taskId: string | null) => {
      updateState((previous) => ({ ...previous, taskId }));
    },
    [updateState]
  );

  const requestNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") {
      setNotificationPermission("unsupported");
      return "unsupported";
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    updateState((previous) => ({
      ...previous,
      settings: {
        ...previous.settings,
        notificationsEnabled: permission === "granted",
      },
    }));
    return permission;
  }, [updateState]);

  const value = useMemo<TimerContextValue>(
    () => ({
      mode: state.mode,
      remainingSec: state.remainingSec,
      running: state.running,
      settings: state.settings,
      completedFocusCount: state.completedFocusCount,
      taskId: state.taskId,
      durationSec,
      progress,
      notificationPermission,
      start,
      pause,
      toggle,
      reset,
      skip,
      switchMode,
      updateSettings,
      setTaskId,
      requestNotifications,
    }),
    [
      state.mode,
      state.remainingSec,
      state.running,
      state.settings,
      state.completedFocusCount,
      state.taskId,
      durationSec,
      progress,
      notificationPermission,
      start,
      pause,
      toggle,
      reset,
      skip,
      switchMode,
      updateSettings,
      setTaskId,
      requestNotifications,
    ]
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useTimer(): TimerContextValue {
  const context = useContext(TimerContext);
  if (!context) throw new Error("useTimer must be used within TimerProvider");
  return context;
}
