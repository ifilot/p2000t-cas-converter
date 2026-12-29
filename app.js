"use strict";
const get = id => document.getElementById(id);
const source = get('source');
const nameInput = get('name');
const headerName = get('header-name');
const highlight = get('highlight');
const state = get('state');
const download = get('download');
let previous = '';
let language = 'nl';
const examples = {
  nl: source.defaultValue,
  en: source.defaultValue.replace('HALLO', 'HELLO').replace('IN HET KWADRAAT IS', 'SQUARED IS')
};
const labels = document.querySelectorAll('[data-en]');
for (const label of labels) label.dataset.nl = label.textContent;

function setLanguage(next) {
  const showingExample = source.value === examples[language];
  language = next;
  document.documentElement.lang = next;
  document.title = next === 'nl' ? 'BASIC naar CAS · Philips P2000T' : 'BASIC to CAS · Philips P2000T';
  for (const label of labels) label.textContent = label.dataset[next];
  for (const code of ['nl','en']) get(code).setAttribute('aria-pressed', code === next);
  source.setAttribute('aria-label', next === 'nl' ? 'BASIC-code' : 'BASIC source');
  source.placeholder = next === 'nl' ? '10 PRINT "HALLO"' : '10 PRINT "HELLO"';
  if (showingExample) source.value = examples[next];
  render();
}
for (const code of ['nl','en']) {
  get(code).onclick = () => {
    setLanguage(code);
    try { localStorage.setItem('p2000t-cas-language', code); } catch { /* Storage is optional. */ }
  };
}

function syncScroll() {
  highlight.scrollTop = source.scrollTop;
  highlight.scrollLeft = source.scrollLeft;
}

function render() {
  const fragment = document.createDocumentFragment();
  function paint(style, value) {
    if (!style) return fragment.append(value);
    const span = document.createElement('span');
    span.className = style;
    span.textContent = value;
    fragment.append(span);
  }
  for (const row of source.value.split('\n')) {
    const prefix = /^\s*\d+\s*/.exec(row)?.[0] || '';
    paint('number', prefix);
    const body = row.slice(prefix.length);
    if (row.length <= 255 && !/[^ -~\t]/.test(row)) Cassette.tokenize(body, paint);
    else fragment.append(body);
    fragment.append('\n');
  }
  highlight.replaceChildren(fragment);
  syncScroll();
  update();
}

function update() {
  const filename = nameInput.value.trim();
  headerName.placeholder = filename;
  const name = headerName.value.trim() || filename;
  const nl = language === 'nl';
  get('label').textContent = name;
  try {
    const {program, count} = Cassette.compile(source.value, language);
    if (!filename || /[<>:"/\\|?*]/.test(filename))
      throw Error(nl ? 'Kies een geldige bestandsnaam voor de download.' : 'Enter a valid download filename.');
    const file = Cassette.pack(program, name, language);
    state.textContent = program.length > 0xa000 - 0x6547
      ? (nl ? 'Geheugenuitbreiding nodig' : 'Requires expanded RAM')
      : (nl ? 'Klaar voor omzetting' : 'Ready to convert');
    state.className = '';
    const unit = nl ? (count === 1 ? 'regel' : 'regels') : (count === 1 ? 'line' : 'lines');
    get('stats').textContent = `${count} ${unit}  ·  ${program.length} bytes`;
    download.disabled = false;
    return file;
  } catch (error) {
    state.textContent = error.message;
    state.className = 'error';
    get('stats').textContent = '';
    download.disabled = true;
  }
}

source.oninput = render;
source.onscroll = syncScroll;
nameInput.oninput = headerName.oninput = update;
get('help').onclick = () => document.querySelector('dialog').showModal();
function replaceSource(value) {
  previous = source.value;
  source.value = value;
  source.focus();
  source.setSelectionRange(0,0);
  render();
}
get('clear').onclick = () => {
  if (source.value) replaceSource('');
};
get('example').onclick = () => {
  if (!source.value.trim() || source.value === examples[language] ||
      confirm(language === 'nl' ? 'Je code vervangen door het voorbeeld?' : 'Replace your code with the example?')) replaceSource(examples[language]);
};
source.onkeydown = event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'z' && !source.value && previous) {
    event.preventDefault();
    replaceSource(previous);
  }
};
download.onclick = () => {
  const file = update();
  if (!file) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([file], {type:'application/octet-stream'}));
  link.download = nameInput.value.trim() + '.cas';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
let initialLanguage = 'nl';
try {
  if (localStorage.getItem('p2000t-cas-language') === 'en') initialLanguage = 'en';
} catch { /* Use Dutch when browser storage is disabled. */ }
setLanguage(initialLanguage);
