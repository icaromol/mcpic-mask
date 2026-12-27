import { useTranslation } from "../i18n";
import { repository, sister } from "../links";

export function SiteFooter() {
  const { t } = useTranslation();

  return (
    <footer className="site-footer wrap">
      <nav aria-label="Links">
        <ul>
          <li>
            <a href={repository} rel="noopener">
              {t("landing.footer.github")}
            </a>
          </li>
          <li>
            <a href={sister} rel="noopener">
              {t("landing.footer.sister")}
            </a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
