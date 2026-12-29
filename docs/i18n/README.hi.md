<p align="center">
  <img src="../../src-tauri/icons/128x128@2x.png" width="96" alt="Beacon">
</p>

<h1 align="center">Beacon</h1>

<p align="center">अपने सभी लोकल प्रोजेक्ट एक Windows ऐप से चलाएँ।</p>

<p align="center">
  <a href="https://beacondev.vercel.app">वेबसाइट</a> |
  <a href="https://beacondev.vercel.app/download">डाउनलोड</a> |
  <a href="https://beacondev.vercel.app/docs">गाइड</a>
</p>

<p align="center">
  <img src="https://img.shields.io/github/v/release/Abudora-0/beacon?label=download&color=005fb8" alt="">
  <img src="https://img.shields.io/badge/License-PolyForm%20Noncommercial-005fb8.svg" alt="">
  <img src="https://img.shields.io/badge/platform-Windows-005fb8.svg" alt="">
</p>

<p align="center">
  <a href="../../README.md">English</a> |
  <a href="README.ur.md">اردو</a> |
  <b>हिन्दी</b> |
  <a href="README.es.md">Español</a> |
  <a href="README.zh-CN.md">简体中文</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.pt-BR.md">Português</a>
</p>

Beacon आपके डेव सर्वर ढूँढता है, उन्हें सही पैकेज मैनेजर से चलाता है और उनके पोर्ट और आउटपुट दिखाता है।

## यह क्या करता है

- आपके चुने फ़ोल्डरों में Node प्रोजेक्ट, monorepo के पैकेज और सादी HTML साइटें ढूँढता है।
- एक क्लिक से चलाएँ, रोकें या फिर से चलाएँ, या पिन किए सभी प्रोजेक्ट साथ चलाएँ।
- हर प्रोजेक्ट का लाइव आउटपुट, पोर्ट, CPU और मेमोरी।
- बताता है कि व्यस्त पोर्ट किस प्रोग्राम के पास है, और उसे बंद भी कर सकता है।

## यह कैसे काम करता है

<p align="center">
  <img src="../../.github/how-it-works.svg" alt="Beacon: यह कैसे काम करता है">
</p>

1. Beacon फ़ोल्डर देखता है और `package.json` और lockfile पढ़कर npm, pnpm, yarn या bun चुनता है।
2. स्क्रिप्ट बैकग्राउंड में चलती है, और पोर्ट उसके आउटपुट से पता चलता है।
3. रोकने पर उसकी सारी उप-प्रक्रियाएँ भी बंद होती हैं, इसलिए पोर्ट खाली हो जाता है।

## इंस्टॉल करना

[इंस्टॉलर डाउनलोड करें और चलाएँ](https://beacondev.vercel.app/download)। फ़ाइल पर डिजिटल हस्ताक्षर नहीं हैं, इसलिए पहली बार Windows SmartScreen चेतावनी दे सकता है। **More info** और फिर **Run anyway** चुनें।

Node प्रोजेक्ट के लिए Node.js चाहिए।

## और जानकारी

- यह छोटा अनुवाद है। पूरी जानकारी और सोर्स से बनाने का तरीका [अंग्रेज़ी README](../../README.md) में है।
- बग रिपोर्ट और सुझावों का स्वागत है: [CONTRIBUTING](../../CONTRIBUTING.md)
- लाइसेंस: [PolyForm Noncommercial 1.0.0](../../LICENSE) (केवल गैर-व्यावसायिक उपयोग)
