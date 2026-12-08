+++json
{
  "schemaVersion": "5",
  "id": "q-f9a06f7e2d9d3ac3",
  "revision": 2,
  "paperId": "p-9c11139ca386240d",
  "paperOrder": 36,
  "number": {
    "display": "Lab 任务 36",
    "major": {
      "display": "Lab 任务",
      "value": null
    },
    "minor": {
      "display": "36",
      "value": "36"
    },
    "parts": []
  },
  "classification": {
    "primaryModuleId": "ecf_and_system_io",
    "moduleIds": [
      "ecf_and_system_io"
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
      "legacyId": "q-f9a06f7e2d9d3ac3",
      "document": "原文/Lab测验/2025Lab测验-无答案.md",
      "lines": {
        "start": 747,
        "end": 756
      },
      "curated": "_curated/Lab测验/2025Lab测验-无答案/747.md",
      "aliases": [],
      "provenance": "rewritten",
      "editorNote": "ShellLab tsh 与真实 shell 的功能对比"
    }
  ],
  "type": "single-choice",
  "stem": {
    "format": "markdown"
  },
  "solution": {
    "state": "available",
    "grading": "choice",
    "reference": {
      "format": "markdown"
    },
    "provenance": {
      "origin": "ai-derived",
      "crossChecked": false,
      "attribution": "deepseek v4.1 flash · 大肥鱼小姐",
      "note": "Explicitly registered in docs/AI_DERIVED_ANSWERS.md; not inferred from answer text."
    },
    "correctOptionIds": [
      "C"
    ]
  },
  "options": [
    {
      "id": "A",
      "content": {
        "format": "markdown"
      }
    },
    {
      "id": "B",
      "content": {
        "format": "markdown"
      }
    },
    {
      "id": "C",
      "content": {
        "format": "markdown"
      }
    },
    {
      "id": "D",
      "content": {
        "format": "markdown"
      }
    }
  ]
}
+++
%%% stem
36. （2分）在ShellLab中，我们实现了一个简单的shell程序tsh。和真实的Linux
shell相比，下列哪一项说法是错误的？
%%% reference
答案：C

解析：本实验禁止 `tsh` 用 `tcsetpgrp` 操作终端前台进程组。交互运行时，终端的前台组仍是 `tsh` 所在组；子进程通过 `setpgid` 进入独立作业组，因此键盘产生的 `SIGINT`、`SIGTSTP` 先送到 `tsh` 所在组，再由其处理函数转发给当前前台作业组。这不是“tsh 没有终端控制权”。

真实的交互式 shell 会用 `tcsetpgrp` 将终端前台组切换为作业组，内核直接向该组发送终端信号，不需要照搬上述简化转发机制，所以 C 错误。A 不搜索 `PATH`，但显式路径可以是绝对路径或有效的相对路径；B 的重定向及 D 的后台、前台任务控制均符合本课程 `tshlab` 规范。

> ⚠️ 原卷及配套材料均无官方答案；本题由 AI 推导（deepseek v4.1 flash · 大肥鱼小姐），未与官方答案核对。
%%% option: A
`tsh` 不支持变量展开，也不搜索 `PATH`；运行外部程序时需显式给出可执行文件路径，例如 `/bin/cat`，也可使用有效的相对路径
%%% option: B
tsh中不支持管道（|），但支持I/O重定向（<, >），且可以在一条命令里同时
进行输入、输出重定向
%%% option: C
tsh和真实的shell一样，需要捕获SIGINT和SIGTSTP信号，然后再将这些信
号发送给前台进程组
%%% option: D
tsh和真实的shell一样，支持通过&设置程序在后台执行，也支持通过fg命令
将后台任务转移到前台
