import React from 'react';

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#071A2B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-600">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isTableSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

export function OfferLetterMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let tableRows: string[][] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="my-2 list-disc space-y-1 pl-5 text-slate-700">
        {listItems.map((li, i) => (
          <li key={i}>{renderInlineBold(li)}</li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  const flushTable = (keyPrefix: string) => {
    if (tableRows.length === 0) return;
    const cleanRows = tableRows.filter((r) => !isTableSeparatorRow(r));
    if (cleanRows.length > 0) {
      const [head, ...body] = cleanRows;
      blocks.push(
        <div
          key={`${keyPrefix}-tbl`}
          className="my-3 overflow-x-auto rounded-lg border border-slate-300"
        >
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0C3A5E] text-white">
              <tr>
                {head.map((cell, ci) => (
                  <th key={ci} className="px-3 py-2 font-semibold">
                    {renderInlineBold(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {body.map((row, ri) => (
                <tr key={ri} className={ri % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-slate-700">
                      {renderInlineBold(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    }
    tableRows = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushList(`b-${idx}`);
      flushTable(`b-${idx}`);
      return;
    }

    if (line.startsWith('|') && line.endsWith('|')) {
      flushList(`b-${idx}`);
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      tableRows.push(cells);
      return;
    }

    flushTable(`b-${idx}`);

    if (line.startsWith('### ')) {
      flushList(`b-${idx}`);
      blocks.push(
        <h4 key={idx} className="mt-4 font-display text-sm font-bold text-[#0C3A5E]">
          {renderInlineBold(line.slice(4))}
        </h4>,
      );
    } else if (line.startsWith('## ')) {
      flushList(`b-${idx}`);
      blocks.push(
        <h3 key={idx} className="mt-5 font-display text-sm font-extrabold uppercase text-[#071A2B]">
          {renderInlineBold(line.slice(3))}
        </h3>,
      );
    } else if (line.startsWith('# ')) {
      flushList(`b-${idx}`);
      blocks.push(
        <h2 key={idx} className="mt-2 font-display text-lg font-extrabold uppercase text-[#071A2B]">
          {renderInlineBold(line.slice(2))}
        </h2>,
      );
    } else if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
    } else {
      flushList(`b-${idx}`);
      blocks.push(
        <p key={idx} className="my-1.5 text-slate-700">
          {renderInlineBold(line)}
        </p>,
      );
    }
  });

  flushList('end');
  flushTable('end');
  return <div className="space-y-1 text-[13.5px] leading-relaxed">{blocks}</div>;
}
