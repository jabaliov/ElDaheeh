<div dir="rtl">

![هامش: كل حلقات الدحيح في مكان واحد](docs/images/hero.png)

# هامش

تطبيق عربي مفتوح المصدر يجمع حلقات الدحيح المنشورة على يوتيوب من ثلاث قنوات، ويخليك تكتب ملاحظاتك على هامش كل دقيقة.

[**حمّل آخر إصدار**](https://github.com/jabaliov/hamish/releases/latest) · [English](#english)

> مشروع معجبين مستقل. لا يتبع أحمد الغندور ولا يوتيوب ولا القنوات الناشرة. الفيديوهات تشتغل من مشغّل يوتيوب الرسمي، والتطبيق ما ينسخها ولا يحمّلها ولا يخفي إعلاناتها.

## وش يسوي

- **كل الحلقات:** 690 حلقة كاملة مصنفة في 15 تصنيفاً، والمقاطع القصيرة في قسم لحالها
- **الجديد لحاله:** يتأكد من القنوات كل نصف ساعة ويرسل لك تنبيه
- **مسارات:** عشر سلاسل مرتبة، مثل مصر القديمة والحرب العالمية الثانية
- **دفتر الأسبوع:** هدف تختاره، وعلامة صح على كل حلقة تخلصها. تقدر تقفله
- **يتذكر:** المفضلة، واللي شفته، والدقيقة اللي وقفت عندها
- **تصنيفاتك وملاحظاتك:** كل ملاحظة مربوطة بلحظتها في الفيديو
- **البحث في الكلام:** اكتب موضوعاً ويوديك للدقيقة اللي انذكر فيها
- **ملفات الترجمة:** نزّلها أو استوردها، بصيغة SRT وVTT وTXT
- **الفيديو ما يوقف:** يكمل في مشغّل مصغّر وأنت تتصفح
- **للتلفزيون:** ملء الشاشة، وتنقل بالأسهم، ونسخة مستقلة لـ Android TV
- **MCP:** مساعدك الذكي يبحث ويقرأ النص ويفتح لك الدقيقة

![ملاحظات مربوطة بالدقيقة](docs/images/notes.png)
![ختام الحلقة](docs/images/ended.png)
![المسارات](docs/images/tracks.png)
![البحث في كلام الحلقات](docs/images/speech.png)
![المشغّل المصغّر](docs/images/mini.png)

## التثبيت

حمّل ملف جهازك من [صفحة الإصدارات](https://github.com/jabaliov/hamish/releases/latest). ما تحتاج تثبّت شي ثاني غير متصفح كروم أو إيدج أو برايف.

| الجهاز | الملف | التشغيل |
|---|---|---|
| ماك (M1 وأحدث) | `macOS-AppleSilicon.zip` | انقل Hamish إلى مجلد التطبيقات وافتحه |
| ماك (Intel) | `macOS-Intel.zip` | نفس الشي |
| ويندوز | `Windows-x64.zip` | فك الضغط وافتح `Hamish.vbs` |
| لينكس | `Linux-x64.tar.gz` أو `Linux-arm64` | فك الضغط وشغّل `./hamish` |
| Android TV | `AndroidTV.apk`، وحالياً من [إصدار 1.0.0](https://github.com/jabaliov/hamish/releases/tag/v1.0.0) | ثبّته من أي تطبيق يفتح ملفات APK |

**أول مرة على ماك:** التطبيق غير موثّق من أبل، فيمنعه النظام. افتح إعدادات النظام، ثم الخصوصية والأمان، واضغط «فتح على أي حال».

**تحديث نسخة التلفزيون:** من 1.1.0 وبعدها ثبّت الجديدة فوق القديمة مباشرة. إذا عندك 1.0.0، احذفها مرة وحدة قبل التحديث، لأن توقيعها مختلف. اربطها بالكمبيوتر قبل الحذف عشان ترجع مفضلتك.

### بدون إعلانات مع YouTube Premium

هامش يفتح كنافذة في متصفحك، فيستخدم تسجيل دخولك في يوتيوب. إذا كان حسابك مشترك في Premium، المفروض ما تظهر الإعلانات. إذا ظهرت، تأكد أنك داخل بنفس الحساب في المتصفح وأن كوكيز يوتيوب غير محظورة. بدون اشتراك تظهر الإعلانات كالعادة، والتطبيق ما يحجبها.

## ربطه بمساعد ذكي (MCP)

من الإعدادات انسخ «إعداد MCP» والصقه في إعدادات أي مساعد يدعم MCP على نفس الجهاز. وبعدها جرّب:

> دوّر لي وين تكلم الدحيح عن المماليك وافتح الدقيقة

الأدوات: `search_episodes` و`search_transcripts` و`get_transcript` و`open_episode` و`add_note` و`update_episode`.

البحث في الكلام يشمل فقط الحلقات اللي نزّلت نصوصها. وأغلب النصوص تلقائية من يوتيوب، فتوقّع أخطاء إملائية مع اللهجة المصرية.

## نصوص الحلقات وyt-dlp

تنزيل الترجمة من يوتيوب يعتمد على [yt-dlp](https://github.com/yt-dlp/yt-dlp)، وهي أداة مستقلة ما تجي مع هامش، ويثبّتها لك بعد موافقتك من الإعدادات. راجع شروط استخدام يوتيوب وقوانين بلدك قبل استخدامها. وتقدر تستورد ملف SRT أو VTT بدونها.

## Android TV

![نسخة التلفزيون](docs/images/tv-browse.png)

تتصفح بالريموت، والحلقة تفتح في تطبيق يوتيوب الرسمي على التلفزيون بحسابك. لربطها بالكمبيوتر، شغّل «الربط مع تطبيق Android TV» من إعدادات هامش، واكتب العنوان والرمز في التلفزيون. لأن الفيديو يشتغل في تطبيق ثاني، علّم الحلقة كمشاهَدة بنفسك.

## خصوصيتك

كل بياناتك في ملف على جهازك، وما فيه حساب ولا تتبع. التطبيق يتصل بيوتيوب للفيديوهات والصور والجديد، وبـ GitHub لتحديث الفهرس. الربط مع التلفزيون مقفل إلى أن تشغّله، ويحتاج رمزاً، ويمر بدون تشفير داخل شبكتك، فلا تشغّله على شبكة عامة.

## للمطورين

يحتاج Node.js 24.

```sh
git clone https://github.com/jabaliov/hamish && cd hamish
npm ci && npm run build && npm start
npm test
```

- `src/server`: الخدمة المحلية، وقاعدة SQLite، وMCP
- `src/web`: الواجهة (React)
- `android-tv`: نسخة التلفزيون (Kotlin وCompose)
- `data/catalog.json`: فهرس الحلقات، يتحدّث يومياً عبر GitHub Actions من القوائم العامة في يوتيوب

قبل ما تعدّل الواجهة، اقرأ [نظام التصميم](docs/DESIGN.md).

شفت حلقة في تصنيف غلط؟ [افتح بلاغاً](https://github.com/jabaliov/hamish/issues) أو عدّلها في `data/catalog.json`. التفاصيل في [CONTRIBUTING.md](CONTRIBUTING.md).

## الرخصة

الكود برخصة [MIT](LICENSE). الحلقات وعناوينها وصورها ملك لأصحابها.

</div>

---

## English

**Hamish** ("margin" in Arabic) is an unofficial, open-source desktop and Android TV library for El-Daheeh, the Arabic science and culture show on YouTube. It gathers 690 full episodes from three channels, checks for new ones every 30 minutes, tracks what you have watched, and lets you pin notes to a timestamp. You can search inside transcripts and connect any MCP-capable assistant to find a topic and open the exact second.

Videos play in YouTube's own embedded player. Hamish does not download videos or block ads. It opens as an app window in your existing browser, so your YouTube sign-in and Premium membership should apply as usual. Subtitle downloads rely on yt-dlp, a separate tool you choose to install. Check YouTube's terms before using it.

Not affiliated with Ahmed El-Ghandour, YouTube, or the publishing channels. Code is MIT licensed.
