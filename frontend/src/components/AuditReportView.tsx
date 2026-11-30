import React from 'react';

interface AuditReportViewProps {
  markdown: string;
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#172033]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px] text-[#172033]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export function extractCleanSummary(rawText: string): string {
  if (!rawText) return '';
  // Prefer explicit Conclusion line if the LLM returned a markdown table + conclusion
  const conclusionMatch = rawText.match(/\*{0,2}Conclusion:?\*{0,2}\s*(.+)/i);
  if (conclusionMatch && conclusionMatch[1]) {
    return conclusionMatch[1].replace(/\*{1,2}|`/g, '').trim();
  }
  // Otherwise strip markdown tables, pipes, headers, and extra whitespace
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('|') && !/^[-:|\s]+$/.test(l));
  const cleaned = lines.join(' ').replace(/\*{1,2}|`/g, '').replace(/^#+\s*/g, '').trim();
  return cleaned || rawText.replace(/\*{1,2}|`/g, '').trim();
}

export function AuditReportView({ markdown }: AuditReportViewProps) {
  const lines = markdown.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line || line === '---') {
      i++;
      continue;
    }

    if (line.startsWith('# ')) {
      blocks.push(
        <h3 key={i} className="text-sm font-semibold text-[#172033]">
          {line.slice(2).replace(/^📋\s*/, '')}
        </h3>
      );
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      blocks.push(
        <h4
          key={i}
          className="mt-4 border-b border-[#E2E8F0] pb-1 text-xs font-semibold uppercase tracking-wider text-[#64748B]"
        >
          {line.slice(3)}
        </h4>
      );
      i++;
      continue;
    }

    if (line.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={i}
          className="rounded-lg border-l-2 border-[#111827] bg-[#F8FAFC] px-3 py-2 text-xs text-[#172033]"
        >
          {renderInline(line.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    // Markdown table block
    if (line.startsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parsedRows = tableLines
        .filter((tl) => !/^\|[\s:|-]+\|$/.test(tl))
        .map((tl) =>
          tl
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim())
        );
      if (parsedRows.length > 0) {
        const [header, ...body] = parsedRows;
        blocks.push(
          <div key={`tbl-${i}`} className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                <tr>
                  {header.map((h, idx) => (
                    <th key={idx} className="px-3 py-2 font-semibold">
                      {renderInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {body.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#F8FAFC]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 text-[#172033]">
                        {renderInline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Bullet list block
    if (line.startsWith('- ')) {
      const listItems: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('- ')) {
        listItems.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="space-y-1.5 rounded-lg bg-[#F8FAFC] p-3 text-xs text-[#172033]">
          {listItems.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#111827]" />
              <span>{renderInline(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Regular paragraph
    blocks.push(
      <p key={i} className="text-xs leading-relaxed text-[#172033]">
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-2.5">{blocks}</div>;
}
