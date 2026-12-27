// Crossplay Helper UI
const $ = s => document.querySelector(s);
let board = Array.from({ length: SIZE }, () => Array(SIZE).fill(''));
let editMode = true, sel = null;

// ---------- tabs ----------
document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
  document.querySelectorAll('main > section').forEach(s => s.hidden = s.id !== 'tab-' + t.dataset.tab);
});

// ---------- board render ----------
const boardEl = $('#board');
const cells = [];
for (let r = 0; r < SIZE; r++) {
  for (let c = 0; c < SIZE; c++) {
    const d = document.createElement('div');
    d.className = 'cell';
    d.dataset.r = r; d.dataset.c = c;
    boardEl.appendChild(d);
    cells.push(d);
    d.onclick = () => { if (editMode) select(r, c); };
  }
}
function cellEl(r, c) { return cells[r * SIZE + c]; }

function render(highlight) {
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const d = cellEl(r, c), v = board[r][c], b = BONUS[r + ',' + c];
    d.className = 'cell';
    d.innerHTML = '';
    if (v) {
      d.classList.add('tile');
      if (v !== v.toUpperCase()) d.classList.add('blank');
      d.textContent = v.toUpperCase();
    } else if (r === CENTER && c === CENTER) {
      d.classList.add('star');
      d.innerHTML = '<span class="b" style="color:#744d00;font-size:1em">★</span>';
    } else if (b) {
      d.classList.add('b' + b);
      d.innerHTML = `<span class="b">${b[0] === '3' ? '3' : '2'}${b[1]}</span>`;
    }
    if (sel && sel[0] === r && sel[1] === c) d.classList.add('sel');
    if (highlight) {
      const t = highlight.find(t => t.r === r && t.c === c);
      if (t) {
        d.classList.add(t.isNew ? 'newtile' : 'cross');
        d.textContent = t.ch;
      }
    }
  }
}

function select(r, c) {
  sel = (sel && sel[0] === r && sel[1] === c) ? null : [r, c];
  $('#palette').hidden = !sel;
  render();
}

// ---------- palette ----------
const pal = $('#pal-letters');
'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(l => {
  const b = document.createElement('button');
  b.textContent = l;
  b.onclick = () => placeLetter(l);
  pal.appendChild(b);
});
let blankNext = false;
$('#palette').onclick = e => {
  const l = e.target.dataset && e.target.dataset.l;
  if (!l) return;
  if (l === 'del') { if (sel) { board[sel[0]][sel[1]] = ''; step(1); } }
  else if (l === 'blank') { blankNext = true; setStatus('Tap the letter the blank stands for.'); }
  else if (l === 'close') { sel = null; blankNext = false; $('#palette').hidden = true; render(); }
};
function placeLetter(l) {
  if (!sel) return;
  board[sel[0]][sel[1]] = blankNext ? l.toLowerCase() : l;
  blankNext = false;
  step(1);
}
function step(dx) {
  if (!sel) return;
  let [r, c] = sel;
  c += dx;
  if (c >= SIZE) { c = 0; r = (r + 1) % SIZE; }
  if (c < 0) { c = SIZE - 1; r = (r - 1 + SIZE) % SIZE; }
  sel = [r, c];
  render();
}
// Keyboard entry when a cell is selected.
document.addEventListener('keydown', e => {
  if (!sel || !editMode) return;
  const k = e.key;
  if (/^[a-zA-Z]$/.test(k)) { board[sel[0]][sel[1]] = e.shiftKey ? k.toLowerCase() : k.toUpperCase(); step(1); }
  else if (k === 'Backspace' || k === 'Delete') { board[sel[0]][sel[1]] = ''; step(-1); }
  else if (k === 'ArrowRight') step(1);
  else if (k === 'ArrowLeft') step(-1);
});

// Long-press / right-click a tile to toggle blank.
let pressTimer;
boardEl.addEventListener('contextmenu', e => {
  e.preventDefault();
  const d = e.target.closest('.cell'); if (!d) return;
  const r = +d.dataset.r, c = +d.dataset.c, v = board[r][c];
  if (v) { board[r][c] = v === v.toUpperCase() ? v.toLowerCase() : v.toUpperCase(); render(); }
});
boardEl.addEventListener('touchstart', e => {
  const d = e.target.closest('.cell'); if (!d) return;
  pressTimer = setTimeout(() => {
    const r = +d.dataset.r, c = +d.dataset.c, v = board[r][c];
    if (v) { board[r][c] = v === v.toUpperCase() ? v.toLowerCase() : v.toUpperCase(); sel = null; render(); }
  }, 600);
});
boardEl.addEventListener('touchend', () => clearTimeout(pressTimer));

