'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const api = require('../site/question-v5.js');
const bank = require('../question-bank/web-data/questions.json').questions;
require('./prompt-images.test.cjs');
require('./math-authoring.test.cjs');
require('./stage2-2025.test.cjs');
require('./audit-2026-11.test.cjs');
require('./followup-audit.test.cjs');
require('./issues-2026-11-15.test.cjs');
require('./relocation-blanks.test.cjs');
require('./answer-slots.test.cjs');
require('./hex-inputs.test.cjs');
require('./labtest-2025.test.cjs');
require('./labtest-2026.test.cjs');
require('./issues-2026-12-23.test.cjs');

test('inline reference display uses explicit exact/select keys, never a prose parser or grading mutation', () => {
  const exact = { method: 'exact', acceptedAnswers: ['x != 1', '1 != x'] };
  assert.equal(api.blankReferenceText(exact), 'x != 1');
  assert.equal(api.blankReferenceText({ method: 'exact', acceptedAnswers: ['0'] }), '0');
  assert.equal(api.blankReferenceText({ method: 'self' }), null);
  assert.equal(api.blankReferenceText(null), null);
  const blank = { input: { options: [{ value: 'A', label: '<img onerror=alert(1)>' }, { value: 'B', label: 'B · >=' }] } };
  assert.equal(api.blankReferenceText({ method: 'selection', correctValues: ['A', 'B'] }, blank), '<img onerror=alert(1)>、B · >=');
  assert.deepEqual(exact.acceptedAnswers, ['x != 1', '1 != x']);
});

