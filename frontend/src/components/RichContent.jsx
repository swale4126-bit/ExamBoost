import katex from 'katex';
import { AlertTriangle, BookMarked, CheckCircle2, Info, Lightbulb, Sparkles } from 'lucide-react';

function renderMathSegments(str) {
  if (!str) return null;
  // Split display math \[...\] and inline math \(...\)
  const tokenRegex = /(\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g;
  const parts = String(str).split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('\\[') && part.endsWith('\\]')) {
      const expr = part.slice(2, -2).trim();
      const html = katex.renderToString(expr, { displayMode: true, throwOnError: false });
      return (
        <div
          key={idx}
          className="my-3 py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 overflow-x-auto text-center"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    if (part.startsWith('\\(') && part.endsWith('\\)')) {
      const expr = part.slice(2, -2).trim();
      const html = katex.renderToString(expr, { displayMode: false, throwOnError: false });
      return <span key={idx} className="inline-block align-middle px-0.5" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    return <span key={idx}>{part}</span>;
  });
}

function parseMarkdownTableBlock(lines) {
  if (lines.length < 2) return null;
  const parseRow = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim().replace(/\\\|/g, '|'));
  const headers = parseRow(lines[0]);
  const sep = lines[1].trim();
  if (!/^[\s|:-]+$/.test(sep)) return null;
  const rows = lines.slice(2).map(parseRow);
  return { headers, rows };
}

