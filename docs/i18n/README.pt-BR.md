<p align="center">
  <img src="../../src-tauri/icons/128x128@2x.png" width="96" alt="Beacon">
</p>

<h1 align="center">Beacon</h1>

<p align="center">Rode todos os seus projetos locais em um só aplicativo para Windows.</p>

<p align="center">
  <a href="https://beacondev.vercel.app">Site</a> |
  <a href="https://beacondev.vercel.app/download">Baixar</a> |
  <a href="https://beacondev.vercel.app/docs">Guia</a>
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
  <a href="README.zh-CN.md">简体中文</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.fr.md">Français</a> |
  <b>Português</b>
</p>

Beacon encontra seus servidores de desenvolvimento, inicia cada um com o gerenciador de pacotes certo e mostra portas e saída.

## O que faz

- Encontra projetos Node, pacotes de monorepo e sites HTML nas pastas que você escolher.
- Inicie, pare ou reinicie com um clique, ou inicie juntos todos os projetos fixados.
- Saída ao vivo, porta, CPU e memória de cada projeto.
- Mostra qual programa ocupa uma porta e pode encerrá-lo.

## Como funciona

<p align="center">
  <img src="../../.github/how-it-works.svg" alt="Beacon: Como funciona">
</p>

1. O Beacon percorre as pastas e lê o `package.json` e o lockfile para escolher npm, pnpm, yarn ou bun.
2. O script roda em segundo plano e a porta é lida da saída dele.
3. Ao parar, todos os processos filhos são encerrados, e a porta fica livre.

## Instalação

[Baixe o instalador e abra](https://beacondev.vercel.app/download). O arquivo não é assinado, então o Windows SmartScreen pode avisar na primeira vez. Escolha **Mais informações** e depois **Executar assim mesmo**.

Projetos Node precisam do Node.js.

## Mais

- Esta é uma versão curta. O [README em inglês](../../README.md) traz todos os detalhes e como compilar.
- Relatos de erros e ideias são bem-vindos: [CONTRIBUTING](../../CONTRIBUTING.md)
- Licença: [PolyForm Noncommercial 1.0.0](../../LICENSE) (somente uso não comercial)
