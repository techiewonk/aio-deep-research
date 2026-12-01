import { decode, digest, id, lines, need, pinned, unique } from './held-text-pins.mjs';

const memberName = name => typeof name === 'string' && name.length <= 100 &&
  name.split('/').every(part => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(part));

// Read only the regular-file subset of uncompressed ustar, in memory; no member is unpacked to disk.
function tarMembers(bytes) {
  const members = new Map();
  const field = (block, start, length) => block.toString('latin1', start, start + length);
  const octal = value => {
    need(/^ *[0-7]+[\0 ]+$/.test(value), 'Invalid tar number');
    return Number.parseInt(value, 8);
  };
  for (let offset = 0; offset + 512 <= bytes.length;) {
    const h = bytes.subarray(offset, offset + 512);
    if (h.every(byte => byte === 0)) {
      need(bytes.length - offset >= 1024 && bytes.length % 512 === 0 &&
        bytes.subarray(offset).every(byte => byte === 0), 'Invalid archive terminator');
      return members;
    }
    need(members.size < 64 && field(h, 257, 8) === 'ustar\0' + '00' &&
      (h[156] === 48 || h[156] === 0) && h.subarray(345, 500).every(byte => byte === 0), 'Unsupported tar member');
    const sum = h.reduce((acc, byte, index) => acc + (index >= 148 && index < 156 ? 32 : byte), 0);
    need(sum === octal(field(h, 148, 8)), 'Invalid tar checksum');
    const rawName = field(h, 0, 100);
    const name = rawName.replace(/\0+$/, '');
    need(memberName(name), 'Invalid archive member name');
    const size = octal(field(h, 124, 12));
    const start = offset + 512;
    const end = start + Math.ceil(size / 512) * 512;
    need(end <= bytes.length && bytes.subarray(start + size, end).every(byte => byte === 0), 'Invalid archive member length or padding');
    unique(members, name, bytes.subarray(start, start + size));
    offset = end;
  }
  throw new Error('Missing archive terminator');
}

export function inventoryTex({ bytes, sha256, version, root }) {
  need(id(version), 'Expected a version identifier');
  pinned(bytes, sha256);
  const members = tarMembers(bytes);
  const files = [...members].map(([member, content]) => ({ member, sha256: digest(content) }));
  const tex = new Map();
  for (const [member, content] of members) {
    if (!/\.(tex|bib)$/.test(member)) continue;
    tex.set(member, lines(decode(content)).map(line => line.split(/(?<!\\)%/, 1)[0]));
  }
  const roots = [...tex].filter(([name, body]) => name.endsWith('.tex') &&
    body.some(line => /^\s*\\documentclass(?:\[[^\]]*\])?\{[^{}]+\}/.test(line)) &&
    body.some(line => /^\s*\\begin\{document\}/.test(line))).map(([name]) => name);
  const base = { version, sha256, files, roots };
  if (root == null) return { ...base, status: roots.length > 1 ? 'ambiguous-root' : 'selection-required' };
  need(roots.includes(root), 'Selected root is not a candidate');
  const seen = new Set(), findings = [], missing = [];
  function visit(member) {
    if (seen.has(member)) return;
    seen.add(member);
    tex.get(member).forEach((content, i) => {
      const line = i + 1;
      const include = /^\s*\\(input|include|bibliography)\{([^{}]+)\}\s*$/.exec(content);
      if (include) {
        const extension = include[1] === 'bibliography' ? '.bib' : '.tex';
        const target = include[2].endsWith(extension) ? include[2] : include[2] + extension;
        if (memberName(target) && tex.has(target)) visit(target);
        else missing.push({ member, line, target });
      } else if (/^\s*\\(?:input|include|bibliography)\b/.test(content)) {
        missing.push({ member, line, target: null });
      }
      const caption = /^\s*\\caption\{([^{}]*)\}/.exec(content);
      const key = /^\s*@\w+\{([\w:.-]+),/.exec(content);
      const match = member.endsWith('.bib') ? (key && ['bibliography-key', key[1]])
        : /^\s*\\begin\{equation\*?\}/.test(content) ? ['equation', null] : caption && ['caption', caption[1]];
      if (match) findings.push({ kind: match[0], value: match[1], member, line });
    });
  }
  visit(root);
  return { ...base, root, status: missing.length ? 'incomplete' : 'inventory-only', findings, missing };
}
