"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { createMp3Encoder, type PcmAudio } from "@/lib/mp3-encoder";
import { audibleLevels, encodeWav, headroomGain, MIX_BITRATES, mixTracks, type TrackMix } from "@/lib/stem-audio";

type SavePickerWindow = Window & {
  showDirectoryPicker?: (options: { mode: "readwrite" }) => Promise<FileSystemDirectoryHandle>;
};

/** Beim Hoeren geladene Spuren, aus denen der Mix entsteht. */
export type StemSource = { buffers: AudioBuffer[]; lead: number; durationSec: number; mono: boolean };

const cleanName = (name: string) =>
  name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/[. ]+$/, "")
    .trim();

/** Zeit fuer die Anzeige des Zwischenstands. */
const paint = () => new Promise((resolve) => setTimeout(resolve));

async function saveAsDownload(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  // Ohne Pause verschluckt der Browser einzelne Downloads.
  await new Promise((resolve) => setTimeout(resolve, 300));
}

/** Schreibt in den Unterordner "Stems" des gewaehlten Ordners (oder direkt, wenn er schon so heisst). */
async function openStemsFolder() {
  const chosen = await (window as SavePickerWindow).showDirectoryPicker!({ mode: "readwrite" });
  return chosen.name.toLowerCase() === "stems" ? chosen : chosen.getDirectoryHandle("Stems", { create: true });
}

async function existsIn(folder: FileSystemDirectoryHandle, name: string) {
  try {
    await folder.getFileHandle(name);
    return true;
  } catch (error) {
    if ((error as DOMException).name === "NotFoundError") return false;
    throw error;
  }
}

async function writeTo(folder: FileSystemDirectoryHandle, name: string, blob: Blob) {
  const file = await folder.getFileHandle(name, { create: true });
  const out = await file.createWritable();
  try {
    await out.write(blob);
    await out.close();
  } catch (error) {
    await out.abort().catch(() => {});
    throw error;
  }
}

