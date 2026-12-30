type Job = { resolve: (blob: Blob) => void; reject: (error: Error) => void };
export type PcmAudio = {
  /** Ein oder zwei Kanaele. */
  channels: Float32Array[];
  sampleRate: number;
};

/** Wandelt im Hintergrund in MP3 um. Nach Gebrauch mit close() beenden. */
export function createMp3Encoder() {
  const worker = new Worker("/workers/mp3-encoder.js");
  const jobs = new Map<number, Job>();
  let nextId = 0;
  let closed = false;

  function rejectAll(reason: string) {
    for (const job of jobs.values()) job.reject(new Error(reason));
    jobs.clear();
  }

  worker.onmessage = ({ data }: MessageEvent<{ id: number; blob?: Blob; error?: string }>) => {
    const job = jobs.get(data.id);
    jobs.delete(data.id);
    if (data.blob) job?.resolve(data.blob);
    else job?.reject(new Error(data.error));
  };
  worker.onerror = (event) => {
    event.preventDefault();
    rejectAll(event.message || "MP3");
  };

  return {
    /** "length": Laenge in Samples, kuerzere Kanaele werden mit Stille aufgefuellt. */
    encode({ channels, sampleRate }: PcmAudio, bitrate: number, { gain = 1, length = channels[0].length } = {}) {
      return new Promise<Blob>((resolve, reject) => {
        // Ein beendeter Worker antwortet nie mehr.
        if (closed) return reject(new Error("closed"));
        const id = nextId++;
        jobs.set(id, { resolve, reject });
        worker.postMessage({ id, channels, sampleRate, bitrate, gain, length });
      });
    },
    /** Bricht auch laufende Umwandlungen ab. */
    close() {
      closed = true;
      worker.terminate();
      rejectAll("closed");
    },
  };
}
