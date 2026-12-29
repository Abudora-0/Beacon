<p align="center">
  <img src="../../src-tauri/icons/128x128@2x.png" width="96" alt="Beacon">
</p>

<h1 align="center">Beacon</h1>

<p align="center">在一个 Windows 应用里运行所有本地项目。</p>

<p align="center">
  <a href="https://beacondev.vercel.app">网站</a> |
  <a href="https://beacondev.vercel.app/download">下载</a> |
  <a href="https://beacondev.vercel.app/docs">使用指南</a>
</p>

<p align="center">
  <img src="https://img.shields.io/github/v/release/Abudora-0/beacon?label=download&color=005fb8" alt="">
  <img src="https://img.shields.io/badge/License-PolyForm%20Noncommercial-005fb8.svg" alt="">
  <img src="https://img.shields.io/badge/platform-Windows-005fb8.svg" alt="">
</p>

<p align="center">
  <a href="../../README.md">English</a> |
  <a href="README.ur.md">اردو</a> |
  <a href="README.hi.md">हिन्दी</a> |
  <a href="README.es.md">Español</a> |
  <b>简体中文</b> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.pt-BR.md">Português</a>
</p>

Beacon 会找到你的开发服务器，用正确的包管理器启动，并显示端口和输出。

## 能做什么

- 在你选择的文件夹中查找 Node 项目、monorepo 中的包和纯 HTML 网站。
- 一键启动、停止或重启，也可以一起启动所有置顶项目。
- 显示每个项目的实时输出、端口、CPU 和内存。
- 告诉你哪个程序占用了端口，并可以结束它。

## 工作原理

<p align="center">
  <img src="../../.github/how-it-works.svg" alt="Beacon: 工作原理">
</p>

1. Beacon 扫描文件夹，读取 `package.json` 和 lockfile 来选择 npm、pnpm、yarn 或 bun。
2. 脚本在后台运行，端口从它的输出中读取。
3. 停止时会结束全部子进程，端口随之释放。

## 安装

[下载安装程序并运行](https://beacondev.vercel.app/download)。安装程序没有代码签名，首次运行时 Windows SmartScreen 可能会提示。请选择**更多信息**，再选择**仍要运行**。

Node 项目需要 Node.js。

## 更多

- 这是简短版本。完整说明和编译方法请看[英文 README](../../README.md)。
- 欢迎报告问题和提出建议：[CONTRIBUTING](../../CONTRIBUTING.md)
- 许可证：[PolyForm Noncommercial 1.0.0](../../LICENSE)（仅限非商业用途）
