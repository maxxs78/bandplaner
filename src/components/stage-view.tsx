"use client";

import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minus,
  Play,
  Plus,
  RefreshCw,
  Settings,
  SkipBack,
  Square,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/input";
import { MetronomeDeviceSettings } from "@/components/metronome-device-settings";
import { AnnounceSettings, AnnounceStatus } from "@/components/announce-settings";
import { DrumSettings } from "@/components/drum-settings";
import { ScorePosition } from "@/components/score-position";
import { ScoreStatus } from "@/components/score-status";
import { StageLyrics } from "@/components/stage-lyrics";
import { StageStrip } from "@/components/stage-strip";
import { useAnnouncements } from "@/components/use-announcements";
import { useStageScores } from "@/components/use-stage-scores";
import {
  LYRICS_AHEAD,
  LYRICS_BACK,
  LYRICS_HIGHLIGHTS,
  PEDAL_MODES,
  STRIP_VIEWS,
  STRIP_ZOOMS,
  useMetronome,
  useMetronomePrefs,
  type LyricsHighlight,
  type MetronomePrefs,
  type PedalMode,
  type StripView,
  type UpdateMetronomePrefs,
} from "@/components/use-metronome";
import { MAX_BPM, MIN_BPM, defaultPattern, isValidBpm, resolveMeter } from "@/lib/metronome";
import { countingFactor, pickStageTrack, scoreBpm } from "@/lib/score/playback";
import { beatQuarters } from "@/lib/score/timeline";
import type { StageTrack } from "@/lib/score/stage-score";
import { saveStageTrackAction } from "@/app/stage/actions";
import type { StagePacket, StageStation } from "@/lib/stage-data";

const NO_SONG = {
  bpm: null,
  timeSignature: null,
  clickPattern: null,
  clickSubdivision: null,
  clickBeatUnit: null,
  countInBeats: null,
  scoreUrl: null,
};

const noopSubscribe = () => () => {};

/** Haelt das Display wach, solange die Seite sichtbar ist; false = nicht moeglich. */
function useWakeLock() {
  // Gibt es nur ueber HTTPS (und auf localhost). Beim Server-Rendern unbekannt
  // -> als vorhanden annehmen, damit der Hinweis nicht kurz aufblitzt.
  const supported = useSyncExternalStore(noopSubscribe, () => "wakeLock" in navigator, () => true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!supported) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const request = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (!active) {
          void next.release();
          return;
        }
        lock = next;
        setFailed(false);
      } catch {
        // z. B. Energiesparmodus. Wurde die Seite nur verdeckt, folgt beim
        // naechsten Einblenden ein neuer Versuch.
        if (active && document.visibilityState === "visible") setFailed(true);
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [supported]);
  return supported && !failed;
}

