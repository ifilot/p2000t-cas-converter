"use strict";
const get = id => document.getElementById(id);
const source = get('source');
const nameInput = get('name');
const highlight = get('highlight');
const state = get('state');
const download = get('download');
let previous = '';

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
  const name = nameInput.value.trim();
  get('label').textContent = name;
  try {
    const {program, count} = Cassette.compile(source.value);
    const file = Cassette.pack(program, name);
    state.textContent = program.length > 0xa000 - 0x6547 ? 'Requires expanded RAM' : 'Ready to convert';
    state.className = '';
    get('stats').textContent = `${count} line${count === 1 ? '' : 's'}  ·  ${program.length} bytes`;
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
nameInput.oninput = update;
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
  if (!source.value.trim() || source.value === source.defaultValue ||
      confirm('Replace your code with the example?')) replaceSource(source.defaultValue);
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
render();
