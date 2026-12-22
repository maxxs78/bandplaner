"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { BellOff, BellRing, Send, Smartphone, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useInstallPrompt } from "@/components/install-prompt";
import {
  isPushDeviceAction,
  removePushDeviceAction,
  sendTestPushAction,
  subscribePushAction,
  unsubscribePushAction,
} from "@/app/(app)/profile/push-actions";

type Platform = "ios" | "android" | "mac" | "desktop";
type Environment = {
  secure: boolean;
  standalone: boolean;
  platform: Platform;
  isTouchMac: boolean;
  pushSupported: boolean;
};

let environment: Environment | null = null;

function readEnvironment(): Environment {
  if (environment) return environment;
  const ua = navigator.userAgent;
  // iPadOS gibt sich als Mac aus, hat aber einen Touchscreen.
  const isTouchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua);
  environment = {
    secure: window.isSecureContext,
    standalone:
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    platform:
      isTouchMac || /iPhone|iPad|iPod/.test(ua)
        ? "ios"
        : /Android/.test(ua)
          ? "android"
          : /Macintosh/.test(ua) && isSafari
            ? "mac"
            : "desktop",
    isTouchMac,
    pushSupported: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
  };
  return environment;
}

const noSubscription = () => () => {};

function toKeyBytes(base64Url: string) {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  // Nicht serviceWorker.ready: Das wartet ohne registrierten Worker ewig.
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function createSubscription(publicKey: string) {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: toKeyBytes(publicKey) };
  try {
    return await pushManager.subscribe(options);
  } catch (error) {
    // Alte Anmeldung mit anderem Server-Schluessel (z. B. nach Neuinstallation).
    const old = await pushManager.getSubscription();
    if (!old) throw error;
    await old.unsubscribe();
    return pushManager.subscribe(options);
  }
}

export type PushDevice = { id: string; label: string; addedAt: string };

/**
 * "App einrichten" im eigenen Profil: Installation als Web-App und
 * Push-Benachrichtigungen. Beides gilt nur fuer das gerade benutzte Geraet.
 */
export function AppSetup({
  installEnabled,
  pushPublicKey,
  devices,
}: {
  installEnabled: boolean;
  /** null, wenn Push auf dem Server abgeschaltet ist. */
  pushPublicKey: string | null;
  devices: PushDevice[];
}) {
  const t = useTranslations("appSetup");
  const env = useSyncExternalStore(noSubscription, readEnvironment, () => null);
  if (!env) return <p className="text-sm text-muted">{t("checking")}</p>;

  if (!env.secure) return <p className="text-sm text-warning">{t("needsHttps")}</p>;
  return (
    <div className="space-y-5">
      {installEnabled && <InstallSection env={env} />}
      {pushPublicKey && <PushSection env={env} publicKey={pushPublicKey} devices={devices} />}
    </div>
  );
}

function InstallSection({ env }: { env: Environment }) {
  const t = useTranslations("appSetup");
  const { event, clear } = useInstallPrompt();
  const [showSteps, setShowSteps] = useState(false);

  async function install() {
    if (!event) {
      setShowSteps((shown) => !shown);
      return;
    }
    await event.prompt();
    await event.userChoice;
    // Der Browser erlaubt den Aufruf nur einmal; danach hilft die Anleitung.
    clear();
  }

  return (
    <section>
      <h3 className="text-sm font-medium text-foreground">{t("installTitle")}</h3>
      {env.standalone ? (
        <p className="mt-1 text-sm text-success">{t("installed")}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">{t("installHint")}</p>
          <Button type="button" className="mt-3" onClick={install} aria-expanded={event ? undefined : showSteps}>
            <Smartphone className="h-4 w-4" />
            {t("installButton")}
          </Button>
          {showSteps && !event && (
            <p className="mt-3 rounded-lg bg-surface-muted p-3 text-sm text-foreground">{t(`steps.${env.platform}`)}</p>
          )}
        </>
      )}
    </section>
  );
}

function PushSection({ env, publicKey, devices }: { env: Environment; publicKey: string; devices: PushDevice[] }) {
  const t = useTranslations("appSetup");
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  // devices als Abhaengigkeit: Wird dieses Geraet in der Liste entfernt, stimmt der Stand wieder.
  useEffect(() => {
    if (!env.pushSupported) return;
    let cancelled = false;
    (async () => {
      const subscription = await currentSubscription();
      const known = subscription !== null && (await isPushDeviceAction(subscription.endpoint));
      if (!cancelled) setActive(known);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [env.pushSupported, devices]);

  const fail = (key: "pushDenied" | "pushFailed" | "testFailed") => setMessage({ text: t(key), error: true });

  function enable() {
    setMessage(null);
    startTransition(async () => {
      try {
        if ((await Notification.requestPermission()) !== "granted") return fail("pushDenied");
        const { endpoint, keys } = (await createSubscription(publicKey)).toJSON();
        const result = await subscribePushAction({
          endpoint: endpoint ?? "",
          p256dh: keys?.p256dh ?? "",
          auth: keys?.auth ?? "",
          isTouchMac: env.isTouchMac,
        });
        if (!result.ok) return fail("pushFailed");
        setActive(true);
        setMessage({ text: t("pushEnabled"), error: false });
      } catch {
        fail("pushFailed");
      }
    });
  }

  function disable() {
    setMessage(null);
    startTransition(async () => {
      try {
        const subscription = await currentSubscription();
        if (subscription) {
          await unsubscribePushAction(subscription.endpoint);
          await subscription.unsubscribe();
        }
        setActive(false);
      } catch {
        fail("pushFailed");
      }
    });
  }

  function sendTest() {
    setMessage(null);
    startTransition(async () => {
      try {
        const subscription = await currentSubscription();
        const result = subscription ? await sendTestPushAction(subscription.endpoint) : { ok: false };
        if (result.ok) setMessage({ text: t("testSent"), error: false });
        else fail("testFailed");
      } catch {
        fail("testFailed");
      }
    });
  }

  return (
    <section>
      <h3 className="text-sm font-medium text-foreground">{t("pushTitle")}</h3>
      {!env.pushSupported ? (
        <p className="mt-1 text-sm text-muted">
          {t(env.platform === "ios" && !env.standalone ? "pushNeedsInstall" : "pushUnsupported")}
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">{t(active ? "pushActive" : "pushHint")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {active ? (
              <>
                <Button type="button" variant="secondary" onClick={sendTest} disabled={pending}>
                  <Send className="h-4 w-4" />
                  {t("testButton")}
                </Button>
                <Button type="button" variant="secondary" onClick={disable} disabled={pending}>
                  <BellOff className="h-4 w-4" />
                  {t("pushDisable")}
                </Button>
              </>
            ) : (
              <Button type="button" onClick={enable} disabled={pending}>
                <BellRing className="h-4 w-4" />
                {t("pushEnable")}
              </Button>
            )}
          </div>
        </>
      )}
      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={`mt-2 text-sm ${message.error ? "text-danger" : "text-success"}`}
        >
          {message.text}
        </p>
      )}
      {devices.length > 0 && (
        <div className="mt-4">
          <p className="text-xs text-muted">{t("devicesTitle")}</p>
          <ul className="mt-1 divide-y divide-border">
            {devices.map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                <span className="text-foreground">
                  {device.label} <span className="text-xs text-muted">{device.addedAt}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => startTransition(async () => void (await removePushDeviceAction(device.id)))}
                  aria-label={t("deviceRemove", { device: device.label })}
                  title={t("deviceRemove", { device: device.label })}
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
