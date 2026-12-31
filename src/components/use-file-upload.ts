import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Schickt eine Datei an eine Upload-Adresse und meldet den Fortschritt. Server Actions
 * sind fuer grosse Dateien zu klein, und fetch meldet beim Hochladen keinen Fortschritt.
 */
export function useFileUpload(failedMessage: string) {
  const router = useRouter();
  /** In Prozent; null = nichts in Arbeit. */
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => () => requestRef.current?.abort(), []);

  function upload(url: string, file: File, headers: Record<string, string>, onDone: () => void) {
    const request = new XMLHttpRequest();
    requestRef.current = request;
    request.open("POST", url);
    request.setRequestHeader("x-filename", encodeURIComponent(file.name));
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = ({ loaded, total }) => setProgress(Math.floor((loaded / total) * 100));
    request.onload = () => {
      setProgress(null);
      let message: unknown;
      try {
        const answer = JSON.parse(request.responseText);
        if (answer.ok) {
          onDone();
          router.refresh();
          return;
        }
        message = answer.error;
      } catch {
        // Keine Antwort der Route, z. B. eine Fehlerseite des Proxys oder nach
        // abgelaufener Anmeldung die Login-Seite (ebenfalls Status 200).
      }
      setError(typeof message === "string" ? message : failedMessage);
    };
    request.onerror = () => {
      setProgress(null);
      setError(failedMessage);
    };
    setError(null);
    setProgress(0);
    request.send(file);
  }

  return { progress, error, setError, upload };
}