export function StageView({ packet }: { packet: StagePacket }) {
  const t = useTranslations("stage");
  const router = useRouter();
  const [prefs, updatePrefs] = useMetronomePrefs();
  const [currentId, setCurrentId] = useState<string | null>(null);
  // Nur voruebergehend, gilt bis zum naechsten Songwechsel.
  const [tempBpm, setTempBpm] = useState<number | null>(null);
  // In dieser Sitzung gewaehlte Spuren je Song; gespeichert wird im Hintergrund.
  const [chosenTracks, setChosenTracks] = useState<Record<string, { name: string; index: number }>>({});
  const [panel, setPanel] = useState<"list" | "settings" | null>(null);
  const [reload, setReload] = useState<"idle" | "loading" | "error">("idle");
  const [hintDismissed, setHintDismissed] = useState(false);
  const awake = useWakeLock();
  const canFullscreen = useSyncExternalStore(
    noopSubscribe,
    () => document.fullscreenEnabled === true,
    () => false
  );

  const { stations } = packet;
  const index = Math.max(0, stations.findIndex((s) => s.id === currentId));
  const station = stations[index] as StageStation | undefined;
  const next = stations[index + 1] as StageStation | undefined;
  const song = station?.song ?? NO_SONG;

  const scoreUrls = useMemo(() => stations.flatMap((s) => s.song?.scoreUrl ?? []), [stations]);
  const drumsWanted = scoreUrls.length > 0 && prefs.drumMode !== "click";
  const stripOn = scoreUrls.length > 0 && prefs.stripView !== "off";
  const voice = scoreUrls.length > 0 && prefs.announce !== "off" ? prefs.announceVoices[prefs.announce] : null;
  const lyricsOn = scoreUrls.length > 0 && prefs.lyrics;
  const scoresWanted = drumsWanted || stripOn || lyricsOn || voice !== null;
  const loader = useStageScores(scoreUrls, { enabled: scoresWanted, drums: drumsWanted });
  // Fuer die ganze Setlist vorab, damit die Ansagen auch ohne Verbindung klingen.
  const { scores } = loader;
  const sections = useMemo(
    () => Object.values(scores).flatMap((s) => s?.timeline.bars.flatMap((bar) => bar.section ?? []) ?? []),
    [scores]
  );
  const announcer = useAnnouncements(sections, voice, loader.done < loader.total);
  const score = song.scoreUrl ? loader.scores[song.scoreUrl] : null;
  // Ohne Notenband bringt die Datei nur etwas, wenn sie Schlagzeug, Liedtext oder Songteile enthaelt.
  const useful =
    score &&
    (stripOn ||
      (lyricsOn && score.lyrics.length > 0) ||
      (drumsWanted && score.timeline.drums.length > 0) ||
      (voice !== null && score.timeline.bars.some((bar) => bar.section !== null)));
  const timeline = useful ? score.timeline : null;
  const timeSignature = song.timeSignature ?? timeline?.timeSignature ?? null;
  const meter = useMemo(() => resolveMeter({ ...(station?.song ?? NO_SONG), timeSignature }), [station, timeSignature]);
  const quarters =
    beatQuarters(timeSignature, meter) * (timeline ? countingFactor(timeline, song.bpm, timeSignature, meter) : 1);
  const { kit } = loader;
  const playback = useMemo(
    () => (timeline ? { timeline, kit, beatQuarters: quarters } : null),
    [timeline, kit, quarters]
  );
  const track = score
    ? pickStageTrack(
        score.tracks,
        (station?.song && chosenTracks[station.song.id]) ?? station?.song?.track ?? null,
        packet.instruments
      )
    : null;

  // Ohne Tempo am Song gilt das der Notendatei.
  const baseBpm = song.bpm ?? (timeline && scoreBpm(timeline, timeSignature, meter));
  const bpm = tempBpm ?? baseBpm;
  const { ready, running, visible, failed, start, stop, songPosition } = useMetronome({
    bpm,
    meter,
    countInBeats: song.countInBeats,
    prefs,
    score: playback,
    announcements: announcer.clips,
  });

  const lyrics = lyricsOn && timeline && score ? score.lyrics : [];
  /** Noten oder Liedtext brauchen den Platz der grossen Zahl. */
  const compact = (stripOn && Boolean(score)) || lyrics.length > 0;

  function chooseTrack(next: StageTrack) {
    const songId = station?.song?.id;
    if (!songId) return;
    const choice = { name: next.name, index: next.index };
    setChosenTracks((prev) => ({ ...prev, [songId]: choice }));
    // Ohne Verbindung gilt die Wahl nur bis zum Schliessen.
    saveStageTrackAction(songId, choice).catch(() => {});
  }

  /** Ein Wechsel haelt den Klick immer an; der naechste Song startet erst auf Start. */
  function goTo(target: number) {
    if (target < 0 || target >= stations.length || target === index) return;
    stop();
    setTempBpm(null);
    setCurrentId(stations[target].id);
  }

  function toggle() {
    if (running) stop();
    else start();
  }

  function nudgeBpm(delta: number) {
    // Vom letzten Stand aus rechnen, damit schnelle Tastenfolgen nicht verloren gehen.
    setTempBpm((prev) => {
      const current = prev ?? baseBpm;
      return isValidBpm(current) ? Math.max(MIN_BPM, Math.min(MAX_BPM, current + delta)) : prev;
    });
  }

  async function handleReload() {
    setReload("loading");
    // Erst pruefen, ob der Server erreichbar und die Anmeldung gueltig ist: Ein
    // fehlgeschlagenes refresh() koennte die geladene Setlist sonst wegwerfen.
    try {
      const response = await fetch(window.location.href, { cache: "no-store" });
      if (!response.ok || response.redirected) throw new Error("unreachable");
      stop();
      setTempBpm(null);
      router.refresh();
      setReload("idle");
    } catch {
      setReload("error");
    }
  }

  function handleClose() {
    if (!navigator.onLine && !window.confirm(t("leaveOffline"))) return;
    stop();
    if (document.fullscreenElement) void document.exitFullscreen();
    router.push(packet.backHref);
  }

  // Tastatur und Fusspedale, die sich als Tastatur anmelden. Ohne
  // Abhaengigkeitsliste, damit der Handler immer den aktuellen Stand sieht.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (panel) {
        if (e.key === "Escape") setPanel(null);
        return;
      }
      const isActivation = e.key === " " || e.key === "Enter";
      // Per Tab angesteuerte Knoepfe behalten ihr normales Verhalten.
      if (isActivation && (e.target as Element | null)?.closest?.("button, a")) return;
      const twoPedals = prefs.pedalMode === "nextToggle";
      let action: (() => void) | null = null;
      // Gehaltene Tasten duerfen nur das Tempo wiederholt aendern.
      let repeatable = false;
      if (e.key === "PageDown" || e.key === "ArrowRight") action = () => goTo(index + 1);
      else if (e.key === "PageUp" || e.key === "ArrowLeft")
        action = twoPedals ? toggle : () => goTo(index - 1);
      else if (isActivation) action = toggle;
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        action = () => nudgeBpm(e.key === "ArrowUp" ? 1 : -1);
        repeatable = true;
      } else if (e.key === "r" || e.key === "R") {
        action = () => running && start({ countIn: 0 });
      }
      if (!action) return;
      e.preventDefault();
      if (!e.repeat || repeatable) action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const level = visible && !visible.countIn ? (visible.level ?? meter.pattern[visible.beat]) : null;
  // Takte der Notendatei koennen von der Taktart des Songs abweichen.
  const pattern =
    visible?.beats && visible.beats !== meter.beats ? defaultPattern(visible.beats) : meter.pattern;
  const accent = visible !== null && (visible.countIn ? visible.beat % meter.beats === 0 : level === 2);
  const status = !station
    ? null
    : !station.song
      ? t("noMetronome")
      : baseBpm === null && tempBpm === null
        ? t("noTempo")
        : !isValidBpm(bpm)
          ? t("invalidTempo", { min: MIN_BPM, max: MAX_BPM })
          : null;
  const details = station?.song
    ? [
        station.key,
        meter.timeSignatureStatus === "ok" ? timeSignature : t("assumedMeter"),
        meter.beatUnit === "DOTTED" ? t("dottedBeats") : null,
      ].filter(Boolean)
    : [];
  const stationLabel = (s: StageStation) => (s.number !== null ? `${s.number}. ${s.title}` : s.title);

  return (
    <main
      className={clsx(
        prefs.light ? "light" : "dark",
        "fixed inset-0 z-50 flex touch-manipulation flex-col overflow-hidden bg-background text-foreground select-none"
      )}
      style={{
        height: "100dvh",
        padding:
          "env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)",
      }}
      // Nach einem Tipp darf kein Knopf den Fokus behalten, sonst wuerde die
      // Leertaste des Pedals ihn noch einmal ausloesen.
      onClick={(e) => {
        const focused = document.activeElement;
        // Nur Knoepfe: Auswahllisten wuerden sich sonst sofort wieder schliessen.
        if (e.detail > 0 && focused instanceof HTMLButtonElement) focused.blur();
      }}
    >
      {prefs.flash && visible && accent && (
        <div
          key={visible.id}
          aria-hidden
          className="stage-flash pointer-events-none absolute inset-0 bg-primary"
        />
      )}

      <header className="relative flex shrink-0 items-center gap-1 px-2 py-1">
        <StageButton label={t("close")} onClick={handleClose}>
          <X className="h-6 w-6" />
        </StageButton>
        {stations.length > 1 && (
          <Button variant="secondary" size="sm" onClick={() => setPanel("list")} aria-label={t("openList")}>
            {index + 1} / {stations.length}
          </Button>
        )}
        <span className="min-w-0 flex-1 truncate px-1 text-sm text-muted">{packet.title}</span>
        {canFullscreen && (
          <StageButton
            label={t("fullscreen")}
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else void document.documentElement.requestFullscreen().catch(() => {});
            }}
          >
            <Maximize className="h-5 w-5" />
          </StageButton>
        )}
        <StageButton label={t("settings")} onClick={() => setPanel("settings")}>
          <Settings className="h-5 w-5" />
        </StageButton>
      </header>

      {!awake && !hintDismissed && (
        <div className="relative flex shrink-0 items-center gap-2 bg-surface-muted px-3 py-1.5 text-xs text-warning">
          <span className="flex-1">{t("noWakeLock")}</span>
          <button type="button" className="cursor-pointer p-1" aria-label={t("dismiss")} onClick={() => setHintDismissed(true)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!station ? (
        <p className="flex flex-1 items-center justify-center p-6 text-center text-muted">{t("empty")}</p>
      ) : (
        <div
          className={clsx(
            "relative flex flex-1 flex-col short:grid short:grid-cols-2 short:grid-rows-[minmax(0,1fr)_auto_auto]",
            // Mit Notenband oder Liedtext ist die Hoehe knapp: im Querformat steht die Zahl neben dem Titel.
            compact
              ? "min-h-40 short:min-h-20 landscape:grid landscape:grid-cols-2 landscape:grid-rows-[minmax(0,1fr)_auto_auto]"
              : "min-h-0"
          )}
        >
          <div
            className={clsx(
              "relative shrink-0 px-4 text-center short:min-w-0 short:self-center",
              compact && "landscape:min-w-0 landscape:self-center"
            )}
          >
            <h1
              className="truncate leading-tight font-bold"
              style={{ fontSize: `clamp(1.5rem, min(${compact ? "5vw" : "9vw"}, 9dvh), 4.5rem)` }}
            >
              {station.title}
            </h1>
            <div className="flex flex-wrap items-center justify-center gap-x-3 text-base sm:text-xl">
              {details.length > 0 && <span className="text-muted">{details.join(" · ")}</span>}
              {isValidBpm(bpm) && (
                <span className="inline-flex items-center gap-1">
                  <StageButton label={t("slower")} onClick={() => nudgeBpm(-1)}>
                    <Minus className="h-5 w-5" />
                  </StageButton>
                  <span className={clsx("font-semibold tabular-nums", tempBpm !== null && "text-warning")}>
                    {bpm} BPM
                  </span>
                  <StageButton label={t("faster")} onClick={() => nudgeBpm(1)}>
                    <Plus className="h-5 w-5" />
                  </StageButton>
                </span>
              )}
            </div>
            {tempBpm !== null && tempBpm !== baseBpm && (
              <p className="text-xs text-warning">{t("tempTempo", { bpm: baseBpm ?? 0 })}</p>
            )}
            {station.note && <p className="line-clamp-2 text-sm text-muted sm:text-base">{station.note}</p>}
          </div>

          {/* Die Zahl fuellt den verbleibenden Platz, unabhaengig von Hoch- oder Querformat. */}
          <div
            className={clsx(
              "relative min-h-0 flex-1 short:col-start-2 short:row-span-3 short:row-start-1",
              compact && "landscape:col-start-2 landscape:row-span-3 landscape:row-start-1"
            )}
            style={{ containerType: "size" }}
          >
            <div className="flex h-full items-center justify-center" aria-hidden>
              {visible ? (
                <span
                  className={clsx(
                    "flex items-center justify-center border-[0.04em] leading-none font-bold tabular-nums",
                    // Betonung auch an der Form erkennbar, nicht nur an der Farbe.
                    accent
                      ? "rounded-[0.12em] border-primary bg-primary text-primary-foreground"
                      : "rounded-full border-border",
                    level === 0 && "opacity-40",
                    visible.countIn && "border-dashed"
                  )}
                  style={{ fontSize: "min(72cqh, 62cqw)", width: "1.25em", height: "1.25em" }}
                >
                  <span style={{ fontSize: visible.beat >= 9 ? "0.75em" : undefined }}>{visible.beat + 1}</span>
                </span>
              ) : (
                <span className="px-6 text-center text-lg text-muted">
                  {failed ? t("audioError") : (status ?? t("ready"))}
                </span>
              )}
            </div>
            {visible?.countIn && (
              <span className="absolute inset-x-0 top-0 text-center text-lg font-medium text-warning">{t("countIn")}</span>
            )}
          </div>

          {station.song && (
            <div className={clsx(
                "relative flex shrink-0 flex-wrap items-center justify-center gap-2 px-4 py-2 short:col-start-1",
                // Handy quer: der Platz gehoert Noten und Text.
                compact && "landscape:col-start-1 short:hidden"
              )} aria-hidden>
              {pattern.map((l, i) => (
                <span
                  key={i}
                  className={clsx(
                    "h-4 w-4 border-2 sm:h-5 sm:w-5",
                    l === 2 ? "rounded-sm border-primary" : "rounded-full border-muted",
                    l === 0 && "border-dashed opacity-50",
                    visible && visible.beat % pattern.length === i && (l === 2 ? "bg-primary" : "bg-foreground")
                  )}
                />
              ))}
            </div>
          )}

          {next && (
            <p
              className={clsx(
                "relative shrink-0 truncate px-4 pb-1 text-center text-sm text-muted sm:text-base short:col-start-1",
                compact && "landscape:col-start-1"
              )}
            >
              {t(station.segueToNext ? "nextSegue" : "next", { title: stationLabel(next) })}
              {next.song?.bpm ? ` · ${next.song.bpm} BPM` : ""}
            </p>
          )}
        </div>
      )}

      {station && score && !loader.loading && timeline && (
        <ScorePosition
          timeline={timeline}
          bar={visible?.bar ?? 0}
          className="relative flex shrink-0 flex-wrap justify-center gap-x-4 px-4 py-1 text-sm text-muted sm:text-lg"
        />
      )}
      {scoresWanted && loader.loading && (
        <p role="status" className="relative shrink-0 px-4 py-1 text-center text-xs text-muted">
          {loader.done < loader.total
            ? t("score.loading", { done: loader.done, total: loader.total })
            : t("score.loadingDrums")}
        </p>
      )}
      {!loader.loading && !["idle", "ready", "noSections"].includes(announcer.state.step) && (
        <div role="status" className="relative shrink-0 px-4 py-1 text-center text-xs text-muted">
          <AnnounceStatus state={announcer.state} />
        </div>
      )}
      {lyrics.length > 0 && timeline && (
        <StageLyrics
          key={song.scoreUrl}
          lines={lyrics}
          timeline={timeline}
          back={prefs.lyricsBack}
          ahead={prefs.lyricsAhead}
          zoom={prefs.lyricsZoom}
          highlight={prefs.lyricsHighlight}
          withNotes={stripOn}
          running={running}
          songPosition={songPosition}
        />
      )}
      {stripOn && prefs.stripView !== "off" && (
        <StageStrip
          score={score ?? null}
          track={track?.index ?? 0}
          view={prefs.stripView}
          zoom={prefs.stripZoom}
          dark={!prefs.light}
          evenBars={prefs.stripEvenBars}
          running={running}
          songPosition={songPosition}
        />
      )}

      <footer className="relative flex shrink-0 items-stretch gap-2 p-2">
        {stations.length > 1 && (
          <Button
            variant="secondary"
            className="w-1/5 py-3"
            aria-label={t("previous")}
            disabled={index === 0}
            onClick={() => goTo(index - 1)}
          >
            <ChevronLeft className="h-7 w-7" />
          </Button>
        )}
        <Button className="flex-1 py-3 text-lg" disabled={!running && !ready} onClick={toggle}>
          {running ? <Square className="h-6 w-6" /> : <Play className="h-6 w-6" />}
          {running ? t("stop") : t("start")}
        </Button>
        {running && (
          <Button variant="secondary" className="py-3" aria-label={t("restart")} title={t("restart")} onClick={() => start({ countIn: 0 })}>
            <SkipBack className="h-5 w-5" />
            1
          </Button>
        )}
        {stations.length > 1 && (
          <Button
            variant="secondary"
            className="w-1/5 py-3"
            aria-label={t("nextButton")}
            disabled={index === stations.length - 1}
            onClick={() => goTo(index + 1)}
          >
            <ChevronRight className="h-7 w-7" />
          </Button>
        )}
      </footer>

      {panel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={panel === "list" ? t("list") : t("settings")}
          className="absolute inset-0 z-10 flex flex-col bg-background"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2">
            <h2 className="font-semibold">{panel === "list" ? t("list") : t("settings")}</h2>
            <StageButton label={t("closePanel")} onClick={() => setPanel(null)}>
              <X className="h-6 w-6" />
            </StageButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {panel === "list" ? (
              <ol className="mx-auto max-w-2xl space-y-1">
                {stations.map((s, i) => (
                  <li key={s.id}>
                    {s.section !== null && (
                      <div className="mt-3 border-t border-border pt-2 text-xs font-semibold text-muted uppercase">
                        {s.section}
                      </div>
                    )}
                    <button
                      type="button"
                      aria-current={i === index ? "true" : undefined}
                      onClick={() => {
                        goTo(i);
                        setPanel(null);
                      }}
                      className={clsx(
                        "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-left",
                        i === index ? "bg-primary text-primary-foreground" : "hover:bg-surface-muted"
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate font-medium">{stationLabel(s)}</span>
                      <span className="shrink-0 text-sm tabular-nums">
                        {s.song ? (s.song.bpm ? `${s.song.bpm} BPM` : t("noTempoShort")) : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="mx-auto max-w-2xl space-y-5">
                <p className="text-xs text-muted">{t("settingsHint")}</p>
                {scoreUrls.length > 0 && (
                  <div className="space-y-3 border-b border-border pb-5">
                    <DrumSettings prefs={prefs} onChange={updatePrefs} />
                    <StripSettings
                      prefs={prefs}
                      onChange={updatePrefs}
                      tracks={score?.tracks ?? []}
                      track={track}
                      onTrack={chooseTrack}
                      songTitle={station?.title ?? ""}
                      hasScore={Boolean(song.scoreUrl)}
                    />
                    <LyricsSettings prefs={prefs} onChange={updatePrefs} missing={score?.lyrics.length === 0} />
                    <AnnounceSettings prefs={prefs} onChange={updatePrefs} announcer={announcer} />
                    {scoresWanted && (
                      <ScoreStatus loader={loader} score={score} song={song} meter={meter} drumsWanted={drumsWanted} />
                    )}
                  </div>
                )}
                <MetronomeDeviceSettings prefs={prefs} onChange={updatePrefs} />
                <div>
                  <Label htmlFor="stage-pedal">{t("pedal")}</Label>
                  <Select
                    id="stage-pedal"
                    value={prefs.pedalMode}
                    onChange={(e) => updatePrefs({ pedalMode: e.target.value as PedalMode })}
                  >
                    {PEDAL_MODES.map((mode) => (
                      <option key={mode} value={mode}>
                        {t(`pedalModes.${mode}`)}
                      </option>
                    ))}
                  </Select>
                  <p className="mt-1 text-xs text-muted">{t("pedalHint")}</p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={prefs.light}
                    onChange={(e) => updatePrefs({ light: e.target.checked })}
                    className="h-4 w-4 accent-primary"
                  />
                  {t("light")}
                </label>
                <div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={prefs.flash}
                      onChange={(e) => updatePrefs({ flash: e.target.checked })}
                      className="h-4 w-4 accent-primary"
                    />
                    {t("flash")}
                  </label>
                  <p className="mt-1 text-xs text-warning">{t("flashWarning")}</p>
                </div>
                <div className="border-t border-border pt-4">
                  <Button variant="secondary" size="sm" onClick={handleReload} disabled={reload === "loading"}>
                    <RefreshCw className="h-4 w-4" />
                    {t("reload")}
                  </Button>
                  <p className="mt-1 text-xs text-muted">{t("reloadHint")}</p>
                  {reload === "error" && (
                    <p role="alert" className="mt-1 text-sm text-danger">
                      {t("reloadError")}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

/** Notenband: Darstellung (je Geraet) und eigene Spur (je Song und Konto). */
function StripSettings({
  prefs,
  onChange,
  tracks,
  track,
  onTrack,
  songTitle,
  hasScore,
}: {
  prefs: MetronomePrefs;
  onChange: UpdateMetronomePrefs;
  tracks: StageTrack[];
  track: StageTrack | null;
  onTrack: (track: StageTrack) => void;
  songTitle: string;
  hasScore: boolean;
}) {
  const t = useTranslations("stage.score");
  const id = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor={`${id}-view`}>{t("strip")}</Label>
        <Select
          id={`${id}-view`}
          value={prefs.stripView}
          onChange={(e) => onChange({ stripView: e.target.value as StripView })}
        >
          {STRIP_VIEWS.map((view) => (
            <option key={view} value={view}>
              {t(`stripViews.${view}`)}
            </option>
          ))}
        </Select>
      </div>
      {prefs.stripView !== "off" && (
        <>
          <div>
            <Label htmlFor={`${id}-track`}>{t("track", { title: songTitle })}</Label>
            {tracks.length > 0 && track ? (
              <Select
                id={`${id}-track`}
                value={track.index}
                onChange={(e) => onTrack(tracks.find((x) => x.index === Number(e.target.value))!)}
              >
                {tracks.map((x) => (
                  <option key={x.index} value={x.index}>
                    {x.name || t("trackNumber", { number: x.index + 1 })}
                  </option>
                ))}
              </Select>
            ) : (
              !hasScore && <p className="py-2 text-sm text-muted">{t("noScore")}</p>
            )}
            {tracks.length > 0 && <p className="mt-1 text-xs text-muted">{t("trackHint")}</p>}
          </div>
          <div>
            <Label htmlFor={`${id}-zoom`}>{t("zoom")}</Label>
            <Select
              id={`${id}-zoom`}
              value={prefs.stripZoom}
              onChange={(e) => onChange({ stripZoom: Number(e.target.value) })}
            >
              {STRIP_ZOOMS.map((zoom) => (
                <option key={zoom} value={zoom}>
                  {Math.round(zoom * 100)} %
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${id}-width`}>{t("barWidth")}</Label>
            <Select
              id={`${id}-width`}
              value={prefs.stripEvenBars ? "even" : "original"}
              onChange={(e) => onChange({ stripEvenBars: e.target.value === "even" })}
            >
              <option value="original">{t("barWidths.original")}</option>
              <option value="even">{t("barWidths.even")}</option>
            </Select>
          </div>
        </>
      )}
    </div>
  );
}

/** Liedtext aus der Notendatei (je Geraet). missing: Die Datei des Songs enthaelt keinen. */
function LyricsSettings({
  prefs,
  onChange,
  missing,
}: {
  prefs: MetronomePrefs;
  onChange: UpdateMetronomePrefs;
  missing: boolean;
}) {
  const t = useTranslations("stage.score");
  const id = useId();
  const lineCount = (n: number) => (n === 0 ? t("lyricsOff") : t("lyricsLines", { count: n }));
  return (
    <div className="space-y-3">
      <div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={prefs.lyrics}
            onChange={(e) => onChange({ lyrics: e.target.checked })}
            className="h-4 w-4 accent-primary"
          />
          {t("lyrics")}
        </label>
        {prefs.lyrics && !missing && prefs.stripView !== "off" && (
          <p className="mt-1 hidden text-xs text-warning short:block">{t("lyricsNoRoom")}</p>
        )}
        {prefs.lyrics && missing && <p className="mt-1 text-xs text-muted">{t("noLyrics")}</p>}
      </div>
      {prefs.lyrics && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${id}-highlight`}>{t("lyricsHighlight")}</Label>
            <Select
              id={`${id}-highlight`}
              value={prefs.lyricsHighlight}
              onChange={(e) => onChange({ lyricsHighlight: e.target.value as LyricsHighlight })}
            >
              {LYRICS_HIGHLIGHTS.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`lyricsHighlights.${mode}`)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${id}-back`}>{t("lyricsBack")}</Label>
            <Select
              id={`${id}-back`}
              value={prefs.lyricsBack}
              onChange={(e) => onChange({ lyricsBack: Number(e.target.value) })}
            >
              {LYRICS_BACK.map((n) => (
                <option key={n} value={n}>
                  {lineCount(n)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${id}-ahead`}>{t("lyricsAhead")}</Label>
            <Select
              id={`${id}-ahead`}
              value={prefs.lyricsAhead}
              onChange={(e) => onChange({ lyricsAhead: Number(e.target.value) })}
            >
              {LYRICS_AHEAD.map((n) => (
                <option key={n} value={n}>
                  {lineCount(n)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${id}-size`}>{t("lyricsSize")}</Label>
            <Select
              id={`${id}-size`}
              value={prefs.lyricsZoom}
              onChange={(e) => onChange({ lyricsZoom: Number(e.target.value) })}
            >
              {STRIP_ZOOMS.map((zoom) => (
                <option key={zoom} value={zoom}>
                  {Math.round(zoom * 100)} %
                </option>
              ))}
            </Select>
          </div>
        </div>
      )}
    </div>
  );
}

function StageButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-surface-muted"
    >
      {children}
    </button>
  );
}
