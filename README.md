# Philips P2000T BASIC to CAS

[Open the converter](https://ifilot.github.io/p2000t-cas-converter/)

GitHub Actions runs the tests and assembles the site on pull requests and pushes to main. Successful builds on main deploy directly to GitHub Pages using a Pages artifact.

Open index.html directly or copy index.html, style.css, favicon.svg, cassette.svg, app.js and
converter.js to any static web host. No build, network access or ROM is needed.
Run the regression tests with `node converter.test.js`.

Enter numbered Philips Cassette BASIC lines, choose a filename and click Download .CAS.
The optional CAS header name sets the program name shown by the P2000T in every
block. When blank, it follows the download name without the .cas extension.
For a long download name, specify a separate header name of up to 16 characters.
Mount the image in M2000 with a BASIC cartridge, rewind, then enter `CLOAD`
and `RUN` separately. The byte count shows the program size before tape padding.

The editor accepts printable ASCII and converts tabs to single spaces. It sorts
lines numerically, skips blank rows and rejects duplicate line numbers. Use
CHR$() for control codes. Syntax errors and available runtime memory are left
to the interpreter. Programs extending beyond the standard 16 KiB RAM area
require expansion. Leave room for variables, strings and the stack.

## Format and references

- The [Centre for Computing History](https://www.computinghistory.org.uk/pages/cache/FULL-49189.htm)
  identifies the cartridge language as Microsoft BASIC. The converter targets
  Philips Cassette BASIC 1.1. The local BASICEN1.0, BASICNL1.0, BASICNL1.1 and
  BASICNL1.1A2 ROMs in ../p2000t-software/cartridges share the keyword table
  at file offset 0x101C. Each high bit starts a new keyword, numbered 0x80–0xEB.
- The [P2000T manual](https://download.homecomputer.museum/Files/Philips/P2000T/Documentation/P2000T.pdf)
  describes program storage and lists the tokens in table 6. Lines start at
  0x6547 with a little-endian next address and line number, a tokenized body
  and a zero byte. A zero address follows the last line.
- The M2000 implementation in ../p2000t-jws/src/vendor/m2000/P2000.c and
  the images in ../p2000t-software/cassettes establish the container layout.
  Each block contains a 256-byte header and 1024 payload bytes. The machine's
  32-byte descriptor starts at offset 0x30. The two halves of the name go at
  0x36 and 0x47. The remaining block count at 0x4F includes the current block.

During development the tokenizer was compared with the BASIC 1.1 routine at
0x2651 in the M2000 Z80 core. Both the browser demo and a three-block test
program loaded and ran in headless M2000 with the P2000T-IDE monitor and BASIC ROMs.

## CAS header generation

The page starts in Dutch. The NL and EN buttons change the interface, help and
untouched example. The browser remembers the language when local storage is
available. Both languages use the same Philips Cassette BASIC format.

For each 1024 bytes of tokenized program data, `Cassette.pack` creates a fresh
zero-filled block of 1280 bytes. The first 256 bytes form the emulator header.
M2000 copies the 32-byte P2000T descriptor between memory at 0x6030 and file
offset 0x30 within each block. All two-byte fields are little-endian.

| Offset within block | Contents |
| --- | --- |
| 0x30–31 | Load address 0x6547 |
| 0x32–33 | Total file length on a fresh tape, before padding |
| 0x34–35 | Number of meaningful program bytes |
| 0x36–3D | First eight characters of the space-padded 16-character name |
| 0x3E–40 | BAS extension |
| 0x41–42 | B and N markers used by the Dutch BASIC cartridge |
| 0x43–44 | BASIC program length, identical to the other lengths for a fresh save |
| 0x45–46 | Zero |
| 0x47–4E | Last eight characters of the padded name |
| 0x4F | Blocks remaining, including this one |
| 0x100–4FF | Program bytes, padded with zeros in the final block |

For example, `10 PRINT "HI"` produces 13 program bytes, including the final
zero link. The test suite compares the entire 1280-byte image against a
`CSAVE "DEMO"` capture from Philips Cassette BASIC 1.1 NL running in M2000.
