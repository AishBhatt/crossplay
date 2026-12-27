// Crossplay solver: board config, dictionary trie, move generation, scoring.
const SIZE = 15, CENTER = 7, SWEEP = 40;
const VALUES = {A:1,B:4,C:3,D:2,E:1,F:4,G:4,H:3,I:1,J:10,K:6,L:2,M:3,N:1,O:1,P:3,Q:10,R:1,S:1,T:1,U:2,V:6,W:5,X:8,Y:4,Z:10};

// Official Crossplay premium-square layout (not Scrabble's).
const BONUS = {};
[['3W',[[0,3],[0,11],[3,0],[3,14],[11,0],[11,14],[14,3],[14,11]]],
 ['2W',[[1,1],[1,13],[3,7],[7,3],[7,11],[11,7],[13,1],[13,13]]],
 ['3L',[[0,0],[0,14],[1,5],[1,9],[4,6],[4,8],[5,5],[5,9],[6,1],[6,13],[8,1],[8,13],[9,5],[9,9],[10,6],[10,8],[13,5],[13,9],[14,0],[14,14]]],
 ['2L',[[0,7],[2,4],[2,10],[3,3],[3,11],[4,2],[4,12],[5,7],[7,0],[7,5],[7,9],[7,14],[9,7],[10,2],[10,12],[11,3],[11,11],[12,4],[12,10],[14,7]]],
].forEach(([t, cells]) => cells.forEach(([r, c]) => BONUS[r + ',' + c] = t));

const DICT = new Set();
let TRIE = null;

async function loadDict() {
  const txt = await (await fetch('words.txt')).text();
  TRIE = { ch: {}, end: false };
  txt.split('\n').forEach(w => {
    w = w.trim().toUpperCase();
    if (w.length < 2 || w.length > 15 || !/^[A-Z]+$/.test(w)) return;
    DICT.add(w);
    let n = TRIE;
    for (const ch of w) n = n.ch[ch] || (n.ch[ch] = { ch: {}, end: false });
    n.end = true;
  });
  return DICT.size;
}

