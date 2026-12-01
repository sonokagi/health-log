const storageKey = 'health-log.records';
const candidateKey = 'health-log.memo-candidates';
const defaultCandidates = ['少し', 'かなり', 'せき', '鼻水', '頭痛', 'のどの痛み', 'だるさ', '動悸'];
const add = document.querySelector('#add');
const back = document.querySelector('#back');
const openSettings = document.querySelector('#open-settings');
const screenTitle = document.querySelector('#screen-title');
const settings = document.querySelector('#settings');
const candidateForm = document.querySelector('#candidate-form');
const newCandidate = document.querySelector('#new-candidate');
const candidateList = document.querySelector('#candidate-list');
const candidateError = document.querySelector('#candidate-error');
const content = document.querySelector('main');
const editor = document.querySelector('#editor');
const form = document.querySelector('#record-form');
const recordedAt = document.querySelector('#recorded-at');
const temperature = document.querySelector('#temperature');
const memo = document.querySelector('#memo');
const memoWords = document.querySelector('#memo-words');
const memoCandidates = document.querySelector('#memo-candidates');
const memoPosition = document.querySelector('#memo-position');
const graphemes = new Intl.Segmenter('ja', { granularity: 'grapheme' });
const save = document.querySelector('#save');
const deleteActions = document.querySelector('#delete-actions');
const deleteButton = document.querySelector('#delete');
const error = document.querySelector('#error');
const empty = document.querySelector('#empty');
const list = document.querySelector('#records');
const history = document.querySelector('#history');

let records = [];
let editingId = null;
let storageReady = false;
let candidates = defaultCandidates;

function nowForInput() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function resetForm() {
  editingId = null;
  form.reset();
  if (memoPosition) memoPosition.hidden = true;
  recordedAt.value = nowForInput();
  editor.setAttribute('aria-label', '体調を記録');
  save.textContent = '保存';
  deleteActions.hidden = true;
}

function showScreen(screen, title, focusTarget) {
  const showingHistory = screen === history;
  history.hidden = !showingHistory;
  editor.hidden = screen !== editor;
  settings.hidden = screen !== settings;
  add.hidden = !showingHistory;
  openSettings.hidden = !showingHistory;
  back.hidden = showingHistory;
  screenTitle.textContent = title;
  content.scrollTop = 0;
  focusTarget.focus({ preventScroll: true });
}

function openEditor() {
  error.textContent = '';
  showScreen(editor, '体調入力', editor);
}

function closeEditor() {
  resetForm();
  showScreen(history, '体調メモ', add);
}

function candidateButton(label, type = 'button') {
  const button = document.createElement('button');
  button.type = type;
  button.textContent = label;
  return button;
}

function renderCandidates() {
  memoCandidates.replaceChildren(...candidates.map((word) => candidateButton(word)));
  candidateList.replaceChildren();
  candidates.forEach((word, index) => {
    const item = document.createElement('li');
    const row = document.createElement('form');
    row.className = 'candidate-row';
    const field = document.createElement('input');
    field.type = 'text';
    field.value = word;
    field.setAttribute('aria-label', `候補 ${index + 1}`);
    const update = candidateButton('変更', 'submit');
    const remove = candidateButton('削除');
    remove.className = 'danger';
    row.addEventListener('submit', (event) => {
      event.preventDefault();
      saveCandidate(field.value, index);
    });
    remove.addEventListener('click', () => {
      persistCandidates(candidates.filter((_, position) => position !== index));
    });
    row.append(field, update, remove);
    item.append(row);
    candidateList.append(item);
  });
}

function persistCandidates(nextCandidates) {
  try {
    localStorage.setItem(candidateKey, JSON.stringify(nextCandidates));
    candidates = nextCandidates;
    candidateError.textContent = '';
  } catch {
    candidateError.textContent = '候補を保存できませんでした。最後に保存した候補を表示しています。';
  }
  candidateForm.reset();
  renderCandidates();
}

function saveCandidate(value, index = candidates.length) {
  const word = value.trim();
  if (!word || candidates.some((candidate, position) => position !== index && candidate === word)) {
    candidateError.textContent = word ? '同じ候補が登録されています。' : '候補を入力してください。';
    return;
  }
  const nextCandidates = [...candidates];
  nextCandidates[index] = word;
  persistCandidates(nextCandidates);
}

function readRecords() {
  const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (!Array.isArray(stored)) throw new Error('Invalid records');
  return stored;
}

function persist(nextRecords) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(nextRecords));
  } catch {
    error.textContent = '変更を保存できませんでした。ブラウザーの保存設定や空き容量を確認してください。';
    return false;
  }
  records = nextRecords;
  error.textContent = '';
  renderRecords();
  return true;
}

