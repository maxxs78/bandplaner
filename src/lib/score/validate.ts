import path from "path";
import yauzl from "yauzl";

/** So viel vom Anfang einer Datei wird gelesen, um das Wurzelelement bzw. die Aufnahme zu finden. */
const HEAD_BYTES = 256 * 1024;

function decodeHead(bytes: Uint8Array) {
  const head = bytes.subarray(0, HEAD_BYTES);
  if (head[0] === 0xff && head[1] === 0xfe) return new TextDecoder("utf-16le").decode(head);
  if (head[0] === 0xfe && head[1] === 0xff) return new TextDecoder("utf-16be").decode(head);
  return new TextDecoder().decode(head);
}

function isMusicXml(bytes: Uint8Array) {
  // Kommentare und DOCTYPE vor dem Wurzelelement duerfen nicht als Treffer zaehlen.
  const text = decodeHead(bytes).replace(/<!--[\s\S]*?-->/g, "");
  return /^[^<]*(?:<[?!][^>]*>[^<]*)*<score-(?:partwise|timewise)[\s>]/.test(text);
}

/** Durchsucht ein Archiv. `match` bekommt den Namen und eine Funktion, die nur den Anfang des Eintrags liest. */
function someZipEntry(
  buffer: Buffer,
  match: (name: string, readHead: () => Promise<Uint8Array>) => Promise<boolean>
): Promise<boolean> {
  return new Promise((resolve) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) return resolve(false);
      const readHead = (entry: yauzl.Entry) =>
        new Promise<Uint8Array>((done, fail) => {
          zip.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) return fail(streamError);
            const parts: Buffer[] = [];
            let size = 0;
            stream.on("data", (part: Buffer) => {
              parts.push(part);
              size += part.length;
              // Nie das ganze Archiv entpacken: es kann ein Vielfaches seiner Groesse enthalten.
              if (size >= HEAD_BYTES) {
                done(Buffer.concat(parts));
                stream.destroy();
              }
            });
            stream.on("end", () => done(Buffer.concat(parts)));
            stream.on("error", fail);
          });
        });
      zip.on("entry", (entry: yauzl.Entry) => {
        match(entry.fileName, () => readHead(entry)).then(
          (found) => (found ? resolve(true) : zip.readEntry()),
          () => resolve(false)
        );
      });
      zip.on("end", () => resolve(false));
      zip.on("error", () => resolve(false));
      zip.readEntry();
    });
  });
}

/**
 * Steckt in einer Guitar-Pro-Datei (.gp) eine Originalaufnahme? Gleiche Bedingung
 * wie beim Abspielen: Datei im Archiv vorhanden und Aufnahme eingeschaltet.
 */
export async function hasEmbeddedAudio(buffer: Buffer): Promise<boolean> {
  let asset = false;
  let enabled = false;
  return someZipEntry(buffer, async (name, readHead) => {
    if (/^Content\/Assets\/[^/]+$/.test(name)) asset = true;
    else if (name === "Content/score.gpif") {
      const track = /<BackingTrack>([\s\S]*?)<\/BackingTrack>/.exec(decodeHead(await readHead()))?.[1] ?? "";
      enabled = /<Enabled>true<\/Enabled>/.test(track) && /<Source>Local<\/Source>/.test(track);
    }
    return asset && enabled;
  });
}

/**
 * Prueft bei MusicXML und Capella, ob wirklich Noten enthalten sind: ".xml" und
 * die beiden Archivformate koennten sonst alles Moegliche sein. Andere Dateien
 * gelten als in Ordnung.
 */
export async function hasScoreContent(filename: string, buffer: Buffer): Promise<boolean> {
  switch (path.extname(filename).toLowerCase()) {
    case ".xml":
    case ".musicxml":
      return isMusicXml(buffer);
    case ".mxl":
      return someZipEntry(
        buffer,
        async (name, readHead) =>
          !name.startsWith("META-INF/") && /\.(musicxml|xml)$/i.test(name) && isMusicXml(await readHead())
      );
    case ".capx":
      return someZipEntry(buffer, async (name) => name.toLowerCase() === "score.xml");
    default:
      return true;
  }
}
