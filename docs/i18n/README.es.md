<p align="center">
  <img src="../../src-tauri/icons/128x128@2x.png" width="96" alt="Beacon">
</p>

<h1 align="center">Beacon</h1>

<p align="center">Ejecuta todos tus proyectos locales desde una sola aplicación de Windows.</p>

<p align="center">
  <a href="https://beacondev.vercel.app">Sitio web</a> |
  <a href="https://beacondev.vercel.app/download">Descargar</a> |
  <a href="https://beacondev.vercel.app/docs">Guía</a>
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
  <b>Español</b> |
  <a href="README.zh-CN.md">简体中文</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.pt-BR.md">Português</a>
</p>

Beacon encuentra tus servidores de desarrollo, los inicia con el gestor de paquetes correcto y muestra sus puertos y su salida.

## Qué hace

- Encuentra proyectos de Node, paquetes de monorepos y sitios HTML en las carpetas que elijas.
- Inicia, detén o reinicia con un clic, o arranca a la vez todos los proyectos fijados.
- Salida en vivo, puerto, CPU y memoria de cada proyecto.
- Dice qué programa ocupa un puerto y puede cerrarlo.

## Cómo funciona

<p align="center">
  <img src="../../.github/how-it-works.svg" alt="Beacon: Cómo funciona">
</p>

1. Beacon recorre las carpetas y lee `package.json` y el lockfile para elegir npm, pnpm, yarn o bun.
2. El script se ejecuta en segundo plano y el puerto se lee de su salida.
3. Al detenerlo se cierran también todos sus procesos hijos, así que el puerto queda libre.

## Instalación

[Descarga el instalador y ábrelo](https://beacondev.vercel.app/download). El archivo no está firmado, así que Windows SmartScreen puede avisarte la primera vez. Elige **Más información** y luego **Ejecutar de todas formas**.

Los proyectos de Node necesitan Node.js.

## Más

- Esta es una versión corta. El [README en inglés](../../README.md) tiene todos los detalles y cómo compilarlo.
- Los avisos de errores y las ideas son bienvenidos: [CONTRIBUTING](../../CONTRIBUTING.md)
- Licencia: [PolyForm Noncommercial 1.0.0](../../LICENSE) (solo uso no comercial)