function renderRecords() {
  const sorted = [...records].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  empty.hidden = !storageReady || sorted.length > 0;
  list.replaceChildren();

  for (const record of sorted) {
    const item = document.createElement('li');
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'panel record-card';
    card.addEventListener('click', () => editRecord(record));
    const summary = document.createElement('span');
    summary.className = 'record-summary';
    const [date, clock] = record.recordedAt.split('T');
    const [, month, day] = date.split('-');
    const weekday = '日月火水木金土'[new Date(date).getUTCDay()];
    const time = document.createElement('time');
    time.dateTime = record.recordedAt;
    time.textContent = `${Number(month)}/${Number(day)}（${weekday}） ${clock}`;
    summary.append(time);

    if (record.temperature !== '') {
      const reading = document.createElement('span');
      reading.className = 'reading';
      reading.textContent = `${record.temperature}℃`;
      summary.append(reading);
    }
    card.append(summary);
    if (record.memo) {
      const note = document.createElement('span');
      note.className = 'memo';
      note.textContent = record.memo;
      card.append(note);
    }

    item.append(card);
    list.append(item);
  }
}

function editRecord(record) {
  editingId = record.id;
  recordedAt.value = record.recordedAt;
  temperature.value = record.temperature;
  memo.value = record.memo;
  memo.setSelectionRange(memo.value.length, memo.value.length);
  editor.setAttribute('aria-label', '記録を編集');
  save.textContent = '変更を保存';
  deleteActions.hidden = false;
  openEditor();
}

deleteButton.addEventListener('click', () => {
  if (editingId === null) return;
  if (!window.confirm('この記録を削除しますか？')) return;
  if (!persist(records.filter((entry) => entry.id !== editingId))) return;
  closeEditor();
});

memo.addEventListener('focus', () => {
  if (memoPosition) memoPosition.hidden = true;
});

memoWords?.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;

  const start = memo.selectionStart;
  const end = memo.selectionEnd;
  const segments = graphemes.segment(memo.value);
  const previous = start > 0 ? segments.containing(start - 1).index : 0;
  const nextSegment = segments.containing(end);
  const next = nextSegment ? nextSegment.index + nextSegment.segment.length : end;

  switch (button.dataset.action) {
    case 'left':
      memo.setSelectionRange(previous, previous);
      break;
    case 'right':
      memo.setSelectionRange(next, next);
      break;
    case 'delete':
      memo.setRangeText('', previous, start, 'end');
      break;
    default:
      memo.setRangeText(button.textContent, start, end, 'end');
  }

  if (memoPosition) {
    const position = memo.selectionStart;
    const caret = document.createElement('span');
    caret.className = 'caret';
    memoPosition.replaceChildren(
      memo.value.slice(0, position),
      caret,
      memo.value.slice(position),
    );
    memoPosition.hidden = false;
    const frame = memoPosition.getBoundingClientRect();
    const marker = caret.getBoundingClientRect();
    if (marker.top < frame.top) memoPosition.scrollTop += marker.top - frame.top;
    if (marker.bottom > frame.bottom) memoPosition.scrollTop += marker.bottom - frame.bottom;
    memo.scrollTop = memoPosition.scrollTop;
  }
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!storageReady) return;
  const record = {
    id: editingId ?? crypto.randomUUID(),
    recordedAt: recordedAt.value,
    temperature: temperature.value,
    memo: memo.value,
  };
  const nextRecords = editingId
    ? records.map((entry) => entry.id === editingId ? record : entry)
    : [...records, record];
  if (!persist(nextRecords)) return;
  closeEditor();
});

add.addEventListener('click', () => {
  resetForm();
  openEditor();
});

openSettings.addEventListener('click', () => {
  renderCandidates();
  showScreen(settings, '入力候補', settings);
});

back.addEventListener('click', () => {
  if (!settings.hidden) {
    candidateForm.reset();
    candidateError.textContent = '';
    showScreen(history, '体調メモ', openSettings);
  } else {
    error.textContent = '';
    closeEditor();
  }
});

candidateForm.addEventListener('submit', (event) => {
  event.preventDefault();
  saveCandidate(newCandidate.value);
});

try {
  const stored = localStorage.getItem(candidateKey);
  if (stored !== null) {
    const saved = JSON.parse(stored);
    if (!Array.isArray(saved) || saved.some((word) => typeof word !== 'string')) throw new Error('Invalid candidates');
    candidates = saved;
  }
} catch {
  candidateError.textContent = '端末の候補を読み込めませんでした。';
}
renderCandidates();

resetForm();
try {
  records = readRecords();
  storageReady = true;
} catch {
  add.disabled = true;
  error.textContent = '端末の記録を読み込めませんでした。ブラウザーの保存設定を確認してください。';
}
renderRecords();
