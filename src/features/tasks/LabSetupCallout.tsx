import type { LabStatus } from '../../../server/lab-types';
import { CodeBlock } from '../../components/Markdown';
import { Callout } from '../../components/ui';
import { IS_STATIC_SITE } from '../../site';
import { useT } from '../../i18n';

interface LabSetupCalloutProps {
  status: LabStatus;
  /** Which lab: its name goes into the title, and on the website its own message replaces the status message. */
  lab: 'playwright' | 'python';
  command: string;
  onRecheck: () => void;
}

/** Shown when a task needs the local lab (Playwright, the Python venv) and it is not ready, or on the website. */
export function LabSetupCallout({ status, lab, command, onRecheck }: LabSetupCalloutProps) {
  const t = useT();
  if (IS_STATIC_SITE) {
    return (
      <Callout tone="warn" title={t.tasks.onComputer}>
        <p className="text-sm">{lab === 'playwright' ? t.lab.playwrightSite : t.lab.pythonSite}</p>
        <p className="mt-2 text-sm">{t.tasks.takeDraft}</p>
      </Callout>
    );
  }
  return (
    <Callout tone="warn" title={t.tasks.setupTitle(t.lab[lab])}>
      <p className="text-sm">{status.message}</p>
      <p className="mt-2 text-sm">
        {t.tasks.terminalBefore}
        <b>{t.tasks.terminalOutside}</b>
        {t.tasks.terminalAfter}
      </p>
      <CodeBlock code={command} />
      <button className="btn btn-secondary btn-sm mt-2" onClick={onRecheck}>
        {t.tasks.checkAgain}
      </button>
    </Callout>
  );
}
