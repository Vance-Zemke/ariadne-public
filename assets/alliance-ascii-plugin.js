// Alliance Map theme (27 Dec 2026): writes every character above plain ASCII in the built code as a \uXXXX escape.
// Chrome keeps the code text of app.js in memory; one curly quote or arrow anywhere makes it keep the WHOLE text at
// two bytes a character. With only plain ASCII it keeps one byte a character (about 7 MB less per tab).
// The code means exactly the same: \uXXXX inside a string, template or regex is the same character.
export const allianceAsciiOnly = () => ({
  name: 'alliance-ascii-only',
  // generateBundle runs after Vite's own last pass over the code (which writes the characters back)
  generateBundle(_options, bundle) {
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== 'chunk' || !/[^\x00-\x7e]/.test(chunk.code)) continue;
      let out = '';
      for (let i = 0; i < chunk.code.length; i++) {
        const n = chunk.code.charCodeAt(i);
        out += n > 0x7e ? '\\u' + n.toString(16).padStart(4, '0') : chunk.code[i];
      }
      chunk.code = out;
    }
  },
});
