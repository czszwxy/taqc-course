import { memo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Link } from 'react-router-dom';

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> };
}

const CALLOUTS: Record<string, string> = { TIP: 'tip', NOTE: 'note', WARNING: 'warning', IMPORTANT: 'important', QA: 'qa' };

/*
 * The callout marker that starts a blockquote: matches "[!TIP] " and "[!WARNING]\n", rejects "[TIP]" and "[!] note".
 * https://regex101.com/?regex=%5E%5C%5B!(%5Cw%2B)%5C%5D%5B%20%5Ct%5D*%5Cn%3F
 */
const CALLOUT_MARKER = /^\[!(\w+)\][ \t]*\n?/;

/** A blockquote that starts with `[!TIP]` (etc.) as a callout without the marker, or the node unchanged. */
function asCallout(node: MdNode): MdNode {
  const [first, ...rest] = node.children ?? [];
  const [text, ...inline] = first?.type === 'paragraph' ? (first.children ?? []) : [];
  const m = text?.type === 'text' && text.value ? CALLOUT_MARKER.exec(text.value) : null;
  const kind = m ? CALLOUTS[m[1].toUpperCase()] : undefined;
  if (!m || !kind || !first || !text?.value) return node;
  const paragraph = { ...first, children: [{ ...text, value: text.value.slice(m[0].length) }, ...inline] };
  return { ...node, children: [paragraph, ...rest], data: { ...node.data, hProperties: { className: ['callout', `callout-${kind}`] } } };
}

/** Turns `> [!TIP] text` blockquotes into styled callouts; returns a new tree (remark uses a returned tree). */
function remarkCallouts() {
  const transform = (node: MdNode): MdNode => {
    const withChildren = node.children ? { ...node, children: node.children.map(transform) } : node;
    return withChildren.type === 'blockquote' ? asCallout(withChildren) : withChildren;
  };
  return (tree: MdNode) => transform(tree);
}

const components: Components = {
  a: ({ href, children }) => {
    if (href && href.startsWith('/')) return <Link to={href}>{children}</Link>;
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
};

// memo: a statement is parsed again only when its text changes, not on every re-render of its page (e.g. console lines).
export const Markdown = memo(function Markdown({ children, compact, className }: { children: string; compact?: boolean; className?: string }) {
  return (
    <div className={`prose-lesson ${compact ? 'prose-compact' : ''} ${className ?? ''}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkCallouts]} rehypePlugins={[rehypeHighlight]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
});

export function CodeBlock({ code, lang = 'ts' }: { code: string; lang?: string }) {
  return <Markdown compact>{'```' + lang + '\n' + code.trimEnd() + '\n```'}</Markdown>;
}
