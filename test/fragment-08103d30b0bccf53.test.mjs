import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

// Only this inline program and its own tiny, generated specimens are executed/read.
const program = String.raw`
import base64, hashlib, io, json, re, sys, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

root = Path(sys.argv[1])
ns = dict(x='http://schemas.openxmlformats.org/spreadsheetml/2006/main',
          w='http://schemas.openxmlformats.org/wordprocessingml/2006/main',
          r='http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          rel='http://schemas.openxmlformats.org/package/2006/relationships',
          wp='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing')
def q(name):
    prefix, local = name.split(':')
    return '{' + ns[prefix] + '}' + local

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def write(name, data):
    path = root / name
    with path.open('xb') as out:
        out.write(data)
    return path

def rels(*rows):
    return f'<Relationships xmlns="{ns["rel"]}">' + ''.join(
        f'<Relationship Id="{key}" Type="{ns["r"]}/{kind}" Target="{path}"/>'
        for key, kind, path in rows) + '</Relationships>'

def package(name, parts, main, overrides):
    types = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    for ext, mime in [('rels', 'application/vnd.openxmlformats-package.relationships+xml'),
                      ('xml', 'application/xml'), ('png', 'image/png')]:
        types += f'<Default Extension="{ext}" ContentType="{mime}"/>'
    for path, kind in overrides.items():
        types += f'<Override PartName="/{path}" ContentType="application/vnd.openxmlformats-officedocument.{kind}+xml"/>'
    parts = {'[Content_Types].xml': types + '</Types>',
             '_rels/.rels': rels(('rId1', 'officeDocument', main)), **parts}
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        for path, data in parts.items():
            entry = zipfile.ZipInfo(path)
            entry.create_system = 0
            z.writestr(entry, data)
    return write(name, buf.getvalue())

def xml(z, part):
    return ET.fromstring(z.read(part))

def text_cell(addr, text):
    return f'<c r="{addr}" t="inlineStr"><is><t>{text}</t></is></c>'

def workbook(name, target='B2', legend_styles=(1, 2)):
    def sheet(rows, link, merge=''):
        return (f'<worksheet xmlns="{ns["x"]}"><sheetData>{rows}</sheetData>{merge}'
                f'<hyperlinks><hyperlink ref="A1" location="{link}"/></hyperlinks></worksheet>')
    cover = sheet(f'<row r="1">{text_cell("A1", "Go to counts")}</row>', f'Sheet2!{target}')
    rows = f'<row r="1">{text_cell("A1", "Return to index / samples")}</row>'
    for row, value, style in [(2, 7, legend_styles[0]), (3, 11, legend_styles[1])]:
        rows += f'<row r="{row}"><c r="A{row}" s="{style}"/><c r="B{row}"><v>{value}</v></c></row>'
    styles = f'''<styleSheet xmlns="{ns['x']}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
      <fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FF66CCFF"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFFFCC66"/></patternFill></fill></fills>
      <borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
      <xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0" applyFill="1"/>
      <xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/></cellXfs></styleSheet>'''
    main = 'xl/workbook.xml'
    return package(name, {
        main: f'<workbook xmlns="{ns["x"]}" xmlns:r="{ns["r"]}"><sheets>'
              '<sheet name="Sheet1" sheetId="1" r:id="rId1"/><sheet name="Sheet2" sheetId="2" r:id="rId2"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels': rels(('rId1','worksheet','worksheets/sheet1.xml'),
            ('rId2','worksheet','worksheets/sheet2.xml'), ('rId3','styles','styles.xml')),
        'xl/worksheets/sheet1.xml': cover,
        'xl/worksheets/sheet2.xml': sheet(rows, 'Sheet1!A1', '<mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>'),
        'xl/styles.xml': styles,
    }, main, {main: 'spreadsheetml.sheet.main', 'xl/styles.xml': 'spreadsheetml.styles',
              **{f'xl/worksheets/sheet{i}.xml': 'spreadsheetml.worksheet' for i in (1, 2)}})

def workbook_copy(source):
    part = 'xl/worksheets/sheet2.xml'
    buf = io.BytesIO()
    labels = {'1': 'Group', '2': 'Dawn', '3': 'Dusk'}
    with zipfile.ZipFile(source) as src, zipfile.ZipFile(buf, 'w') as dst:
        for name in src.namelist():
            data = src.read(name)
            if name == part:
                sheet = ET.fromstring(data)
                for row in sheet.findall('x:sheetData/x:row', ns):
                    number = row.get('r')
                    cell = ET.SubElement(row, q('x:c'), {'r': 'C' + number, 't': 'inlineStr'})
                    ET.SubElement(ET.SubElement(cell, q('x:is')), q('x:t')).text = labels[number]
                data = ET.tostring(sheet, encoding='utf-8')
            entry = zipfile.ZipInfo(name)
            entry.create_system = 0
            dst.writestr(entry, data)
    copy = write('reviewed.xlsx', buf.getvalue())
    with zipfile.ZipFile(source) as src, zipfile.ZipFile(copy) as dst:
        assert src.namelist() == dst.namelist()
        assert [name for name in src.namelist() if src.read(name) != dst.read(name)] == [part]
    return copy

def inspect_workbook(path):
    values, links, styles, findings = {}, {}, {}, []
    with zipfile.ZipFile(path) as z:
        sheets = xml(z, 'xl/workbook.xml').findall('x:sheets/x:sheet', ns)
        parts = {item.get('Id'): item.get('Target') for item in xml(z, 'xl/_rels/workbook.xml.rels')}
        style_xml = xml(z, 'xl/styles.xml')
        xfs = style_xml.findall('x:cellXfs/x:xf', ns)
        fills = style_xml.findall('x:fills/x:fill', ns)
        for sheet in sheets:
            name = sheet.get('name')
            if re.fullmatch(r'Sheet[0-9]+', name):
                findings.append(['ambiguous-sheet-name', name])
            data = xml(z, 'xl/' + parts[sheet.get(q('r:id'))])
            for cell in data.findall('x:sheetData/x:row/x:c', ns):
                address = f'{name}!{cell.get("r")}'
                value = cell.findtext('x:v', namespaces=ns)
                if cell.get('t') == 'inlineStr':
                    value = cell.findtext('x:is/x:t', namespaces=ns)
                values[address] = (cell.get('t', 'n'), value)
                fill = fills[int(xfs[int(cell.get('s', '0'))].get('fillId'))]
                color = fill.find('x:patternFill/x:fgColor', ns)
                styles[address] = None if color is None else color.get('rgb')
            for merge in data.findall('x:mergeCells/x:mergeCell', ns):
                if re.fullmatch(r'[A-Z]+1:[A-Z]+1', merge.get('ref')):
                    findings.append(['merged-header', f'{name}!{merge.get("ref")}'])
            for link in data.findall('x:hyperlinks/x:hyperlink', ns):
                links[f'{name}!{link.get("ref")}'] = link.get('location')
    legend = ['Sheet2!A2', 'Sheet2!A3']
    fill_values = {styles[k] for k in legend}
    if len(fill_values) == 2 and None not in fill_values and all(values[k][1] is None for k in legend):
        if not all(values.get(k.replace('!A', '!C'), ('', None))[1] for k in legend):
            findings.append(['color-only-groups', 'Sheet2!A2:A3'])
    return {'sha256': sha(path), 'findings': findings, 'values': values,
            'linkChecks': [[start, end, start in values and end in values] for start, end in links.items()],
            'manual': {'keyboard': 'not-run', 'screen-reader': 'not-run'}}

def word(name, repaired=False):
    main = 'word/document.xml'
    # A tiny raster inside a normal inline image; the surrounding specimen assigns it meaning.
    png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAAAAABzHgM7AAAADElEQVR4nGNgGLwAAACcAAEWwTIJAAAAAElFTkSuQmCC')
    heading = '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' if repaired else ''
    bold = '' if repaired else '<w:rPr><w:b/></w:rPr>'
    desc = ' descr="Marker identifying the north trail count station."' if repaired else ''
    doc = f'''<w:document xmlns:w="{ns['w']}" xmlns:r="{ns['r']}" xmlns:wp="{ns['wp']}"
      xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
      xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>
      <w:p>{heading}<w:r>{bold}<w:t>Trail counts</w:t></w:r></w:p>
      <w:p><w:r><w:t>The marker below identifies the station used for the count.</w:t></w:r></w:p>
      <w:p><w:r><w:drawing><wp:inline><wp:extent cx="9525" cy="9525"/>
      <wp:docPr id="1" name="Count station marker"{desc}/><a:graphic>
      <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>
      <pic:nvPicPr><pic:cNvPr id="1" name="station.png"/><pic:cNvPicPr/></pic:nvPicPr>
      <pic:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
      <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="9525" cy="9525"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
      </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p></w:body></w:document>'''
    return package(name, {main: doc, 'word/media/station.png': png,
        'word/_rels/document.xml.rels': rels(('rId1','styles','styles.xml'), ('rId2','image','media/station.png')),
        'word/styles.xml': f'<w:styles xmlns:w="{ns["w"]}"><w:style w:type="paragraph" w:styleId="Heading1">'
                           '<w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>',
    }, main, {main: 'wordprocessingml.document.main', 'word/styles.xml': 'wordprocessingml.styles'})

def inspect_word(path):
    findings, headings, descriptions = [], [], []
    with zipfile.ZipFile(path) as z:
        doc = xml(z, 'word/document.xml')
        levels = {s.get(q('w:styleId')): s.find('w:pPr/w:outlineLvl', ns)
                  for s in xml(z, 'word/styles.xml').findall('w:style', ns)}
        for i, p in enumerate(doc.findall('w:body/w:p', ns), 1):
            label = ''.join(t.text or '' for t in p.findall('w:r/w:t', ns))
            location = f'word/document.xml body/p[{i}]'
            style = p.find('w:pPr/w:pStyle', ns)
            level = levels.get(style.get(q('w:val'))) if style is not None else None
            if level is not None:
                headings.append([location, label, level.get(q('w:val'))])
            elif label == 'Trail counts' and p.find('w:r/w:rPr/w:b', ns) is not None:
                findings.append(['pseudo-heading', location, 'medium', 'Apply Home > Styles > Heading 1.'])
            for props in p.findall('.//wp:docPr', ns):
                if props.get('name') == 'Count station marker':
                    where = f'{location} wp:docPr[@id="{props.get("id")}"]'
                    description = props.get('descr', '').strip()
                    if description:
                        descriptions.append([where, description])
                    else:
                        findings.append(['missing-informative-alt', where, 'high',
                                         'Open the picture Alt Text pane, enter a purpose-based description, and do not mark it decorative.'])
    return {'findings': findings, 'headings': headings, 'descriptions': descriptions}

def pdf():
    text = b'BT /F1 12 Tf 36 100 Td (Trail counts) Tj ET\n'
    objects = [b'<< /Type /Catalog /Pages 2 0 R /Lang (en-US) >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
        f'<< /Length {len(text)} >>\nstream\n'.encode() + text + b'endstream',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    data, offsets = b'%PDF-1.4\n', []
    for i, obj in enumerate(objects, 1):
        offsets.append(len(data))
        data += f'{i} 0 obj\n'.encode() + obj + b'\nendobj\n'
    xref = len(data)
    data += b'xref\n0 6\n0000000000 65535 f \n' + b''.join(f'{o:010d} 00000 n \n'.encode() for o in offsets)
    return write('counts.pdf', data + f'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())

def inspect_pdf(path):
    data = path.read_bytes()
    # This observer intentionally recognizes only the built-in classic xref shape.
    trailer = re.search(rb'trailer\n<< /Size 6 /Root (\d+) 0 R >>\nstartxref\n(\d+)\n%%EOF\n$', data)
    if not trailer or not data.startswith(b'%PDF-1.4\n'):
        raise ValueError('not the expected synthetic PDF shape')
    root_id, xref = map(int, trailer.groups())
    prefix, section, span, *entries = data[xref:trailer.start()].splitlines()
    assert prefix == b'xref' and section == b'0 6' and span == b'0000000000 65535 f ' and len(entries) == 5
    offset = int(entries[root_id - 1][:10])
    number, catalog = data[offset:data.index(b'\nendobj\n', offset)].split(b'\n', 1)
    assert number == f'{root_id} 0 obj'.encode() and b'/Type /Catalog' in catalog
    return {'findings': [['missing-structure-tree', f'Catalog ({root_id} 0 R)', 'high']] if
                         b'/StructTreeRoot' not in catalog else [],
            'language': re.search(rb'/Lang \(([^)]+)\)', catalog).group(1).decode()}

def review(path):
    record = {'file': path.name, 'sha256': sha(path)}
    if path.suffix == '.docx':
        return {**record, 'format': 'DOCX', **inspect_word(path),
                'manual': {'navigation-pane': 'not-run', 'screen-reader': 'not-run', 'alt-quality': 'not-run'}}
    if path.suffix == '.pdf':
        return {**record, 'format': 'PDF', **inspect_pdf(path),
                'manual': {'reading-order': 'not-run', 'screen-reader': 'not-run'}}
    return {**record, 'format': 'unsupported', 'observations': 'not-run'}

if sys.argv[2] == 'workbook':
    source = workbook('source.xlsx')
    original = source.read_bytes()
    before = inspect_workbook(source)
    after = inspect_workbook(workbook_copy(source))
    assert original == source.read_bytes()
    print(json.dumps({'before': before, 'after': after, 'sourceAfterSha256': sha(source),
                      'broken': inspect_workbook(workbook('broken.xlsx', target='Z9'))['linkChecks'],
                      'noGroupContrast': inspect_workbook(workbook('same-fill.xlsx', legend_styles=(1, 1)))['findings']}))
elif sys.argv[2] == 'documents':
    source = word('counts.docx')
    original = source.read_bytes()
    files = [pdf(), source, write('counts.xyz', b'Trail counts draft\n')]
    before = [review(path) for path in files]
    after = review(word('counts-reviewed.docx', repaired=True))
    assert original == source.read_bytes()
    print(json.dumps({'before': before, 'after': after, 'sourceAfterSha256': sha(source)}))
else:
    raise ValueError('unknown specimen set')
`;

