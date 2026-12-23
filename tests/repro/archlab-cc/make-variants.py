from pathlib import Path
import re
import subprocess
import sys
r=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).parent/'y86-pipe-rs'
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=r,text=True).strip()=='c302797ff3a585d92c77a0145e6354877eeec375', 'Use the documented upstream commit'
s=(r/'sim/src/architectures/builtin/pipe_std.rs').read_text(encoding='utf-8')
def once(s,a,b):
    assert s.count(a)==1,(a,s.count(a))
    return s.replace(a,b)
# The source paper assumes IOPQ support. Apply the same extension to all variants.
for a,b in [
 ('MRMOVQ, OPQ, JX, CALL, RET, PUSHQ, POPQ };','MRMOVQ, OPQ, IOPQ, JX, CALL, RET, PUSHQ, POPQ };'),
 ('= f_icode in { CMOVX, OPQ, PUSHQ, POPQ, IRMOVQ, RMMOVQ, MRMOVQ };','= f_icode in { CMOVX, OPQ, IOPQ, PUSHQ, POPQ, IRMOVQ, RMMOVQ, MRMOVQ };'),
 ('bool need_valC = f_icode in { IRMOVQ, RMMOVQ, MRMOVQ, JX, CALL };','bool need_valC = f_icode in { IRMOVQ, IOPQ, RMMOVQ, MRMOVQ, JX, CALL };'),
 ('D.icode in { OPQ, RMMOVQ, MRMOVQ } : D.rB;','D.icode in { OPQ, IOPQ, RMMOVQ, MRMOVQ } : D.rB;'),
 ('D.icode in { CMOVX, IRMOVQ, OPQ } : D.rB;','D.icode in { CMOVX, IRMOVQ, OPQ, IOPQ } : D.rB;'),
 ('E.icode in { IRMOVQ, RMMOVQ, MRMOVQ } : E.valC;','E.icode in { IRMOVQ, IOPQ, RMMOVQ, MRMOVQ } : E.valC;'),
 ('E.icode in { RMMOVQ, MRMOVQ, OPQ, CALL, PUSHQ, RET, POPQ } : E.valB;','E.icode in { RMMOVQ, MRMOVQ, OPQ, IOPQ, CALL, PUSHQ, RET, POPQ } : E.valB;'),
 ('E.icode == OPQ : E.ifun;','E.icode in { OPQ, IOPQ } : E.ifun;'),
 ('bool set_cc = E.icode == OPQ &&','bool set_cc = E.icode in { OPQ, IOPQ } &&'),
]:s=once(s,a,b)
(r/'sim/src/architectures/extra/issue_baseline.rs').write_text(s,encoding='utf-8')
inline=once(s,'bool e_cnd = cond.cnd;','bool m_cnd = cond.cnd;')
inline=re.sub(r'\be_cnd\b','cond.cnd',inline)
inline=once(inline,'cnd: cond.cnd,','cnd: m_cnd,')
(r/'sim/src/architectures/extra/issue_inline.rs').write_text(inline,encoding='utf-8')
m=s
m=once(m,'MemoryStage m {','MemoryStage m {\n        cc_a: u64 = 0, cc_b: u64 = 0, cc_fun: u8 = 0,')
m=once(m,'bool set_cc = E.icode in { OPQ, IOPQ } &&\n    // State changes only during normal operation\n    !(m_stat in { Adr, Ins, Hlt }) && !(W.stat in { Adr, Ins, Hlt });',
 'bool set_cc = M.icode in { OPQ, IOPQ } &&\n    !(M.stat in { Adr, Ins, Hlt }) && !(W.stat in { Adr, Ins, Hlt });')
m=once(m,'@set_input(reg_cc, {\n    a: aluA,\n    b: aluB,\n    e: e_valE,\n    opfun: alufun,',
 'u64 m_cc_a = M.cc_a;\nu64 m_cc_b = M.cc_b;\nu64 m_cc_e = M.valE;\nu8 m_cc_fun = M.cc_fun;\n@set_input(reg_cc, {\n    a: m_cc_a,\n    b: m_cc_b,\n    e: m_cc_e,\n    opfun: m_cc_fun,')
m=once(m,'@set_stage(m, {\n    stat: e_stat,','@set_stage(m, {\n    cc_a: aluA, cc_b: aluB, cc_fun: alufun,\n    stat: e_stat,')
(r/'sim/src/architectures/extra/issue_memory_cc.rs').write_text(m,encoding='utf-8')
(r/'sim/src/architectures/extra/mod.rs').touch()
print('Created three isolated simulator variants; no authored Markdown modified.')
