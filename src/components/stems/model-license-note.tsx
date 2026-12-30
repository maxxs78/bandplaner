import { useTranslations } from "next-intl";
import { MODEL_LICENSE_URL } from "@/lib/stem-models";

/** Hinweis zu den Modelldaten, gleichlautend auf Trennseite, Lizenzseite und in den Einstellungen. */
export function ModelLicenseNote() {
  const t = useTranslations("stems.separate");
  return t.rich("licenseNote", {
    link: (text) => (
      <a href={MODEL_LICENSE_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
        {text}
      </a>
    ),
  });
}
