"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type InputHTMLAttributes, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, Repeat, SkipBack, SkipForward, Square, Timer, Trash2, TrendingUp } from "lucide-react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keySemitoneDiff, transposeKey } from "@/lib/music-key";
import type { TrackMix } from "@/lib/stem-audio";

export const MIN_SPEED = 0.5;
export const MAX_SPEED = 1.5;
export const MAX_SEMITONES = 12;

export const toggleClass = (on: boolean) => clsx(on && "border-primary bg-primary/15 text-primary");

/** Leertaste: Wiedergabe, ausser ein Bedienelement hat den Fokus. */
export function useSpaceKey(enabled: boolean, onPress: () => void) {
  const callback = useRef(onPress);
  useEffect(() => {
    callback.current = onPress;
  });
  useEffect(() => {
    if (!enabled) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.code !== "Space" || e.repeat || (e.target as HTMLElement).closest("button, a, input, select")) return;
      e.preventDefault();
      callback.current();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
}

/** Beschrifteter Regler; ein Klick auf den Wert stellt den Normalwert wieder her. */
function SliderField({
  id,
  label,
  valueText,
  resetLabel,
  onReset,
  ...input
}: {
  id: string;
  label: string;
  valueText: string;
  resetLabel: string;
  /** Fehlt, solange der Normalwert eingestellt ist. */
  onReset?: () => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type">) {
  return (
    // Breite und Hoehe duerfen nicht vom Text abhaengen: Der Regler wuerde sich
    // sonst beim Ziehen unter dem Finger verschieben und der Wert springen.
    <div className="min-w-0 max-w-72 flex-1 basis-0">
      <div className="flex items-center justify-between gap-2 whitespace-nowrap text-xs">
        <label htmlFor={id} className="shrink-0 font-medium text-foreground">
          {label}
        </label>
        <button
          type="button"
          disabled={!onReset}
          onClick={onReset}
          title={onReset && resetLabel}
          className="min-w-0 truncate tabular-nums text-muted enabled:cursor-pointer enabled:text-primary enabled:underline"
        >
          {valueText}
        </button>
      </div>
      <input id={id} type="range" aria-valuetext={valueText} className="w-full accent-primary disabled:opacity-50" {...input} />
    </div>
  );
}

type Toggle = { on: boolean; onToggle: () => void; disabled?: boolean };

/** Bedienleiste am unteren Rand, gleich fuer Audiodateien und Noten. */
export function ControlBar({
  timeline,
  ready,
  playing,
  onPlayPause,
  onToStart,
  onStop,
  onToEnd,
  metronome,
  countIn,
  loop,
  buttons,
  source,
  speed,
  onSpeed,
  bpm,
  pitch,
  onPitch,
  pitchAvailable = true,
  pitchFailed = false,
  songKey,
  playedKey,
  children,
}: {
  /** Zeile ueber den Tasten: Position im Stueck. */
  timeline: ReactNode;
  ready: boolean;
  playing: boolean;
  onPlayPause: () => void;
  onToStart: () => void;
  onStop: () => void;
  onToEnd?: () => void;
  metronome: Toggle;
  countIn: Toggle;
  loop: Toggle;
  /** Weitere Tasten hinter "Schleife". */
  buttons?: ReactNode;
  /** Umschalter der Tonquelle. */
  source?: ReactNode;
  speed: number;
  onSpeed: (factor: number) => void;
  /** Tempo der Aufnahme bei 100 %, falls bekannt. */
  bpm?: number | null;
  pitch: number;
  onPitch: (semitones: number) => void;
  pitchAvailable?: boolean;
  pitchFailed?: boolean;
  songKey: string | null;
  playedKey: string | null;
  /** Zusaetzliche Zeilen unter den Reglern. */
  children?: ReactNode;
}) {
  const t = useTranslations("practice");
  const shownPitch = pitchAvailable ? pitch : 0;
  const shiftedKey = shownPitch !== 0 && songKey ? transposeKey(songKey, shownPitch) : null;
  const playedKeyDiff = songKey && playedKey ? keySemitoneDiff(songKey, playedKey) : null;
  const toggleButton = ({ on, onToggle, disabled }: Toggle, content: ReactNode, title?: string) => (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={disabled}
      aria-pressed={on}
      title={title}
      className={toggleClass(on)}
      onClick={onToggle}
    >
      {content}
    </Button>
  );
  const jumpButton = (label: string, onClick: () => void, icon: ReactNode) => (
    <Button type="button" variant="secondary" size="sm" disabled={!ready} aria-label={label} title={label} onClick={onClick}>
      {icon}
    </Button>
  );

  return (
    <footer className="border-t border-border bg-surface px-3 py-2">
      {timeline}
      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
        {jumpButton(t("toStart"), onToStart, <SkipBack className="h-4 w-4" />)}
        <Button type="button" size="sm" disabled={!ready} onClick={onPlayPause}>
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {t(playing ? "pause" : "play")}
        </Button>
        {jumpButton(t("stop"), onStop, <Square className="h-4 w-4" />)}
        {onToEnd && jumpButton(t("toEnd"), onToEnd, <SkipForward className="h-4 w-4" />)}
        {toggleButton(
          metronome,
          <>
            <Timer className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only">{t("metronome")}</span>
          </>,
          t("metronome")
        )}
        {toggleButton(countIn, t("countIn"))}
        {toggleButton(
          loop,
          <>
            <Repeat className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only">{t("loop")}</span>
          </>,
          t("loopHint")
        )}
        {buttons}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5">
        {source}
        <div className="flex min-w-64 max-w-xl flex-1 justify-center gap-5">
          <SliderField
            id="practice-speed"
            label={t("speed")}
            valueText={[`${Math.round(speed * 100)} %`, bpm && `${Math.round(bpm * speed)} BPM`].filter(Boolean).join(" · ")}
            resetLabel={t("reset")}
            onReset={speed === 1 ? undefined : () => onSpeed(1)}
            min={MIN_SPEED * 100}
            max={MAX_SPEED * 100}
            step={5}
            value={Math.round(speed * 100)}
            onChange={(e) => onSpeed(Number(e.target.value) / 100)}
          />
          <SliderField
            id="practice-pitch"
            label={t("pitch")}
            valueText={[t("semitones", { value: shownPitch > 0 ? `+${shownPitch}` : `${shownPitch}` }), shiftedKey]
              .filter(Boolean)
              .join(" · ")}
            resetLabel={t("reset")}
            onReset={shownPitch === 0 ? undefined : () => onPitch(0)}
            min={-MAX_SEMITONES}
            max={MAX_SEMITONES}
            step={1}
            value={shownPitch}
            disabled={!pitchAvailable}
            onChange={(e) => onPitch(Number(e.target.value))}
          />
        </div>
        {/* Bleibt stehen, wenn der Wert erreicht ist, damit die Regler ihren Platz behalten. */}
        {pitchAvailable && playedKeyDiff !== null && playedKeyDiff !== 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pitch === playedKeyDiff}
            onClick={() => onPitch(playedKeyDiff)}
          >
            {t("toPlayedKey", { key: playedKey! })}
          </Button>
        )}
      </div>
      {(!pitchAvailable || pitchFailed) && (
        <p className={clsx("mt-1 text-center text-xs", pitchFailed ? "text-danger" : "text-muted")}>
          {t(pitchFailed ? "pitchFailed" : "pitchNeedsHttps")}
        </p>
      )}
      {children}
    </footer>
  );
}