/** Gespeicherte Spuren oder den gerade eingestellten Mix als WAV oder MP3 speichern. */
export function StemDownload({
  title,
  stems,
  mix,
  source,
  separated = false,
}: {
  title: string;
  stems: { id: string; label: string }[];
  mix: TrackMix[];
  source: StemSource;
  /** Eben getrennt: Die Spuren liegen unkomprimiert in "source" statt auf dem Server. */
  separated?: boolean;
}) {
  const t = useTranslations("stems.download");
  const canPickFolder = "showDirectoryPicker" in window;
  const [what, setWhat] = useState<"mix" | "stems">("mix");
  const [format, setFormat] = useState<"mp3" | "wav">("mp3");
  const [target, setTarget] = useState<"folder" | "downloads">(canPickFolder ? "folder" : "downloads");
  const [channels, setChannels] = useState<"stereo" | "mono">("stereo");
  const [ownName, setOwnName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; failed?: boolean } | null>(null);
  const mono = source.mono || channels === "mono";
  const levels = audibleLevels(mix);

  const on = stems.filter((_, i) => levels[i] > 0).map((s) => s.label);
  const off = stems.filter((_, i) => levels[i] === 0).map((s) => s.label);
  let suggestedName = t("mixName");
  if (off.length > 0) {
    suggestedName =
      off.length <= on.length ? t("mixWithout", { names: off.join(", ") }) : t("mixOnly", { names: on.join(", ") });
  }

  async function save() {
    if (what === "mix" && on.length === 0) {
      setStatus({ text: t("allMuted"), failed: true });
      return;
    }
    setBusy(true);
    setStatus(null);
    let encoder: ReturnType<typeof createMp3Encoder> | null = null;
    const encode = async (audio: PcmAudio, gain: number) => {
      if (format === "wav") return encodeWav(audio, gain);
      encoder ??= createMp3Encoder();
      return encoder.encode(audio, MIX_BITRATES[audio.channels.length === 1 ? "mono" : "stereo"], { gain });
    };
    const mixFile = async () => {
      const audio = mixTracks(source.buffers, levels, { lead: source.lead, durationSec: source.durationSec, mono });
      return encode(audio, headroomGain(audio));
    };
    const stemFile = async (id: string) => {
      const response = await fetch(`/api/stems/${id}/download`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (format === "mp3") return response.blob();
      const { sampleRate } = source.buffers[0];
      const buffer = await new OfflineAudioContext(2, 1, sampleRate).decodeAudioData(await response.arrayBuffer());
      return encodeWav(mixTracks([buffer], [1], { lead: source.lead, durationSec: source.durationSec, mono: false }));
    };
    // Ein gemeinsamer Faktor, damit die Spuren zusammen weiterhin den Song ergeben.
    let commonGain: number | null = null;
    const separatedFile = async (index: number) => {
      const track = (buffer: AudioBuffer) =>
        mixTracks([buffer], [1], { lead: source.lead, durationSec: source.durationSec, mono: false });
      commonGain ??= Math.min(...source.buffers.map((buffer) => headroomGain(track(buffer))));
      return encode(track(source.buffers[index]), commonGain);
    };
    const files =
      what === "mix"
        ? [{ name: ownName.trim() || suggestedName, create: mixFile }]
        : stems.map((s, i) => ({ name: s.label, create: () => (separated ? separatedFile(i) : stemFile(s.id)) }));
    const named = files.map((f) => ({ ...f, name: `${cleanName(`${title} - ${f.name}`)}.${format}` }));

    try {
      const folder = target === "folder" ? await openStemsFolder() : null;
      if (folder) {
        const taken: string[] = [];
        for (const { name } of named) if (await existsIn(folder, name)) taken.push(name);
        if (taken.length > 0 && !confirm(t("overwrite", { names: taken.join("\n") }))) return;
      }
      for (const [i, { name, create }] of named.entries()) {
        setStatus({ text: t("saving", { current: i + 1, total: named.length }) });
        await paint();
        const blob = await create();
        if (folder) await writeTo(folder, name, blob);
        else await saveAsDownload(name, blob);
      }
      setStatus({ text: t(folder ? "savedInFolder" : "savedInDownloads", { count: named.length }) });
    } catch (error) {
      const cancelled = (error as DOMException).name === "AbortError";
      setStatus(cancelled ? null : { text: t("failed"), failed: true });
    } finally {
      (encoder as ReturnType<typeof createMp3Encoder> | null)?.close();
      setBusy(false);
    }
  }

  return (
    <details className="rounded-lg border border-border">
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-foreground">{t("title")}</summary>
      <div className="space-y-3 border-t border-border p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="stem-what">{t("what")}</Label>
            <Select id="stem-what" value={what} onChange={(e) => setWhat(e.target.value as typeof what)}>
              <option value="mix">{t("currentMix")}</option>
              <option value="stems">{t("allStems", { count: stems.length })}</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="stem-format">{t("format")}</Label>
            <Select id="stem-format" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
              <option value="mp3">MP3</option>
              <option value="wav">WAV</option>
            </Select>
          </div>
          {canPickFolder && (
            <div>
              <Label htmlFor="stem-target">{t("target")}</Label>
              <Select id="stem-target" value={target} onChange={(e) => setTarget(e.target.value as typeof target)}>
                <option value="folder">{t("targetFolder")}</option>
                <option value="downloads">{t("targetDownloads")}</option>
              </Select>
            </div>
          )}
          {what === "mix" && (
            <>
              <div>
                <Label htmlFor="stem-channels">{t("channels")}</Label>
                <Select
                  id="stem-channels"
                  value={mono ? "mono" : "stereo"}
                  disabled={source.mono}
                  onChange={(e) => setChannels(e.target.value as typeof channels)}
                >
                  <option value="stereo">Stereo</option>
                  <option value="mono">Mono</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="stem-mix-name">{t("name")}</Label>
                <Input
                  id="stem-mix-name"
                  value={ownName}
                  maxLength={80}
                  placeholder={suggestedName}
                  onChange={(e) => setOwnName(e.target.value)}
                />
              </div>
            </>
          )}
        </div>
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted">
          {what === "mix" && !separated && <li>{t("originalTempo")}</li>}
          {what === "mix" && source.mono && <li>{t("monoOnly")}</li>}
          {format === "wav" && !separated && <li>{t("wavQuality")}</li>}
          {target === "folder" && <li>{t("folderHint")}</li>}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
            <Download className="h-4 w-4" />
            {t("save")}
          </Button>
          {status && (
            <p role="status" className={`text-sm ${status.failed ? "text-danger" : "text-muted"}`}>
              {status.text}
            </p>
          )}
        </div>
      </div>
    </details>
  );
}
