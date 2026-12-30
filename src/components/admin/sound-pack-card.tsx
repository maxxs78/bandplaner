"use client";

import { useEffect, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  deleteSoundPackAction,
  downloadSoundPackAction,
  getSoundPackStatusAction,
} from "@/app/(app)/admin/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/input";
import type { SoundPackStatus } from "@/lib/sound-pack";

const POLL_MS = 1000;

/** Klangpaket "Hohe Qualitaet" auf den Server laden oder dort loeschen. Wirkt sofort, ohne "Speichern". */
export function SoundPackCard({ initial }: { initial: SoundPackStatus }) {
  const t = useTranslations("admin.soundPack");
  const [status, setStatus] = useState(initial);
  const [pending, setPending] = useState(false);
  const [requestFailed, setRequestFailed] = useState(false);
  const loading = status.percent !== null;

  useEffect(() => {
    if (!loading) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await getSoundPackStatusAction();
        if (active) setStatus(next);
      } catch {
        // Kurz nicht erreichbar - der Server laedt weiter.
      }
      if (active) timer = setTimeout(poll, POLL_MS);
    };
    timer = setTimeout(poll, POLL_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loading]);

  async function run(action: () => Promise<SoundPackStatus>) {
    setPending(true);
    setRequestFailed(false);
    try {
      setStatus(await action());
    } catch {
      setRequestFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <h2 className="text-lg font-semibold text-foreground">{t("title")}</h2>
      <p className="mt-1 text-sm text-muted">{t("hint")}</p>
      <Card className="mt-4 space-y-3">
        <p role="status" className="text-sm text-foreground">
          {loading ? t("loading", { percent: status.percent! }) : t(status.installed ? "installed" : "missing")}
        </p>
        {loading && <progress value={status.percent!} max={100} aria-hidden className="h-2 w-full accent-primary" />}
        {!loading && !status.installed && (
          <>
            {(status.failed || requestFailed) && <FieldError>{t("failed")}</FieldError>}
            <Button type="button" variant="secondary" disabled={pending} onClick={() => run(downloadSoundPackAction)}>
              <Download className="h-4 w-4" />
              {t("download")}
            </Button>
            <p className="text-xs text-muted">{t("source")}</p>
          </>
        )}
        {!loading && status.installed && (
          <>
            {requestFailed && <FieldError>{t("deleteFailed")}</FieldError>}
            <Button type="button" variant="ghost" disabled={pending} onClick={() => run(deleteSoundPackAction)}>
              <Trash2 className="h-4 w-4" />
              {t("delete")}
            </Button>
          </>
        )}
      </Card>
    </section>
  );
}
