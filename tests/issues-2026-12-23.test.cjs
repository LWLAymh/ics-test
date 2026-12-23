'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const bank = require('../question-bank/web-data/questions.json').questions;
const api = require('../site/question-v5.js');

test('2022 final translation uses the original six-bit page offset and bounds, including every supplied valid PPN', () => {
  const q = bank.find(q => q.id === 'q-ccb48327a3d8aa1c');
  assert.match(q.stem.text, /2\^\{14\}/); assert.match(q.stem.text, /2\^\{12\}/); assert.match(q.stem.text, /2\^\{6\}=64/);
  const va = 0x0395, pageBytes = 2 ** 6, ppnCount = 2 ** 12 / pageBytes;
  assert.ok(va < 2 ** 14);
  const vpn = Math.floor(va / pageBytes), offset = va % pageBytes, set = vpn % (16 / 4), tag = Math.floor(vpn / (16 / 4));
  assert.deepEqual({ vpn, offset, set, tag }, { vpn: 0x0e, offset: 0x15, set: 2, tag: 3 });
  const rows = q.stem.text.split('\n').filter(l => l.trim().startsWith('|')).map(l => l.trim().split('|').slice(1, -1).map(s => s.trim()));
  const tlb = rows.find(r => r.length === 13 && r[0] === String(set)); assert.ok(tlb);
  assert.equal([0, 1, 2, 3].some(i => parseInt(tlb[1 + 3 * i], 16) === tag && tlb[3 + 3 * i] === '1'), false);
  const pageRows = rows.filter(r => r.length === 3 && /^[\da-f]{2}$/i.test(r[0])); assert.equal(pageRows.length, 16);
  for (const r of pageRows) if (r[2] === '1') assert.ok(parseInt(r[1], 16) < ppnCount);
  for (const r of rows.filter(r => r.length === 13 && /^[0-3]$/.test(r[0])))
    for (let i = 0; i < 4; i++) if (r[3 + 3 * i] === '1') assert.ok(parseInt(r[2 + 3 * i], 16) < ppnCount);
  const entry = pageRows.find(r => parseInt(r[0], 16) === vpn); assert.equal(entry[2], '1');
  const pa = parseInt(entry[1], 16) * pageBytes + offset;
  assert.equal(pa, 0x5d5); assert.equal(pa % pageBytes, offset); assert.ok(pa < 2 ** 12);
  for (const v of [pa.toString(16), '05D5', '0x0005d5', '0X005D5']) assert.ok(api.gradeBlanks({ 'legacy-gap-0': v }, q.solution));
  for (const v of ['0x295', '0295', '0x5d4', '0x105d5', '1493']) assert.equal(api.gradeBlanks({ 'legacy-gap-0': v }, q.solution), false);
  assert.doesNotMatch(q.stem.text, /原答案页.*矛盾|0x295|0x5d5/);
});

// Independent reduced graph of the measured Rust circuit, not a count of HCL names.
function hardwareCost(graph) {
  const levels = new Map(), visiting = new Set();
  function level(name) {
    if (levels.has(name)) return levels.get(name);
    assert.ok(!visiting.has(name), 'acyclic combinational graph'); visiting.add(name);
    const { unit, from } = graph[name];
    const depth = Math.max(0, ...from.map(level)) + Number(unit);
    visiting.delete(name); levels.set(name, depth); return depth;
  }
  return 1 + Math.max(...Object.keys(graph).map(level));
}
test('ArchLab 30 counts hardware rather than zero-cost signal aliases and grades the memory-stage CC optimization D', () => {
  const n = (unit, ...from) => ({ unit, from });
  const baseline = { E: n(false), F: n(false), alu: n(true, 'E'), e_valE: n(false, 'alu'),
    reg_cc: n(true, 'e_valE'), cc: n(false, 'reg_cc'), cond: n(true, 'cc'), e_cnd: n(false, 'cond'), d_bubble: n(false, 'e_cnd'),
    imem: n(true, 'F'), ialign: n(true, 'imem') };
  const inline = { E: n(false), F: n(false), alu: n(true, 'E'), reg_cc: n(true, 'alu'), cond: n(true, 'reg_cc'),
    imem: n(true, 'F'), ialign: n(true, 'imem') };
  const memoryCC = { E: n(false), M: n(false), F: n(false), alu: n(true, 'E'), reg_cc: n(true, 'M'), cond: n(true, 'reg_cc'),
    imem: n(true, 'F'), ialign: n(true, 'imem') };
  assert.equal(hardwareCost(baseline), 4); assert.equal(hardwareCost(inline), 4); assert.equal(hardwareCost(memoryCC), 3);
  const aliases = { ...baseline };
  for (let i = 0; i < 100; i++) aliases['alias' + i] = n(false, i ? 'alias' + (i - 1) : 'd_bubble');
  assert.equal(hardwareCost(aliases), 4);
  const q = bank.find(q => q.id === 'q-e58a325b954a5069');
  assert.equal(api.gradeChoice('D', q.solution), true); assert.equal(api.gradeChoice('B', q.solution), false);
  assert.match(q.stem.text, /不新增流水级/); assert.match(q.stem.text, /硬件单元数量加 1/);
  assert.match(q.options.find(o => o.id === 'B').content.text, /不改变串联硬件单元/);
});
