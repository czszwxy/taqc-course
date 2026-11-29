import { Link } from 'react-router-dom';
import { Icon } from '../components/icons';
import { useT } from '../i18n';

const ICON_SIZE = 48;

export function NotFound() {
  const t = useT();
  return (
    <div className="mx-auto max-w-xl px-5 py-20 text-center">
      <Icon name="search" size={ICON_SIZE} className="mx-auto text-pen" />
      <h1 className="mt-4 font-display text-2xl font-bold">{t.notFound.title}</h1>
      <p className="mt-2 text-muted">{t.notFound.text}</p>
      <Link to="/" className="btn btn-primary mt-6">
        {t.notFound.back}
      </Link>
    </div>
  );
}