// board[r][c]: '' empty | 'A'-'Z' tile | 'a'-'z' blank tile already on board.
// rack: string e.g. 'AEIRST?' ('?' = blank tile in tray).
function findMoves(board, rack) {
  const moves = [];
  const counts = {};
  rack.toUpperCase().split('').forEach(c => counts[c] = (counts[c] || 0) + 1);
  const boardEmpty = board.every(row => row.every(c => !c));

  for (let dir = 0; dir < 2; dir++) {
    const at = (r, c) => dir ? board[c][r] : board[r][c];
    for (let row = 0; row < SIZE; row++) {
      const done = new Set();
      for (let s = 0; s < SIZE; s++) {
        const empties = [];
        for (let e = s; e < SIZE; e++) {
          if (!at(row, e)) {
            empties.push(e);
            if (empties.length > 7) break;
          }
          if (!empties.length) continue;
          let L = s, R = e;
          while (L > 0 && at(row, L - 1)) L--;
          while (R < SIZE - 1 && at(row, R + 1)) R++;
          if (L === R && at(row, L)) continue; // all-existing span, nothing new
          const k = L + ',' + R;
          if (done.has(k)) continue;
          done.add(k);
          genWord(counts, at, row, L, R, dir, board, boardEmpty, moves);
        }
      }
    }
  }

  const seen = new Set();
  const ranked = moves
    .sort((a, b) => b.score - a.score)
    .filter(m => {
      const nt = m.tiles.filter(t => t.isNew).map(t => t.r + ',' + t.c).join(';');
      const k = m.word + '|' + nt + (m.tiles.length > 1 ? m.dir : '');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const before = reachableWM(board);
  ranked.slice(0, 60).forEach(m => m.opens = openedBonus(board, m.tiles, before));
  return ranked;
}

// Which word-multiplier squares can an opponent already reach?
// A square is reachable if a word through it could anchor to existing tiles:
// along either axis, within 7 empty cells of it, a cell is occupied or has an
// occupied perpendicular neighbor (cross-word anchor).
function reachableWM(board) {
  const occ = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE && !!board[r][c];
  const out = new Set();
  for (const key in BONUS) {
    const t = BONUS[key];
    if (t !== '2W' && t !== '3W') continue;
    const [r, c] = key.split(',').map(Number);
    if (board[r][c]) continue;
    let ok = false;
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      for (const sgn of [1, -1]) {
        let gap = 0;
        for (let k = 1; k < SIZE; k++) {
          const rr = r + dr * k * sgn, cc = c + dc * k * sgn;
          if (rr < 0 || rr >= SIZE || cc < 0 || cc >= SIZE) break;
          if (occ(rr, cc) || occ(rr + dc, cc + dr) || occ(rr - dc, cc - dr)) { ok = true; break; }
          if (++gap > 7) break;
        }
        if (ok) break;
      }
      if (ok) break;
    }
    if (ok) out.add(t + '@' + r + ',' + c);
  }
  return out;
}

function openedBonus(board, tiles, before) {
  const b2 = board.map(r => r.slice());
  tiles.forEach(t => { if (t.isNew) b2[t.r][t.c] = t.ch; });
  return [...reachableWM(b2)].filter(x => !before.has(x));
}

// Every contiguous run of 2+ tiles on a real board must be a valid word.
// Returns [{word, row, col, dir}] for runs not in the dictionary.
function invalidRuns(board) {
  const bad = [];
  for (let dir = 0; dir < 2; dir++) {
    for (let row = 0; row < SIZE; row++) {
      let run = '', start = 0;
      const at = (r, c) => dir ? board[c][r] : board[r][c];
      for (let c = 0; c <= SIZE; c++) {
        const t = c < SIZE ? at(row, c) : '';
        if (t) { if (!run) start = c; run += t.toUpperCase(); }
        else {
          if (run.length > 1 && !DICT.has(run))
            bad.push({ word: run, row: dir ? start : row, col: dir ? row : start, dir: dir ? 'D' : 'A' });
          run = '';
        }
      }
    }
  }
  return bad;
}

function genWord(counts0, at, row, L, R, dir, board, boardEmpty, moves) {
  const len = R - L + 1;
  const placed = new Array(len);
  const rem0 = { ...counts0 };

  if (len === 1) {
    // Single new tile: legal only if it forms perpendicular word(s).
    if (boardEmpty) return;
    for (const ch in rem0) {
      if (!rem0[ch]) continue;
      const opts = ch === '?' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : ch;
      for (const z of opts) {
        placed[0] = ch === '?' ? z.toLowerCase() : z;
        scoreWord(placed, row, L, dir, board, at, boardEmpty, moves);
      }
    }
    return;
  }

  function dfs(i, node, rem) {
    if (i === len) {
      if (node.end) scoreWord(placed, row, L, dir, board, at, boardEmpty, moves);
      return;
    }
    const c = L + i, cur = at(row, c);
    if (cur) {
      const ch = cur.toUpperCase();
      if (node.ch[ch]) { placed[i] = cur; dfs(i + 1, node.ch[ch], rem); }
      return;
    }
    for (const ch in rem) {
      if (!rem[ch]) continue;
      rem[ch]--;
      if (ch === '?') {
        for (let z = 0; z < 26; z++) {
          const L_ = String.fromCharCode(65 + z);
          if (node.ch[L_]) { placed[i] = L_.toLowerCase(); dfs(i + 1, node.ch[L_], rem); }
        }
      } else if (node.ch[ch]) {
        placed[i] = ch;
        dfs(i + 1, node.ch[ch], rem);
      }
      rem[ch]++;
    }
  }
  dfs(0, TRIE, rem0);
}

function scoreWord(placed, row, L, dir, board, at, boardEmpty, moves) {
  const len = placed.length;
  const word = placed.map(ch => ch.toUpperCase()).join('');

  let connected = false, coversCenter = false;
  const tiles = [];
  let mainScore = 0, wordMult = 1;
  const cross = [];

  for (let i = 0; i < len; i++) {
    const c = L + i, ch = placed[i];
    const existing = at(row, c);
    const isNew = !existing;
    const isBlank = ch !== ch.toUpperCase();
    const val = isBlank ? 0 : VALUES[ch.toUpperCase()];
    const rr = dir ? c : row, cc = dir ? row : c;
    if (!isNew) connected = true;
    if (isNew) {
      if (rr === CENTER && cc === CENTER) coversCenter = true;
      const bonus = BONUS[rr + ',' + cc];
      let lv = val;
      if (bonus === '2L') lv *= 2; else if (bonus === '3L') lv *= 3;
      if (bonus === '2W') wordMult *= 2; else if (bonus === '3W') wordMult *= 3;
      if (len > 1) mainScore += lv;
      // Perpendicular word through this new tile (vary the line index, fix c).
      let up = row - 1; while (up >= 0 && at(up, c)) up--;
      let dn = row + 1; while (dn < SIZE && at(dn, c)) dn++;
      if (up < row - 1 || dn > row + 1) {
        connected = true;
        let cword = '', cscore = 0, cwmult = 1;
        for (let k = up + 1; k < dn; k++) {
          if (k === row) {
            cword += ch.toUpperCase(); cscore += lv;
            if (bonus === '2W') cwmult *= 2; else if (bonus === '3W') cwmult *= 3;
          } else {
            const t = at(k, c);
            cword += t.toUpperCase();
            cscore += (t !== t.toUpperCase()) ? 0 : VALUES[t.toUpperCase()];
          }
        }
        if (!DICT.has(cword)) return;
        cross.push({ word: cword, score: cscore * cwmult });
      }
      tiles.push({ r: rr, c: cc, ch: ch.toUpperCase(), isNew: true, isBlank });
    } else {
      mainScore += val;
      tiles.push({ r: rr, c: cc, ch: ch.toUpperCase(), isNew: false, isBlank });
    }
  }

  if (boardEmpty ? !coversCenter : !connected) return;
  if (len === 1 && !cross.length) return;

  let score = mainScore * wordMult + cross.reduce((s, x) => s + x.score, 0);
  if (tiles.filter(t => t.isNew).length === 7) score += SWEEP;
  moves.push({ word, row: dir ? L : row, col: dir ? row : L, dir: dir ? 'D' : 'A', score, tiles, cross });
}

// Word-finder: pattern like 'S..E' ('.'/'_' = any letter filled from rack);
// fixed letters are free unless fixedFromRack is true.
function findWords(rack, pattern, fixedFromRack) {
  const counts = {};
  rack.toUpperCase().split('').forEach(c => counts[c] = (counts[c] || 0) + 1);
  const pat = pattern.toUpperCase().split('');
  const out = [];
  DICT.forEach(w => {
    if (w.length !== pat.length) return;
    const rem = { ...counts };
    for (let i = 0; i < w.length; i++) {
      const p = pat[i];
      if (p === '.' || p === '_' || p === '?') {
        if (rem[w[i]]) rem[w[i]]--;
        else if (rem['?']) rem['?']--;
        else return;
      } else if (/[A-Z]/.test(p)) {
        if (w[i] !== p) return;
        if (fixedFromRack) {
          if (rem[p]) rem[p]--;
          else if (rem['?']) rem['?']--;
          else return;
        }
      } else return;
    }
    out.push(w);
  });
  return out.sort((a, b) => baseScore(b) - baseScore(a));
}

function baseScore(w) {
  return w.split('').reduce((s, c) => s + VALUES[c], 0);
}

// All words formable from the rack alone (no board), any length 2..7.
function rackWords(rack, limit = 500) {
  const counts = {};
  rack.toUpperCase().split('').forEach(c => counts[c] = (counts[c] || 0) + 1);
  const out = [];
  const placed = [];
  (function dfs(node, rem) {
    if (out.length >= limit) return;
    if (node.end && placed.length >= 2) out.push(placed.join(''));
    for (const ch in rem) {
      if (!rem[ch]) continue;
      rem[ch]--;
      if (ch === '?') {
        for (let z = 0; z < 26; z++) {
          const L = String.fromCharCode(65 + z);
          if (node.ch[L]) { placed.push(L); dfs(node.ch[L], rem); placed.pop(); }
        }
      } else if (node.ch[ch]) { placed.push(ch); dfs(node.ch[ch], rem); placed.pop(); }
      rem[ch]++;
      if (out.length >= limit) return;
    }
  })(TRIE, counts);
  return out.sort((a, b) => baseScore(b) - baseScore(a));
}
