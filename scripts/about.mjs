/** The questions and answers of the page "About" in every language: whole sentences with figures in them, which a person can check and a search engine or language model can quote. Sources: docs/data.md. */
export const ABOUT = {
  en: {
    title: 'About Haruka: a 3D map of the universe with real data', back: 'Open the map', updated: 'Last changed',
    lead: 'Haruka is a free 3D map of the universe that runs in the browser. It leads without a cut from the surface of the Earth to galaxies millions of light-years away, with the planets, 18 spacecraft and 119,322 stars at their real positions.',
    ask: [
      ['What is Haruka?', 'Haruka (haruka.pro) is an interactive 3D map of the solar system, the stars, the Milky Way and the nearest galaxies. Scroll to fly from the Earth outwards, or click any of its 149 destinations: planets, moons, asteroids, a comet, spacecraft, landing sites on the Moon, Mars, Venus and Titan, bright stars, nebulae, star clusters, galaxies, five black holes and 24 constellations.'],
      ['Is it free, and do I need an account?', 'It is free. There is no account, no advertising and nothing to install. It works in current versions of Chrome, Safari, Edge and Firefox on computers, tablets and phones, and can be kept for use without a connection.'],
      ['How accurate are the positions?', 'The planets are computed for the current day from orbital elements published by NASA’s Jet Propulsion Laboratory (JPL) and agree with JPL Horizons within 0.1°. The paths of the spacecraft come from JPL Horizons, except those of Magellan and Viking 1, which were calculated from their dates. The distances of the stars come from ESA’s Gaia mission, and those of the brightest stars from Hipparcos.'],
      ['Where do the pictures come from?', 'The maps of planets and moons were made from images of missions such as Cassini, Juno, MESSENGER, Magellan, New Horizons and the Hubble Space Telescope. Pictures of nebulae and galaxies come from NASA, ESA and ESO. The credits in the app name the source and licence of every picture.'],
      ['What is not real?', 'In the view of the whole solar system the planets are drawn much larger than they are, or they would be invisible. The halos around planets are exaggerated. The discs of the black holes, the surfaces of stars other than the Sun and the outside view of the Milky Way are illustrations based on measurements. The ground of the planets around TRAPPIST-1 is imagined; only their size, mass, orbit and light are measured. Comet 67P is shown as active as it was in early 2015, wherever it is today; its shape is measured, its jets and dust are drawn.'],
      ['Can I see where Voyager 1 is now?', 'Yes. Voyager 1, Voyager 2, New Horizons, Pioneer 10, Pioneer 11, Juno, the James Webb Space Telescope and others stand where they are today, and missions such as Voyager and Cassini can be retraced from launch.'],
      ['Which languages does it speak?', 'English, Simplified Chinese, Traditional Chinese and Japanese.'],
    ],
  },
  'zh-Hans': {
    title: '关于 Haruka：用真实数据做的 3D 宇宙地图', back: '打开地图', updated: '最近更新',
    lead: 'Haruka 是一个在浏览器里运行的免费 3D 宇宙地图。镜头不间断地从地球表面一直拉到几百万光年外的星系，行星、18 个航天器和 119,322 颗恒星都在真实的位置上。',
    ask: [
      ['Haruka 是什么？', 'Haruka（haruka.pro）是一个可以互动的 3D 地图，包括太阳系、恒星、银河系和附近的星系。滚动就能从地球向外飞，也可以直接点开 149 个目的地：行星、卫星、小行星、彗星、航天器、月球、火星、金星和土卫六上的着陆点、亮星、星云、星团、星系、五个黑洞和 24 个星座。'],
      ['免费吗？需要注册吗？', '免费，不用注册，没有广告，也不用安装。电脑、平板和手机上的新版 Chrome、Safari、Edge 和 Firefox 都能打开，还可以存下来离线使用。'],
      ['位置有多准？', '行星位置按当天日期计算，使用美国航天局喷气推进实验室（JPL）公布的轨道参数，与 JPL Horizons 相差不超过 0.1°。航天器的路线来自 JPL Horizons，只有麦哲伦号和海盗 1 号是按日期计算的。恒星距离来自欧洲空间局的 Gaia 任务，最亮的恒星则用 Hipparcos 的数据。'],
      ['图片从哪里来？', '行星和卫星的表面图来自卡西尼号、朱诺号、信使号、麦哲伦号、新视野号和哈勃空间望远镜等任务拍摄的图像。星云和星系的照片来自 NASA、ESA 和 ESO。应用里的“致谢”页列出了每张图的出处和许可。'],
      ['哪些不是真实的？', '在整个太阳系的视角里，行星画得比实际大很多，不然就看不见。行星周围的光晕有夸张。黑洞的吸积盘、太阳以外恒星的表面和银河系的外观，是根据测量数据画的示意图。TRAPPIST-1 各行星的地表是想象的，只有大小、质量、轨道和光照是实测的。彗星 67P 不论此刻在哪里，都按 2015 年初的活跃程度画出；外形是实测的，喷流和尘埃是画的。'],
      ['能看到旅行者 1 号现在在哪里吗？', '能。旅行者 1 号和 2 号、新视野号、先驱者 10 号和 11 号、朱诺号、韦布空间望远镜等都在今天的实际位置上，旅行者号和卡西尼号等任务还可以从发射开始重走一遍。'],
      ['支持哪些语言？', '英语、简体中文、繁体中文和日语。'],
    ],
  },
  'zh-Hant': {
    title: '關於 Haruka：用真實資料做的 3D 宇宙地圖', back: '開啟地圖', updated: '最近更新',
    lead: 'Haruka 是一個在瀏覽器裡執行的免費 3D 宇宙地圖。鏡頭不間斷地從地球表面一直拉到幾百萬光年外的星系，行星、18 個太空船和 119,322 顆恆星都在真實的位置上。',
    ask: [
      ['Haruka 是什麼？', 'Haruka（haruka.pro）是一個可以互動的 3D 地圖，包括太陽系、恆星、銀河系和附近的星系。捲動就能從地球向外飛，也可以直接點開 149 個目的地：行星、衛星、小行星、彗星、太空船、月球、火星、金星和土衛六上的著陸點、亮星、星雲、星團、星系、五個黑洞和 24 個星座。'],
      ['免費嗎？需要註冊嗎？', '免費，不用註冊，沒有廣告，也不用安裝。電腦、平板和手機上的新版 Chrome、Safari、Edge 和 Firefox 都能開啟，還可以存下來離線使用。'],
      ['位置有多準？', '行星位置按當天日期計算，使用美國太空總署噴射推進實驗室（JPL）公布的軌道參數，與 JPL Horizons 相差不超過 0.1°。太空船的路線來自 JPL Horizons，只有麥哲倫號和維京 1 號是按日期計算的。恆星距離來自歐洲太空總署的 Gaia 任務，最亮的恆星則用 Hipparcos 的資料。'],
      ['圖片從哪裡來？', '行星和衛星的表面圖來自卡西尼號、朱諾號、信使號、麥哲倫號、新視野號和哈伯太空望遠鏡等任務拍攝的影像。星雲和星系的照片來自 NASA、ESA 和 ESO。應用裡的「致謝」頁列出了每張圖的出處和授權。'],
      ['哪些不是真實的？', '在整個太陽系的視角裡，行星畫得比實際大很多，不然就看不見。行星周圍的光暈有誇張。黑洞的吸積盤、太陽以外恆星的表面和銀河系的外觀，是根據測量資料畫的示意圖。TRAPPIST-1 各行星的地表是想像的，只有大小、質量、軌道和光照是實測的。彗星 67P 不論此刻在哪裡，都按 2015 年初的活躍程度畫出；外形是實測的，噴流和塵埃是畫的。'],
      ['能看到航海家 1 號現在在哪裡嗎？', '能。航海家 1 號和 2 號、新視野號、先鋒 10 號和 11 號、朱諾號、韋伯太空望遠鏡等都在今天的實際位置上，航海家號和卡西尼號等任務還可以從發射開始重走一遍。'],
      ['支援哪些語言？', '英語、簡體中文、繁體中文和日語。'],
    ],
  },
  ja: {
    title: 'Haruka について：実際のデータで作った 3D 宇宙地図', back: '地図を開く', updated: '最終更新',
    lead: 'Haruka は、ブラウザで動く無料の 3D 宇宙地図です。地表から数百万光年先の銀河まで途切れなく移動でき、惑星、18 の宇宙機、119,322 個の恒星が実際の位置にあります。',
    ask: [
      ['Haruka とは何ですか？', 'Haruka（haruka.pro）は、太陽系、恒星、天の川銀河、近くの銀河を操作しながら見られる 3D 地図です。スクロールで地球から外へ飛び、149 の目的地（惑星、衛星、小惑星、彗星、宇宙機、月・火星・金星・タイタンの着陸地点、明るい恒星、星雲、星団、銀河、5 つのブラックホール、24 の星座）をクリックして訪れることもできます。'],
      ['無料ですか？登録は必要ですか？', '無料です。登録も広告もインストールもありません。パソコン、タブレット、スマートフォンの新しい Chrome、Safari、Edge、Firefox で動き、保存してオフラインでも使えます。'],
      ['位置はどれくらい正確ですか？', '惑星の位置は、NASA ジェット推進研究所（JPL）が公開する軌道要素から当日の日付で計算し、JPL Horizons との差は 0.1° 以内です。宇宙機の経路は JPL Horizons によります。マゼランとバイキング 1 号だけは日付から計算しました。恒星の距離は ESA の Gaia、特に明るい星は Hipparcos のデータです。'],
      ['画像の出典は？', '惑星と衛星の地図は、カッシーニ、ジュノー、メッセンジャー、マゼラン、ニュー・ホライズンズ、ハッブル宇宙望遠鏡などが撮影した画像から作られています。星雲と銀河の写真は NASA、ESA、ESO のものです。アプリ内の「クレジット」に、すべての画像の出典とライセンスがあります。'],
      ['実際と違うところは？', '太陽系全体の表示では、惑星を実際よりずっと大きく描いています。そうしないと見えないためです。惑星のまわりの光は誇張しています。ブラックホールの円盤、太陽以外の恒星の表面、外から見た天の川銀河は、観測値に基づく想像図です。TRAPPIST-1 の惑星の地表は想像です。実測されているのは、大きさ、質量、軌道、受ける光だけです。67P 彗星は、今どこにいても 2015 年初めの活発な姿で描いています。形は実測、噴き出すガスと塵は想像図です。'],
      ['ボイジャー 1 号の現在位置を見られますか？', 'はい。ボイジャー 1 号と 2 号、ニュー・ホライズンズ、パイオニア 10 号と 11 号、ジュノー、ジェイムズ・ウェッブ宇宙望遠鏡などが今日の位置にあり、ボイジャーやカッシーニなどの旅は打ち上げからたどれます。'],
      ['対応言語は？', '英語、簡体字中国語、繁体字中国語、日本語です。'],
    ],
  },
};
