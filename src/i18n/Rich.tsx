import type { ReactElement } from 'react';

/*
 * A **bold** or `code` piece inside a dictionary sentence: matches "**Check**" and "`print()`", rejects "*one*" and "a ` b".
 * https://regex101.com/?regex=(%5C*%5C*%5B%5E*%5D%2B%5C*%5C*%7C%60%5B%5E%60%5D%2B%60)&testString=Press%20**Check**%20to%20see%20%60print()%60
 */
const MARKS = /(\*\*[^*]+\*\*|`[^`]+`)/;
const BOLD_MARK = '**';
const CODE_MARK = '`';
const MARK_LENGTH = { bold: BOLD_MARK.length, code: CODE_MARK.length } as const;

/** Renders a translated sentence whose words in **…** are bold and in `…` are code, so markup can stay inside one string. */
export function Rich({ text }: { text: string }): ReactElement {
  return (
    <>
      {text.split(MARKS).map((part, i) => {
        if (part.startsWith(BOLD_MARK)) return <b key={i} className="text-fg">{part.slice(MARK_LENGTH.bold, -MARK_LENGTH.bold)}</b>;
        if (part.startsWith(CODE_MARK)) return <code key={i} className="font-mono">{part.slice(MARK_LENGTH.code, -MARK_LENGTH.code)}</code>;
        return part;
      })}
    </>
  );
}
