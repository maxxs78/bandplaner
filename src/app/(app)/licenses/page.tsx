import { getTranslations } from "next-intl/server";
import { ModelLicenseNote } from "@/components/stems/model-license-note";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/access";
import { getLicenses, type LicensedPackage } from "@/lib/licenses";
import { VOICE_IDS, VOICES, voicePage } from "@/lib/speech/voices";
import { STEM_MODEL_IDS, STEM_MODELS } from "@/lib/stem-models";
import packageJson from "../../../../package.json";

const linkClass = "text-primary hover:underline";

/** Verwendete Pakete und Lizenzen, erreichbar ueber den Info-Button im Kopfbereich. */
export default async function LicensesPage() {
  await requireUser();
  const t = await getTranslations("licenses");
  const { featured, score, others } = await getLicenses();
  const groups = [
    { title: t("scoreTitle"), entries: score },
    { title: t("featuredTitle"), entries: featured },
  ].filter((group) => group.entries.length > 0);
  const repositoryUrl = packageJson.homepage.replace(/#.*$/, "");

  function details(pkg: LicensedPackage) {
    return (
      <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
        <span>{pkg.license}</span>
        {pkg.author && <span>{pkg.author}</span>}
        <a href={pkg.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {t("source")}
        </a>
        {pkg.textFile && (
          <a href={/^(\/|https:)/.test(pkg.textFile) ? pkg.textFile : `/vendor/licenses/${pkg.textFile}`} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {t("licenseText")}
          </a>
        )}
        {pkg.noticesFile && (
          <a href={pkg.noticesFile} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {t("thirdPartyNotices")}
          </a>
        )}
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("intro")}</p>
      </div>

      <Card>
        <h2 className="font-semibold text-foreground">Bandplaner {packageJson.version}</h2>
        <p className="mt-1 text-sm text-muted">{t("appLicense")}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <a href={repositoryUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {t("source")}
          </a>
          <a
            href={`${repositoryUrl}/blob/main/LICENSE`}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {t("licenseText")}
          </a>
        </p>
      </Card>

      {groups.map(({ title, entries }) => (
        <Card key={title}>
          <h2 className="font-semibold text-foreground">{title}</h2>
          <ul className="mt-2 divide-y divide-border">
            {entries.map(({ key, pkg }) => (
              <li key={key} className="py-2.5">
                <p className="break-words text-sm font-medium text-foreground">
                  {pkg.name} {pkg.version && <span className="font-normal text-muted">{pkg.version}</span>}
                </p>
                <p className="text-sm text-muted">{t(`purposes.${key}`)}</p>
                {details(pkg)}
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <Card>
        <h2 className="font-semibold text-foreground">{t("notIncludedTitle")}</h2>
        <p className="mt-1 text-sm text-muted">
          <ModelLicenseNote />
        </p>
        <ul className="mt-2 divide-y divide-border">
          {STEM_MODEL_IDS.map((id) => (
            <li key={id} className="flex flex-wrap gap-x-3 py-2 text-sm text-foreground">
              {id}
              <a href={STEM_MODELS[id].page} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {t("source")}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">{t("voicesHint")}</p>
        <ul className="mt-2 divide-y divide-border">
          {VOICE_IDS.map((id) => (
            <li key={id} className="flex flex-wrap gap-x-3 py-2 text-sm text-foreground">
              Piper: {VOICES[id].name}
              {VOICES[id].originalName && ` (${VOICES[id].originalName})`}
              <span className="text-muted">{VOICES[id].license}</span>
              <a href={voicePage(id)} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {t("source")}
              </a>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h2 className="font-semibold text-foreground">{t("othersTitle")}</h2>
        {others.length === 0 ? (
          <p className="mt-1 text-sm text-muted">{t("listMissing")}</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">{t("othersHint")}</p>
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-foreground">
                {t("showOthers", { count: others.length })}
              </summary>
              <ul className="mt-2 divide-y divide-border">
                {others.map((pkg) => (
                  <li key={`${pkg.name}@${pkg.version}`} className="py-2">
                    <p className="break-words text-sm text-foreground">
                      {pkg.name} <span className="text-muted">{pkg.version}</span>
                    </p>
                    {details(pkg)}
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </Card>
    </div>
  );
}
