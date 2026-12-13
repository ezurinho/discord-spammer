(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_PRESETS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Short pieces in the style of messletters.com/es/text-art (Decorations,
  // Love, Various, Symbols) and messletters.com/es/big-text (block letters).
  // No kaomoji, no color emoji, and every line is 40 columns or fewer.
  const PRESETS = [
    { id: 'div-dot', name: 'dot line', category: 'Dividers', text: '.·:*¨¨* ≈☆≈ *¨¨*:·.' },
    { id: 'div-music', name: 'music line', category: 'Dividers', text: '.•♫•♬••♬•♫•.' },
    { id: 'div-spark', name: 'spark line', category: 'Dividers', text: '*°:⋆ₓₒ    ₓₒ⋆:°*' },
    { id: 'div-wave', name: 'wave line', category: 'Dividers', text: '.・゜゜・    ・゜゜・.' },
    { id: 'div-dash', name: 'dash line', category: 'Dividers', text: '⋆ ---––——––--- ⋆' },
    { id: 'div-cross', name: 'cross line', category: 'Dividers', text: '✧∭✧∭✧∰✧∭✧∭✧' },
    { id: 'div-thin', name: 'thin line', category: 'Dividers', text: '•·.·´¯`·.·••·.·´¯`·.·•' },
    { id: 'div-long', name: 'long line', category: 'Dividers', text: '»»-------------¤-------------««' },
    { id: 'div-star', name: 'star line', category: 'Dividers', text: '»»————-　★　————-««' },
    { id: 'div-heavy', name: 'heavy line', category: 'Dividers', text: '━━━━━━❰･❉･❱━━━━' },
    { id: 'frame-round', name: 'round frame', category: 'Frames', block: true, text: '╭────╮\n\n╰────╯' },
    { id: 'frame-double', name: 'double frame', category: 'Frames', block: true, text: '╔══════════╗\n\n╚══════════╝' },
    { id: 'frame-cut', name: 'cut frame', category: 'Frames', block: true, text: '┍━━━━━✁━━━━━┑\n\n┕━━━━━✃━━━━━┙' },
    { id: 'frame-star', name: 'star frame', category: 'Frames', block: true, text: '┍━━━━━★━━━━━┑\n\n┕━━━━━★━━━━━┙' },
    { id: 'frame-heart', name: 'heart frame', category: 'Frames', block: true, text: '╭── ♡ ──╮\n\n╰── ♡ ──╯' },
    { id: 'frame-small', name: 'small frame', category: 'Frames', block: true, text: '┏━━━━━━┓\n\n┗━━━━━━┛' },
    { id: 'frame-brackets', name: 'bracket frame', category: 'Frames', block: true, text: '「 ──────── 」\n\n「 ──────── 」' },
    { id: 'frame-slant', name: 'slant frame', category: 'Frames', block: true, text: '╱                       ╲\n\n╲                       ╱' },
    { id: 'star-row', name: 'star row', category: 'Stars', text: '☆ ★ ✮ ★ ☆ ☆ ★ ✮ ★ ☆' },
    { id: 'star-glow', name: 'glow stars', category: 'Stars', text: '✧･ﾟ: *✧･ﾟ:*  *:･ﾟ✧*:･ﾟ✧' },
    { id: 'star-soft', name: 'soft stars', category: 'Stars', text: '⋆｡°✩ ⋆｡°✩ ⋆｡°✩' },
    { id: 'star-arc', name: 'arc stars', category: 'Stars', text: '☆⌒★⌒☆⌒★⌒☆⌒★⌒☆' },
    { id: 'star-pair', name: 'star pair', category: 'Stars', text: '*ੈ✩‧₊˚༺☆༻*ੈ✩‧₊˚' },
    { id: 'arrow-feather', name: 'feather arrow', category: 'Arrows', text: '➳➳➳➳➳┄┄※┄┄➳➳➳➳➳' },
    { id: 'arrow-wide', name: 'wide arrow', category: 'Arrows', text: '»»————-　➤　————-««' },
    { id: 'arrow-dash', name: 'dash arrow', category: 'Arrows', text: '⇢ ⇢ ⇢ ⇢ ⇢ ⇢ ⇢ ⇢' },
    { id: 'arrow-turn', name: 'turn arrow', category: 'Arrows', text: '↳ ↳ ↳ ↳ ↳ ↳ ↳ ↳' },
    { id: 'space-dot', name: 'dot spacer', category: 'Spacers', text: '· • —– ٠ ✤ ٠ —– • ·' },
    { id: 'space-mid', name: 'mid spacer', category: 'Spacers', text: '• · • · • · • · • · •' },
    { id: 'space-wave', name: 'wave spacer', category: 'Spacers', text: '⌁  ⌁  ⌁  ⌁  ⌁  ⌁  ⌁' },
    { id: 'text-ezur', name: 'EZUR block', category: 'Text', block: true, text: '█████  █████  █   █  ████\n█         █   █   █  █   █\n████      █   █   █  ████\n█        █    █   █  █  █\n█████  █████   ███   █   █' },
    { id: 'text-gg', name: 'GG block', category: 'Text', block: true, text: '████   ████\n█      █\n█  ██  █ ██\n█   █  █   █\n████   ████' },
    { id: 'text-made', name: 'made by', category: 'Text', text: 'm a d e   b y   e z u r' },
    { id: 'text-ezur-star', name: 'EZUR star', category: 'Text', text: '☆ EZUR ☆' },
    { id: 'text-bracket', name: 'bracket line', category: 'Text', text: '﹤⳾ ⳾ ⳾﹡⊹﹡⳾ ⳾ ⳾ ⳾﹥' },
    { id: 'text-sign', name: 'sign line', category: 'Text', text: '«-(¯·v´¯)-« EZUR »-(¯·v´¯)-»' },
  ];

  function width(item) {
    return Math.max(...String(item.text).split('\n').map((line) => [...line].length));
  }

  function list() {
    return PRESETS.map((item) => ({
      ...item,
      payload: payload(item),
      width: width(item),
      lines: String(item.text).split('\n').length,
    }));
  }

  // The preset search matches a name, a category or the art itself.
  function search(query) {
    const term = String(query == null ? '' : query).trim().toLowerCase();
    if (!term) return list();
    return list().filter((item) => item.name.toLowerCase().includes(term)
      || item.category.toLowerCase().includes(term)
      || item.text.toLowerCase().includes(term));
  }

  function payload(item) {
    return item.block ? '```\n' + item.text + '\n```' : item.text;
  }

  function byId(id) {
    return list().find((item) => item.id === id) || null;
  }

  return { PRESETS: list(), byId, search, width };
});
