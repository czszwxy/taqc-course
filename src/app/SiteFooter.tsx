import { DEVELOPER_URL, copyrightYears } from '../site';
import { useT } from '../i18n';

/** Copyright and developer credit at the end of every page that scrolls (task pages fill the window and have none). */
export function SiteFooter() {
  const t = useT();
  return (
    <footer className="shrink-0 px-4 py-4 text-center text-xs text-faint [overflow-wrap:anywhere]">
      {t.footer.copyright(copyrightYears())} · {t.footer.madeAt}{' '}
      <a href={DEVELOPER_URL} target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-muted">
        {t.footer.madeAtLink}
      </a>
    </footer>
  );
}
