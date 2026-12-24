/** The pages for an address that leads nowhere (404) and for a server that fails (500). One file each for every language: the address, or else the browser, says which one shows. `public/lost.webp` and `broken.webp` are pictures of Pioneer 10 and New Horizons as this site draws them. */
const WORDS = {
  lost: {
    en: ['Signal lost', 'There is nothing at this address.', 'The craft in the picture is Pioneer 10, the first to cross the asteroid belt and to pass Jupiter. Its last faint signal reached the Earth on 23 January 2003, from 12 billion kilometres away. A last call in 2006 went unanswered. It flies on in silence towards the star Aldebaran, which it will pass in about two million years.', 'Back to the Earth', 'Look for Pioneer 10'],
    'zh-Hans': ['失联了', '这个网址没有内容。', '画面里是先驱者 10 号，第一个穿过小行星带、飞过木星的航天器。2003 年 1 月 23 日，地球收到它从 120 亿公里外传来的最后一个微弱信号。2006 年最后一次呼叫，没有回应。它仍在寂静中飞向毕宿五，大约两百万年后会从那里经过。', '返回地球', '去找先驱者 10 号'],
    'zh-Hant': ['失聯了', '這個網址沒有內容。', '畫面裡是先鋒 10 號，第一艘穿過小行星帶、飛過木星的太空船。2003 年 1 月 23 日，地球收到它從 120 億公里外傳來的最後一個微弱訊號。2006 年最後一次呼叫，沒有回應。它仍在寂靜中飛向畢宿五，大約兩百萬年後會從那裡經過。', '返回地球', '去找先鋒 10 號'],
    ja: ['通信が途絶えました', 'このアドレスには何もありません。', '写真はパイオニア 10 号。初めて小惑星帯を抜け、木星を通過した探査機です。2003 年 1 月 23 日、120 億キロの彼方から最後のかすかな信号が地球に届きました。2006 年の最後の呼びかけに返事はありませんでした。今も静かにアルデバランへ向かって飛び続け、約 200 万年後にそのそばを通ります。', '地球へ戻る', 'パイオニア 10 号を探す'],
  },
  broken: {
    en: ['Something broke', 'The fault is on our side. Try again in a moment.', '', 'Try again'],
    'zh-Hans': ['出了点问题', '是我们这边的故障，请稍后再试。', '', '重试'],
    'zh-Hant': ['出了點問題', '是我們這邊的故障，請稍後再試。', '', '重試'],
    ja: ['問題が起きました', 'こちら側の不具合です。しばらくしてからもう一度お試しください。', '', 'もう一度試す'],
  },
};

export function lostPage(kind, prefix) {
  const code = kind === 'lost' ? 404 : 500, codes = Object.keys(WORDS[kind]);
  const part = (language) => {
    const [title, words, story, go, other] = WORDS[kind][language], home = `/${prefix[language]}`;
    return `<section lang="${language}"${language === 'en' ? '' : ' hidden'}><p class="code">${code}</p><h1>${title}</h1><p>${words}</p>${story ? `<p class="story">${story}</p>` : ''}<nav><a class="go" href="${kind === 'lost' ? home : ''}">${go}</a>${other ? `<a href="${home}pioneer-10/">${other}</a>` : ''}</nav></section>`;
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#000000">
<title>${code} | Haruka</title>
<link rel="icon" type="image/png" href="/icon-32.png">
<style>:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;background:#000;color:rgb(255 255 255/.8);font:300 18px/1.7 "Helvetica Neue",Helvetica,"PingFang SC","PingFang TC","Hiragino Sans",Arial,sans-serif;overflow:hidden}img{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;object-position:64% 50%;animation:come 1.6s ease-out both}@keyframes come{from{opacity:0;scale:1.05}}.name{position:fixed;z-index:1;left:40px;top:28px;color:rgb(255 255 255/.8);font-size:17px;letter-spacing:.14em}section{position:fixed;left:max(40px,6vw);bottom:max(56px,9vh);width:min(520px,calc(100vw - 80px));text-shadow:0 0 18px #000}section[hidden]{display:none}.code{margin:0;color:#bdd6ff;font-size:15px;letter-spacing:.24em}h1{margin:6px 0 14px;color:#fff;font-weight:100;font-size:clamp(38px,5.6vw,72px);line-height:1.2;text-wrap:balance}section p:not(.code){margin:0;text-wrap:pretty}section .story:not(.code){margin-top:14px;font-size:15px;color:rgb(255 255 255/.68)}nav{display:flex;flex-wrap:wrap;gap:12px;margin-top:28px}a{color:#fff;text-decoration:none}nav a{padding:10px 20px;border-radius:24px;font-size:15px;font-weight:400;line-height:24px;background:rgb(255 255 255/.06);box-shadow:inset 0 0 0 1px rgb(255 255 255/.16);transition:background .2s}nav a:hover{background:rgb(255 255 255/.14)}@media(width<600px){.name{left:20px;top:20px}section{left:20px;width:calc(100vw - 40px);bottom:max(40px,env(safe-area-inset-bottom))}img{height:58%;object-position:63% 50%;mask-image:linear-gradient(#000 70%,transparent)}}@media(prefers-reduced-motion:reduce){img{animation:none}}</style>
</head>
<body>
<img src="/${kind}.webp" alt="">
<a class="name" href="/">Haruka</a>
${codes.map(part).join('\n')}
<script>
{
  const known = ${JSON.stringify(codes)}, first = location.pathname.split('/')[1], own = navigator.language;
  const code = known.find((one) => one.toLowerCase() === first) ?? (/^zh-(tw|hk|mo|hant)/i.test(own) ? 'zh-Hant' : own.startsWith('zh') ? 'zh-Hans' : own.startsWith('ja') ? 'ja' : 'en');
  document.documentElement.lang = code;
  for (const part of document.querySelectorAll('section')) part.hidden = part.lang !== code;
  document.querySelector('.name').href = document.querySelector('section:not([hidden]) .go').getAttribute('href') || '/';
}
</script>
</body>
</html>
`;
}
