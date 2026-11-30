// Alliance Map — Map settings → What's new tab: everything the Alliance Map adds to normal Wanderer.
// The list itself lives in ../allianceChangelog.ts.
import { useState } from 'react';
import { ALLIANCE_CHANGELOG } from '../allianceChangelog.ts';

// credit box (bug 106, 7 Nov 2026): the name orange, click = copy it, the rest green
const CREDIT_NAME = 'Vance-Zemke';
const CREDIT_ORANGE = '#ea8a1a';
const CREDIT_GREEN = '#22c55e';

export const WhatsNew = () => {
  const [copied, setCopied] = useState(false);

  const copyName = () => {
    try {
      void navigator.clipboard?.writeText(CREDIT_NAME);
    } catch (e) {
      /* no clipboard here: nothing to do */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="w-full h-full overflow-auto pr-2 text-sm">
      {/* the fork's name (8 Nov 2026) */}
      <h2 className="mb-2 text-lg font-bold text-amber-500">Ariadne, a fork of Wanderer</h2>
      <p className="mb-3 text-stone-400">Everything Ariadne adds to normal Wanderer. Newest first.</p>
      <p className="mb-4 rounded border border-stone-600 px-3 py-2" style={{ color: CREDIT_GREEN }}>
        This map started when I wanted to add Bubbles and &apos;eyes&apos; to the normal Wanderer, and the project
        snowballed from there. This could not have been possible without Wanderer being a) awesome and b) open source,
        so a huge thanks to the Wanderer team! Feel free to help the project by throwing isk at me in game :){' '}
        {/* bug 106 follow-up (7 Nov 2026): "- Vance-Zemke" never splits over two lines (it broke at the
            hyphen in a narrow window) */}
        <span className="whitespace-nowrap">-&nbsp;</span>
        <span
          role="button"
          tabIndex={0}
          className="font-bold cursor-pointer whitespace-nowrap"
          style={{ color: CREDIT_ORANGE }}
          data-al-tip="Copies my name"
          onClick={copyName}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') copyName();
          }}
        >
          {CREDIT_NAME}
        </span>
        {copied && <span className="ml-2 text-xs font-bold">Copied</span>}
      </p>
      {ALLIANCE_CHANGELOG.map(day => (
        <div key={day.date} className="mb-4">
          <div className="font-bold mb-1 border-b border-stone-600 pb-1">{day.date}</div>
          <table className="w-full border-collapse">
            <tbody>
              {day.changes.map(c => (
                <tr key={c.title} className="align-top border-b border-stone-700/50">
                  <td className="py-1 pr-3 font-semibold w-[22%] min-w-[110px]">{c.title}</td>
                  <td className="py-1">{c.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
};