// ---------- solve ----------
$('#edit-toggle').onclick = () => {
  editMode = !editMode;
  $('#edit-toggle').classList.toggle('on', editMode);
  if (!editMode) { sel = null; $('#palette').hidden = true; render(); }
};
$('#clear').onclick = () => { board = board.map(r => r.map(() => '')); $('#moves').innerHTML = ''; render(); };

function boardWarnings() {
  const bad = invalidRuns(board);
  if (!bad.length) return '';
  return ' ⚠ suspicious words on board — tap those cells to fix: ' +
    bad.map(x => `${x.word} (${String.fromCharCode(65 + x.row)}${x.col + 1}${x.dir === 'D' ? '↓' : '→'})`).join(', ');
}

$('#solve').onclick = () => {
  const rack = $('#rack').value.toUpperCase().replace(/[^A-Z?]/g, '');
  if (rack.length > 7) return setStatus('Rack max 7 tiles.');
  setStatus('Searching…');
  setTimeout(() => {
    const t0 = performance.now();
    lastMoves = findMoves(board, rack);
    setStatus(`${lastMoves.length} legal moves in ${(performance.now() - t0).toFixed(0)}ms` + boardWarnings());
    showMoves(lastMoves.slice(0, 25));
  }, 30);
};

function setStatus(s) { $('#status').textContent = s; }
let lastMoves = [];
$('#safe-only').onchange = () => { if (lastMoves.length) showMoves(lastMoves.slice(0, 25)); };

function showMoves(moves) {
  const ol = $('#moves');
  ol.innerHTML = '';
  const safeOnly = $('#safe-only').checked;
  let shown = 0;
  moves.forEach(m => {
    const danger = (m.opens || []).map(o => o.split('@')[0]);
    if (safeOnly && danger.length) return;
    shown++;
    const li = document.createElement('li');
    const pos = String.fromCharCode(65 + m.row) + (m.col + 1) + (m.dir === 'D' ? '↓' : '→');
    li.innerHTML = `<span class="mv-score">${m.score}</span><b>${m.word}</b>` +
      `<span class="mv-pos">${pos}</span>` +
      (m.cross.length ? `<span class="mv-pos">+ ${m.cross.map(x => x.word).join(', ')}</span>` : '') +
      (danger.length ? `<span class="mv-danger">⚠ opens ${danger.join(', ')}</span>` : '');
    li.onclick = () => render(m.tiles);
    ol.appendChild(li);
  });
  if (!shown) ol.innerHTML = `<li>${moves.length ? 'All moves open bonus squares — uncheck the filter.' : 'No legal moves — try swapping tiles.'}</li>`;
}

// ---------- word finder ----------
$('#f-go').onclick = () => {
  const rack = $('#f-rack').value.toUpperCase().replace(/[^A-Z?]/g, '');
  const pat = $('#f-pattern').value.toUpperCase().trim();
  const res = pat ? findWords(rack, pat, $('#f-fixed').checked) : rackWords(rack);
  const ol = $('#f-results');
  ol.innerHTML = res.slice(0, 100).map(w =>
    `<li><span class="mv-score">${baseScore(w)}</span><b>${w}</b></li>`).join('') ||
    '<li>No matches.</li>';
  if (res.length > 100) ol.innerHTML += `<li class="hint">…and ${res.length - 100} more</li>`;
};

// ---------- word finder: read letters from a photo ----------
$('#f-read').onclick = async () => {
  const key = getKey();
  const f = $('#f-photo').files[0];
  if (!key) return alert('Add your Gemini API key in the Photo tab first.');
  if (!f) return alert('Choose a photo of your tiles first.');
  try {
    const data = await fileToB64(f);
    const prompt = 'This photo shows a row of letter tiles (a word game tile tray, up to 7 tiles). ' +
      'Return a JSON object only, no markdown: {"rack":"the letters left to right, up to 7 chars, ? for a blank tile"}. Best guess if unsure.';
    const txt = await readImage(key, prompt, data, f.type || 'image/jpeg');
    const g = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    $('#f-rack').value = (g.rack || '').replace(/[^A-Za-z?]/g, '').toUpperCase().slice(0, 7);
    $('#f-go').click();
  } catch (e) {
    alert('Could not read letters: ' + e.message);
  }
};

