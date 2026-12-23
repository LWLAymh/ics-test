+++json
{
  "schemaVersion": "5",
  "id": "q-ccb48327a3d8aa1c",
  "revision": 5,
  "paperId": "p-7016510094998ec2",
  "paperOrder": 10,
  "number": {
    "display": "第一题 10",
    "major": {
      "display": "第一题",
      "value": "1"
    },
    "minor": {
      "display": "10",
      "value": "10"
    },
    "parts": []
  },
  "classification": {
    "primaryModuleId": "virtual_memory_and_malloc",
    "moduleIds": [
      "virtual_memory_and_malloc"
    ],
    "tags": []
  },
  "publication": {
    "state": "published",
    "basis": "legacy-migration",
    "reviewer": null,
    "reviewedAt": null,
    "issues": []
  },
  "sources": [
    {
      "legacyId": "q-ccb48327a3d8aa1c",
      "document": "原文/期末/2022期末-无答案.md",
      "lines": {
        "start": 76,
        "end": 111
      },
      "curated": "_curated/期末/2022期末-无答案/76.md",
      "aliases": [],
      "provenance": "rewritten",
      "editorNote": "组相联 TLB 与一级页表完成地址翻译（含两张表）"
    }
  ],
  "type": "fill",
  "stem": {
    "format": "markdown",
    "blanks": [
      {
        "id": "legacy-gap-0",
        "marker": "{{blank:legacy-gap-0}}",
        "occurrence": 0,
        "width": "medium",
        "prefix": "0x"
      }
    ]
  },
  "solution": {
    "state": "available",
    "grading": "blanks",
    "reference": {
      "format": "markdown"
    },
    "provenance": {
      "origin": "unknown",
      "crossChecked": null,
      "note": "2026-12-23 重新查看原卷第3页，恢复被转写误读的地址空间指数14、12及页大小指数6，并重算得0x5d5；配套署名参考答案同值，不将其认定为官方答案。"
    },
    "blankAnswers": [
      {
        "blankId": "legacy-gap-0",
        "method": "exact", "acceptedAnswers":["0x5d5","5d5"], "normalize":{"caseSensitive":false,"trimWhitespace":true,"syntax":"hex-integer"}
      }
    ]
  }
}
+++
%%% stem
10. 假设一个小型系统：内存按字节寻址，每次访问 1 字节；虚拟地址空间大小为 $2^{14}$ 字节，物理内存空间大小为 $2^{12}$ 字节，页面大小为 $2^{6}=64$ 字节。TLB 是 4 路组相联，有 16 个条目。页表是一级页表。

    TLB 内如下表所示：

    | Set | Tag | PPN | `Valid` | Tag | PPN | `Valid` | Tag | PPN | `Valid` | Tag | PPN | `Valid` |
    | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
    | 0 | 03 | — | 0 | 09 | 0D | 1 | 00 | — | 0 | 07 | 02 | 1 |
    | 1 | 03 | 2D | 1 | 02 | — | 0 | 04 | — | 0 | 0A | — | 0 |
    | 2 | 02 | — | 0 | 08 | — | 0 | 06 | — | 0 | 03 | — | 0 |
    | 3 | 07 | — | 0 | 03 | 0D | 0 | 0A | 34 | 1 | 02 | — | 0 |

    页表的前 16 项如下表所示：

    | VPN | PPN | `Valid` |
    | --- | --- | --- |
    | 00 | 28 | 1 |
    | 01 | — | 0 |
    | 02 | 33 | 1 |
    | 03 | 02 | 1 |
    | 04 | — | 0 |
    | 05 | 16 | 1 |
    | 06 | — | 0 |
    | 07 | — | 0 |

    | VPN | PPN | `Valid` |
    | --- | --- | --- |
    | 08 | 13 | 1 |
    | 09 | 17 | 1 |
    | 0A | 09 | 1 |
    | 0B | — | 0 |
    | 0C | — | 0 |
    | 0D | 2D | 1 |
    | 0E | 17 | 1 |
    | 0F | 0D | 1 |

    表中地址、Tag、VPN、PPN均以十六进制表示。若CPU访问虚拟地址 `0x0395`，按以上TLB与页表翻译后，物理地址是{{blank:legacy-gap-0}}（填十六进制）。

%%% reference
答案：`0x5d5`。

页面大小是 64 字节，页内偏移占 6 位。将 `VA=0x0395` 拆分，得到 `VPN=0x0e`、`VPO=0x15`。

TLB 共 16 项、4 路，即 4 组，组索引占 2 位。`VPN=0x0e` 的低 2 位是 `2`，剩余 TLB Tag 为 `0x03`。查组 2，Tag=`03` 的项无效，因此 TLB 未命中。再查页表，VPN=`0E` 对应的有效 PPN 为 `0x17`。

保留原来的 6 位页内偏移，物理地址为 `PA=(0x17 << 6) | 0x15 = 0x5d5`，小于物理空间上界 `0x1000`。

转写更正：此前网页把原卷上标 `14`、`12`、`6` 误读为 `24`、`22`、`8`，并基于错误的 256 字节页大小改判 `0x295`、误称参考答案有误。现已对照原卷第 3 页恢复参数，撤回该勘误；配套署名参考答案的 `0x5d5` 与重新计算一致。框前固定提供 `0x`，框内可填 `5d5`、`05D5` 等，粘贴带前缀的等值数也能正确核对。
