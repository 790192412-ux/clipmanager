/**
 * Sanitize a generated output file name.
 *
 * Only characters the target OS really forbids are replaced, and they are mapped to full-width
 * look-alikes so the name stays readable (`倩倩2/3` -> `倩倩2／3`). CJK punctuation such as
 * （）「」，。！？、 is legal on every OS and is preserved as-is.
 *
 * Kept free of electron/window imports so it can be unit-tested; `util.ts` re-exports it.
 */

// Characters Windows forbids in file names
// https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file
const WINDOWS_ILLEGAL_CHARS: Record<string, string> = {
  '<': '＜',
  '>': '＞',
  ':': '：',
  '"': '＂',
  '/': '／',
  '\\': '＼',
  '|': '｜',
  '?': '？',
  '*': '＊',
};

// macOS additionally forbids ':'; '/' is illegal there as well
const MAC_ILLEGAL_CHARS: Record<string, string> = {
  ':': '：',
  '/': '／',
};

// Linux only forbids '/' (NUL is handled as a control character below)
const POSIX_ILLEGAL_CHARS: Record<string, string> = {
  '/': '／',
};

// Control characters (including NUL) cannot be represented in a file name on any OS
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F]/g;

function replaceChars(name: string, replacements: Record<string, string>) {
  return Array.from(name, (char) => replacements[char] ?? char).join('');
}

// `platform` is injectable so tests do not depend on the machine they run on
export default function filenamify(name: string, platform: string = process.platform) {
  const withoutControlChars = name.replaceAll(CONTROL_CHARS, '_');

  if (platform === 'win32') return replaceChars(withoutControlChars, WINDOWS_ILLEGAL_CHARS);
  if (platform === 'darwin') return replaceChars(withoutControlChars, MAC_ILLEGAL_CHARS);
  return replaceChars(withoutControlChars, POSIX_ILLEGAL_CHARS);
}
