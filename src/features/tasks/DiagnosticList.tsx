import type { ReactElement } from 'react';
import type { CompileDiagnostic } from '../../runner/compiler';
import { TS_TIPS } from '../../runner/ts-tips';
import { useT } from '../../i18n';
import { TextIcon } from '../../components/icons';

/** TypeScript errors with their line, code and a beginner tip when there is one. */
export function DiagnosticList({ items }: { items: CompileDiagnostic[] }): ReactElement {
  const t = useT();
  return (
    <ul className="mt-2 space-y-2">
      {items.map((d) => (
        <li key={`${d.line}:${d.column}:${d.code}`} className="rounded-lg bg-sunken px-3 py-2 text-sm">
          <div className="font-mono text-xs text-bad">
            {d.line > 0 && t.web.at(d.line, d.column)}TS{d.code}
          </div>
          <div className="mt-0.5 whitespace-pre-wrap font-mono text-[13px]">{d.message}</div>
          {TS_TIPS[d.code] && <div className="mt-1 text-xs text-muted"><TextIcon name="hint" />{TS_TIPS[d.code]}</div>}
        </li>
      ))}
    </ul>
  );
}
