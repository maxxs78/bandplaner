/** Lautstaerkewerte je Sekunde fuer die Zeitleiste beim Synchronisieren. */
export const PEAKS_PER_SEC = 200;
/** Leiser gilt am Anfang und Ende als Stille. */
const SOUND_LEVEL = 0.06;

/**
 * Fuer die Wellenform liegt die ganze Aufnahme entpackt im Arbeitsspeicher.
 * Handys und Tablets beenden die Seite sonst; dort gilt deshalb weniger.
 */
export function canDecodeRecording(bytes: number) {
  const mobile = window.matchMedia("(pointer: coarse)").matches;
  return bytes <= (mobile ? 40 : 200) * 1024 * 1024;
}

/** Entpackt mit halber Abtastrate, fuer eine Wellenform reicht das. */
export function decodeRecording(data: ArrayBuffer) {
  return new OfflineAudioContext(1, 1, 22050).decodeAudioData(data);
}

/** Lautstaerkeverlauf von 0 bis 1, null bei reiner Stille. */
export function detailPeaks(buffer: AudioBuffer) {
  const step = buffer.sampleRate / PEAKS_PER_SEC;
  const peaks = new Float32Array(Math.ceil(buffer.length / step));
  for (let c = 0; c < Math.min(2, buffer.numberOfChannels); c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      const value = Math.abs(data[i]);
      const at = Math.floor(i / step);
      if (value > peaks[at]) peaks[at] = value;
    }
  }
  const max = peaks.reduce((a, b) => Math.max(a, b), 0);
  return max > 0 ? peaks.map((v) => v / max) : null;
}

/** Beginn und Ende des Tons in Millisekunden. */
export function soundRange(peaks: Float32Array) {
  const ms = 1000 / PEAKS_PER_SEC;
  return {
    from: peaks.findIndex((v) => v > SOUND_LEVEL) * ms,
    to: (peaks.findLastIndex((v) => v > SOUND_LEVEL) + 1) * ms,
  };
}

/** Browser spielen ein Video ohne lesbare Tonspur stillschweigend ab. Im Zweifel: Ton vorhanden. */
export function hasSound(media: HTMLMediaElement) {
  const { mozHasAudio, webkitAudioDecodedByteCount } = media as HTMLMediaElement & {
    mozHasAudio?: boolean;
    webkitAudioDecodedByteCount?: number;
  };
  if (mozHasAudio !== undefined) return mozHasAudio;
  if (webkitAudioDecodedByteCount !== undefined) return webkitAudioDecodedByteCount > 0;
  return true;
}

export function seekMedia(media: HTMLMediaElement, ms: number) {
  media.currentTime = Math.max(0, ms / 1000);
}
