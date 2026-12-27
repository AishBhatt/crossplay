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

$('#solve').onclick = () => {
  const rack = $('#rack').value.toUpperCase().replace(/[^A-Z?]/g, '');
  if (rack.length > 7) return setStatus('Rack max 7 tiles.');
  setStatus('Searching…');
  setTimeout(() => {
    const t0 = performance.now();
    const moves = findMoves(board, rack);
    setStatus(`${moves.length} legal moves in ${(performance.now() - t0).toFixed(0)}ms`);
    showMoves(moves.slice(0, 25));
  }, 30);
};

function setStatus(s) { $('#status').textContent = s; }

function showMoves(moves) {
  const ol = $('#moves');
  ol.innerHTML = '';
  moves.forEach(m => {
    const li = document.createElement('li');
    const pos = String.fromCharCode(65 + m.row) + (m.col + 1) + (m.dir === 'D' ? '↓' : '→');
    li.innerHTML = `<span class="mv-score">${m.score}</span><b>${m.word}</b>` +
      `<span class="mv-pos">${pos}</span>` +
      (m.cross.length ? `<span class="mv-pos">+ ${m.cross.map(x => x.word).join(', ')}</span>` : '');
    li.onclick = () => render(m.tiles);
    ol.appendChild(li);
  });
  if (!moves.length) ol.innerHTML = '<li>No legal moves — try swapping tiles.</li>';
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
  const key = localStorage.getItem('gemini_key');
  const f = $('#f-photo').files[0];
  if (!key) return alert('Add your Gemini API key in the Photo tab first.');
  if (!f) return alert('Choose a photo of your tiles first.');
  try {
    const data = await fileToB64(f);
    const prompt = 'This photo shows a row of letter tiles (a word game tile tray, up to 7 tiles). ' +
      'Return a JSON object only, no markdown: {"rack":"the letters left to right, up to 7 chars, ? for a blank tile"}. Best guess if unsure.';
    let txt;
    try { txt = await readBoardInteractions(key, prompt, data, f.type || 'image/jpeg'); }
    catch (e) { txt = await readBoardGenerate(key, await pickModel(key), prompt, data, f.type || 'image/jpeg'); }
    const g = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    $('#f-rack').value = (g.rack || '').replace(/[^A-Za-z?]/g, '').toUpperCase().slice(0, 7);
    $('#f-go').click();
  } catch (e) {
    alert('Could not read letters: ' + e.message);
  }
};

// ---------- photo mode (Gemini) ----------
// ?key=AIza... in the URL saves the key to this device, then stays in the URL.
const urlKey = new URLSearchParams(location.search).get('key');
if (urlKey) {
  localStorage.setItem('gemini_key', urlKey);
  // Keep ?key= in the URL so Add-to-Home-Screen bakes it into the icon.
  $('#photo-status').textContent = 'Key saved from link ✓';
}
$('#apikey').value = localStorage.getItem('gemini_key') || '';
$('#savekey').onclick = () => {
  localStorage.setItem('gemini_key', $('#apikey').value.trim());
  $('#photo-status').textContent = 'Key saved on this device.';
};
$('#photo').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const img = $('#preview');
  img.src = URL.createObjectURL(f);
  img.hidden = false;
};
// New Google "Interactions API" (v1beta) — what current keys support.
async function readBoardInteractions(key, prompt, data, mime) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions?key=' + key, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' }, // simple request = no CORS preflight
    body: JSON.stringify({
      model: 'gemini-helium', store: false,
      input: [
        { type: 'text', text: prompt },
        { type: 'image', data, mime_type: mime },
      ],
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error((j.error && j.error.message) || 'HTTP ' + res.status);
  let txt = j.output_text || '';
  (j.steps || []).forEach(s => {
    const out = s.model_output || (s.type === 'model_output' ? s : null);
    if (out) (out.content || []).forEach(b => { txt += (b.text || (b.textContent && b.textContent.text) || ''); });
  });
  if (!txt) throw new Error('Empty response from model');
  return txt;
}

// Legacy generateContent path (older keys).
async function pickModel(key) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?key=' + key);
  const j = await res.json();
  const ok = (j.models || []).filter(m =>
    (m.supportedGenerationMethods || []).includes('generateContent'));
  if (!ok.length) throw new Error('No usable models for this key: ' + ((j.error && j.error.message) || 'none'));
  const name = m => m.name.split('/').pop();
  const flash = ok.filter(m => /flash/i.test(name(m)));
  const pool = (flash.length ? flash : ok).map(m => name(m)).sort().reverse();
  return pool[0];
}
async function readBoardGenerate(key, model, prompt, data, mime) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` + key,
    { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [
          { text: prompt },
          { inline_data: { mime_type: mime, data } }] }],
        generationConfig: { response_mime_type: 'application/json' } }) });
  const j = await res.json();
  if (!res.ok) throw new Error((j.error && j.error.message) || 'HTTP ' + res.status);
  return j.candidates[0].content.parts.map(p => p.text || '').join('');
}
$('#read').onclick = async () => {
  const key = localStorage.getItem('gemini_key');
  const f = $('#photo').files[0];
  if (!key) return $('#photo-status').textContent = 'Add your Gemini API key first.';
  if (!f) return $('#photo-status').textContent = 'Choose a screenshot first.';
  $('#photo-status').textContent = 'Reading board…';
  try {
    const data = await fileToB64(f);
    const mime = f.type || 'image/jpeg';
    const prompt = 'This is a screenshot of the NYT Crossplay game (a 15x15 grid like Scrabble, plus a tile tray of up to 7 letter tiles at the bottom). ' +
      'Return a JSON object only, no markdown: {"board": [exactly 15 strings of 15 characters each, one per board row left-to-right top-to-bottom, ' +
      '"." for an empty square, an uppercase letter for a tile, lowercase for a blank tile], ' +
      '"rack": "the tray letters, up to 7 chars, ? for a blank tile"}. Best guess if unsure.';
    let txt, lastErr;
    try {
      txt = await readBoardInteractions(key, prompt, data, mime);
    } catch (e1) {
      lastErr = 'interactions: ' + e1.message;
      try {
        const model = await pickModel(key);
        txt = await readBoardGenerate(key, model, prompt, data, mime);
      } catch (e2) {
        throw new Error('Gemini API: ' + lastErr + ' | generateContent: ' + e2.message);
      }
    }
    const g = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    if (!g.board || g.board.length !== 15 || g.board.some(r => typeof r !== 'string'))
      throw new Error('Read succeeded but board shape was wrong — retake the screenshot showing the full grid.');
    board = g.board.map(row => row.padEnd(15, '.').slice(0, 15).split('')
      .map(ch => ch === '.' ? '' : ch));
    if (g.rack) $('#rack').value = g.rack.replace(/[^A-Za-z?]/g, '').toUpperCase();
    $('#photo-status').textContent = 'Board loaded — check it on the Board tab, fix any misreads, then Find best moves.';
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
