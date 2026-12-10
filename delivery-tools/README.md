# 交付构建

在仓库根目录执行：

```powershell
powershell -NoProfile -File delivery-tools\build-delivery.ps1
```

要求：

- 当前 `HEAD` 是需要发布的提交，Git 工作区干净。
- `skyline-page-assistant/manifest.json` 的版本号已更新。
- 本机安装 Microsoft Edge 和 Node.js（仅构建时需要，客户运行扩展不需要）。
- 默认输出到 Git 忽略的 `release/`；已有同名目录或 ZIP 时停止，不覆盖旧交付包。

脚本会生成：

- 从 `HEAD:skyline-page-assistant` 打包的客户安装 ZIP。
- 从 `HEAD` 打包的独立源码 ZIP。
- 快速安装指南和使用手册（HTML + PDF）。
- 视频逐字稿、验收清单、发布信息和 SHA-256。
- 完整交付 ZIP。

`render-pdfs.mjs` 也可单独使用，但需要先启动带 CDP 的 Edge：

```powershell
node delivery-tools\render-pdfs.mjs <PDF输出目录> 9334
```

真实设备业务验收仍需人工完成，构建脚本不会把 dummy 回归写成实机通过。
