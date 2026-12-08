+++json
{
  "schemaVersion": "5",
  "id": "q-1d0faf42a8c296cf",
  "revision": 2,
  "paperId": "p-9c11139ca386240d",
  "paperOrder": 5,
  "number": {
    "display": "Lab 任务 5",
    "major": {
      "display": "Lab 任务",
      "value": null
    },
    "minor": {
      "display": "5",
      "value": "5"
    },
    "parts": []
  },
  "classification": {
    "primaryModuleId": "network",
    "moduleIds": [
      "network"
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
      "legacyId": "q-1d0faf42a8c296cf",
      "document": "原文/Lab测验/2025Lab测验-无答案.md",
      "lines": {
        "start": 79,
        "end": 84
      },
      "curated": "_curated/Lab测验/2025Lab测验-无答案/79.md",
      "aliases": [],
      "provenance": "rewritten",
      "editorNote": "ssh-keygen 公钥/私钥的存放位置（兼 Unix 工具）"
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
5.（2分）在本机使用 `ssh-keygen` 生成公钥 `key.pub` 和私钥 `key` 后，要配置从本机到远程服务器的 SSH 公钥认证。假设服务器尚未配置该公钥，以下哪种密钥部署方式正确？
%%% reference
答案：C

解析：应在服务器配置对应公钥，例如将其内容追加到远端用户的 `~/.ssh/authorized_keys`；本机使用私钥完成认证，无需把私钥上传到被登录服务器，故选 C。公钥文件本身也可以继续保留在本机，不要求上传后删除。

`ssh-keygen` 刚生成密钥时，两个文件默认都位于本机；这与之后的公钥认证部署是两回事。原题只问“存放在”容易混淆这两个阶段，网页已明确询问服务器尚未获得公钥时的认证配置。

> ⚠️ 原卷及配套材料均无官方答案；本题由 AI 推导（deepseek v4.1 flash · 大肥鱼小姐），未与官方答案核对。
%%% option: A
公钥只留在本机，不在服务器配置；私钥留在本机
%%% option: B
公钥留存在本地；私钥上传到服务器
%%% option: C
公钥上传到服务器；私钥留存在本地
%%% option: D
公钥上传到服务器；私钥上传到服务器