// ---------- photo mode (Gemini) ----------
// ?key=AIza... in the URL saves the key to this device, then stays in the URL.
const urlKey = (new URLSearchParams(location.search).get('key') || '').trim().replace(/^key=/i, '');
if (urlKey) {
  localStorage.setItem('gemini_key', urlKey);
  // Keep ?key= in the URL so Add-to-Home-Screen bakes it into the icon.
  $('#photo-status').textContent = 'Key saved from link ✓';
}
function getKey() { return (localStorage.getItem('gemini_key') || '').trim().replace(/^key=/i, ''); }
function keyEcho() {
  const k = getKey();
  $('#keyecho').textContent = k
    ? `stored key (${k.length} chars): ${k}`
    : 'no key stored';
}
$('#apikey').value = getKey();
keyEcho();
$('#savekey').onclick = () => {
  localStorage.setItem('gemini_key', $('#apikey').value.trim());
  keyEcho();
  $('#photo-status').textContent = 'Key saved on this device.';
};
$('#testkey').onclick = async () => {
  const key = getKey();
  if (!key) return $('#photo-status').textContent = 'No key stored.';
  $('#photo-status').textContent = 'Testing key…';
  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + key,
      { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: 'say OK' }] }] }) });
    const j = await res.json();
    $('#photo-status').textContent = res.ok
      ? 'Key works ✓'
      : 'Key rejected: ' + ((j.error && j.error.message) || res.status);
  } catch (e) { $('#photo-status').textContent = 'Test failed: ' + e.message; }
};
$('#photo').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const img = $('#preview');
  img.src = URL.createObjectURL(f);
  img.hidden = false;
};
// Verified working path: generateContent + stable flash models (tested with
// the real board screenshot — 1.2s, correct read).
const GEMINI_MODELS = [
  'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.6-flash',
  'gemini-3.7-flash', 'gemini-3.8-flash',
  'gemini-flash-lite-latest', 'gemini-flash-latest',
];
async function readImage(key, prompt, data, mime) {
  const errs = [];
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` + key,
        { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [
              { text: prompt },
              { inline_data: { mime_type: mime, data } }] }] }) });
      const j = await res.json();
      if (!res.ok) { errs.push(model + ': ' + ((j.error && j.error.message) || res.status)); continue; }
      const txt = (j.candidates[0].content.parts || []).map(p => p.text || '').join('');
      if (txt) return txt;
      errs.push(model + ': empty response');
    } catch (e) { errs.push(model + ': ' + e.message); }
  }
  throw new Error(errs.join(' | '));
}
function loadImg(data, mime) {
  return new Promise((ok, err) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = err;
    img.src = `data:${mime};base64,${data}`;
  });
}

// Refine rough AI bounds into a precise 16-line grid by finding the white
// gutters between cells. Returns {x0, y0, px, py} (origin + pitch) or null.
function refineGrid(img, b) {
  const W = img.naturalWidth, H = img.naturalHeight;
  if (!(b.x1 > b.x0 + 100) || !(b.y1 > b.y0 + 100) || b.x0 < 0 || b.y0 < 0 || b.x1 > W || b.y1 > H) return null;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, W, H).data;
  const lum = (x, y) => { const i = (y * W + x) * 4; return (d[i] + d[i + 1] + d[i + 2]) / 3; };
  const cellX = (b.x1 - b.x0) / 15, cellY = (b.y1 - b.y0) / 15;

  function fit(pitch, profAt, grayAt, lo, hi) {
    let best = null;
    for (let o = Math.max(0, lo); o <= hi; o += 0.5)
      for (let p = pitch - 3; p <= pitch + 3; p += 0.5) {
        const lines = []; let ok = true, wl = 0;
        for (let i = 0; i < 16; i++) {
          const x = Math.round(o + i * p);
          const w = profAt(x);
          if (w < 0) { ok = false; break; }
          lines.push(x); wl += w;
        }
        if (!ok) continue;
        const g = grayAt(lines[0] + 3, lines[1] - 3) + grayAt(lines[14] + 3, lines[15] - 3);
        const s = wl * g;
        if (!best || s > best.s) best = { s, o, p };
      }
    return best;
  }

  const yA = Math.max(0, b.y0 | 0), yB = Math.min(H - 1, b.y1 | 0);
  const profX = new Array(W).fill(0);
  for (let x = 0; x < W; x++)
    for (let y = yA; y < yB; y += 2) if (lum(x, y) > 245) profX[x]++;
  const grayX = (a, c) => { let n = 0, g = 0; for (let y = yA; y < yB; y += 4) for (let x = a; x < c; x += 2) { n++; if (lum(x, y) < 245) g++; } return n ? g / n : 0; };
  const fx = fit(cellX, x => (x >= 1 && x < W - 1) ? profX[x - 1] + profX[x] + profX[x + 1] : -1,
    grayX, b.x0 - 45, b.x0 + 20);
  if (!fx) return null;

  const xA = Math.max(0, fx.o | 0), xB = Math.min(W - 1, Math.ceil(fx.o + 15 * fx.p));
  const profY = new Array(H).fill(0);
  for (let y = 0; y < H; y++)
    for (let x = xA; x < xB; x += 2) if (lum(x, y) > 245) profY[y]++;
  const grayY = (a, c) => { let n = 0, g = 0; for (let y = a; y < c; y += 2) for (let x = xA; x < xB; x += 4) { n++; if (lum(x, y) < 245) g++; } return n ? g / n : 0; };
  const fy = fit(cellY, y => (y >= 1 && y < H - 1) ? profY[y - 1] + profY[y] + profY[y + 1] : -1,
    grayY, b.y0 - 45, b.y0 + 20);
  if (!fy) return null;
  return { x0: fx.o, y0: fy.o, px: fx.p, py: fy.p, cv };
}

function labeledOverlay(img, g) {
  const ctx = g.cv.getContext('2d');
  ctx.strokeStyle = 'rgba(255,0,0,0.75)'; ctx.lineWidth = 1;
  ctx.fillStyle = 'rgba(255,0,0,0.9)';
  ctx.font = `${Math.max(8, g.px * 0.22) | 0}px monospace`;
  for (let i = 0; i < 16; i++) {
    const x = g.x0 + i * g.px, y = g.y0 + i * g.py;
    ctx.beginPath(); ctx.moveTo(x, g.y0); ctx.lineTo(x, g.y0 + 15 * g.py); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(g.x0, y); ctx.lineTo(g.x0 + 15 * g.px, y); ctx.stroke();
  }
  for (let r = 0; r < 15; r++)
    for (let c = 0; c < 15; c++)
      ctx.fillText(`${r},${c}`, g.x0 + c * g.px + 1, g.y0 + r * g.py + 1 + ctx.measureText('M').width);
  return g.cv.toDataURL('image/jpeg', 0.9).split(',')[1];
}

function cropRun(img, g, run) {
  const cells = [];
  if (run.dir === 'A') {
    const c1 = Math.max(0, run.col - 2), c2 = Math.min(SIZE - 1, run.col + run.word.length + 1);
    for (let c = c1; c <= c2; c++) cells.push([run.row, c]);
  } else {
    const r1 = Math.max(0, run.row - 2), r2 = Math.min(SIZE - 1, run.row + run.word.length + 1);
    for (let r = r1; r <= r2; r++) cells.push([r, run.col]);
  }
  let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
  cells.forEach(([r, c]) => {
    x0 = Math.min(x0, g.x0 + c * g.px); x1 = Math.max(x1, g.x0 + (c + 1) * g.px);
    y0 = Math.min(y0, g.y0 + r * g.py); y1 = Math.max(y1, g.y0 + (r + 1) * g.py);
  });
  const scale = Math.min(4, 900 / Math.max(x1 - x0, y1 - y0));
  const cv = document.createElement('canvas');
  cv.width = (x1 - x0) * scale; cv.height = (y1 - y0) * scale;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x0, y0, x1 - x0, y1 - y0, 0, 0, cv.width, cv.height);
  ctx.fillStyle = 'rgba(255,0,0,0.95)';
  ctx.font = `${Math.max(11, g.px * scale * 0.18) | 0}px monospace`;
  cells.forEach(([r, c]) =>
    ctx.fillText(`${r},${c}`, (g.x0 + c * g.px - x0) * scale + 1, (g.y0 + r * g.py - y0) * scale + 12));
  return cv.toDataURL('image/png').split(',')[1];
}

const STRIP_PROMPT = 'This is an enlarged strip from a word-game board. Each cell has a small red "row,col" label. ' +
  'Report EVERY labeled cell: [row,col,"L"] if it contains a letter tile (lowercase the letter if its superscript is 0 = blank tile), ' +
  'or [row,col,"."] if the cell is empty. Return JSON only: {"cells":[[row,col,"L"|"."],...]}';

$('#read').onclick = async () => {
  const key = getKey();
  const f = $('#photo').files[0];
  if (!key) return $('#photo-status').textContent = 'Add your Gemini API key first.';
  if (!f) return $('#photo-status').textContent = 'Choose a screenshot first.';
  $('#photo-status').textContent = 'Reading board…';
  try {
    const data = await fileToB64(f);
    const mime = f.type || 'image/jpeg';
    const img = await loadImg(data, mime);
    let readData = data, readMime = mime, readPrompt, grid = null;
    try {
      $('#photo-status').textContent = 'Locating grid…';
      const bt = await readImage(key,
        `Look at this ${img.naturalWidth}x${img.naturalHeight} word-game screenshot. Find the 15x15 square board grid. ` +
        'Return JSON only: {"x0":N,"y0":N,"x1":N,"y1":N} = pixel coordinates of the OUTER edges of the board grid ' +
        '(top-left corner of the row-0/col-0 cell, bottom-right corner of the row-14/col-14 cell). ' +
        'Do not include the tile tray or score text.', data, mime);
      const b = JSON.parse(bt.slice(bt.indexOf('{'), bt.lastIndexOf('}') + 1));
      grid = refineGrid(img, b);
      if (grid) {
        readData = labeledOverlay(img, grid);
        readMime = 'image/jpeg';
        readPrompt = 'This is a word-game board with a red grid overlaid. Each cell has a red label "row,col" ' +
          '(0-indexed, row 0 at top, col 0 at left). For every cell containing a letter tile, ' +
          'report [row,col,"LETTER"] using the label in that cell — lowercase the letter if its superscript is 0 (blank tile). ' +
          'Also report the tile tray letters below the board as "rack". ' +
          'Return JSON only: {"tiles":[[row,col,"L"],...],"rack":"..."}';
      }
    } catch (_) { /* fall back to plain read */ }
    if (!readPrompt) {
      readPrompt = 'This image shows a word game: a 15x15 board grid (like Scrabble) and a tile tray of up to 7 letter tiles. ' +
        'Rules: the small superscript number on each tile is its point value, IGNORE it. A tile with superscript 0 is a BLANK tile. ' +
        'Return a JSON object only, no markdown: {"tiles":[[row,col,"LETTER"],...] using 0-indexed row and column (0-14), ' +
        'lowercase the letter for blank tiles, and "rack":"the tray letters, up to 7 chars, ? for a blank tile"}. ' +
        'Check every tile\'s row and column carefully before answering.';
    }
    $('#photo-status').textContent = 'Reading tiles…';
    const txt = await readImage(key, readPrompt, readData, readMime);
    const g = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    if (!Array.isArray(g.tiles)) throw new Error('Read succeeded but format was wrong — retake the screenshot.');
    board = board.map(r => r.map(() => ''));
    g.tiles.forEach(t => {
      const [r, c, ch] = t;
      if (r >= 0 && r < SIZE && c >= 0 && c < SIZE && /^[a-zA-Z]$/.test(String(ch)))
        board[r][c] = String(ch);
    });
    if (g.rack) $('#rack').value = g.rack.replace(/[^A-Za-z?]/g, '').toUpperCase();
    if (grid) {
      for (let pass = 0; pass < 3; pass++) {
        const bad = invalidRuns(board);
        if (!bad.length) break;
        $('#photo-status').textContent = `Re-checking ${bad.length} suspicious word(s)…`;
        for (const run of bad.slice(0, 6)) {
          try {
            const ans = await readImage(key, STRIP_PROMPT, cropRun(img, grid, run), 'image/png');
            const s = JSON.parse(ans.slice(ans.indexOf('{'), ans.lastIndexOf('}') + 1));
            if (Array.isArray(s.cells)) s.cells.forEach(([r, c, v]) => {
              if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return;
              board[r][c] = v === '.' ? '' : (/^[a-zA-Z]$/.test(String(v)) ? String(v) : board[r][c]);
            });
          } catch (_) { /* keep best guess */ }
        }
      }
    }
    const warn = boardWarnings();
    $('#photo-status').textContent = warn
      ? 'Board loaded — WARNING, some words look wrong:' + warn
      : 'Board loaded — check it on the Board tab, fix any misreads, then Find best moves.';
    document.querySelector('[data-tab="board"]').click();
    render();
  } catch (e) {
    $('#photo-status').textContent = 'Could not read the image: ' + e.message;
  }
};
function fileToB64(f) {
  return new Promise((ok, err) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.split(',')[1]);
    r.onerror = err;
    r.readAsDataURL(f);
  });
}

// ---------- boot ----------
loadDict().then(n => setStatus(`Dictionary ready (${n.toLocaleString()} words). Tap a cell to edit.`));
render();
