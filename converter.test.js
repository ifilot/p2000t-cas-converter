const test = require('node:test');
const assert = require('node:assert/strict');
const {compile, pack, tokenize} = require('./converter');

test('Philips Cassette BASIC 1.1 ROM tokenization samples', () => {
  for (const [source, hex] of [
    ['? "Hello"', 'a5202248656c6c6f22'],
    ['go to 5:go sub 3', '8820353a474f205355422033'],
    ['if a=2 then print 3 else print 5', '8a2041ca3220ba20a52033203a9220a52035'],
    ["' hi", '3a8eeb206869'],
    ['data foo,"a:b",c:print', '8320666f6f2c22613a62222c633aa5'],
    ['rem Print', '8e205072696e74'],
    ['print chr$(12)', 'a520e628313229']
  ]) assert.equal(Buffer.from(tokenize(source)).toString('hex'), hex, source);
});

test('sorted linked list, little endian line numbers and final null link', () => {
  const {program} = compile('65529 END\r\n\n0?1');
  assert.deepEqual([...program], [0x4e,0x65,0,0,0xa5,49,0,0x54,0x65,0xf9,0xff,0x80,0,0,0]);
});

test('block boundaries, split names, lengths and padding', () => {
  for (const size of [1023,1024,1025,2500]) {
    const data = new Uint8Array(size).fill(42);
    const file = Buffer.from(pack(data, 'ABCDEFGHIJKLMNOP'));
    const blocks = Math.ceil(size / 1024);
    assert.equal(file.length, blocks * 1280);
    for (let i=0; i<blocks; i++) {
      const block = file.subarray(i*1280,(i+1)*1280);
      assert.equal(block.readUInt16LE(48), 0x6547);
      for (const offset of [50,52,67]) assert.equal(block.readUInt16LE(offset),size);
      assert.equal(block.toString('ascii',54,67),'ABCDEFGHBASBN');
      assert.equal(block.toString('ascii',71,79),'IJKLMNOP');
      assert.equal(block[79],blocks-i);
      const used = Math.min(1024,size-i*1024);
      assert.ok(block.subarray(256,256+used).every(x=>x===42));
      assert.ok(block.subarray(256+used).every(x=>x===0));
    }
  }
});

test('invalid input', () => {
  for (const s of ['', 'PRINT', '10', '65530 END', '1 END\n01 END', '1 ? "€"', '1 REM'+'x'.repeat(251)])
    assert.throws(()=>compile(s));
  assert.throws(()=>pack(compile('0 END').program,'A/B'));
});

test('whole cassette matches BASIC 1.1 NL CSAVE "DEMO" in M2000', () => {
  const {program} = compile('10 PRINT "HI"');
  const expected = Buffer.alloc(1280);
  // Bytes captured from the emulator. Everything outside these ranges is zero.
  expected.write('47650d000d0044454d4f20202020424153424e0d000000202020202020202001', 0x30, 'hex');
  expected.write('52650a00a52022484922000000', 0x100, 'hex');
  assert.deepEqual(Buffer.from(pack(program, 'DEMO')), expected);
});

test('language affects diagnostics and leaves the cassette unchanged', () => {
  assert.throws(() => compile('10 END\n10 END', 'nl'), /Regel 2.*Regelnummer 10/);
  assert.throws(() => compile('10 END\n10 END', 'en'), /Row 2.*Duplicate line number 10/);
  const image = lang => pack(compile('10 PRINT "TEST"', lang).program, 'TEST', lang);
  assert.deepEqual(image('nl'), image('en'));
});
