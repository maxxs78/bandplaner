import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { getAppSettings } from "@/lib/server-settings";

/**
 * Web-App-Manifest. Bewusst keine app/manifest.ts: Die wuerde immer verlinkt,
 * die Installation laesst sich aber im Admin-Bereich abschalten.
 */
export async function GET() {
  await connection();
  if (!(await getAppSettings()).pwaEnabled) return new Response(null, { status: 404 });

  const t = await getTranslations("common");
  return Response.json(
    {
      id: "/",
      name: t("appName"),
      short_name: t("appName"),
      description: t("appDescription"),
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#f7f6f9",
      theme_color: "#6d28d9",
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" } }
  );
}
