import { Fragment, type ReactNode } from "react";

/**
 * Minimaler Markdown-Renderer fuer GitHub-Versionshinweise: Ueberschriften,
 * Aufzaehlungen, Codebloecke, **fett**, *kursiv*, `code` und [Links](https://...).
 * Erzeugt ausschliesslich React-Elemente (kein dangerouslySetInnerHTML), Links
 * nur fuer http(s).
 */

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*([^*\s][^*]*)\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const key = `${keyPrefix}-${i++}`;
    if (match[2] !== undefined) {
      nodes.push(<strong key={key}>{match[2]}</strong>);
    } else if (match[3] !== undefined) {
      nodes.push(
        <code key={key} className="rounded bg-surface-muted px-1 py-0.5 font-mono text-xs">
          {match[3]}
        </code>
      );
    } else if (match[6] !== undefined) {
      nodes.push(<em key={key}>{match[6]}</em>);
    } else {
      nodes.push(
        <a key={key} href={match[5]} target="_blank" rel="noopener noreferrer" className="text-primary underline">
          {match[4]}
        </a>
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function ReleaseNotes({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let paragraph: string[] = [];
  let code: string[] | null = null;

  const flushList = () => {
    if (!list.length) return;
    const items = list;
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="list-disc space-y-1 pl-5">
        {items.map((item, i) => (
          <li key={i}>{renderInline(item, `li-${blocks.length}-${i}`)}</li>
        ))}
      </ul>
    );
    list = [];
  };
  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(<p key={`p-${blocks.length}`}>{renderInline(paragraph.join(" "), `p-${blocks.length}`)}</p>);
    paragraph = [];
  };

  for (const line of lines) {
    if (code) {
      if (line.trim().startsWith("```")) {
        blocks.push(
          <pre key={`pre-${blocks.length}`} className="overflow-x-auto rounded bg-surface-muted p-2 font-mono text-xs">
            {code.join("\n")}
          </pre>
        );
        code = null;
      } else {
        code.push(line);
      }
      continue;
    }
    if (line.trim().startsWith("```")) {
      flushList();
      flushParagraph();
      code = [];
      continue;
    }
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    const item = line.match(/^\s*[-*]\s+(.*)$/);
    if (heading) {
      flushList();
      flushParagraph();
      blocks.push(
        <p key={`h-${blocks.length}`} className="pt-1 font-semibold text-foreground">
          {renderInline(heading[1], `h-${blocks.length}`)}
        </p>
      );
    } else if (item) {
      flushParagraph();
      list.push(item[1]);
    } else if (!line.trim()) {
      flushList();
      flushParagraph();
    } else if (list.length && /^\s{2,}\S/.test(line)) {
      // Fortsetzungszeile eines Aufzaehlungspunkts
      list[list.length - 1] += " " + line.trim();
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  if (code) blocks.push(<pre key="pre-end" className="overflow-x-auto rounded bg-surface-muted p-2 font-mono text-xs">{code.join("\n")}</pre>);
  flushList();
  flushParagraph();

  return <div className="space-y-2 text-sm text-foreground">{blocks.map((b, i) => <Fragment key={i}>{b}</Fragment>)}</div>;
}
