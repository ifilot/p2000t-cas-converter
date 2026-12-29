"use strict";

const Cassette = (() => {
  // Philips Cassette BASIC 1.1, in cartridge search order starting at 80h.
  const words = `END FOR NEXT DATA INPUT DIM READ LET GOTO RUN IF RESTORE GOSUB RETURN REM STOP
    CONSOLE WIDTH ELSE TRON TROFF SWAP ERASE DEFSTR DEFINT DEFSNG DEFDBL LINE EDIT ERROR RESUME OUT
    ON WAIT LPRINT DEF POKE PRINT CONT LIST LLIST DELETE AUTO CLEAR CLOAD CSAVE NEW TAB(
    TO FN SPC( USING VARPTR USR ERL ERR STRING$ INSTR THEN NOT STEP + - *
    / ^ AND OR XOR EQV IMP MOD \\ > = < SGN INT ABS FRE
    INP LPOS POS SQR RND LOG EXP COS SIN TAN ATN PEEK CINT CSNG CDBL FIX
    LEN OCT$ HEX$ STR$ VAL ASC CHR$ SPACE$ LEFT$ RIGHT$ MID$ '`.split(/\s+/);
  const base = 0x6547;

  function tokenize(body, paint = () => {}) {
    const bytes = [];
    const upper = body.toUpperCase();
    let data = false;
    let i = 0;
    function literal(end, style, normalize = false) {
      const part = body.slice(i, end);
      paint(style, part);
      for (const c of normalize ? part.toUpperCase() : part) bytes.push(c.charCodeAt(0));
      i = end;
    }
    while (i < body.length) {
      const c = body[i];
      if (c === '"') {
        const end = body.indexOf('"', i + 1);
        literal(end < 0 ? body.length : end + 1, 'string');
      } else if (data || c === ':') {
        if (c === ':') data = false;
        literal(i + 1, '');
      } else {
        const go = upper[i] === 'G' && /^G *O *T *O/.exec(upper.slice(i));
        const code = go ? 0x88 : c === '?' ? 0xa5 :
          0x80 + words.findIndex(word => upper.startsWith(word, i));
        if (code < 0x80) {
          literal(i + 1, '', true);
          continue;
        }
        const size = go ? go[0].length : c === '?' ? 1 : words[code - 0x80].length;
        if (code === 0x92 || code === 0xeb) bytes.push(58);
        if (code === 0xeb) bytes.push(0x8e);
        bytes.push(code);
        paint(code === 0xeb || code === 0x8e ? 'comment' : size > 1 || c === '?' ? 'keyword' : '', body.slice(i, i + size));
        i += size;
        if (code === 0x8e || code === 0xeb) literal(body.length, 'comment');
        data = code === 0x83;
      }
    }
    return bytes;
  }

  function compile(source, language = 'en') {
    const lines = new Map();
    for (const [index, raw] of source.split(/\r\n?|\n/).entries()) {
      const fail = (en, nl) => {
        const message = language === 'nl' ? `Regel ${index + 1} — ${nl}` : `Row ${index + 1} — ${en}`;
        throw Error(message);
      };
      if (/[^ -~\t]/.test(raw)) fail('Use printable ASCII or CHR$() for special characters.', 'Gebruik afdrukbare ASCII-tekens of CHR$() voor speciale tekens.');
      const line = raw.replace(/\t/g, ' ').trimStart();
      if (!line) continue;
      if (line.length > 255) fail('Limit each line to 255 characters.', 'Gebruik maximaal 255 tekens per regel.');
      const match = /^(\d+) *(.*)$/.exec(line);
      if (!match) fail('Start with a BASIC line number.', 'Begin met een BASIC-regelnummer.');
      const number = Number(match[1]);
      if (number > 65529) fail('Line numbers must be 0–65529.', 'Gebruik regelnummers van 0 tot en met 65529.');
      if (lines.has(number)) fail(`Duplicate line number ${number}.`, `Regelnummer ${number} komt meer dan eens voor.`);
      if (!match[2]) fail('Add a statement after the line number.', 'Zet een opdracht achter het regelnummer.');
      const bytes = tokenize(match[2]);
      if (bytes.length > 255) fail('Tokenized line exceeds 255 bytes.', 'Na omzetting is deze regel langer dan 255 bytes.');
      lines.set(number, bytes);
    }
    if (!lines.size) throw Error(language === 'nl' ? 'Voer een BASIC-programma met regelnummers in.' : 'Enter a numbered BASIC program.');
    const program = [];
    for (const [number, bytes] of [...lines].sort(([a],[b]) => a-b)) {
      const next = base + program.length + bytes.length + 5;
      if (next + 2 > 0x10000) throw Error(language === 'nl' ? 'Het programma past niet in de adresruimte van de P2000T.' : 'Program exceeds the P2000T address space.');
      program.push(next & 255, next >> 8, number & 255, number >> 8, ...bytes, 0);
    }
    program.push(0, 0);
    return {program: Uint8Array.from(program), count: lines.size};
  }

  function pack(program, name, language = 'en') {
    if (!/^[\w -]{1,16}$/.test(name) || !name.trim())
      throw Error(language === 'nl' ? 'Vul voor de CAS-header 1–16 letters (A–Z), cijfers, spaties, koppeltekens of lage streepjes in.' : 'Enter a CAS header name using 1–16 letters (A–Z), digits, spaces, hyphens or underscores.');
    const blocks = Math.ceil(program.length / 1024);
    const file = new Uint8Array(blocks * 1280);
    for (let i = 0; i < blocks; i++) {
      const start = i * 1280;
      const header = new DataView(file.buffer, start, 256);
      header.setUint16(0x30, base, true);
      for (const offset of [0x32, 0x34, 0x43]) header.setUint16(offset, program.length, true);
      const label = name.padEnd(16);
      const write = (offset, text) => file.set([...text].map(c => c.charCodeAt(0)), start + offset);
      write(0x36, label.slice(0, 8) + 'BASBN');
      write(0x47, label.slice(8));
      header.setUint8(0x4f, blocks - i);
      file.set(program.subarray(i * 1024, (i+1) * 1024), start + 256);
    }
    return file;
  }
  return {compile, pack, tokenize};
})();
if (typeof module !== 'undefined') module.exports = Cassette;