/** Tempo-Treppe: hebt das Tempo nach einer Anzahl Schleifendurchlaeufe stufenweise an. */
export function useStaircase() {
  const [enabled, setEnabled] = useState(false);
  const [toPct, setToPct] = useState(100);
  const [stepPct, setStepPct] = useState(5);
  const [everyLoops, setEveryLoops] = useState(2);
  const [pass, setPass] = useState(0);
  // next und restart bleiben gleich, damit laufende Timer der Wiedergabe nicht
  // bei jedem Zeichnen neu beginnen. Sie lesen deshalb den Stand von hier.
  const latest = useRef({ enabled, toPct, stepPct, everyLoops, pass });
  useEffect(() => {
    latest.current = { enabled, toPct, stepPct, everyLoops, pass };
  });
  const restart = useCallback(() => setPass(0), []);
  /** Nach jedem Durchlauf aufzurufen, liefert das Tempo fuer den naechsten. */
  const next = useCallback((speed: number) => {
    const now = latest.current;
    if (!now.enabled) return speed;
    if (now.pass + 1 < now.everyLoops) {
      setPass(now.pass + 1);
      return speed;
    }
    setPass(0);
    // Schon schneller als das Ziel: nicht wieder langsamer werden.
    return Math.max(speed, Math.min(Math.round(speed * 100 + now.stepPct), now.toPct) / 100);
  }, []);
  return {
    enabled,
    setEnabled,
    toPct,
    setToPct,
    stepPct,
    setStepPct,
    everyLoops,
    setEveryLoops,
    pass,
    restart,
    next,
  };
}