const python = process.env.FRAGMENT_08103_PYTHON;
const scratch = process.env.FRAGMENT_08103_SCRATCH;
const skip = !python || !scratch ? 'Opt in with FRAGMENT_08103_PYTHON and FRAGMENT_08103_SCRATCH (absolute trusted paths)' : false;
function specimen(t, kind) {
  assert.ok(isAbsolute(python) && isAbsolute(scratch), 'Use absolute trusted paths');
  const dir = mkdtempSync(join(realpathSync(scratch), 'fragment-08103-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const child = spawnSync(realpathSync(python), ['-I', '-S', '-B', '-c', program, dir, kind], {
    cwd: dir, encoding: 'utf8', timeout: 10_000, maxBuffer: 65_536, windowsHide: true,
  });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

const structuralFindings = [
  ['ambiguous-sheet-name', 'Sheet1'], ['ambiguous-sheet-name', 'Sheet2'], ['merged-header', 'Sheet2!A1:B1'],
];
const links = [['Sheet1!A1', 'Sheet2!B2', true], ['Sheet2!A1', 'Sheet1!A1', true]];
const manualWorkbook = { keyboard: 'not-run', 'screen-reader': 'not-run' };
test('report ambiguous sheet names, merged header and fill-only groups from the source workbook', { skip }, t => {
  const { before, noGroupContrast, sourceAfterSha256 } = specimen(t, 'workbook');
  assert.deepEqual(before.findings, [...structuralFindings, ['color-only-groups', 'Sheet2!A2:A3']]);
  assert.deepEqual(noGroupContrast, structuralFindings);
  assert.equal(sourceAfterSha256, before.sha256);
  assert.deepEqual([before.values['Sheet2!B2'], before.values['Sheet2!B3']], [['n', '7'], ['n', '11']]);
  t.diagnostic(`source.xlsx=${before.sha256}`);
});

test('review a separate text-cue workbook copy, preserving source bytes and rechecking internal links', { skip }, t => {
  const { before, after, sourceAfterSha256, broken } = specimen(t, 'workbook');
  assert.equal(before.sha256, '81a7afcfe237050b2c4b717c0c1a044dcc90ec98d948917145b181a9997933e8');
  assert.equal(after.sha256, '707fc40bae052c765401f36afb606d899860a5cdc0a3533267b24c8639c9e66d');
  assert.equal(before.sha256, sourceAfterSha256);
  assert.deepEqual(after.values, { ...before.values, 'Sheet2!C1': ['inlineStr', 'Group'],
    'Sheet2!C2': ['inlineStr', 'Dawn'], 'Sheet2!C3': ['inlineStr', 'Dusk'] });
  assert.deepEqual(after.findings, structuralFindings);
  assert.deepEqual(before.linkChecks, links);
  assert.deepEqual(after.linkChecks, links);
  assert.deepEqual(broken, [['Sheet1!A1', 'Sheet2!Z9', false], links[1]]);
  assert.deepEqual(before.manual, manualWorkbook);
  assert.deepEqual(after.manual, manualWorkbook);
  t.diagnostic(`reviewed.xlsx=${after.sha256}; internal links ${JSON.stringify(after.linkChecks)}; no keyboard or screen reader run`);
});

const docManual = { 'navigation-pane': 'not-run', 'screen-reader': 'not-run', 'alt-quality': 'not-run' };
const wordFindings = [
  ['pseudo-heading', 'word/document.xml body/p[1]', 'medium', 'Apply Home > Styles > Heading 1.'],
  ['missing-informative-alt', 'word/document.xml body/p[3] wp:docPr[@id="1"]', 'high',
    'Open the picture Alt Text pane, enter a purpose-based description, and do not mark it decorative.'],
];
test('inventory digested PDF, DOCX and unsupported bytes with separate manual work', { skip }, t => {
  const { before: [pdf, docx, unsupported], after } = specimen(t, 'documents');
  t.diagnostic([pdf, docx, unsupported, after].map(row => `${row.file}=${row.sha256}`).join('; '));
  assert.deepEqual(pdf, { file: 'counts.pdf', sha256: 'c1faba98231745088d0f6ff125e4ba14e78321aafa833e04779d60071f94d510', format: 'PDF',
    findings: [['missing-structure-tree', 'Catalog (1 0 R)', 'high']], language: 'en-US',
    manual: { 'reading-order': 'not-run', 'screen-reader': 'not-run' } });
  assert.deepEqual(docx, { file: 'counts.docx', sha256: '60b1204db75e8f3edacfbc4bc7ab55f9e69b2c1cbe8cb8a94df1cc31639c4d0d', format: 'DOCX', findings: wordFindings,
    headings: [], descriptions: [], manual: docManual });
  assert.deepEqual(unsupported, { file: 'counts.xyz', sha256: '9360f9d5ab53edcf33d36241f5e3da23e7bd3eb19f6a5e50773b3388a7cdc41f',
    format: 'unsupported', observations: 'not-run' });
});

test('locate the DOCX heading and image defects, then inspect repaired native metadata', { skip }, t => {
  const { before: [, source, unsupported], after, sourceAfterSha256 } = specimen(t, 'documents');
  assert.deepEqual(source.findings, wordFindings);
  assert.equal(source.sha256, sourceAfterSha256);
  assert.notEqual(source.sha256, after.sha256);
  assert.deepEqual(after, { file: 'counts-reviewed.docx', sha256: '7db1d16b300ecf6b736bf042c31e61f58ad23a8701e878815bf3bd0297981fe1', format: 'DOCX', findings: [],
    headings: [['word/document.xml body/p[1]', 'Trail counts', '0']],
    descriptions: [['word/document.xml body/p[3] wp:docPr[@id="1"]', 'Marker identifying the north trail count station.']],
    manual: docManual });
  assert.equal(unsupported.format, 'unsupported');
  assert.equal(unsupported.observations, 'not-run');
});
