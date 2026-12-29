<div dir="rtl">

<p align="center">
  <img src="../../src-tauri/icons/128x128@2x.png" width="96" alt="Beacon">
</p>

<h1 align="center">Beacon</h1>

<p align="center">شغّل كل مشاريعك المحلية من تطبيق Windows واحد.</p>

<p align="center">
  <a href="https://beacondev.vercel.app">الموقع</a> |
  <a href="https://beacondev.vercel.app/download">تنزيل</a> |
  <a href="https://beacondev.vercel.app/docs">الدليل</a>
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
  <b>العربية</b> |
  <a href="README.fr.md">Français</a> |
  <a href="README.pt-BR.md">Português</a>
</p>

يعثر Beacon على خوادم التطوير لديك، ويشغّلها بمدير الحزم الصحيح، ويعرض منافذها ومخرجاتها.

## ماذا يفعل

- يعثر على مشاريع Node وحزم monorepo ومواقع HTML في المجلدات التي تختارها.
- تشغيل أو إيقاف أو إعادة تشغيل بنقرة، أو تشغيل كل المشاريع المثبتة معًا.
- مخرجات مباشرة ومنفذ ومعالج وذاكرة لكل مشروع.
- يخبرك أي برنامج يشغل المنفذ، ويمكنه إغلاقه.

## كيف يعمل

<p align="center">
  <img src="../../.github/how-it-works.svg" alt="Beacon: كيف يعمل">
</p>

1. يفحص Beacon المجلدات ويقرأ `package.json` وملف lockfile ليختار npm أو pnpm أو yarn أو bun.
2. يعمل السكربت في الخلفية، ويُقرأ المنفذ من مخرجاته.
3. عند الإيقاف تُغلق كل العمليات الفرعية أيضًا، فيصبح المنفذ حرًا.

## التثبيت

‏[نزّل ملف التثبيت وشغّله](https://beacondev.vercel.app/download). الملف غير موقّع رقميًا، لذلك قد يحذّرك Windows SmartScreen في المرة الأولى. اختر **مزيد من المعلومات** ثم **التشغيل على أي حال**.

مشاريع Node تحتاج إلى Node.js.

## المزيد

- هذه نسخة مختصرة. تجد كل التفاصيل وطريقة البناء من المصدر في [README بالإنجليزية](../../README.md).
- نرحب ببلاغات الأخطاء والأفكار: [CONTRIBUTING](../../CONTRIBUTING.md)
- الرخصة: [PolyForm Noncommercial 1.0.0](../../LICENSE) (للاستخدام غير التجاري فقط)

</div>
