# ArchLab条件码优化复现

这是针对2025 Labtest第30题的独立验证工具，不参与题库生成，不改题面；默认CI只运行无需Rust的计算回归。

使用Rust工具链，先创建一个独立的上游源码副本，固定到指定提交：

```powershell
git clone https://github.com/sshwy/y86-pipe-rs.git y86-issue-check
git -C y86-issue-check checkout c302797ff3a585d92c77a0145e6354877eeec375
python tests/repro/archlab-cc/make-variants.py y86-issue-check
Copy-Item tests/repro/archlab-cc/issue_cc_check.rs y86-issue-check/sim/src/bin/issue_cc_check.rs
cargo run --manifest-path y86-issue-check/Cargo.toml --release --locked --bin issue_cc_check
```

`make-variants.py`仅向这个显式传入的独立模拟器副本写入三种架构，要求固定提交匹配。首次会下载Cargo依赖。实验以三种架构各跑27组ncopy输入，断言目标数据、正数计数和周期数，输出81行JSON。内联信号的AC仍为4，M级更新条件码的AC为3。

M级变体将ALU的两个输入、操作类型和结果传入M级，用M级OPQ/IOPQ的状态及更早W级异常保护决定是否提交条件码。因为本模型下M级OPQ不访存，不能继续保留无必要的dmem输出依赖来计算其更新使能，否则可能保留另一条长硬件路径。所有变体使用相同IOPQ扩展。新增文件后触碰extra/mod.rs使宏枚举重新编译。

实验代码基于Weiyao Huang的[y86-pipe-rs](https://github.com/sshwy/y86-pipe-rs)（MIT授权）。上游许可证及原代码注释保留在其克隆副本中；本目录只包含验证脚本和驱动，不内置整个上游项目。
