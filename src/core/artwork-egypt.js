import { eraId } from './economy.js';
import { SolisEras as E } from '../eras/index.js';

/* =========================================================================
   3. BESPOKE SVG ARTWORK (EGYPT + GREECE + ROME) & AUDIO ENGINE
   ========================================================================= */
function getEgyptSymbolSVG(sym, wildMult = 1) {
  switch (sym) {
    case 'SUN':
      return `<svg viewBox="0 0 100 100"><g fill="#f2bc4b" opacity="0.9"><polygon points="50,3 55,18 45,18"/><polygon points="24,10 35,22 27,26"/><polygon points="76,10 73,26 65,22"/><polygon points="10,28 24,33 19,40"/><polygon points="90,28 81,40 76,33"/></g><path d="M22,28 Q50,12 78,28 L88,78 Q72,84 64,76 L62,48 L38,48 L36,76 Q28,84 12,78 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><g stroke="url(#gLapisSun)" stroke-width="3.2" stroke-linecap="round"><line x1="25" y1="36" x2="75" y2="36"/><line x1="21" y1="46" x2="36" y2="46"/><line x1="64" y1="46" x2="79" y2="46"/><line x1="18" y1="56" x2="35" y2="56"/><line x1="65" y1="56" x2="82" y2="56"/><line x1="16" y1="66" x2="34" y2="66"/><line x1="66" y1="66" x2="84" y2="66"/></g><path d="M35,38 Q50,32 65,38 L63,68 Q50,82 37,68 Z" fill="url(#gGoldSun)" stroke="#6e440a" stroke-width="1.8"/><circle cx="50" cy="28" r="5" fill="#d9323a" stroke="#fff0b0" stroke-width="1.5"/><path d="M40,51 Q44,48 48,51 Q44,54 40,51 Z" fill="#13253a"/><circle cx="44" cy="51" r="1.5" fill="#78e8ff"/><path d="M52,51 Q56,48 60,51 Q56,54 52,51 Z" fill="#13253a"/><circle cx="56" cy="51" r="1.5" fill="#78e8ff"/><path d="M45,76 L55,76 L53,94 L47,94 Z" fill="url(#gLapisSun)" stroke="#f6d378" stroke-width="1.5"/></svg>`;
    case 'ANU':
      return `<svg viewBox="0 0 100 100"><circle cx="50" cy="54" r="39" fill="#101b2e" stroke="url(#gAnuGold)" stroke-width="3"/><path d="M35,42 L29,8 L45,30 Z" fill="url(#gAnuObs)" stroke="url(#gAnuGold)" stroke-width="2"/><path d="M53,34 L63,8 L65,40 Z" fill="url(#gAnuObs)" stroke="url(#gAnuGold)" stroke-width="2"/><path d="M32,42 Q48,28 65,42 L84,54 L80,62 L61,60 L66,85 L32,85 Z" fill="url(#gAnuObs)" stroke="url(#gAnuGold)" stroke-width="2"/><path d="M30,72 Q49,82 68,72 L70,86 Q49,94 28,86 Z" fill="url(#gAnuGold)"/><path d="M33,78 Q49,86 65,78" fill="none" stroke="#2d72c9" stroke-width="3"/><polygon points="52,47 61,45 58,52 50,51" fill="#63c2ff"/><circle cx="55.5" cy="48.5" r="1.8" fill="#ffffff"/></svg>`;
    case 'PHX':
      return `<svg viewBox="0 0 100 100"><circle cx="50" cy="30" r="16" fill="url(#gPhxGold)" stroke="#fff3c2" stroke-width="1.5"/><path d="M50,48 C34,32 14,24 6,34 C12,48 22,58 38,62 L50,56 Z" fill="url(#gPhxRed)" stroke="url(#gPhxGold)" stroke-width="2"/><path d="M50,48 C66,32 86,24 94,34 C88,48 78,58 62,62 L50,56 Z" fill="url(#gPhxRed)" stroke="url(#gPhxGold)" stroke-width="2"/><path d="M16,38 L38,50 M18,47 L38,55 M84,38 L62,50 M82,47 L62,55" stroke="#ffd875" stroke-width="1.8"/><path d="M41,42 Q50,34 59,42 L56,74 L64,90 L50,82 L36,90 L44,74 Z" fill="url(#gPhxGold)" stroke="#693b08" stroke-width="1.8"/><circle cx="50" cy="54" r="5" fill="#d92b32" stroke="#fff2b5" stroke-width="1.4"/></svg>`;
    case 'ANK':
      return `<svg viewBox="0 0 100 100"><path d="M50,10 C32,10 26,28 36,44 L44,54 L56,54 L64,44 C74,28 68,10 50,10 Z M50,20 C59,20 60,31 54,41 L50,46 L46,41 C40,31 41,20 50,20 Z" fill="url(#gAnkGold)" stroke="#5c3605" stroke-width="2" fill-rule="evenodd"/><rect x="20" y="50" width="60" height="12" rx="4" fill="url(#gAnkGold)" stroke="#5c3605" stroke-width="2"/><path d="M43,54 L57,54 L60,92 L40,92 Z" fill="url(#gAnkGold)" stroke="#5c3605" stroke-width="2"/><polygon points="50,44 60,56 50,68 40,56" fill="url(#gAnkEm)" stroke="#fff3bf" stroke-width="1.8"/></svg>`;
    case 'W': {
      const wLbl = wildMult > 1 ? `WILD ${wildMult}×` : 'WILD';
      return `<svg viewBox="0 0 100 100"><path d="M50,42 C32,20 12,18 6,34 C12,50 26,56 42,54 Z" fill="url(#gWildGold)" stroke="#593204" stroke-width="2"/><path d="M50,42 C68,20 88,18 94,34 C88,50 74,56 58,54 Z" fill="url(#gWildGold)" stroke="#593204" stroke-width="2"/><circle cx="50" cy="18" r="11" fill="url(#gWildOrb)" stroke="#fff8cc" stroke-width="1.5"/><ellipse cx="50" cy="50" rx="18" ry="22" fill="#175c48" stroke="url(#gWildGold)" stroke-width="3"/><line x1="50" y1="36" x2="50" y2="71" stroke="#f6d378" stroke-width="2"/><rect x="10" y="68" width="80" height="24" rx="6" fill="#211204" stroke="#ffe484" stroke-width="2"/><text x="50" y="85" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="13">${wLbl}</text></svg>`;
    }
    case 'GW': {
      const gwLbl = `GOLD ${(wildMult * 2).toFixed(0)}×`;
      return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="44" fill="rgba(255,214,82,0.18)" stroke="#fff2a6" stroke-width="2" stroke-dasharray="5 3"/><path d="M50,42 C30,16 10,14 4,32 C10,50 26,56 42,54 Z" fill="url(#gGoldenWild)" stroke="#7a3e04" stroke-width="2"/><path d="M50,42 C70,16 90,14 96,32 C90,50 74,56 58,54 Z" fill="url(#gGoldenWild)" stroke="#7a3e04" stroke-width="2"/><circle cx="50" cy="16" r="12" fill="#ffffff" stroke="#ffe478" stroke-width="2.5"/><ellipse cx="50" cy="49" rx="18" ry="22" fill="url(#gGoldenWild)" stroke="#fff9d6" stroke-width="2.8"/><rect x="8" y="68" width="84" height="24" rx="6" fill="#3a1604" stroke="#fff6b8" stroke-width="2.2"/><text x="50" y="85" text-anchor="middle" fill="#fff6c4" font-family="Georgia,serif" font-weight="800" font-size="13">${gwLbl}</text></svg>`;
    }
    case 'SC_B':
    case 'SC_G':
    case 'SC_R': {
      const cfg = {
        SC_B: { bg: 'url(#gScBlue)',  rim: '#8ccaff', gem: '#cceaff', pill: '#0b2245', lbl: 'MULT' },
        SC_G: { bg: 'url(#gScGreen)', rim: '#78f5be', gem: '#ccffe6', pill: '#073622', lbl: 'SURGE' },
        SC_R: { bg: 'url(#gScRed)',   rim: '#ff9699', gem: '#ffd6d7', pill: '#45090c', lbl: 'WILDS' },
      }[sym];
      return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${cfg.bg}" stroke="${cfg.rim}" stroke-width="2.8"/><polygon points="50,14 63,31 50,48 37,31" fill="${cfg.gem}" stroke="#fff" stroke-width="1.2"/><polygon points="18,68 82,68 72,54 28,54" fill="url(#gScPyr)" stroke="#4f2d04" stroke-width="1.5"/><polygon points="27,54 73,54 64,42 36,42" fill="url(#gScPyr)" stroke="#4f2d04" stroke-width="1.5"/><rect x="10" y="70" width="80" height="21" rx="5" fill="${cfg.pill}" stroke="${cfg.rim}" stroke-width="1.8"/><text x="50" y="85" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="13">${cfg.lbl}</text></svg>`;
    }
    case 'ORB':
      return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="none" stroke="#ffbd3d" stroke-width="2.5" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="34" fill="url(#gOrbCore)" stroke="#fff0b0" stroke-width="2.5"/><ellipse cx="40" cy="34" rx="10" ry="6" fill="#fff" opacity="0.35" transform="rotate(-24 40 34)"/></svg>`;
    case 'BLANK':
      return `<svg viewBox="0 0 100 100"><polygon points="22,14 78,14 86,22 86,78 78,86 22,86 14,78 14,22" fill="#18130e" stroke="#473824" stroke-width="2"/><polygon points="28,22 72,22 78,28 78,72 72,78 28,78 22,72 22,28" fill="#120e0a" stroke="#302518" stroke-width="1.4"/><polygon points="50,34 62,50 50,66 38,50" fill="none" stroke="#59462d" stroke-width="1.8" opacity="0.65"/><circle cx="50" cy="50" r="3" fill="#59462d" opacity="0.55"/></svg>`;
    default: {
      const st = { A: ['A','#f5a578'], K: ['K','#9cc9ff'], Q: ['Q','#89f0c2'], J: ['J','#ffe099'], T: ['10','#96ecef'] }[sym] || [sym,'#ffe6a3'];
      return `<svg viewBox="0 0 100 100"><polygon points="22,12 78,12 88,22 88,78 78,88 22,88 12,78 12,22" fill="#231c14" stroke="#9e742d" stroke-width="2.5"/><polygon points="26,18 74,18 82,26 82,74 74,82 26,82 18,74 18,26" fill="url(#gTab${sym})" stroke="${st[1]}" stroke-width="1.6"/><text x="50" y="64" text-anchor="middle" fill="#fff7e2" stroke="#1f1407" stroke-width="2.5" paint-order="stroke" font-family="Georgia,serif" font-weight="800" font-size="${sym === 'T' ? '36' : '44'}">${st[0]}</text></svg>`;
    }
  }
}

const SVG_CACHE = new Map();
function getSymbolSVG(sym, wildMult = 1, duelMult = null) {
  const id = eraId();
  const key = `${id}|${sym}|${wildMult}|${duelMult || ''}`;
  let cached = SVG_CACHE.get(key);
  if (cached !== undefined) return cached;
  cached = id === 'egypt' ? getEgyptSymbolSVG(sym, wildMult) : E.getEraSymbolSVG(id, sym, wildMult, duelMult);
  if (SVG_CACHE.size > 420) SVG_CACHE.clear();
  SVG_CACHE.set(key, cached);
  return cached;
}

export {
  SVG_CACHE,
  getEgyptSymbolSVG,
  getSymbolSVG,
};