test('2026 stage test 1 preserves all 25 source questions and 49 objective blanks', () => {
  const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
  for (const [name, expected] of [
    ['exam-v2.pdf', '8707fc5bec09e6a84b5992551473b93e9a332f6226ee8828f5556020a7ef77b5'],
    ['answers-v2.pdf', '2705ed9c35a44c95b7ac533d1891f02a87a5ff28257c539b34f9fb17f0a7fbd1'],
  ]) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '../question-bank/原文/阶段测验/2026-stage1', name))).digest('hex'), expected);
  const paper = require('../question-bank/authored/papers.json').papers.find(p => p.id === 'p-3eac9aa5d6f749a1');
  const qs = paper.questionIds.map(id => bank.find(q => q.id === id));
  assert.equal(paper.displayName, '2026阶段测验（第1次）');
  assert.equal(paper.sourceCollection, 'pku-exam'); assert.equal(paper.examKind, 'stage-test'); assert.equal(paper.sequence, 1);
  assert.equal(qs.length, 25); assert.ok(qs.every(Boolean));
  assert.deepEqual(qs.map(q => q.paperOrder), Array.from({ length: 25 }, (_, i) => i + 1));
  assert.deepEqual(qs.reduce((counts, q) => { counts[q.type] = (counts[q.type] || 0) + 1; return counts; }, {}),
    { fill: 22, composite: 1, 'multiple-choice': 2 });
  assert.equal(qs.reduce((n, q) => n + (q.stem.blanks?.length || 0), 0), 49);
  assert.ok(qs.every(q => q.publication.state === 'published' && q.publication.basis === 'source-import' && q.publication.reviewer === null));
  const duplicated = qs.filter(q => q.number.minor.display === '4.2');
  assert.equal(duplicated.length, 2); assert.notEqual(duplicated[0].number.display, duplicated[1].number.display);
  assert.deepEqual(duplicated[1].parts.map(p => p.solution.correctOptionIds), [['C'], ['B']]);
  assert.match(paper.coverage.note, /缺一题2分/);
  const floats = qs.find(q => q.id === 'q-e41402b74638e0ba');
  assert.equal(floats.stem.text.match(/```c/g).length, 1, 'cross-page float listing stays continuous');
  const loop = qs.find(q => q.id === 'q-9d421c3e0a8da37e');
  assert.deepEqual(loop.stem.blanks.map(b => b.id), ['b', 'value']);
  assert.ok(api.gradeBlank('x&3', loop.solution.blankAnswers[0]));
  assert.ok(!api.gradeBlank('result += x & 3;', loop.solution.blankAnswers[0]), 'only the missing expression belongs in the blank');
  const run = qs.find(q => q.id === 'q-8a1b23001222404d');
  assert.ok(api.gradeBlank('leaq\t8( %rsp ),%rdi', run.solution.blankAnswers[0]));
  assert.ok(api.gradeBlank('lea 8(rsp), rdi', run.solution.blankAnswers[0]), 'source marking instructions accept omitted percent/q');
  assert.ok(!api.gradeBlank('movq 8(%rsp), %rdi', run.solution.blankAnswers[0]));
  const overflow = qs.find(q => q.id === 'q-87169ced45da2981');
  assert.deepEqual(overflow.solution.blankAnswers.map(r => r.acceptedAnswers?.[0] || r.correctValues[0]), ['0x11E8', '31', '0x401200', 'no']);
  assert.match(overflow.stem.text, /阻止越界写入本身/);
  for (const q of qs.filter(q => q.type === 'fill')) {
    const correct = Object.fromEntries(q.solution.blankAnswers.map(r => [r.blankId, r.acceptedAnswers?.[0] || r.correctValues[0]]));
    assert.equal(api.gradeBlanks(correct, q.solution), true, q.number.display);
    for (const rule of q.solution.blankAnswers) {
      assert.equal(api.gradeBlank('', rule), false, q.number.display + ' missing blank');
      assert.equal(api.gradeBlank('WRONG_VALUE', rule), false, q.number.display + ' wrong blank');
      if (rule.method === 'selection') {
        const choices = q.stem.blanks.find(b => b.id === rule.blankId).input.options;
        assert.ok(choices.length > rule.correctValues.length, 'dropdown must include wrong candidates');
        for (const option of choices) assert.equal(api.gradeBlank(option.value, rule), rule.correctValues.includes(option.value));
      } else for (const alias of rule.acceptedAnswers) assert.ok(api.gradeBlank(alias, rule), q.number.display + ' alias: ' + alias);
    }
  }
});

test('opt-in C token comparison ignores spacing but preserves token and literal boundaries', () => {
  const rule=answer=>({method:'exact',acceptedAnswers:[answer],
    normalize:{trimWhitespace:true,caseSensitive:true,syntax:'c-tokens'}});
  for(const input of ['x+y','x + y','x\t+\ty'])
    assert.equal(api.gradeBlank(input,rule('x + y')),true,input);
  for(const input of ['foo(p+1)',' foo ( p + 1 ) ','foo\t(\np+1\n)'])
    assert.equal(api.gradeBlank(input,rule('foo(p + 1)')),true,input);
  for(const input of ['fo o(p+1)','FOO(p+1)','foo(p+2)','foo(p+1);','foo(p+1)// hide code','foo(p+1)/*x*/'])
    assert.equal(api.gradeBlank(input,rule('foo(p + 1)')),false,input);
  assert.equal(api.gradeBlank('unsigned\tint',rule('unsigned int')),true);
  assert.equal(api.gradeBlank('unsignedint',rule('unsigned int')),false);
  assert.equal(api.gradeBlank('x + + y',rule('x + +y')),true);
  assert.equal(api.gradeBlank('x++ + y',rule('x + +y')),false);
  assert.equal(api.gradeBlank('n ! = 1',rule('n != 1')),false);
  assert.equal(api.gradeBlank('"a b"',rule('"a b"')),true);
  assert.equal(api.gradeBlank('"ab"',rule('"a b"')),false);
  assert.equal(api.gradeBlank('"A b"',rule('"a b"')),false);
  assert.equal(api.gradeBlank('"a b',rule('"a b"')),false);
  assert.equal(api.gradeBlank('u8 "a b"',rule('u8"a b"')),false);
  assert.equal(api.gradeBlank('255',rule('0xff')),false);
  assert.equal(api.gradeBlank('3*85',rule('255')),false);
  assert.equal(api.gradeBlank(' '.repeat(4097)+'foo(p+1)',rule('foo(p+1)')),false);
  assert.equal(api.gradeBlank('foo(p+1)',{...rule('foo(p+1)'),normalize:{trimWhitespace:true,caseSensitive:true}}),true);
  assert.equal(api.gradeBlank('foo(p+1)',{...rule('foo(p + 1)'),normalize:{trimWhitespace:true,caseSensitive:true}}),false);
  const plain={method:'exact',acceptedAnswers:['hello world'],normalize:{trimWhitespace:true,caseSensitive:true}};
  assert.equal(api.gradeBlank('helloworld',plain),false);
  assert.equal(api.gradeBlank('hello  world',plain),false);
});

test('opt-in AT&T spacing preserves instruction, register and statement boundaries', () => {
  const instruction={method:'exact',acceptedAnswers:['leaq (%rax,%rcx,1), %rax'],
    normalize:{trimWhitespace:true,caseSensitive:true,syntax:'att-instruction'}};
  for(const input of ['leaq\t( %rax , %rcx , 1 ) ,%rax','leaq (%rax,%rcx,1),%rax'])
    assert.equal(api.gradeBlank(input,instruction),true,input);
  for(const input of ['leaq(%rax,%rcx,1),%rax','leaq (% rax,%rcx,1),%rax',
    'leaq (%rax,%rcx,1) %rax','leaq (%rax,%rcx,4),%rax',
    'leaq (%rax,%rcx,1),%rax; ret','leaq (%rax,%rcx,1),\n%rax',
    'leaq (%rax,%rcx,1),%rax # comment'])
    assert.equal(api.gradeBlank(input,instruction),false,input);
  const operand={method:'exact',acceptedAnswers:['-0x18(%rbp)'],
    normalize:{trimWhitespace:true,caseSensitive:false,syntax:'att-operand'}};
  assert.equal(api.gradeBlank('-0x18 ( %rbp )',operand),true);
  assert.equal(api.gradeBlank('-0x18(% rbp)',operand),false);
  assert.equal(api.gradeBlank('-0x18(%rbp)\nret',operand),false);
  const literal={...operand,acceptedAnswers:['"a b"']};
  assert.equal(api.gradeBlank('"a  b"',literal),false);
  assert.equal(api.gradeBlank('"A b"',literal),false);
  assert.equal(api.gradeBlank('ret',{...instruction,acceptedAnswers:['ret']}),true);
  assert.equal(api.gradeBlank('retq',{...instruction,acceptedAnswers:['ret']}),false);
  assert.equal(api.gradeBlank('foo',{...operand,acceptedAnswers:['foo'],normalize:{...operand.normalize,syntax:'unknown'}}),false);
});

test('new reports accept equivalent float expressions and LEA displacements without changing call timing', () => {
  const expression=bank.find(q=>q.id==='q-0300000000000057').parts[0];
  const ret2=expression.solution.blankAnswers.find(r=>r.blankId==='ret2');
  for(const value of ['c + d * 2','d * 2 + c','c+d*2','d*2+c','c + 2 * d','2*d+c'])
    assert.equal(api.gradeBlank(value,ret2),true,value);
  for(const value of ['(c+d)*2','c+d','c+4*d'])
    assert.equal(api.gradeBlank(value,ret2),false,value);
  assert.match(expression.stem.text,/不是 NaN/);
  const foo=bank.find(q=>q.id==='q-1d4f3586e8bd5b5c');
  const b9=foo.solution.blankAnswers.find(r=>r.blankId==='b9');
  for(const value of ['-1','-0x1','-0X01']) assert.equal(api.gradeBlank(value,b9),true,value);
  for(const value of ['1','0xff','$-0x1']) assert.equal(api.gradeBlank(value,b9),false,value);
  assert.equal(Buffer.from([0xff]).readInt8(0),-1);
  assert.doesNotMatch(foo.stem.text,/^（[1-9][0-3]?）$/m);
  const stack=bank.find(q=>q.id==='q-3d1423df07ea83f3');
  assert.deepEqual(stack.solution.correctOptionIds,['C']);
  assert.equal(api.gradeChoice(['C'],stack.solution),true);
  assert.equal(api.gradeChoice(['A'],stack.solution),false);
  assert.match(stack.stem.text,/Gets.*尚未执行、也尚未返回/);
  assert.match(stack.solution.reference.text,/属于调用者.*getbuf/);
  assert.match(stack.solution.reference.text,/0x401cc2/);
  const incoming=0x1000, allocated=incoming-0x38, afterCall=allocated-8, afterReturn=afterCall+8;
  assert.equal(incoming-afterCall,0x40);
  assert.equal(incoming-afterReturn,0x38);
});

test('2019 midterm caller blanks require an immediate prefix and the correct string offset', () => {
  const q=bank.find(q=>q.id==='q-873f08e7b04463d8');
  const rules=Object.fromEntries(q.solution.blankAnswers.map(r=>[r.blankId,r]));
  for(const value of ['$0x8','$0x08','$8']) assert.equal(api.gradeBlank(value,rules['slot-6']),true,value);
  for(const value of ['0x8','8','$0x10']) assert.equal(api.gradeBlank(value,rules['slot-6']),false,value);
  for(const value of ['str + 10','str+N','str + N','&str[N]','&str[10]'])
    assert.equal(api.gradeBlank(value,rules['slot-13']),true,value);
  for(const value of ['str+M','str + M','(str+M)','s.u.str_u','str[10]'])
    assert.equal(api.gradeBlank(value,rules['slot-13']),false,value);
  assert.equal(api.gradeBlank('s.str_s',rules['slot-12']),false);
  const answers=Object.fromEntries(q.solution.blankAnswers.map(r=>[r.blankId,r.acceptedAnswers[0]]));
  assert.equal(api.gradeBlanks(answers,q.solution),true);
  assert.match(q.stem.text,/4006ec:  c6 45 d8 00/);
  assert.match(q.stem.text,/40072c:  48 83 c0 08/);
  assert.doesNotMatch(q.stem.text,/[‘’]/);
  assert.match(q.stem.text,/LP64/);
  assert.match(q.solution.reference.text,/str \+ M.*不正确/);
  const s=-0x30, u=s+8;
  assert.equal(u,-0x28);
  assert.equal(Buffer.from([0xd8]).readInt8(0),u);
  assert.equal('0123456789abcd'.slice(10),'abcd');
  assert.notEqual('0123456789abcd'.slice(5),'abcd');
});

test('October 12 reports fix unsigned overflow and accept full-width LEA alternatives', () => {
  const integer = bank.find(q=>q.id==='q-b9417a58e44059bb');
  const rules = Object.fromEntries(integer.solution.blankAnswers.map(r=>[r.blankId,r]));
  assert.equal(39+((-127+256)%256),168);
  assert(168<256);
  assert.equal(api.gradeBlank(['no'],rules['unsigned-r1-c3']),true);
  assert.equal(api.gradeBlank(['yes'],rules['unsigned-r1-c3']),false);
  const answers = Object.fromEntries(integer.solution.blankAnswers.map(r=>[r.blankId,
    r.method==='selection'?r.correctValues:r.acceptedAnswers[0]]));
  assert.equal(api.gradeBlanks(answers,integer.solution),true);
  assert.match(integer.stem.text,/整数提升/);
  assert.match(integer.solution.reference.text,/39 \+ 129 = 168/);
  const array = bank.find(q=>q.id==='q-a44ec5ff33556a53');
  const add = array.solution.blankAnswers.find(r=>r.blankId==='add-column');
  for(const code of [
    'addq %rcx, %rax', 'leaq (%rax,%rcx), %rax',
    'leaq (%rax, %rcx), %rax', 'leaq (%rcx,%rax),%rax',
    'leaq (%rcx, %rax, 1), %rax'
  ]) assert.equal(api.gradeBlank(code,add),true,code);
  for(const code of [
    'leaq %rcx, %rax', 'leaq (%rax,%rcx,4), %rax',
    'leaq (%rax,%rcx), %rcx', 'leal (%eax,%ecx), %eax',
    'movq (%rax,%rcx), %rax', 'addl %ecx, %eax'
  ]) assert.equal(api.gradeBlank(code,add),false,code);
  assert.match(array.solution.reference.text,/不使用这些条件码/);
});

test('new October 11 reports qualify float types, share judgment givens and fix union alignment', () => {
  const float = bank.find(q=>q.id==='q-f96f55c9c2cfd494');
  assert.match(float.stem.text,/同一种浮点格式/);
  assert.deepEqual(float.solution.correctOptionIds,['D']);
  // The mixed-format counterexample is real, not an answer-key change.
  const a=2**24, b=Math.fround(a), x=Math.fround(1);
  assert.equal(a>b,false);
  assert.equal(a+x>Math.fround(b+x),true);
  const exact=-(2**-54);
  const low=Math.fround(Math.fround(1+2**-53)-Math.fround(1+3*2**-54));
  const high=(1+2**-53)-(1+3*2**-54);
  assert.equal(low,0);
  assert.equal(high,-(2**-52));
  assert(Math.abs(high-exact)>Math.abs(low-exact));
  const judgment=bank.find(q=>q.id==='q-155f1dde880cc7e5');
  assert.match(judgment.stem.text,/double dx =/);
  assert.deepEqual(judgment.parts.map(p=>p.solution.correctOptionIds[0]),['A','A','B','B']);
  assert.match(judgment.parts[1].solution.reference.text,/True/);
  assert.match(judgment.parts[1].solution.reference.text,/53 位/);
  const union=bank.find(q=>q.id==='q-a52d536a178598a6');
  const output=union.parts.find(p=>p.id==='q-9b7cd569a8bd4748');
  const rule=output.solution.blankAnswers.find(r=>r.blankId==='line-3');
  assert.equal(api.gradeBlank('24',rule),true);
  assert.equal(api.gradeBlank('20',rule),false);
  assert.match(output.solution.reference.text,/8 字节对齐/);
  const abi=bank.find(q=>q.id==='q-f30a858658c5a553');
  assert.deepEqual(abi.solution.correctOptionIds,['C']);
  assert.match(abi.solution.reference.text,/D 是正确说法/);
  const zero=bank.find(q=>q.id==='q-d3c830eb8ed35d68');
  const zeroRule=zero.solution.blankAnswers.find(r=>r.blankId==='negative-zero');
  for(const value of ['0','0.0','+0','+0.0','-0','-0.0']) assert.equal(api.gradeBlank(value,zeroRule),true,value);
  for(const value of ['1','-1','0x80000000']) assert.equal(api.gradeBlank(value,zeroRule),false,value);
  assert.doesNotMatch(zero.stem.text,/请保留零的符号/);
});

test('October 11 follow-up reports supply prerequisites, restore 11 float blanks, and grade whole output', () => {
  const swap=bank.find(q=>q.id==='q-1d549f83cb6e20a7');
  assert.match(swap.stem.text,/void inplace_swap\(int \*x, int \*y\)/);
  assert.match(swap.stem.text,/void reverse_array/);
  const fp=bank.find(q=>q.id==='q-d077d3270d2bb69f');
  assert.equal(fp.type,'fill'); assert.equal(fp.stem.blanks.length,11);
  assert.equal(fp.solution.blankAnswers.length,11);
  assert(fp.solution.blankAnswers.every(r=>r.method!=='self'));
  const answers=Object.fromEntries(fp.solution.blankAnswers.map(r=>[r.blankId,
    r.method==='selection'?r.correctValues:r.acceptedAnswers[0]]));
  assert.equal(api.gradeBlanks(answers,fp.solution),true);
  for(const blank of fp.stem.blanks) {
    assert.equal(api.gradeBlanks({...answers,[blank.id]:undefined},fp.solution),false,blank.id);
    assert.equal(api.gradeBlanks({...answers,[blank.id]:'wrong'},fp.solution),false,blank.id);
  }
  const output=bank.find(q=>q.id==='q-339849bc860968a1');
  const rule=output.solution.blankAnswers[0];
  assert.equal(api.gradeBlank('result: 16',rule),true);
  assert.equal(api.gradeBlank('16',rule),false,'whole-line blank needs the prefix');
  // A prefix already supplied by the stem must not be required again.
  const fragment=bank.find(q=>q.id==='q-e70504f6b9e42492');
  const fragmentRule=fragment.solution.blankAnswers[0];
  assert.equal(api.gradeBlank('2',fragmentRule),true);
  assert.equal(api.gradeBlank('counter = 2',fragmentRule),false);
  const concurrent=bank.find(q=>q.id==='q-6e0eea29f44ce37d');
  assert.equal(concurrent.classification.primaryModuleId,'concurrent_programming');
  assert(concurrent.parts.every(p=>p.moduleIds.includes('concurrent_programming')));
  assert.match(concurrent.parts[1].stem.text,/\/\* 09 \*\/     for/);
  assert.match(concurrent.parts[1].solution.reference.text,/大于等于/);
  const custom=bank.find(q=>q.id==='q-28abf0da673e7840');
  assert.deepEqual(custom.solution.correctOptionIds,['D']);
  assert.match(custom.stem.text,/IEEE/);
  const precedence=bank.find(q=>q.id==='q-4e2859f161b0083a');
  assert.deepEqual(precedence.solution.correctOptionIds,['A','B','C']);
  assert.match(precedence.stem.text,/32 位机器数模型/);
  assert.match(precedence.options[3].content.text,/z<<5 - z<<3/);
  assert.match(precedence.solution.reference.text,/不能将缺失的括号默默补上/);
});

test('common-problem audit keeps real Markdown tables and rejects private-use extraction noise across the bank', () => {
  const md=require('../site/vendor/markdown-it/markdown-it.min.js')({html:false,breaks:false});
  for(const q of bank) for(const u of[q,...(q.parts||[])]) {
    const sections=[['stem',u.stem.text],['reference',u.solution.reference.text],
      ...(u.options||[]).map(o=>['option:'+o.id,o.content.text])];
    for(const [kind,text]of sections) {
      const inline=md.parse(text,{}).filter(t=>t.type==='inline').flatMap(t=>t.children||[]);
      for(const token of inline.filter(t=>t.type==='text')) {
        assert.doesNotMatch(token.content,/\|\s*:?-{3,}:?\s*\|/,q.id+'/'+u.id+'/'+kind+' has an unparsed table delimiter');
        assert.doesNotMatch(token.content,/[\uE000-\uF8FF]/,q.id+'/'+kind+' has private-use extraction noise');
      }
    }
  }
  for(const id of['q-29d43f7b6a1ce085','q-33c2e7a0d1489f56','q-28f1c9a4076bde35']) {
    const q=bank.find(q=>q.id===id);
    assert.doesNotMatch(q.stem.text+q.solution.reference.text,/[ᵗᵘ]/);
  }
  for(const id of['q-2b8b77844036d027','q-94cf3a41c9e79f2a','q-ef0018499602cc08','q-c62b001d3da02a1b']) {
    const q=bank.find(q=>q.id===id);
    assert(md.parse(q.stem.text,{}).some(t=>t.type==='fence'&&t.info==='c'),id+' needs its referenced code');
  }
  const allocator=bank.find(q=>q.id==='q-85a85b345e99accf');
  assert.match(allocator.stem.text,/4 字节头部/); assert.match(allocator.stem.text,/没有脚部/);
  const explanation=bank.find(q=>q.id==='q-5d9ff50c3d2ec4b1');
  const restoredFunction=md.parse(explanation.parts[0].solution.reference.text,{}).filter(t=>t.type==='fence'&&t.info==='c');
  assert.equal(restoredFunction.length,1);
  assert.match(restoredFunction[0].content,/int myfunction\(int a\[\], int b\[\], int c\[\], int d\)/);
  assert.match(restoredFunction[0].content,/return d;/);
  const sizeofQuestion=bank.find(q=>q.id==='q-f81cf90920e892cb');
  assert(!md.parse(sizeofQuestion.solution.reference.text,{}).some(t=>(t.children||[]).some(c=>c.type==='em_open')));
});

test('x86-64 near-return blanks explicitly accept ret and retq without changing Y86 answers', () => {
  const cases = [
    ['q-1d4f3586e8bd5b5c', null, 'b11'],
    ['q-44f11b5f6c3a79d5', null, 'q13'],
    ['q-101768ad11b3e033', null, 'asm-13'],
    ['q-39f3f84bc46decbc', 'q-c62728deb08346bb', 'q12-ret-before-else'],
  ];
  for (const [id, partId, blankId] of cases) {
    const question = bank.find(q=>q.id===id);
    const unit = partId ? question.parts.find(p=>p.id===partId) : question;
    const rule = unit.solution.blankAnswers.find(r=>r.blankId===blankId);
    assert.deepEqual([...rule.acceptedAnswers].sort(), ['ret', 'retq']);
    for (const answer of ['ret', 'retq', ' RETQ ']) assert.equal(api.gradeBlank(answer,rule),true,id);
    for (const answer of ['retw', 'retl', 'lretq', 'iretq', 'ret $8', 'retq $8', 'return']) {
      assert.equal(api.gradeBlank(answer,rule),false,id+'/'+answer);
    }
    assert.match(unit.solution.reference.text, /retq/);
  }
  const y86 = bank.find(q=>q.id==='q-a340b29e1c78d56f').solution.blankAnswers.find(r=>r.blankId==='b5');
  assert.equal(api.gradeBlank(y86.acceptedAnswers[0],y86),true);
  assert.equal(api.gradeBlank(y86.acceptedAnswers[0].replace(/\bret$/, 'retq'),y86),false);
});

test('binary bit patterns accept explicit grouped and continuous forms, not missing or changed bits', () => {
  const cases = [
    ['q-b9417a58e44059bb', 'unsigned-r1-c1', '0000 0000', '00000000'],
    ['q-b9417a58e44059bb', 'two-s-complement-r2-c1', '1000 0000', '10000000'],
    ['q-fe8ac6d2306ebac9', 'denormalized-bits', '0 0000 1111', '000001111'],
    ['q-fe8ac6d2306ebac9', 'min-normal-bits', '0 0001 0000', '000010000'],
    ['q-fe8ac6d2306ebac9', 'max-normal-bits', '0 1110 1111', '011101111'],
    ['q-d96a81c92222abf6', 'a', '1 100011 00000', '110001100000'],
    ['q-d96a81c92222abf6', 'b', '0 111011 00010', '011101100010'],
    ['q-d96a81c92222abf6', 'c', '1 111111 00000', '111111100000'],
    ['q-ac2f0dc843d3564e', 'b3-r2-c1', '100 10', '10010'],
    ['q-ac2f0dc843d3564e', 'b9-r3-c1', '110 00', '11000'],
    ['q-ac2f0dc843d3564e', 'b3-16-r4-c1', '000 11', '00011'],
    ['q-ac2f0dc843d3564e', 'b15-2-r5-c1', '110 00', '11000'],
  ];
  for (const [id, blankId, grouped, continuous] of cases) {
    const rule = bank.find(q=>q.id===id).solution.blankAnswers.find(r=>r.blankId===blankId);
    assert.equal(api.gradeBlank(grouped,rule),true,id+'/'+blankId);
    assert.equal(api.gradeBlank(continuous,rule),true,id+'/'+blankId);
    assert.equal(api.gradeBlank(' '+continuous+' ',rule),true);
    assert.equal(api.gradeBlank(continuous.slice(1),rule),false);
    assert.equal(api.gradeBlank(continuous+'0',rule),false);
    assert.equal(api.gradeBlank((continuous[0]==='0'?'1':'0')+continuous.slice(1),rule),false);
  }
  // A list of possible outputs is not a binary bit pattern: do not merge its values.
  const output = bank.find(q=>q.id==='q-a52d536a178598a6').parts.find(p=>p.id==='q-9b7cd569a8bd4748');
  const rule = output.solution.blankAnswers.find(r=>r.blankId==='line-4');
  assert.equal(api.gradeBlank('0 1',rule),true);
  assert.equal(api.gradeBlank('01',rule),false);
});

test('per-blank grading uses the same explicit exact/selection rules without judging subjective blanks', () => {
  const exact={method:'exact',acceptedAnswers:['n != 1'],normalize:{trimWhitespace:true,caseSensitive:true}};
  assert.equal(api.gradeBlank(' n != 1 ',exact),true);
  assert.equal(api.gradeBlank('n == 1',exact),false);
  assert.equal(api.gradeBlank(['n != 1'],exact),false);
  assert.equal(api.gradeBlank(undefined,exact),false);
  assert.equal(api.gradeBlank('anything',{method:'self'}),null);
  assert.equal(api.gradeBlank('anything',undefined),null);
  const selection={method:'selection',correctValues:['a','b']};
  assert.equal(api.gradeBlank(['b','a'],selection),true);
  assert.equal(api.gradeBlank(['a'],selection),false);
  assert.equal(api.gradeBlank(['a','b','b'],selection),false);
  assert.equal(api.gradeBlank([],selection),false);
});

test('October 11 reports restore real blanks, distinguish fragments, and keep open semaphore designs subjective', () => {
  const md=require('../site/vendor/markdown-it/markdown-it.min.js')({html:false,breaks:false});
  const textbook=bank.find(q=>q.id==='q-f7d13a9c61e54b28');
  const answers=Object.fromEntries(textbook.solution.blankAnswers.map(r=>[r.blankId,r.acceptedAnswers[0]]));
  assert.equal(api.gradeBlanks({...answers,vcd:'(b+c)<<2'},textbook.solution),true);
  assert.equal(api.gradeBlanks({...answers,vcd:'(b+c)>>2'},textbook.solution),false);
  assert.equal(api.gradeBlanks({...answers,a:'case 5'},textbook.solution),false);
  assert.equal(api.gradeBlanks({...answers,ca:'c=b^15'},textbook.solution),false);
  assert.equal(api.gradeBlanks({...answers,c:'7',d:'7'},textbook.solution),false);
  assert.match(textbook.solution.reference.text,/各空实际应填写/);
  const restored=bank.find(q=>q.id==='q-a70c753abad8eb3c');
  assert.equal(restored.type,'fill');assert.equal(restored.stem.blanks.length,15);
  const assembly=md.parse(restored.stem.text,{}).filter(t=>t.type==='fence'&&t.info==='asm');
  assert.equal(assembly.length,1);assert.match(assembly[0].content,/\.L10:/);
  const restoredKeys=Object.fromEntries(restored.solution.blankAnswers.map(r=>[r.blankId,r.acceptedAnswers[0]]));
  assert.equal(api.gradeBlanks({...restoredKeys,'expr-11':'3*b+3*c'},restored.solution),true);
  assert.equal(api.gradeBlanks({...restoredKeys,'expr-8':'c=b^31'},restored.solution),false);
  const semaphore=bank.find(q=>q.id==='q-06903e5136e1ac18');
  assert.equal(semaphore.type,'short-answer');assert.equal(semaphore.solution.grading,'self');
  assert.equal(semaphore.stem.blanks,undefined);assert.equal(semaphore.solution.blankAnswers,undefined);
  assert.match(semaphore.solution.reference.text,/V\(&mutex1\); V\(&empty1\); P\(&empty2\);/);
  const asm=bank.find(q=>q.id==='q-3469f6f994d8a49f').parts[1];
  assert.equal(api.gradeBlanks({'save-rbx':'%rbx,-0x10(%rsp)','save-rbp':'%rbp,-0x8(%rsp)'},asm.solution),true);
  assert.equal(api.gradeBlanks({'save-rbx':'mov %rbx,-0x10(%rsp)','save-rbp':'%rbp,-0x8(%rsp)'},asm.solution),false);
  const calls=bank.find(q=>q.id==='q-20fcc7293246e535');
  assert(calls.solution.blankAnswers.every(r=>r.acceptedAnswers.every(a=>!a.endsWith(';'))));
  assert.match(bank.find(q=>q.id==='q-7d29433073c3ab5d').solution.reference.text,/movq %rdi, %rax/);
});

test('October issue repairs retain two-row math and correct parameter names and shift directions', () => {
  const md=require('../site/vendor/markdown-it/markdown-it.min.js')({html:false,breaks:false});
  const conversions=bank.find(q=>q.id==='q-207c8ae536b149fd');
  const rendered=md.render(conversions.stem.text);
  // Markdown consumes one level of backslash escaping; MathJax must still
  // receive two backslashes, not the undefined command \\x.
  assert(rendered.includes('\\\\\nx,'));
  assert(rendered.includes('\\begin{cases}'));
  assert.equal(md.parse(conversions.solution.reference.text,{}).filter(t=>t.type==='tr_open').length,7);
  const bitnot=bank.find(q=>q.id==='q-c14b1d06d6cfa8ba');
  const code=md.parse(bitnot.stem.text,{}).find(t=>t.type==='fence').content;
  assert.match(code,/long bit_not1\(long a\) \{\n    long x = ~a;/);
  assert.match(code,/long y = ~x;/);
  assert(!code.includes('~p'));
  assert.equal(api.gradeBlanks({'q17-v0':'register','q17-v1':'memory','q17-v2':'register','q17-v3':'register'},bitnot.solution),true);
  const reversal=bank.find(q=>q.id==='q-0300000000000028');
  const assembly=md.parse(reversal.stem.text,{}).find(t=>t.type==='fence'&&t.info==='asm').content;
  assert.match(assembly,/^fun_b:\n    movl/m);
  assert.match(assembly,/^\.L10:\n    movq/m);
  assert.match(assembly,/shrq  %rdi\s+#/);
  assert.match(reversal.parts[2].solution.reference.text,/val` \*\*左移\*\*/);
  assert.match(reversal.parts[2].solution.reference.text,/x` \*\*逻辑右移\*\*/);
});

test('Markdown rendering preserves every declared blank, including table cells containing operators', () => {
  const md=require('../site/vendor/markdown-it/markdown-it.min.js')({html:false,breaks:false,linkify:false,typographer:false});
  for(const question of bank) for(const unit of question.parts||[question]) {
    const spans=api.blankSpans(unit.stem);
    let cursor=0,markdown='';
    spans.forEach((span,index)=>{markdown+=unit.stem.text.slice(cursor,span.start)+'ICSBLANKTOKEN'+index+'END';cursor=span.end;});
    markdown+=unit.stem.text.slice(cursor);
    const html=md.render(markdown);
    spans.forEach((span,index)=>assert.equal(html.split('ICSBLANKTOKEN'+index+'END').length-1,1,
      question.id+'/'+unit.id+'/'+span.blank.id+' disappeared during Markdown rendering'));
  }
});

test('accepted report repairs keep complete code listings and explicit stack assumptions', () => {
  const md=require('../site/vendor/markdown-it/markdown-it.min.js')({html:false,breaks:false});
  const transform=bank.find(q=>q.id==='q-2d3657e2f402ef3b');
  const sharedAssembly=md.parse(transform.stem.text,{}).filter(t=>t.type==='fence'&&t.info==='asm');
  assert.equal(sharedAssembly.length,1,'all parts receive the complete shared assembly listing');
  const assembly=sharedAssembly[0].content;
  assert.match(assembly,/add \$1, %rdi/);
  assert.match(assembly,/add \$1, %rsi/);
  assert(!/\$r[sd]i/.test(assembly));
  assert.match(assembly,/^transform:\n/m);
  assert.match(assembly,/^L2:\n    movzbl/m);
  const code=md.parse(transform.parts[1].stem.text,{}).filter(t=>t.type==='fence');
  assert.equal(code.length,1);
  for(const fragment of ['void transform(', 'short x =', 'src += 2;', 'tgt += 2;', '{{blank:mask}};'])
    assert(code[0].content.includes(fragment),fragment);
  assert(!code[0].content.includes('`'));
  const stack=bank.find(q=>q.id==='q-9270f741d613d9a2');
  const dump=md.parse(stack.parts[1].stem.text,{}).filter(t=>t.type==='fence');
  assert.equal(dump.length,1);
  assert(dump[0].content.includes('0x7fffffffe558'));
  assert(dump[0].content.includes('0x7fffffffe4f8'));
  assert.equal((dump[0].content.match(/\{\{blank:/g)||[]).length,4);
  const frame=bank.find(q=>q.id==='q-5667f7a0eca8dc57');
  assert.equal(frame.publication.state,'published');
  assert.match(frame.stem.text,/省略的部分不改变栈指针/);
  assert.match(frame.stem.text,/qux.*恢复调用前/);
  assert.equal(api.gradeChoice(['A','B','D','E'],frame.solution),true);
});

test('round-table semaphore question has real answers without accepting inconsistent lock order', () => {
  const question=bank.find(q=>q.id==='q-ca36da4b1e755039');
  assert.equal(question.type,'fill');
  assert.equal(question.stem.blanks.length,13);
  const answers=Object.fromEntries(question.solution.blankAnswers.map(r=>[r.blankId,r.acceptedAnswers[0]]));
  assert.equal(api.gradeBlanks(answers,question.solution),true);
  assert.equal(api.gradeBlanks({...answers,'mutex-index':'25'},question.solution),true);
  assert.equal(api.gradeBlanks({...answers,'mutex-index':'26'},question.solution),false);
  assert.equal(api.gradeBlanks({...answers,'order-c':'1'},question.solution),false);
  assert.equal(api.gradeBlanks({...answers,'binary-c':'<='},question.solution),false);
  assert.equal(api.gradeBlanks({...answers,'binary-f':'<'},question.solution),false);
  assert.equal(question.stem.blanks.filter(b=>b.id==='mutex-index').length,2);
  assert.match(question.stem.text,/先锁较小编号、再锁较大编号/);
  assert.match(question.solution.reference.text,/先锁较小编号、再锁较大编号/);
});

test('source inventory finds exercises in section headings and quoted boxes, without counting prose references', () => {
  const {practiceNumbers}=require('../scripts/audit-csapp-practice.cjs');
  assert.deepEqual(practiceNumbers('**练习题 2.45** 表格\n\n> **练习题 9.1**\n\n### 练习题 3.1\n\n**练习题 2.45**\n参见练习题 2.99。'),['2.45','9.1','3.1']);
});

test('every declared objective fill has usable explicit keys; no missing/partial submission passes', () => {
  for (const question of bank) for (const unit of question.parts || [question]) {
    if (unit.solution.grading !== 'blanks') continue;
    const rules = unit.solution.blankAnswers;
    if (rules.some(rule=>rule.method==='self')) continue;
    const answers = Object.fromEntries(rules.map(rule=>[rule.blankId,
      rule.method==='selection' ? rule.correctValues : rule.acceptedAnswers[0]]));
    assert.equal(api.gradeBlanks(answers,unit.solution),true,question.id+'/'+unit.id);
    assert.equal(api.gradeBlanks({},unit.solution),false,question.id+'/'+unit.id);
    for (const rule of rules) {
      const incomplete = {...answers}; delete incomplete[rule.blankId];
      assert.equal(api.gradeBlanks(incomplete,unit.solution),false,question.id+'/'+rule.blankId);
    }
    const unique = new Set((unit.stem.blanks||[]).map(blank=>blank.id));
    assert.deepEqual(new Set(rules.map(rule=>rule.blankId)),unique);
  }
});

test('CSAPP floating-point section retains full tables and explicit judgment choices', () => {
  const chapter = bank.filter(q=>q.paperId==='p-f4835e390ee6ce49');
  for (const number of ['2.45','2.46','2.47','2.48','2.49','2.50','2.51','2.52','2.54']) {
    assert.equal(chapter.filter(q=>q.number.display===number).length,1,number);
  }
  const byNumber = number=>chapter.find(q=>q.number.display===number);
  assert.equal(byNumber('2.45').stem.blanks.length,12);
  assert.equal(byNumber('2.50').stem.blanks.length,12);
  assert.equal(byNumber('2.52').stem.blanks.length,12);
  const conversion = byNumber('2.52');
  assert.equal(api.gradeBlanks({'a-value':'15/2','a-bits':'1001 111','a-rounded':'15/2',
    'b-value':'25/32','b-bits':'0110 100','b-rounded':'3/4',
    'c-value':'31/2','c-bits':'1011 000','c-rounded':'16',
    'd-value':'1/64','d-bits':'0001 000','d-rounded':'1/64'},conversion.solution),true);
  const judgments=byNumber('2.54');
  assert.equal(judgments.stem.blanks.length,8);
  assert(judgments.stem.blanks.every(blank=>blank.input.options.length===2));
  assert.equal(api.gradeBlanks({a:'true',b:'false',c:'false',d:'true',e:'true',f:'true',g:'true',h:'false'},judgments.solution),true);
  assert.match(judgments.solution.reference.text,/16777217/);
});

test('CSAPP chapter 5 keeps all eligible exercises and grades complete operation tables', () => {
  const chapter=bank.filter(q=>q.paperId==='p-0db63d22232f572c'&&q.classification.tags.includes('practice'));
  assert.deepEqual(chapter.map(q=>q.number.display).sort(),['5.1','5.10','5.2','5.3','5.4','5.5','5.6','5.8']);
  const byNumber=number=>chapter.find(q=>q.number.display===number);
  assert.equal(byNumber('5.2').stem.blanks.length,4);
  assert.equal(byNumber('5.3').stem.blanks.length,12);
  assert.match(byNumber('5.5').stem.text,/double poly\(double a\[\], double x, long degree\)/);
  assert.match(byNumber('5.6').stem.text,/double polyh\(double a\[\], double x, long degree\)/);
  assert.equal(api.gradeBlanks({a1:'5',a2:'10/3',a3:'5/3',a4:'5/3',a5:'10/3'},byNumber('5.8').solution),true);
  assert.equal(api.gradeBlanks({a1:'5',a2:'10/3',a3:'5/3',a4:'5/3',a5:'5/3'},byNumber('5.8').solution),false);
});

test('CSAPP chapter 2 preserves givens and separates bounded judgments from open constructions', () => {
  const chapter=bank.filter(q=>q.paperId==='p-f4835e390ee6ce49'&&q.classification.tags.includes('practice'));
  assert.equal(chapter.length,50);
  assert(!chapter.some(q=>['2.32','2.35','2.36','2.37'].includes(q.number.display)));
  const byNumber=number=>chapter.find(q=>q.number.display===number);
  assert.match(byNumber('2.20').stem.text,/T2U_w\(x\)/);
  assert.match(byNumber('2.20').stem.text,/-8, -3, -2, -1, 0, 5/);
  for(const row of byNumber('2.24').parts.slice(0,5)) assert.equal(row.stem.blanks.length,2);
  assert.match(byNumber('2.29').stem.text,/-32 <= z < -16/);
  assert.equal(api.gradeBlanks({multipliers:['1','2','3','4','5','8','9']},byNumber('2.38').solution),true);
  const truth=byNumber('2.44').parts[0];
  assert.equal(truth.stem.blanks.length,7);
  assert.equal(api.gradeBlanks({A:'false',B:'true',C:'false',D:'true',E:'false',F:'true',G:'true'},truth.solution),true);
  assert.equal(api.gradeBlanks({pos:'1.0/0.0',neg:'-POS_INFINITY',zero:'-0.0'},byNumber('2.53').solution),null);
});

test('reported source artifacts are removed in authored Markdown, not renderer heuristics', () => {
  const builtin=bank.find(q=>q.id==='q-0e17d6371642c853');
  assert.match(builtin.stem.text,/__builtin_return_address\(1\)/);
  assert(!builtin.stem.text.includes('\\_\\_builtin'));
  for(const id of ['q-7d29433073c3ab5d','q-70e351f742b73d89']) {
    assert(!/[正错]．[确误]．/.test(bank.find(q=>q.id===id).stem.text));
  }
});

test('reported 2018 and 2016 large questions expose original-position grading and readable options', () => {
  const translation=bank.find(q=>q.id==='q-24321282fb032032');
  assert.equal(translation.solution.grading,'blanks');
  assert.equal(translation.stem.blanks.length,12);
  const mapping=bank.find(q=>q.id==='q-f8e10c8048661052');
  for(const letter of ['A','B','C','D'])assert.match(mapping.stem.text,new RegExp('^- \\*\\*'+letter+'\\.\\*\\*','m'));
  const io=bank.find(q=>q.id==='q-54e55a2556b716c4');
  assert.equal(io.type,'composite');
  assert.deepEqual(io.parts.map(part=>part.type),['short-answer','fill','fill','short-answer']);
  assert.equal(io.parts[1].stem.blanks.length,12);
  assert.equal(io.parts[2].solution.grading,'blanks');
});

test('source collections are explicit with a legacy v5 default', () => {
  assert.equal(api.paperCollection({sourceCollection:'csapp-textbook'}),'csapp-textbook');
  assert.equal(api.paperCollection({sourceCollection:'pku-exam'}),'pku-exam');
  assert.equal(api.paperCollection({}),'pku-exam');
});

test('CSAPP practice questions retain independent context and complete code fences', () => {
  const practice=bank.filter(q=>q.classification.tags.includes('csapp')&&q.classification.tags.includes('practice'));
  assert(practice.length>=36);
  const bounded=practice.find(q=>q.id==='q-6decb55123a89740');
  assert.match(bounded.stem.text,/slots=1/);
  assert.match(bounded.stem.text,/items=0/);
  assert.equal((bounded.stem.text.match(/```text\n/g)||[]).length,2);
  assert.deepEqual(bounded.solution.correctOptionIds,['C']);
  const cgi=practice.find(q=>q.id==='q-97e1ac350d5f482c');
  assert.match(cgi.stem.text,/```c\n[\s\S]*fflush\(stdout\);\nexit\(0\);\n```/);
  assert.match(cgi.solution.reference.text,/子进程终止时/);
  assert.match(cgi.options.find(o=>o.id===cgi.solution.correctOptionIds[0]).content.text,/关闭.*描述符/);
});

test('hand-authored assembly keeps labels at column zero and instructions indented', () => {
  const q=bank.find(q=>q.id==='q-cb30db95322d3051');
  const loop=q.parts.find(p=>p.id==='q-4284650c2063ef72').stem.text;
  assert.match(loop,/\nLOOP:\n    movl \(%eax\),%eax\n    add \$1,%ecx/);
  assert.match(loop,/\nLOOP:\n    mrmovl \(%eax\),%eax/);
  const code=q.parts.find(p=>p.id==='q-135a936b527da7c1').stem.text;
  assert.match(code,/movl %edx,\(%ecx\)\n```\n\n```c\nvoid process/);
  const mixed=bank.find(q=>q.id==='q-d5d56ae86119aa5f');
  assert.match(mixed.stem.text,/\n    a\[i\]\[__C__ - i\] = 1;\n```\n\n```asm\n    leaq/);
  const reads=bank.find(q=>q.id==='q-f224f477623e889f');
  assert.equal((reads.stem.text.match(/```c\n/g)||[]).length,2);
});

test('CSAPP explicitly accepts zero constants and states float-format assumptions', () => {
  const macro=bank.find(q=>q.id==='q-c2a9a2f0bcb68b70');
  assert.equal(api.gradeBlanks({nr:'3*n+0',nc:'4*n+1'},macro.solution),true);
  assert.equal(api.gradeBlanks({nr:'3 * n + 0',nc:'4 * n + 1'},macro.solution),true);
  assert.match(bank.find(q=>q.id==='q-72f5f49722d45dcc').stem.text,/2\\le n\\le B/);
});

test('2018 midterm Q1.5 states byte-order and char-signedness uncertainty before answering', () => {
  const question=bank.find(q=>q.id==='q-e35ce7e3697036eb');
  assert.match(question.stem.text,/提示：本题未规定大小端，也未规定 `char` 是 `signed` 还是 `unsigned`。/);
  assert.equal(question.type,'multiple-choice');
  assert.deepEqual(question.solution.correctOptionIds,['A','B','C']);
});

test('2025 stage test first-byte question defines the most significant byte in its stem', () => {
  const question=bank.find(q=>q.id==='q-c43f907076bd5a56');
  assert.match(question.stem.text,/“首字节”指最高有效字节（最高字节），不是内存最低地址处的字节/);
  assert.equal(api.gradeBlanks({'q3-first-byte':'ff'},question.solution),true);
  assert.equal(api.gradeBlanks({'q3-first-byte':'f4'},question.solution),false);
});

test('reported invalid questions remain backed up with an explicit non-publishable state', () => {
  for (const id of ['q-f39f4e62d028f8d6','q-3376fb77c2e3a398','q-45d24dbc19ab7615',
    'q-b8edc298950e949d']) {
    const question = bank.find(q=>q.id===id);
    assert.equal(question.publication.state,'review');
    assert(question.publication.issues.includes('retired-invalid-question'));
  }
});

test('reported RGB and structure questions include all reference data', () => {
  const rgb=bank.find(q=>q.id==='q-6c3e0a8f8c9b1472');
  assert.match(rgb.stem.text,/!\[.*\]\(assets\/csapp\/ch2\/ex-2-9-color-lights.jpg\)/);
  for(const code of ['000','001','010','011','100','101','110','111']) assert(rgb.stem.text.includes('`'+code+'`'));
  const structure=bank.find(q=>q.id==='q-7cd9182305e4534c');
  assert.match(structure.stem.text,/```c\ntypedef struct \{\n    short x\[A\]\[B\];/);
  assert.match(structure.stem.text,/32 位 x86/);
  assert.equal(api.gradeBlanks({'value-a':'3','value-b':'7'},structure.solution),true);
  assert.equal(api.gradeBlanks({'value-a':'3','value-b':'8'},structure.solution),false);
  const align4=n=>Math.ceil(n/4)*4;
  const candidates=[];
  for(let a=1;a<=22;a++) for(let b=1;b<=22;b++) {
    if(align4(b)===8&&align4(12+2*b)===28&&align4(2*a*b)===44) candidates.push([a,b]);
  }
  assert.deepEqual(candidates,[[3,7]]);
  const retired=bank.find(q=>q.id==='q-45d24dbc19ab7615');
  assert.match(retired.stem.text,/char s\[8\] = "01234567";/);
  assert.match(retired.solution.reference.text,/返回地址在 `8\(%rbp\)`/);
  assert.deepEqual(retired.solution.correctOptionIds,['D']); // Keep historical key, never publish.
});

test('2024 final large memory questions retain tables and complete automatic blanks', () => {
  const virtual=bank.find(q=>q.id==='q-492c07fd54f9b065');
  assert.equal(virtual.stem.blanks.length,8);
  assert(!virtual.stem.text.includes('page-21.png'));
  assert.match(virtual.stem.text,/\| 6 \| 1 \| 4 \| 0 \| 0 \| C \| 1 \|/);
  assert.match(virtual.stem.text,/\| 06 \| C \| 1 \| 0E \| D \| 1 \|/);
  const answers={entries:'64','table-pages':'1','physical-address':'0x6a1','memory-accesses':'8',
    'access-1':'B','access-2':'C','ia32-l1-pte':'0xe77190','ia32-l2-pte':'0xd000980'};
  assert.equal(api.gradeBlanks(answers,virtual.solution),true);
  assert.equal(api.gradeBlanks({...answers,'access-1':'A'},virtual.solution),false);
  assert.equal((0x721>>>7),0x0e);
  assert.equal(0xd*128+(0x721&127),0x6a1);
  assert.equal(0xe77000+(0x19260817>>>22)*4,0xe77190);
  assert.equal(0xd000000+((0x19260817>>>12)&1023)*4,0xd000980);
  const allocation=bank.find(q=>q.id==='q-69a53f8a7ed107eb');
  assert.equal(allocation.stem.blanks.length,9);
  assert(!allocation.stem.text.includes('page-23.png'));
  assert.match(allocation.stem.text,/calloc\(1, 28\)/);
  assert.match(allocation.stem.text,/不一定是块末尾/);
  const mallocAnswers={'pointer-position':'C','header-byte':'0x11','deferred-combine':'C','immediate-combine':'A',
    utilization:'1/16','footer-space':'A','attack-write-offset':'12','attack-write-value':'16','false-free-offset':'12'};
  assert.equal(api.gradeBlanks(mallocAnswers,allocation.solution),true);
  assert.equal(api.gradeBlanks({...mallocAnswers,'false-free-offset':'16'},allocation.solution),true);
  assert.equal(api.gradeBlanks({...mallocAnswers,'attack-write-offset':'16'},allocation.solution),false);
  assert.equal(Math.ceil((28+4)/8)*8-4-16,12); // Fake header before p2; payload starts four bytes later.
});

test('2024 final concurrent questions retain complete code, choices and repeated blanks', () => {
  const cinema=bank.find(q=>q.id==='q-a01a9f044af56d47');
  assert.equal(cinema.stem.blanks.length,21);
  assert.equal(cinema.solution.blankAnswers.length,12);
  assert.equal((cinema.stem.text.match(/```c\n/g)||[]).length,2);
  assert.match(cinema.stem.text,/while \(n--\) \{\n\s+\{\{blank:part2-f\}\};/);
  assert(!/\n2\n/.test(cinema.stem.text));
  const cinemaKeys={a:'4',b:'5',c:'3',d:'2',e:'3',starvation:'possible',
    'part2-a':'1','part2-b':'1','part2-c':'7','part2-d':'8','part2-e':'3','part2-f':'9'};
  assert.equal(api.gradeBlanks(cinemaKeys,cinema.solution),true);
  assert.equal(api.gradeBlanks({...cinemaKeys,starvation:'impossible'},cinema.solution),false);
  const signals=bank.find(q=>q.id==='q-c686bf5ca67f4ed8');
  assert.equal(signals.stem.blanks.length,8);
  assert.equal((signals.stem.text.match(/```c\n/g)||[]).length,1);
  assert.match(signals.stem.text,/\| G \| 由于磁盘太慢等原因，产生写不足 \|/);
  assert.equal(api.gradeBlanks({'legacy-gap-0':'2','legacy-gap-1':'no','legacy-gap-2':'no',
    'legacy-gap-3':'yes','legacy-gap-4':'no','legacy-gap-5':'D','legacy-gap-6':'A','legacy-gap-7':'C'},signals.solution),true);
});

test('large linking and producer-consumer questions keep separate files and stable line numbers', () => {
  for(const id of ['q-96576bae25379ede','q-0db09198d5c9f64c']) {
    const q=bank.find(q=>q.id===id);
    assert.equal((q.stem.text.match(/```asm\n/g)||[]).length,2);
    assert.equal((q.stem.text.match(/```c\n/g)||[]).length,2);
    assert(!/0000000000.*<main>:[^\n]*0000000000/.test(q.stem.text));
    assert(!q.stem.text.includes('48 c7 05 00 00 00 00 00 00 00 00 00'));
  }
  const final2019=bank.find(q=>q.id==='q-96576bae25379ede');
  assert(!final2019.stem.text.includes('<func>'));
  const md=require('../site/vendor/markdown-it/markdown-it.min.js')({html:false,breaks:false});
  const linked=md.parse(final2019.stem.text,{}).filter(t=>t.type==='fence'&&t.info==='asm')[1].content;
  assert.match(linked,/1018:\s+48 8b 05/,'the preceding 7-byte load retains its source address');
  assert.match(linked,/101f:\s+0f b6 00\s+movzbl/);
  assert.match(linked,/1022:\s+88 45 fc\s+mov\s+%al,-0x4\(%rbp\)/,'the byte store follows 101f+3 and uses al');
  assert.doesNotMatch(linked,/1018:\s+88 45 fc/,'do not duplicate the earlier instruction address');
  const producer=bank.find(q=>q.id==='q-59acf52820891cfb');
  assert.match(producer.stem.text,/\n15\. static void sync_var_init\(\) \{\n16\.     Sem_init/);
  assert.match(producer.stem.text,/\n59\.     for .*\n60\.         Pthread_create/);
  assert.match(producer.stem.text,/\n86\. \}\n```/);
});

test('2014 final bit reversal and disassembly blanks have exact automatic keys', () => {
  const question=bank.find(q=>q.id==='q-7d2647844e7abcf9');
  const [values,assembly]=question.parts;
  assert.equal(api.gradeBlanks({'result-1':'0x800000','result-2':'0'},values.solution),true);
  assert.equal(api.gradeBlanks({'result-1':'0x80000000','result-2':'0'},values.solution),false);
  const answers={'operand-1':'%eax','operand-2':'$8','operand-3':'%rbx','operand-4':'$16',
    'operand-5':'%edx','operand-6':'%eax','operand-7':'$0x8','operand-8':'%eax'};
  assert.equal(api.gradeBlanks(answers,assembly.solution),true);
  assert.equal(api.gradeBlanks({...answers,'operand-3':'%ebx'},assembly.solution),false);
  assert.equal(assembly.stem.blanks.filter(b=>b.id==='operand-3').length,2);
  assert.match(values.solution.reference.text,/c\(1\) = 0x80000000/);
});

test('reported Markdown protects complete expressions and separates the float4 functions', () => {
  const question=bank.find(q=>q.id==='q-31fd3c710550b47e');
  assert.match(question.stem.text,/int4 f2i\(float4 f\) \{\n  return \(int4\) f;\n\}/);
  assert(!/\n2\s*$/.test(question.stem.text));
  assert.match(question.solution.reference.text,/`0110` \| \+∞/);
  assert.match(question.solution.reference.text,/`0111` \| NaN/);
  const minimum=bank.find(q=>q.id==='q-96276f24280880cd');
  assert.deepEqual(minimum.options.map(o=>o.content.text.trim()),['$-2^{32}$','$-2^{32}+1$','$-2^{31}$','$-2^{31}+1$']);
  const small=bank.find(q=>q.id==='q-0a147b905856ecc3');
  assert.match(small.options[1].content.text,/\$2\^\{-149\}\$/);
  const byteSwap=bank.find(q=>q.id==='q-b0a1a7fb9bac4b8c');
  assert(byteSwap.options.every(o=>/^`[^\n]+`\s*$/.test(o.content.text)));
});

test('2014 float normalization distinguishes decimal and explicitly marked binary significands', () => {
  const question=bank.find(q=>q.id==='q-bf82915267634dbd');
  const answers={'value-0375-form':'1.5*2^-2','value-0375-hex':'0x3EC00000',
    'value-neg125-form':'-1.5625*2^3','value-neg125-hex':'0xC1480000'};
  assert.equal(api.gradeBlanks(answers,question.solution),true);
  assert.equal(api.gradeBlanks({...answers,'value-0375-form':'1.1*2^-2'},question.solution),false);
  assert.equal(api.gradeBlanks({...answers,'value-0375-form':'1.1_2*2^-2'},question.solution),true);
  assert.equal(api.gradeBlanks({...answers,'value-neg125-form':'(-1)*1.1001_2*2^3'},question.solution),true);
  assert.match(question.solution.reference.text,/\$\(-1\)\^1\\times 1\.5625\\times 2\^\{3\}\$/);
  for(const id of ['q-b64bee7e95173543','q-62e446c0bb6e29fe']) {
    assert.match(bank.find(q=>q.id===id).stem.text,/```c\n/);
  }
});

test('all declared select keys grade by values; wrong and missing selections fail', () => {
  for (const question of bank) for (const unit of question.parts || [question]) {
    if (unit.type !== 'fill') continue;
    for (const blank of unit.stem.blanks) {
      if (blank.input?.kind !== 'select') continue;
      const rule = unit.solution.blankAnswers.find(r=>r.blankId===blank.id);
      const solution = {state:'available',grading:'blanks',blankAnswers:[rule]};
      if (rule.method === 'self') {
        assert.equal(api.gradeBlanks({},solution),null);
        continue;
      }
      const correct = blank.input.multiple ? rule.correctValues : rule.correctValues[0];
      assert.equal(api.gradeBlanks({[blank.id]:correct},solution),true,question.id+'/'+blank.id);
      assert.equal(api.gradeBlanks({},solution),false);
      const wrong = blank.input.options.find(o=>!rule.correctValues.includes(o.value));
      const changed = wrong ? [...rule.correctValues,wrong.value] : rule.correctValues.slice(1);
      assert.equal(api.gradeBlanks({[blank.id]:changed},solution),false);
    }
  }
});

test('bounded comparison uses full candidates, while numeric/code answers stay text', () => {
  const comparison=bank.find(q=>q.id==='q-be9654f19b9b4b25');
  assert.deepEqual(comparison.stem.blanks[0].input.options.map(o=>o.label),['大于','小于','等于']);
  assert.equal(api.gradeBlanks({'q2-relation':'gt'},comparison.solution),true);
  assert.equal(api.gradeBlanks({'q2-relation':'lt'},comparison.solution),false);
  const mixed=bank.find(q=>q.id==='q-7b8ae9d0614c29bf');
  assert.equal(mixed.stem.blanks.find(b=>b.id==='q3').input.multiple,true);
  assert.equal(mixed.stem.blanks.find(b=>b.id==='q2a').input,undefined);
  assert.equal(mixed.stem.blanks.find(b=>b.id==='q4b').input,undefined);
});

test('inline assembly underscores are not blanks; restored judgments include numeric output', () => {
  const question=bank.find(q=>q.id==='q-48830bbf91e759fa');
  const first=question.parts.find(p=>p.id==='q-49ad744352e4e33c');
  assert.match(question.stem.text,/__asm__ __volatile__/);
  assert.doesNotMatch(first.stem.text,/__asm__ __volatile__/);
  assert.deepEqual(first.stem.blanks.map(b=>b.id),['portable','equivalent','output']);
  assert.equal(api.gradeBlanks({portable:'no',equivalent:'yes',output:'3.75'},first.solution),true);
  assert.equal(api.gradeBlanks({portable:'no',equivalent:'yes'},first.solution),false);
  const third=question.parts.find(p=>p.id==='q-50d8c8bfdff1fa9f');
  assert.equal(api.gradeBlanks({'legacy-gap-0':'no','legacy-gap-1':'no','union-output':'-1105'},third.solution),true);
  assert.equal(api.gradeBlanks({'legacy-gap-0':'no','legacy-gap-1':'no'},third.solution),false);
  const symbols=bank.find(q=>q.id==='q-53b7581785c41178');
  assert(!symbols.stem.blanks.some(b=>b.marker==='__'));
});
test('strict version gate', () => {
  assert.throws(() => api.assertVersion({ schemaVersion: 3 }));
  assert.throws(() => api.assertVersion({ schemaVersion: 5 }));
  assert.equal(api.assertVersion({ schemaVersion: '5' }).schemaVersion, '5');
});
test('single/multiple choice use declared keys only; exact set, no partial credit', () => {
  const solution = { state: 'available', grading: 'choice', correctOptionIds: ['A', 'C'] };
  assert.equal(api.gradeChoice(['C', 'A'], solution), true);
  assert.equal(api.gradeChoice(['A'], solution), false);
  assert.equal(api.gradeChoice(['A', 'B', 'C'], solution), false);
  assert.equal(api.gradeChoice([], solution), false);
  assert.equal(api.gradeChoice(['A'], { state: 'missing', grading: 'none' }), null);
  assert.equal(api.gradeChoice(['A'], { state: 'available', grading: 'self' }), null);
});
test('blanks are literal anchors inside code and tables; repeated logical ID', () => {
  const content = { text: '```c\nint x = ____;\n```\n| answer | ____ |', blanks: [
    { id: 'x', marker: '____', occurrence: 0 }, { id: 'x', marker: '____', occurrence: 1 },
  ] };
  assert.equal(api.blankSpans(content).length, 2);
  assert.equal(api.blankSpans(content)[1].blank.id, 'x');
  assert.throws(() => api.blankSpans({ text: 'abc', blanks: [{ id: 'x', marker: '_', occurrence: 0 }] }));
  assert.throws(() => api.blankSpans({ text: '____', blanks: [
    { id: 'a', marker: '____', occurrence: 0 }, { id: 'b', marker: '___', occurrence: 0 },
  ] }));
});
test('exact matching uses explicit aliases/normalization, never eval or numeric guessing', () => {
  const rule = { blankId: 'x', method: 'exact', acceptedAnswers: ['0xff', '255'],
    normalize: { trimWhitespace: true, caseSensitive: false } };
  const solution = { state: 'available', grading: 'blanks', blankAnswers: [rule] };
  assert.equal(api.gradeBlanks({ x: ' 0xFF ' }, solution), true);
  assert.equal(api.gradeBlanks({ x: '255' }, solution), true);
  assert.equal(api.gradeBlanks({ x: '0X00FF' }, solution), false);
  assert.equal(api.gradeBlanks({ x: '3*85' }, solution), false);
  assert.equal(api.gradeBlanks({}, solution), false);
  rule.normalize = { trimWhitespace: false, caseSensitive: true };
  assert.equal(api.gradeBlanks({ x: ' 255 ' }, solution), false);
  solution.blankAnswers.push({ blankId: 'why', method: 'self' });
  assert.equal(api.gradeBlanks({ x: '255' }, solution), null);
});

test('select blanks compare explicit option values as exact sets, not Markdown or substrings', () => {
  const solution = {state:'available', grading:'blanks', blankAnswers:[
    {blankId:'single', method:'selection', correctValues:['lt']},
    {blankId:'multi', method:'selection', correctValues:['A','D']},
  ]};
  assert.equal(api.gradeBlanks({single:'lt',multi:['D','A']},solution),true);
  for (const multi of [[], ['A'], ['A','D','E'], ['A','D','D'], 'AD', 'A,D']) {
    assert.equal(api.gradeBlanks({single:'lt',multi},solution),false);
  }
  assert.equal(api.gradeBlanks({single:'<',multi:['A','D']},solution),false);
  assert.equal(api.gradeBlanks({multi:['A','D']},solution),false);
  solution.blankAnswers.push({blankId:'text',method:'exact',acceptedAnswers:['42'],
    normalize:{trimWhitespace:true,caseSensitive:true}});
  assert.equal(api.gradeBlanks({single:'lt',multi:['A','D'],text:'42'},solution),true);
  solution.blankAnswers.push({blankId:'why',method:'self'});
  assert.equal(api.gradeBlanks({},solution),null);
});

test('2015 final assembly loop boundary matches the C loop and both outputs', () => {
  const question = bank.find(q=>q.id==='q-8c4d8b2b8d02717d');
  const rule = question.solution.blankAnswers.find(r=>r.blankId==='q2-f8');
  const solution = {state:'available',grading:'blanks',blankAnswers:[rule]};
  assert.equal(api.gradeBlanks({'q2-f8':'40'},solution),true);
  assert.equal(api.gradeBlanks({'q2-f8':'0x28'},solution),true);
  assert.equal(api.gradeBlanks({'q2-f8':'0x40'},solution),false);
  assert.equal(api.gradeBlanks({'q2-f8':'64'},solution),false);
  const array = [1,0,0,0,0,0], outputs = [];
  let count = 0;
  for(let call=0;call<2;call++){
    for(let i=0;i<5;i++,count++) array[i+1] = count%2===0 ? array[i]+count : array[i]*count;
    outputs.push(array.slice());
  }
  assert.deepEqual(outputs,[[1,1,1,3,9,13],[1,5,11,77,85,765]]);
  assert.equal(5*8,parseInt(rule.acceptedAnswers[0],16));
  assert.match(question.stem.text,/movq  a\(,%rbx,8\), %rsi/);
  assert.match(question.stem.text,/movl  \$\.LC0, %edi/);
});

test('2021 midterm union answers are restored and big-endian output has two graded blanks', () => {
  const question = bank.find(q=>q.id==='q-b0ef359a9e930155');
  assert.match(question.stem.text,/struct s_element/);
  const first = question.parts.find(p=>p.id==='q-4b04af65cec464e8');
  assert.equal(api.gradeBlanks({'q6-1-sizeof':'4'},first.solution),true);
  assert.equal(api.gradeBlanks({'q6-1-sizeof':'16'},first.solution),false);
  for(const part of question.parts) assert(!/^（\d+分）$/.test(part.solution.reference.text.trim()));
  const output = question.parts.find(p=>p.id==='q-793aaab0d5e579d8');
  assert.equal(api.gradeBlanks({'q6-7-hex':'0x4098','q6-7-distance':'-1'},output.solution),true);
  assert.equal(api.gradeBlanks({'q6-7-hex':'0x4098','q6-7-distance':'-2'},output.solution),false);
  const view = new DataView(new ArrayBuffer(4));
  view.setFloat32(0,Math.fround(Math.fround(1.2)+Math.fround(3.55)),false);
  assert.equal(view.getUint32(0,false),0x40980000);
  assert.equal(view.getInt16(0,false)-view.getInt16(2,false),0x4098);
});