export function MathText({ text, className = '' }) {
  if (!text) return null;
  const raw = String(text);

  // Split paragraphs while grouping consecutive markdown table lines
  const paragraphs = raw.split(/\n{2,}/);
  return (
    <div className={`space-y-2.5 ${className}`}>
      {paragraphs.map((chunk, pIdx) => {
        const lines = chunk.split('\n').map((l) => l.trimEnd());
        if (lines.length >= 2 && lines[0].trim().startsWith('|') && lines[1].trim().startsWith('|')) {
          const tbl = parseMarkdownTableBlock(lines);
          if (tbl) {
            return (
              <div key={pIdx} className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 my-2">
                <table className="min-w-full text-xs sm:text-sm text-left">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    <tr>
                      {tbl.headers.map((h, i) => (
                        <th key={i} className="px-3.5 py-2.5 font-bold border-b border-slate-200 dark:border-slate-700">
                          {renderMathSegments(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {tbl.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3.5 py-2 text-slate-700 dark:text-slate-300 align-top">
                            {renderMathSegments(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
        }
        return (
          <div key={pIdx} className="whitespace-pre-line leading-relaxed">
            {renderMathSegments(chunk)}
          </div>
        );
      })}
    </div>
  );
}

function detectSectionTone(title = '') {
  const t = String(title).toLowerCase();
  if (/(key points|remember|summary|takeaway|quick revision|essential|core)/.test(t)) return 'points';
  if (/(misconception|pitfall|common error|mistake|trap|caution)/.test(t)) return 'misconception';
  if (/(example|real-life|application|case|scenario)/.test(t)) return 'application';
  if (/(relationship|connection|link|inter-)/.test(t)) return 'relationship';
  return 'default';
}

const SECTION_CARD_STYLE = {
  points: {
    wrap: 'p-4 sm:p-5 rounded-2xl bg-violet-50/80 dark:bg-violet-950/25 border border-violet-200/80 dark:border-violet-900/60',
    iconCls: 'text-violet-600 dark:text-violet-400',
    badge: 'bg-gradient-to-b from-violet-600 to-indigo-600',
  },
  misconception: {
    wrap: 'p-4 sm:p-5 rounded-2xl bg-rose-50/80 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/60',
    iconCls: 'text-rose-600 dark:text-rose-400',
    badge: 'bg-gradient-to-b from-rose-500 to-amber-500',
  },
  application: {
    wrap: 'p-4 sm:p-5 rounded-2xl bg-emerald-50/75 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/60',
    iconCls: 'text-emerald-600 dark:text-emerald-400',
    badge: 'bg-gradient-to-b from-emerald-500 to-teal-600',
  },
  relationship: {
    wrap: 'p-4 sm:p-5 rounded-2xl bg-sky-50/80 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-900/60',
    iconCls: 'text-sky-600 dark:text-sky-400',
    badge: 'bg-gradient-to-b from-sky-500 to-blue-600',
  },
  default: {
    wrap: '',
    iconCls: 'text-blue-500',
    badge: 'bg-gradient-to-b from-blue-600 to-indigo-600',
  },
};

export function RevisionBlocksRenderer({ blocks = [] }) {
  if (!Array.isArray(blocks) || blocks.length === 0) return null;

  let currentTone = 'default';

  return (
    <div className="space-y-4">
      {blocks.map((block, idx) => {
        if (block.type === 'subheading') {
          currentTone = detectSectionTone(block.content);
          const style = SECTION_CARD_STYLE[currentTone];
          return (
            <h3
              key={idx}
              className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white pt-4 pb-1.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5"
            >
              <span className={`w-1.5 h-5 rounded-full ${style.badge} shrink-0`} />
              <span>{block.content}</span>
            </h3>
          );
        }

        if (block.type === 'definition') {
          return (
            <div
              key={idx}
              className="p-4 sm:p-5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border-l-4 border-blue-600 border-y border-r border-blue-100 dark:border-blue-900/60"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-300 mb-1.5">
                <BookMarked className="w-4 h-4" />
                <span>{block.label || 'Definition'}</span>
              </div>
              <div className="text-sm sm:text-[15px] text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
                {renderMathSegments(block.content)}
              </div>
            </div>
          );
        }

        if (block.type === 'example') {
          return (
            <div
              key={idx}
              className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border-l-4 border-emerald-500 border-y border-r border-emerald-100 dark:border-emerald-900/50"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-1">
                <Sparkles className="w-4 h-4" />
                <span>{block.label || 'Example'}</span>
              </div>
              <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {renderMathSegments(block.content)}
              </div>
            </div>
          );
        }

        if (block.type === 'callout') {
          return (
            <div
              key={idx}
              className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border-l-4 border-amber-500 border-y border-r border-amber-200/70 dark:border-amber-900/50"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-1">
                <Lightbulb className="w-4 h-4" />
                <span>{block.label || 'Key Insight'}</span>
              </div>
              <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {renderMathSegments(block.content)}
              </div>
            </div>
          );
        }

        if (block.type === 'formula') {
          const expr = String(block.content || '').replace(/^\\\[|\\\]$/g, '').replace(/^\$\$|\$\$$/g, '').trim();
          const html = katex.renderToString(expr, { displayMode: true, throwOnError: false });
          return (
            <div
              key={idx}
              className="my-2 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 overflow-x-auto text-center"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        if (block.type === 'table') {
          const headers = block.headers || [];
          const rows = block.rows || [];
          return (
            <div
              key={idx}
              className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm my-3"
            >
              <table className="min-w-full text-xs sm:text-sm text-left">
                <thead className="bg-gradient-to-r from-slate-100 to-blue-50/60 dark:from-slate-800 dark:to-slate-800/90 text-slate-800 dark:text-slate-100">
                  <tr>
                    {headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-4 py-3 font-bold border-b border-slate-200 dark:border-slate-700 whitespace-nowrap sm:whitespace-normal"
                      >
                        {renderMathSegments(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {rows.map((r, rIdx) => (
                    <tr
                      key={rIdx}
                      className={
                        rIdx % 2 === 1
                          ? 'bg-slate-50/50 dark:bg-slate-800/30 hover:bg-blue-50/30 dark:hover:bg-slate-800/60'
                          : 'hover:bg-blue-50/30 dark:hover:bg-slate-800/60'
                      }
                    >
                      {r.map((cell, cIdx) => (
                        <td key={cIdx} className="px-4 py-3 text-slate-700 dark:text-slate-300 align-top whitespace-pre-line">
                          {renderMathSegments(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'list') {
          const toneStyle = SECTION_CARD_STYLE[currentTone] || SECTION_CARD_STYLE.default;
          const ListIcon = currentTone === 'misconception' ? AlertTriangle : currentTone === 'application' ? Sparkles : CheckCircle2;
          return (
            <ul key={idx} className={`space-y-2.5 ${toneStyle.wrap || 'pl-1'}`}>
              {(block.items || []).map((item, lIdx) => (
                <li
                  key={lIdx}
                  className="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-800 dark:text-slate-100 leading-relaxed"
                >
                  <ListIcon className={`w-4 h-4 ${toneStyle.iconCls} shrink-0 mt-1`} />
                  <span>{renderMathSegments(item)}</span>
                </li>
              ))}
            </ul>
          );
        }

        // Default paragraph
        const paraTone = SECTION_CARD_STYLE[currentTone];
        return (
          <div
            key={idx}
            className={`text-sm sm:text-[15.5px] text-slate-700 dark:text-slate-200 leading-7 ${
              currentTone !== 'default' ? paraTone.wrap : ''
            }`}
          >
            {renderMathSegments(block.content)}
          </div>
        );
      })}
    </div>
  );
}
