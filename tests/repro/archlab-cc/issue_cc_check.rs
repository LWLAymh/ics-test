use y86_sim::{architectures::create_sim, assemble, framework::MemData, AssembleOption};

fn main() {
    for n in [0usize, 1, 2, 4, 8, 16, 32, 64, 127] {
        for pattern in 0..3 {
            let values: Vec<i64> = (0..n).map(|i| match pattern {
                0 => i as i64 + 1,
                1 => -(i as i64) - 1,
                _ => match i % 5 { 0 => 0, 1 => -1, 2 => 17, 3 => i64::MIN, _ => i64::MAX },
            }).collect();
            let mut source = format!(r#"
    .pos 0
    irmovq Src, %rdi
    irmovq Dst, %rsi
    irmovq ${n}, %rdx
    xorq %rax, %rax
    andq %rdx, %rdx
    jle Done
Loop:
    mrmovq (%rdi), %r10
    iaddq $8, %rdi
    rmmovq %r10, (%rsi)
    iaddq $8, %rsi
    andq %r10, %r10
    jle Skip
    iaddq $1, %rax
Skip:
    iaddq $-1, %rdx
    jg Loop
Done:
    halt
    .pos 0x400
Src:
"#);
            for value in &values { source.push_str(&format!("    .quad 0x{:x}\n", *value as u64)); }
            source.push_str("    .pos 0x800\nDst:\n    .quad 0\n");
            let assembled = assemble(&source, AssembleOption::default()).expect("assemble");
            let expected = values.iter().filter(|v| **v > 0).count() as u64;
            let mut first_cycles = None;
            for arch in ["issue_baseline", "issue_inline", "issue_memory_cc"] {
                let memory = MemData::init(assembled.obj.init_mem());
                let mut sim = create_sim(arch.to_string(), memory.clone(), false);
                while !sim.is_terminate() {
                    sim.step();
                    assert!(sim.cycle_count() < 10000);
                }
                assert_eq!(sim.registers()[0], expected, "{arch} n={n} pattern={pattern}");
                let mem = memory.read();
                for (i, value) in values.iter().enumerate() {
                    assert_eq!(&mem[0x800 + i * 8..0x808 + i * 8], &value.to_le_bytes(), "copied data {arch}");
                }
                if let Some(cycles) = first_cycles { assert_eq!(sim.cycle_count(), cycles, "cycle count {arch}"); }
                else { first_cycles = Some(sim.cycle_count()); }
                let expected_cost = if arch == "issue_memory_cc" { 3 } else { 4 };
                assert_eq!(sim.cycle_cost(), expected_cost);
                println!("{{\"arch\":\"{arch}\",\"n\":{n},\"pattern\":{pattern},\"cycles\":{},\"ac\":{},\"positive\":{expected}}}", sim.cycle_count(), sim.cycle_cost());
            }
        }
    }
}
