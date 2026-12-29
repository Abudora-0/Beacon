<p align="center">
  <img src="../../src-tauri/icons/128x128@2x.png" width="96" alt="Beacon">
</p>

<h1 align="center">Beacon</h1>

<p align="center">Lancez tous vos projets locaux depuis une seule application Windows.</p>

<p align="center">
  <a href="https://beacondev.vercel.app">Site web</a> |
  <a href="https://beacondev.vercel.app/download">Télécharger</a> |
  <a href="https://beacondev.vercel.app/docs">Guide</a>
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
  <b>Français</b> |
  <a href="README.pt-BR.md">Português</a>
</p>

Beacon trouve vos serveurs de développement, les lance avec le bon gestionnaire de paquets et affiche leurs ports et leur sortie.

## Ce que ça fait

- Trouve les projets Node, les paquets d'un monorepo et les sites HTML dans les dossiers que vous choisissez.
- Démarrez, arrêtez ou relancez en un clic, ou lancez ensemble tous les projets épinglés.
- Sortie en direct, port, processeur et mémoire de chaque projet.
- Indique quel programme occupe un port et peut le fermer.

## Comment ça marche

<p align="center">
  <img src="../../.github/how-it-works.svg" alt="Beacon: Comment ça marche">
</p>

1. Beacon parcourt les dossiers et lit `package.json` et le lockfile pour choisir npm, pnpm, yarn ou bun.
2. Le script tourne en arrière-plan et le port est lu dans sa sortie.
3. L'arrêt ferme aussi tous les processus enfants, donc le port est libéré.

## Installation

[Téléchargez l'installateur et ouvrez-le](https://beacondev.vercel.app/download). Le fichier n'est pas signé, donc Windows SmartScreen peut vous avertir la première fois. Choisissez **Informations complémentaires**, puis **Exécuter quand même**.

Les projets Node ont besoin de Node.js.

## En savoir plus

- Ceci est une version courte. Le [README en anglais](../../README.md) contient tous les détails et la compilation.
- Les signalements de bugs et les idées sont bienvenus : [CONTRIBUTING](../../CONTRIBUTING.md)
- Licence : [PolyForm Noncommercial 1.0.0](../../LICENSE) (usage non commercial uniquement)