export function StaircaseSettings({
  staircase,
  speed,
  loopActive,
}: {
  staircase: ReturnType<typeof useStaircase>;
  speed: number;
  loopActive: boolean;
}) {
  const t = useTranslations("practicePlayer");
  const inputClass = "w-16 rounded border border-border bg-surface px-1.5 py-0.5";
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <input
          type="checkbox"
          checked={staircase.enabled}
          onChange={(e) => {
            staircase.setEnabled(e.target.checked);
            staircase.restart();
          }}
          className="h-3.5 w-3.5 rounded border-border accent-primary"
        />
        <TrendingUp className="h-4 w-4" />
        {t("staircase")}
      </label>
      {staircase.enabled && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <label className="flex items-center gap-1.5">
              {t("staircaseTo")}
              <input
                type="number"
                min={Math.round(speed * 100)}
                max={MAX_SPEED * 100}
                step={5}
                value={staircase.toPct}
                onChange={(e) => staircase.setToPct(Math.min(MAX_SPEED * 100, Number(e.target.value) || 100))}
                className={inputClass}
              />
              %
            </label>
            <label className="flex items-center gap-1.5">
              {t("staircaseStep")}
              <input
                type="number"
                min={1}
                max={25}
                value={staircase.stepPct}
                onChange={(e) => staircase.setStepPct(Math.max(1, Number(e.target.value) || 5))}
                className={inputClass}
              />
              %
            </label>
            <label className="flex items-center gap-1.5">
              {t("staircaseEvery")}
              <input
                type="number"
                min={1}
                max={16}
                value={staircase.everyLoops}
                onChange={(e) => staircase.setEveryLoops(Math.max(1, Number(e.target.value) || 2))}
                className={inputClass}
              />
            </label>
          </div>
          <p className="text-xs text-muted">
            {t("staircaseHint")}
            {loopActive
              ? ` · ${t("staircasePassLabel", { pass: staircase.pass + 1, every: staircase.everyLoops })}`
              : ` · ${t("staircaseNeedsLoop")}`}
          </p>
        </>
      )}
    </div>
  );
}

/** Eine Zeile im Mischpult: Lautstaerke, Stumm und Solo. */
export function TrackMixRow({
  name,
  detail,
  mix,
  maxVolume,
  disabled,
  onChange,
}: {
  name: string;
  detail?: string;
  mix: TrackMix;
  maxVolume: number;
  disabled?: boolean;
  onChange: (change: Partial<TrackMix>) => void;
}) {
  const t = useTranslations("score");
  const toggle = (key: "mute" | "solo") => (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={disabled}
      aria-pressed={mix[key]}
      aria-label={t(`${key}Of`, { name })}
      className={toggleClass(mix[key])}
      onClick={() => onChange({ [key]: !mix[key] })}
    >
      {t(key)}
    </Button>
  );
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        {detail && <p className="truncate text-xs text-muted">{detail}</p>}
      </div>
      <input
        type="range"
        min={0}
        max={maxVolume}
        step={0.05}
        value={mix.volume}
        disabled={disabled}
        aria-label={t("volumeOf", { name })}
        onChange={(e) => onChange({ volume: Number(e.target.value) })}
        className="h-9 min-w-24 flex-1 accent-primary disabled:opacity-50"
      />
      <div className="flex gap-2">
        {toggle("mute")}
        {toggle("solo")}
      </div>
    </li>
  );
}

/** Umschalter mit nebeneinanderliegenden Moeglichkeiten. */
export function SegmentedSwitch<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg border border-border p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={clsx(
            "cursor-pointer rounded-md px-3 py-1 text-sm font-medium transition",
            value === option.value ? "bg-primary text-primary-foreground" : "text-muted hover:text-foreground"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export type ActionResult = { error?: string } | undefined;

/** Bandweit gespeicherte Abschnitte: antippen startet die Schleife darueber. */
export function SavedSections({
  sections,
  onApply,
  onSave,
  onDelete,
}: {
  sections: { id: string; name: string; range: string; canDelete: boolean }[];
  onApply: (id: string) => void;
  /** Fehlt, solange kein Bereich markiert ist. */
  onSave?: (name: string) => Promise<ActionResult>;
  onDelete: (id: string) => Promise<ActionResult>;
}) {
  const t = useTranslations("practicePlayer");
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>, onDone?: () => void) {
    startTransition(async () => {
      const result = await action();
      setError(result?.error ?? null);
      if (result?.error) return;
      onDone?.();
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">{t("savedLoops")}</h2>
      {sections.length > 0 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
          {sections.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => onApply(s.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:border-primary"
              >
                <Repeat className="h-3 w-3" />
                {s.name}
              </button>
              <span className="text-xs tabular-nums text-muted">{s.range}</span>
              {s.canDelete && (
                <button
                  type="button"
                  onClick={() => run(() => onDelete(s.id))}
                  aria-label={`${t("deleteLoop")}: ${s.name}`}
                  className="cursor-pointer text-muted hover:text-danger"
                  disabled={pending}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted">{t("noSavedLoops")}</p>
      )}
      {onSave && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("loopNamePlaceholder")}
            aria-label={t("loopNamePlaceholder")}
            className="h-8 w-40 text-xs"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={pending || !name.trim()}
            onClick={() => run(() => onSave(name.trim()), () => setName(""))}
          >
            {t("saveLoop")}
          </Button>
        </div>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
