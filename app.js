(function () {
  "use strict";

  let DATA = window.MANBAO_DATA;
  const app = document.getElementById("app");
  const toastEl = document.getElementById("toast");
  const lightbox = document.getElementById("lightbox");
  const lightboxImage = document.getElementById("lightbox-image");
  const lightboxCaption = document.getElementById("lightbox-caption");

  if (!DATA || !app) {
    if (app) app.innerHTML = '<div class="boot-screen"><div class="boot-wordmark">馒包之家</div><div class="boot-note">没有找到小屋数据，请刷新重试。</div></div>';
    return;
  }

  let MOMENTS = [];
  let BY_ID = {};
  let CHAPTER_BY_ID = {};
  let COLLECTION_BY_ID = {};

  function hydrateData(source) {
    DATA = source;
    MOMENTS = Array.isArray(DATA.moments) ? DATA.moments : [];
    BY_ID = {};
    CHAPTER_BY_ID = {};
    COLLECTION_BY_ID = {};
    MOMENTS.forEach(function (moment, index) {
      moment._index = index;
      BY_ID[moment.id] = moment;
      // The compact bootstrap omits this derived field; building it here keeps
      // the downloadable archive smaller without changing search behaviour.
      if (!moment.searchText) {
        moment.searchText = [
          moment.title,
          moment.extra,
          moment.story,
          moment.date_label,
          (moment.tags || []).join(" "),
          (moment.comments || []).map(function (comment) { return comment.text; }).join(" ")
        ].join(" ").toLowerCase();
      }
    });
    (DATA.chapters || []).forEach(function (chapter) {
      CHAPTER_BY_ID[chapter.id] = chapter;
    });
    (DATA.collections || []).forEach(function (collection) {
      COLLECTION_BY_ID[collection.id] = collection;
    });
  }

  hydrateData(window.MANBAO_DATA);

  const STORAGE_KEY = "manbao-home:favorites:v1";
  const VALID_YEARS = ["2023", "2024", "2025", "2026"];
  const VALID_KINDS = ["all", "media", "highlight", "source", "voices"];
  const KIND_DEFS = [
    { value: "all", label: "全部" },
    { value: "media", label: "有画面" },
    { value: "highlight", label: "小屋精选" },
    { value: "source", label: "有原帖" },
    { value: "voices", label: "有留言" }
  ];
  const NAV_ITEMS = [
    { key: "home", label: "小屋", href: "#/home", icon: "home", soft: "#ffe2da" },
    { key: "timeline", label: "时光", href: "#/timeline", icon: "clock", soft: "#dceff8" },
    { key: "jar", label: "糖罐", href: "#/jar", icon: "jar", soft: "#fff0c2" },
    { key: "about", label: "门牌", href: "#/about", icon: "door", soft: "#e2f0e3" }
  ];

  const state = {
    filters: { year: "all", kind: "all", chapter: null, collection: null, query: "" },
    spotlightIndex: Math.floor(Date.now() / 86400000) % DATA.spotlights.length,
    quoteIndex: Math.floor(Date.now() / 86400000) % DATA.quotes.length,
    focusSearchOnTimeline: false,
    lastFocusedElement: null,
    expandedComments: {}
  };

  let currentRoute = { view: "home", id: null, params: new URLSearchParams() };
  let lastNonDetailHash = "#/home";
  let toastTimer = 0;
  let searchTimer = 0;
  let fullDataPromise = null;
  let routeToken = 0;
  let favorites = loadFavorites();

  const ICONS = {
    home: '<path d="M3.8 11.2 12 4.1l8.2 7.1v8a1.1 1.1 0 0 1-1.1 1.1H4.9a1.1 1.1 0 0 1-1.1-1.1v-8Z"/><path d="M9.2 20.1v-5.7h5.6v5.7"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2v5.1l3.4 2"/>',
    jar: '<path d="M8 3.8h8M7.6 7.2h8.8M8.1 7.2v10.9a2 2 0 0 0 2 2h3.8a2 2 0 0 0 2-2V7.2"/><path d="M9.6 12.2c1.6-1.4 3.2-1.4 4.8 0M9.6 15.3c1.6-1.4 3.2-1.4 4.8 0"/>',
    door: '<path d="M4.4 20.2h15.2M6.3 20.2V5.1a1.5 1.5 0 0 1 1.5-1.5h8.4a1.5 1.5 0 0 1 1.5 1.5v15.1"/><path d="M14.8 12.2h.1"/><path d="M9.1 8.1h5.8"/>',
    search: '<circle cx="10.7" cy="10.7" r="6.5"/><path d="m15.6 15.6 4.1 4.1"/>',
    back: '<path d="M19 12H5m6.2-6.2L5 12l6.2 6.2"/>',
    heart: '<path d="M12 20.1S4.4 15.7 4.4 9.6a4.1 4.1 0 0 1 7.6-2 4.1 4.1 0 0 1 7.6 2c0 6.1-7.6 10.5-7.6 10.5Z"/>',
    share: '<circle cx="18" cy="5" r="2.4"/><circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="19" r="2.4"/><path d="m8.2 10.8 7.6-4.6M8.2 13.2l7.6 4.6"/>',
    comment: '<path d="M20 11.4a7.7 7.7 0 0 1-8 7.4 8.7 8.7 0 0 1-3.3-.7L4 19.7l1.3-4a7 7 0 0 1-.9-4.3 7.7 7.7 0 0 1 8-7.4 7.7 7.7 0 0 1 7.6 7.4Z"/><path d="M8.6 11.5h.1m3-.1h.1m3-.1h.1"/>',
    link: '<path d="M10.2 13.8a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3"/><path d="M13.8 10.2a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.3-1.3"/>',
    image: '<rect x="3.3" y="4.5" width="17.4" height="15" rx="2.6"/><circle cx="8.4" cy="9.2" r="1.4"/><path d="m4.2 17 4.7-4.6 3.3 3.3 2.3-2.2 4.6 4.2"/>',
    arrowRight: '<path d="M4.5 12h15m-5.8-5.8L19.5 12l-5.8 5.8"/>',
    chevronDown: '<path d="m6.2 9.2 5.8 5.8 5.8-5.8"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    refresh: '<path d="M19.2 8.2V4.5m0 0h-3.7m3.7 0-2.4 2.4a7.3 7.3 0 1 0 1.5 7.5"/>',
    sparkle: '<path d="M12 2.8c.9 5.7 3.5 8.3 9.2 9.2-5.7.9-8.3 3.5-9.2 9.2-.9-5.7-3.5-8.3-9.2-9.2 5.7-.9 8.3-3.5 9.2-9.2Z"/>',
    info: '<circle cx="12" cy="12" r="8.8"/><path d="M12 10.8v5.3M12 7.7h.1"/>',
    external: '<path d="M13.2 5H19v5.8M19 5l-8.4 8.4"/><path d="M10.2 6.6H6.5A1.5 1.5 0 0 0 5 8.1v9.4a1.5 1.5 0 0 0 1.5 1.5h9.4a1.5 1.5 0 0 0 1.5-1.5v-3.7"/>',
    star: '<path d="m12 3.2 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.2Z"/>',
    quote: '<path d="M10 11.2H5.2c.3-3 1.5-4.9 4-6.1M19.2 11.2H14.4c.3-3 1.5-4.9 4-6.1v11.7c0 2.4-1.5 4.2-4.2 5.2M10 11.2v4.4c0 2.4-1.5 4.2-4.2 5.2"/>',
    check: '<path d="m4.6 12.4 4.6 4.6L19.4 6.8"/>',
    lock: '<rect x="5" y="10.2" width="14" height="10" rx="2.2"/><path d="M8.3 10.2V7.6a3.7 3.7 0 0 1 7.4 0v2.6"/>'
  };

  function icon(name, extraClass) {
    const body = ICONS[name] || ICONS.sparkle;
    return '<svg class="icon' + (extraClass ? " " + extraClass : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + body + "</svg>";
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function compact(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function previewSrc(image) {
    return esc(image.thumb || image.src);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function loadFavorites() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const values = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(values) ? values.filter(function (id) { return typeof id === "string"; }) : []);
    } catch (error) {
      return new Set();
    }
  }

  function saveFavorites() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(favorites)));
    } catch (error) {
      // Private browsing or a full storage quota should not break the page.
    }
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove("is-visible");
    }, 2200);
  }

  function parseRoute() {
    const raw = (window.location.hash || "#/home").replace(/^#\/?/, "");
    const split = raw.split("?");
    const parts = split[0].split("/").filter(Boolean);
    const view = ["home", "timeline", "jar", "about", "moment"].indexOf(parts[0]) >= 0 ? parts[0] : "home";
    let id = null;
    if (parts[1]) {
      try {
        id = decodeURIComponent(parts[1]);
      } catch (error) {
        id = parts[1];
      }
    }
    return { view: view, id: id, params: new URLSearchParams(split.slice(1).join("?") || "") };
  }

  function filtersFromParams(params) {
    let chapter = params.get("chapter");
    let collection = params.get("collection");
    if (!CHAPTER_BY_ID[chapter]) chapter = null;
    if (!COLLECTION_BY_ID[collection]) collection = null;
    if (collection) chapter = null;
    let year = params.get("year") || "all";
    if (year !== "all" && VALID_YEARS.indexOf(year) < 0) year = "all";
    let kind = params.get("kind") || "all";
    if (VALID_KINDS.indexOf(kind) < 0) kind = "all";
    return {
      year: year,
      kind: kind,
      chapter: chapter,
      collection: collection,
      query: params.get("q") || ""
    };
  }

  function syncTimelineHash() {
    const params = new URLSearchParams();
    const f = state.filters;
    if (f.collection) params.set("collection", f.collection);
    else if (f.chapter) params.set("chapter", f.chapter);
    if (f.year !== "all") params.set("year", f.year);
    if (f.kind !== "all") params.set("kind", f.kind);
    if (f.query.trim()) params.set("q", f.query.trim());
    const query = params.toString();
    const hash = "#/timeline" + (query ? "?" + query : "");
    lastNonDetailHash = hash;
    if (window.location.hash !== hash) {
      window.history.replaceState(null, "", hash);
    }
  }

  function updateDocumentTitle(route) {
    if (route.view === "moment" && BY_ID[route.id]) {
      document.title = BY_ID[route.id].title + " · 馒包之家";
    } else {
      const titles = {
        home: "馒包之家 · 花稚时光收藏馆",
        timeline: "时光长廊 · 馒包之家",
        jar: "糖罐 · 馒包之家",
        about: "门牌 · 馒包之家"
      };
      document.title = titles[route.view] || titles.home;
    }
  }

  /* ---------- navigation ---------- */
  function navCountText() {
    if (!favorites.size) return "";
    return favorites.size > 99 ? "99+" : String(favorites.size);
  }

  function renderBottomNav(activeKey) {
    return (
      '<nav class="bottom-nav" aria-label="主要导航">' +
      NAV_ITEMS.map(function (item) {
        const active = item.key === activeKey;
        const badge = item.key === "jar" && favorites.size ? '<span class="nav-badge">' + navCountText() + "</span>" : "";
        return (
          '<a class="nav-item' + (active ? " is-active" : "") + '" href="' + item.href + '" data-nav-key="' + item.key + '" style="--nav-soft:' + item.soft + '"' +
          (active ? ' aria-current="page"' : "") + ">" +
          icon(item.icon) +
          '<span>' + item.label + "</span>" +
          badge +
          "</a>"
        );
      }).join("") +
      "</nav>"
    );
  }

  /* ---------- home ---------- */
  function renderHome() {
    const counts = DATA.meta.counts;
    const chapters = DATA.chapters.map(renderChapterCard).join("");
    return (
      '<div class="view home-page">' +
      '<header class="home-topbar">' +
      '<a class="brand" href="#/home" aria-label="馒包之家首页">' +
      '<img class="brand-mark" src="assets/logo-mark.svg" width="43" height="43" alt="" />' +
      '<span class="brand-copy"><span class="brand-name">馒包之家</span><span class="brand-tag">花稚 · 时光收藏馆</span></span>' +
      "</a>" +
      '<button class="round-button" type="button" data-action="open-search" aria-label="搜索时光">' + icon("search") + "</button>" +
      "</header>" +
      '<main id="app-main" tabindex="-1">' +
      '<section class="home-hero" aria-labelledby="home-title">' +
      '<div class="hero-copy">' +
      '<div class="hero-eyebrow">' + icon("sparkle") + " WELCOME HOME · 2023—2026</div>" +
      '<h1 id="home-title">欢迎回家，<br><span>馒馒</span>和<span class="bun-blue">包包</span>都在。</h1>' +
      '<p class="hero-lead">把每一次同框、每一句真心话，<br>都好好收进这间小屋。</p>' +
      "</div>" +
      '<img class="hero-room" src="assets/hero-room.svg" width="420" height="250" alt="馒馒和包包一起翻看回忆相册" />' +
      "</section>" +
      '<div class="stats-ribbon" aria-label="小屋数据">' +
      '<div class="stat-item"><strong>' + counts.moments + '</strong><span>个瞬间</span></div>' +
      '<div class="stat-item"><strong>' + counts.images + '</strong><span>张画面</span></div>' +
      '<div class="stat-item"><strong>' + counts.days.toLocaleString("en-US") + '</strong><span>天时间跨度</span></div>' +
      "</div>" +

      '<section class="section" aria-labelledby="spotlight-heading">' +
      '<div class="section-head">' +
      '<div><p class="section-eyebrow">A PAGE FOR TODAY</p><h2 class="section-title" id="spotlight-heading">今天翻到这一页</h2></div>' +
      '<div class="section-head-actions"><button class="round-button" type="button" data-action="refresh-spotlight" aria-label="换一页">' + icon("refresh") + "</button></div>" +
      "</div>" +
      '<div id="spotlight-card-host">' + renderSpotlightCard() + "</div>" +
      "</section>" +

      '<section class="section" aria-labelledby="chapters-heading">' +
      '<div class="section-head">' +
      '<div><p class="section-eyebrow">WALK THROUGH TIME</p><h2 class="section-title" id="chapters-heading">沿着时光走</h2></div>' +
      '<a class="section-link" href="#/timeline">全部 ' + counts.moments + " 页" + icon("arrowRight") + "</a>" +
      "</div>" +
      '<div class="chapter-rail" role="list" aria-label="时光章节">' + chapters + "</div>" +
      "</section>" +

      '<section class="section" aria-labelledby="quote-heading">' +
      '<div class="section-head">' +
      '<div><p class="section-eyebrow">A SWEET NOTE</p><h2 class="section-title" id="quote-heading">今日甜签</h2></div>' +
      "</div>" +
      '<div id="quote-card-host">' + renderQuoteCard(false) + "</div>" +
      "</section>" +

      '<section class="section" aria-labelledby="recent-heading">' +
      '<div class="section-head">' +
      '<div><p class="section-eyebrow">FRESHLY ARCHIVED</p><h2 class="section-title" id="recent-heading">最近收进来的</h2></div>' +
      '<a class="section-link" href="#/timeline">去长廊' + icon("arrowRight") + "</a>" +
      "</div>" +
      renderRecentList() +
      "</section>" +
      "</main>" +

      '<section class="home-jar-cta" aria-labelledby="jar-cta-heading">' +
      '<div class="home-jar-copy"><h3 id="jar-cta-heading">把心动，<br>偷偷装进糖罐。</h3><p>喜欢的瞬间点一下爱心，下次回来它还在这里。</p><a class="btn btn-dark" href="#/jar">' + icon("heart") + ' 打开糖罐</a></div>' +
      '<div class="home-jar-art" aria-hidden="true">' + jarSvg(Math.max(3, Math.min(favorites.size, 10))) + "</div>" +
      "</section>" +

      '<footer class="home-footer">' +
      '<div class="footer-mark">' + icon("heart") + " 馒包之家 · 慢慢更新，常常回来</div>" +
      "<div>非官方粉丝向收藏馆 · 内容整理自《" + esc(DATA.meta.sourceFile.replace(/\.xlsx$/i, "")) + "》</div>" +
      "</footer>" +
      renderBottomNav("home") +
      "</div>"
    );
  }

  function renderSpotlightCard() {
    const item = DATA.spotlights[state.spotlightIndex % DATA.spotlights.length];
    const imageCount = item.imageCount || (BY_ID[item.id] && BY_ID[item.id].images.length) || 1;
    return (
      '<a class="spotlight-card" href="#/moment/' + encodeURIComponent(item.id) + '" aria-label="翻开' + esc(item.title) + '这一页">' +
      '<div class="spotlight-media">' +
      '<img src="' + previewSrc(item.image) + '" width="' + item.image.width + '" height="' + item.image.height + '" alt="' + esc(item.title) + '，' + esc(item.dateLabel) + '的配图" loading="eager" fetchpriority="high" decoding="async" />' +
      '<span class="spotlight-date">' + esc(item.dateLabel) + "</span>" +
      '<span class="spotlight-count">' + icon("image") + (imageCount > 1 ? " " + imageCount + " 张画面" : " 1 张画面") + "</span>" +
      "</div>" +
      '<div class="spotlight-body">' +
      '<p class="spotlight-kicker">TODAY\'S PICK · 今日一页</p>' +
      '<h3 class="spotlight-title">' + esc(item.title) + "</h3>" +
      '<p class="spotlight-excerpt">' + esc(item.excerpt) + "</p>" +
      '<div class="spotlight-cta"><span>翻开这一页</span><span class="cta-arrow">' + icon("arrowRight") + "</span></div>" +
      "</div>" +
      "</a>"
    );
  }

  function renderChapterCard(chapter) {
    return (
      '<a class="chapter-card" role="listitem" href="#/timeline?chapter=' + encodeURIComponent(chapter.id) + '" style="--accent:' + chapter.accent + ";--soft:" + chapter.soft + '" aria-label="翻阅章节：' + esc(chapter.title) + '，共' + chapter.count + '页">' +
      '<div class="chapter-copy">' +
      '<div class="chapter-no">第 ' + chapter.ordinal + " 章</div>" +
      "<h3>" + esc(chapter.shortTitle) + "</h3>" +
      '<p class="chapter-period">' + esc(chapter.period) + "</p>" +
      "</div>" +
      '<figure class="chapter-photo"><img src="' + previewSrc(chapter.coverImage) + '" width="' + chapter.coverImage.width + '" height="' + chapter.coverImage.height + '" alt="" loading="lazy" fetchpriority="low" decoding="async" /></figure>' +
      '<span class="chapter-count">共 ' + chapter.count + " 页</span>" +
      '<span class="chapter-card-arrow">' + icon("arrowRight") + "</span>" +
      "</a>"
    );
  }

  function renderQuoteCard(swapping) {
    const quote = DATA.quotes[state.quoteIndex % DATA.quotes.length];
    return (
      '<article class="quote-card' + (swapping ? " is-swapping" : "") + '">' +
      '<div class="quote-top"><span class="quote-label">' + icon("sparkle") + " A LITTLE SWEET NOTE</span>" +
      '<button class="mini-button" type="button" data-action="refresh-quote" aria-label="换一句甜签">' + icon("refresh") + "换一句</button></div>" +
      "<blockquote>" + esc(quote.text) + "</blockquote>" +
      '<p class="quote-by"><strong>' + esc(quote.speaker) + "</strong> · " + esc(quote.context) + "</p>" +
      "</article>"
    );
  }

  function renderRecentList() {
    const recent = DATA.recent || MOMENTS.filter(function (moment) { return Boolean(moment.cover); }).slice(-4).reverse();
    return (
      '<div class="recent-list">' +
      recent.map(function (moment) {
        return (
          '<a class="recent-item" href="#/moment/' + encodeURIComponent(moment.id) + '">' +
          '<span class="recent-thumb"><img src="' + previewSrc(moment.cover) + '" width="' + moment.cover.width + '" height="' + moment.cover.height + '" alt="" loading="lazy" fetchpriority="low" decoding="async" /></span>' +
          '<span class="recent-info"><time>' + esc(moment.date_label) + "</time><h3>" + esc(moment.title) + "</h3><p>" + esc(compact(moment.story)) + "</p></span>" +
          '<span class="recent-go">' + icon("arrowRight") + "</span>" +
          "</a>"
        );
      }).join("") +
      "</div>"
    );
  }

  /* ---------- timeline ---------- */
  function baseContextMoments() {
    const f = state.filters;
    if (f.collection && COLLECTION_BY_ID[f.collection]) {
      const ids = COLLECTION_BY_ID[f.collection]._idSet || (COLLECTION_BY_ID[f.collection]._idSet = new Set(COLLECTION_BY_ID[f.collection].ids));
      return MOMENTS.filter(function (moment) { return ids.has(moment.id); });
    }
    if (f.chapter && CHAPTER_BY_ID[f.chapter]) {
      const ids = CHAPTER_BY_ID[f.chapter]._idSet || (CHAPTER_BY_ID[f.chapter]._idSet = new Set(CHAPTER_BY_ID[f.chapter].momentIds));
      return MOMENTS.filter(function (moment) { return ids.has(moment.id); });
    }
    return MOMENTS;
  }

  function matchesQuery(moment, query) {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    return tokens.every(function (token) { return moment.searchText.indexOf(token) >= 0; });
  }

  function matchesKind(moment, kind) {
    if (kind === "media") return moment.hasMedia;
    if (kind === "highlight") return moment.highlight;
    if (kind === "source") return moment.hasSource;
    if (kind === "voices") return moment.hasComments;
    return true;
  }

  function filteredMoments() {
    const f = state.filters;
    return baseContextMoments().filter(function (moment) {
      if (f.year !== "all" && moment.sort_date.slice(0, 4) !== f.year) return false;
      if (!matchesKind(moment, f.kind)) return false;
      return matchesQuery(moment, f.query);
    });
  }

  function filterCounts() {
    const f = state.filters;
    const context = baseContextMoments();
    const years = { all: context.length, 2023: 0, 2024: 0, 2025: 0, 2026: 0 };
    context.forEach(function (moment) {
      const year = moment.sort_date.slice(0, 4);
      if (Object.prototype.hasOwnProperty.call(years, year)) years[year] += 1;
    });
    const kindsSource = context.filter(function (moment) {
      if (f.year !== "all" && moment.sort_date.slice(0, 4) !== f.year) return false;
      return matchesQuery(moment, f.query);
    });
    const kinds = {};
    VALID_KINDS.forEach(function (kind) {
      kinds[kind] = kindsSource.filter(function (moment) { return matchesKind(moment, kind); }).length;
    });
    return { years: years, kinds: kinds };
  }

  function getContext() {
    if (state.filters.collection && COLLECTION_BY_ID[state.filters.collection]) {
      const item = COLLECTION_BY_ID[state.filters.collection];
      return { type: "精选合辑", title: item.title, accent: item.accent, soft: item.soft };
    }
    if (state.filters.chapter && CHAPTER_BY_ID[state.filters.chapter]) {
      const item = CHAPTER_BY_ID[state.filters.chapter];
      return { type: "时光章节 · 第 " + item.ordinal + " 章", title: item.title, accent: item.accent, soft: item.soft };
    }
    return null;
  }

  function timelineControlsHtml() {
    const f = state.filters;
    const counts = filterCounts();
    const context = getContext();
    const yearChips = [{ value: "all", label: "全部年份" }].concat(VALID_YEARS.map(function (year) { return { value: year, label: year + " 年" }; })).map(function (item) {
      return (
        '<button class="filter-chip' + (f.year === item.value ? " is-active" : "") + '" type="button" data-action="set-year" data-filter-group="year" data-value="' + item.value + '" aria-pressed="' + (f.year === item.value ? "true" : "false") + '">' +
        item.label + '<span class="filter-count">' + counts.years[item.value] + "</span></button>"
      );
    }).join("");
    const kindChips = KIND_DEFS.map(function (item) {
      return (
        '<button class="filter-chip kind-chip' + (f.kind === item.value ? " is-active" : "") + '" type="button" data-action="set-kind" data-filter-group="kind" data-value="' + item.value + '" aria-pressed="' + (f.kind === item.value ? "true" : "false") + '">' +
        item.label + '<span class="filter-count">' + counts.kinds[item.value] + "</span></button>"
      );
    }).join("");
    const contextHtml = context
      ? '<div class="context-banner" style="--banner-accent:' + context.accent + ";--banner-soft:" + context.soft + '"><span class="context-mark"></span><div class="context-copy"><small>正在翻阅 · ' + esc(context.type) + "</small><strong>" + esc(context.title) + '</strong></div><button class="context-close" type="button" data-action="clear-context" aria-label="退出当前章节或合辑">' + icon("close") + "</button></div>"
      : "";
    return (
      '<div class="search-box">' + icon("search") +
      '<label class="sr-only" for="timeline-search">搜索事件、台词或留言</label>' +
      '<input id="timeline-search" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="搜事件、台词、留言…" value="' + esc(f.query) + '" />' +
      '<button class="search-clear' + (f.query ? " has-query" : "") + '" type="button" data-action="clear-search" aria-label="清空搜索">' + icon("close") + "</button>" +
      "</div>" +
      '<div class="filter-row" role="group" aria-label="按年份筛选">' + yearChips + "</div>" +
      '<div class="filter-row kind-row" role="group" aria-label="按内容筛选">' + kindChips + "</div>" +
      contextHtml
    );
  }

  function renderTimeline() {
    return (
      '<div class="view timeline-page">' +
      '<header class="page-head"><p class="page-eyebrow">OUR TIMELINE · 慢慢翻</p><h1>时光长廊</h1><p>' + DATA.meta.counts.moments + ' 页日常，从 2023 年初见写到 2026 年冬天。想找哪一页，都可以。</p></header>' +
      '<main id="app-main" tabindex="-1">' +
      '<div class="timeline-controls" id="timeline-controls">' + timelineControlsHtml() + "</div>" +
      '<div id="timeline-results" aria-live="polite">' + renderTimelineResults() + "</div>" +
      "</main>" +
      renderBottomNav("timeline") +
      "</div>"
    );
  }

  function highlightSafe(text, query) {
    const safeText = esc(text);
    const tokens = query.trim().split(/\s+/).filter(function (token) { return token && !/[<>&"']/.test(token); }).sort(function (a, b) { return b.length - a.length; });
    if (!tokens.length) return safeText;
    const pattern = tokens.map(function (token) { return token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|");
    try {
      return safeText.replace(new RegExp("(" + pattern + ")", "gi"), "<mark>$1</mark>");
    } catch (error) {
      return safeText;
    }
  }

  function excerptFor(moment) {
    if (moment.story) return compact(moment.story);
    if (moment.extra) return "原表小记：" + compact(moment.extra);
    return "这一页没有长段文字，留下了一张画面。";
  }

  function railLabel(moment) {
    if (moment.date_precision === "month") return parseInt(moment.sort_date.slice(5, 7), 10) + "月";
    if (moment.date_precision === "range") return "合集";
    return String(parseInt(moment.sort_date.slice(8, 10), 10));
  }

  function favoriteButton(moment, extraClass) {
    const saved = favorites.has(moment.id);
    return (
      '<button class="' + extraClass + (saved ? " is-favorite" : "") + '" type="button" data-action="toggle-favorite" data-id="' + moment.id + '" aria-pressed="' + (saved ? "true" : "false") + '" aria-label="' + (saved ? "从糖罐取出：" : "收藏进糖罐：") + esc(moment.title) + '">' +
      icon("heart", saved ? "is-filled" : "") +
      "</button>"
    );
  }

  function renderTimelineItem(moment, animationIndex, query) {
    const chapter = CHAPTER_BY_ID[moment.chapterId];
    const cover = moment.cover;
    const mediaHtml = cover
      ? '<div class="card-media">' +
        '<img src="' + previewSrc(cover) + '" width="' + cover.width + '" height="' + cover.height + '" alt="' + esc(moment.title) + '，' + esc(moment.date_label) + '的配图" loading="lazy" fetchpriority="low" decoding="async" />' +
        '<span class="card-date-pin">' + esc(moment.date_label) + "</span>" +
        (moment.images.length > 1 ? '<span class="card-media-count">' + icon("image") + moment.images.length + " 张</span>" : "") +
        "</div>"
      : '<div class="card-noimg" aria-hidden="true"><span class="noimg-quote">“</span><span class="noimg-copy"><span>' + esc(chapter.shortTitle) + "</span><small>WORDS STILL WARM</small></span></div>";
    const badges =
      '<span class="tag-chip">' + esc(moment.tags[0]) + "</span>" +
      (moment.highlight ? '<span class="highlight-chip">' + icon("star") + "小屋精选</span>" : "");
    let stats = "";
    if (moment.commentCount > 0) stats += '<span class="card-stat">' + icon("comment") + moment.commentCount + "</span>";
    if (moment.hasSource) stats += '<span class="card-stat">' + icon("link") + "原帖</span>";
    if (!stats) {
      stats += moment.hasMedia
        ? '<span class="card-stat">' + icon("image") + moment.images.length + " 张画面</span>"
        : '<span class="card-stat">' + icon("quote") + "文字页</span>";
    }
    return (
      '<div class="timeline-item" style="--accent:' + chapter.accent + ";--soft:" + chapter.soft + ";--i:" + Math.min(animationIndex, 7) + '">' +
      '<div class="timeline-rail" aria-hidden="true"><span class="rail-day' + (String(railLabel(moment)).length > 2 ? " is-wide" : "") + '">' + railLabel(moment) + '</span><span class="rail-dot"></span><span class="rail-line"></span></div>' +
      '<article class="moment-card">' +
      favoriteButton(moment, "card-favorite") +
      '<a class="moment-link" href="#/moment/' + encodeURIComponent(moment.id) + '" aria-label="翻开：' + esc(moment.title) + '">' +
      mediaHtml +
      '<div class="card-body">' +
      '<div class="card-badges">' + badges + "</div>" +
      "<h3>" + highlightSafe(moment.title, query) + "</h3>" +
      '<p class="card-excerpt">' + highlightSafe(excerptFor(moment), query) + "</p>" +
      '<div class="card-foot">' + stats + '<span class="card-read">翻开' + icon("arrowRight") + "</span></div>" +
      "</div>" +
      "</a>" +
      "</article>" +
      "</div>"
    );
  }

  function renderTimelineResults() {
    const items = filteredMoments();
    const query = state.filters.query.trim();
    const summaryLabel = query ? '含“' + esc(query) + '”的页面' : "按时间从早到晚排列";
    let html =
      '<div class="timeline-summary"><span>找到 <strong>' + items.length + "</strong> 页 · " + summaryLabel + '</span><span class="summary-side">' +
      (state.filters.collection || state.filters.chapter ? icon("sparkle") + "正在翻阅指定合辑" : icon("clock") + "慢慢看，不着急") +
      "</span></div>";
    if (!items.length) {
      html +=
        '<div class="timeline-wrap"><div class="empty-state">' +
        '<img src="assets/logo-mark.svg" width="73" height="73" alt="" />' +
        "<h3>这间抽屉暂时是空的</h3>" +
        "<p>换个关键词，或者退回全部时光看看。也许想找的那一页，正藏在另一个月份里。</p>" +
        '<div class="empty-actions"><button class="btn btn-primary" type="button" data-action="reset-timeline">查看全部时光</button>' +
        (query ? '<button class="btn btn-paper" type="button" data-action="clear-search">清空搜索</button>' : "") +
        "</div></div></div>";
      return html;
    }
    const groups = [];
    let currentKey = "";
    let group = null;
    items.forEach(function (moment) {
      const key = moment.sort_date.slice(0, 7);
      if (key !== currentKey) {
        currentKey = key;
        group = { key: key, year: key.slice(0, 4), month: parseInt(key.slice(5, 7), 10), items: [] };
        groups.push(group);
      }
      group.items.push(moment);
    });
    let animationIndex = 0;
    html += '<div class="timeline-wrap">' + groups.map(function (monthGroup) {
      return (
        '<section class="month-block" aria-label="' + monthGroup.year + "年" + monthGroup.month + '月">' +
        '<div class="month-heading"><span class="month-year">' + monthGroup.year + '</span><span class="month-name">' + String(monthGroup.month).padStart(2, "0") + " 月</span><span class=\"month-rule\"></span><span class=\"month-count\">" + monthGroup.items.length + " 页</span></div>" +
        monthGroup.items.map(function (moment) { return renderTimelineItem(moment, animationIndex++, query); }).join("") +
        "</section>"
      );
    }).join("") + "</div>";
    return html;
  }

  function updateTimelineResults() {
    const host = document.getElementById("timeline-results");
    if (host) host.innerHTML = renderTimelineResults();
  }

  function refreshTimelineControls() {
    const host = document.getElementById("timeline-controls");
    if (host) host.innerHTML = timelineControlsHtml();
  }

  function updateKindChips() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-filter-group="kind"]'), function (chip) {
      const active = chip.getAttribute("data-value") === state.filters.kind;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function rerenderTimelineFromReset() {
    const y = window.pageYOffset;
    renderCurrentView();
    window.scrollTo(0, Math.min(y, 0));
  }

  /* ---------- sugar jar ---------- */
  const JAR_COLORS = {
    coral: ["#F5806D", "#FFD0C4"],
    butter: ["#FFD46B", "#FFF0B8"],
    sky: ["#77BEDA", "#D5F1FC"],
    pink: ["#EE9AB3", "#FFD9E4"],
    mint: ["#88B497", "#DDF0E1"]
  };
  const JAR_SLOTS = [
    [63, 129, "coral"], [84, 137, "butter"], [103, 126, "sky"], [72, 111, "pink"],
    [96, 114, "butter"], [58, 93, "sky"], [82, 94, "coral"], [107, 96, "pink"],
    [72, 80, "mint"], [94, 81, "sky"], [112, 116, "mint"], [54, 115, "butter"]
  ];

  function jarSvg(filled) {
    const count = clamp(Number(filled) || 0, 0, 10);
    const candies = JAR_SLOTS.slice(0, count).map(function (slot, index) {
      const colors = JAR_COLORS[slot[2]];
      const rotate = (index % 5) * 11 - 18;
      return (
        '<g transform="translate(' + slot[0] + " " + slot[1] + ") rotate(" + rotate + ')">' +
        '<circle r="11" fill="' + colors[0] + '" stroke="#FFF3DB" stroke-width="2.2"/>' +
        '<circle cx="-4" cy="-4" r="3" fill="' + colors[1] + '" opacity=".95"/>' +
        '<path d="M-3.3 2.5C-1.1.8 1.1.8 3.3 2.5" fill="none" stroke="#56302A" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>' +
        "</g>"
      );
    }).join("");
    const emptyDoodles = count === 0
      ? '<g fill="none" stroke="#FFF5E1" stroke-width="3" stroke-linecap="round" opacity=".36"><path d="M70 99c4-6 12-2 12 5 0 8-12 15-12 15s-12-7-12-15c0-7 8-11 12-5Z"/><path d="M91 111c3-4 8-1 8 4 0 5-8 10-8 10s-8-5-8-10c0-5 5-8 8-4Z"/></g>'
      : "";
    return (
      '<svg viewBox="0 0 160 172" role="img" aria-label="装着' + count + '颗糖的玻璃罐" xmlns="http://www.w3.org/2000/svg">' +
      "<defs>" +
      '<linearGradient id="jarGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E6F9FF" stop-opacity=".34"/><stop offset=".52" stop-color="#B1E2F2" stop-opacity=".1"/><stop offset="1" stop-color="#FFF7E8" stop-opacity=".22"/></linearGradient>' +
      '<clipPath id="jarClip"><path d="M54 43C46 53 38 68 37 89L40 129C41 144 52 152 67 154L95 154C110 152 121 144 122 129L125 89C124 68 116 53 108 43Z"/></clipPath>' +
      "</defs>" +
      '<ellipse cx="81" cy="160" rx="48" ry="9" fill="#1E100F" opacity=".3"/>' +
      '<path d="M54 43C46 53 38 68 37 89L40 129C41 144 52 152 67 154L95 154C110 152 121 144 122 129L125 89C124 68 116 53 108 43Z" fill="url(#jarGlass)" stroke="#FFF3DC" stroke-width="4.2" stroke-linejoin="round"/>' +
      '<g clip-path="url(#jarClip)">' + candies + "</g>" +
      emptyDoodles +
      '<path d="M50 75C48 85 48 99 49 109" fill="none" stroke="#FFF8EA" stroke-width="5.5" stroke-linecap="round" opacity=".6"/>' +
      '<path d="M112 111C112 107 115 105 118 109" fill="none" stroke="#FFF8EA" stroke-width="3.6" stroke-linecap="round" opacity=".5"/>' +
      '<g transform="rotate(-2 80 69)"><rect x="48" y="55" width="65" height="22" rx="7" fill="#FFF7E3" stroke="#56312D" stroke-width="2.5"/><text x="80.5" y="70.5" text-anchor="middle" font-family="Songti SC, STSong, serif" font-size="11" font-weight="800" fill="#56312D">馒包之家</text></g>' +
      '<rect x="55" y="30" width="51" height="12" rx="6" fill="#FFF3DC" stroke="#56312D" stroke-width="3"/>' +
      '<path d="M50 22C50 14 58 11 64 15C70 11 78 14 78 22L78 29C72 32 56 32 50 29Z" fill="#F5806D" stroke="#FFF3DC" stroke-width="3" transform="translate(11 2)"/>' +
      '<path d="M45 15C36 6 23 7 22 16C21 26 37 29 48 21Z" fill="#75BEDB" stroke="#56312D" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M48 21C60 9 74 11 74 20C73 30 57 32 48 21Z" fill="#75BEDB" stroke="#56312D" stroke-width="3" stroke-linejoin="round"/>' +
      '<circle cx="48" cy="21" r="5" fill="#FFE2A5" stroke="#56312D" stroke-width="2.5"/>' +
      '<g fill="#FFE18C"><path d="M132 52c.5 3.5 1.9 4.9 5.4 5.4-3.5.5-4.9 1.9-5.4 5.4-.5-3.5-1.9-4.9-5.4-5.4 3.5-.5 4.9-1.9 5.4-5.4Z"/><circle cx="23" cy="98" r="2.5" opacity=".8"/><circle cx="136" cy="88" r="2" opacity=".65"/></g>' +
      "</svg>"
    );
  }

  function renderSavedMoment(moment, index) {
    const chapter = CHAPTER_BY_ID[moment.chapterId];
    const thumb = moment.cover
      ? '<span class="saved-thumb"><img src="' + previewSrc(moment.cover) + '" width="' + moment.cover.width + '" height="' + moment.cover.height + '" alt="" loading="lazy" fetchpriority="low" decoding="async" /></span>'
      : '<span class="saved-noimg" style="--accent:' + chapter.accent + ";--soft:" + chapter.soft + '" aria-hidden="true">“</span>';
    return (
      '<article class="saved-card" style="animation-delay:' + Math.min(index, 6) * 35 + 'ms">' +
      '<a class="saved-main" href="#/moment/' + encodeURIComponent(moment.id) + '">' + thumb +
      '<span class="saved-info"><time>' + esc(moment.date_label) + "</time><h3>" + esc(moment.title) + "</h3><p>" + esc(excerptFor(moment)) + "</p></span></a>" +
      '<button class="saved-remove" type="button" data-action="toggle-favorite" data-id="' + moment.id + '" aria-label="从糖罐取出：' + esc(moment.title) + '">' + icon("heart", "is-filled") + "</button>" +
      "</article>"
    );
  }

  function renderCollections() {
    return DATA.collections.map(function (collection, index) {
      const wide = index === 0 || index === DATA.collections.length - 1;
      return (
        '<a class="collection-card' + (wide ? " is-wide" : "") + '" href="#/timeline?collection=' + encodeURIComponent(collection.id) + '" style="--accent:' + collection.accent + ";--soft:" + collection.soft + '" aria-label="打开合辑：' + esc(collection.title) + '">' +
        '<div class="collection-cover"><span class="collection-label">小屋精选</span><img src="' + previewSrc(collection.coverImage) + '" width="' + collection.coverImage.width + '" height="' + collection.coverImage.height + '" alt="" loading="lazy" fetchpriority="low" decoding="async" /></div>' +
        '<div class="collection-body"><h3>' + esc(collection.title) + '</h3><p class="collection-subtitle">' + esc(collection.subtitle) + '</p><p class="collection-desc">' + esc(collection.description) + '</p><div class="collection-foot"><span>' + collection.count + ' 页合辑</span><span class="collection-arrow">' + icon("arrowRight") + "</span></div></div>" +
        "</a>"
      );
    }).join("");
  }

  function renderJar() {
    const saved = Array.from(favorites).map(function (id) { return BY_ID[id]; }).filter(Boolean).reverse();
    return (
      '<div class="view jar-page">' +
      '<header class="page-head"><p class="page-eyebrow">MY LITTLE CANDY JAR</p><h1>糖罐</h1><p>把心动的瞬间，一颗一颗存起来。收藏只记在这台设备里，不会打扰任何人。</p></header>' +
      '<main id="app-main" tabindex="-1">' +
      '<section class="jar-summary" id="jar-summary" aria-label="我的收藏">' +
      '<div class="jar-copy"><small>' + icon("sparkle") + " MY TREASURES</small><div class=\"jar-count-line\"><strong class=\"jar-count\" id=\"jar-count\">" + favorites.size + '</strong><span class="jar-count-unit">颗糖已收好</span></div><p>' + (favorites.size ? "每一颗都是你亲手放进来的喜欢。" : "糖罐现在空空的。去长廊翻一翻，遇到喜欢的就点一下爱心。") + "</p></div>" +
      '<div class="jar-visual" aria-hidden="true">' + jarSvg(Math.min(favorites.size, 10)) + "</div>" +
      "</section>" +

      '<section class="jar-section" aria-labelledby="saved-heading">' +
      '<div class="section-head"><div><p class="section-eyebrow">SAVED BY YOU</p><h2 class="section-title" id="saved-heading">我的收藏</h2></div>' + (saved.length ? '<span class="section-link">' + saved.length + " 页" + "</span>" : "") + "</div>" +
      (saved.length
        ? '<div class="saved-list">' + saved.map(renderSavedMoment).join("") + "</div>"
        : '<div class="saved-empty"><img src="assets/logo-mark.svg" width="58" height="58" alt="" /><h3>还没有第一颗糖</h3><p>在时光卡片或详情页点一下爱心，它就会被好好放进这里。</p><a class="btn btn-primary" href="#/timeline">' + icon("clock") + "去长廊逛逛</a></div>") +
      "</section>" +

      '<section class="jar-section" aria-labelledby="collections-heading">' +
      '<div class="section-head"><div><p class="section-eyebrow">CURATED FOR YOU</p><h2 class="section-title" id="collections-heading">小屋精选</h2></div></div>' +
      '<div class="collection-grid">' + renderCollections() + "</div>" +
      "</section>" +
      '<p class="jar-footer-note">精选合辑是按主题整理好的翻阅顺序。<br>每个人心里最好嗑的那一页，当然由你自己决定。</p>' +
      "</main>" +
      renderBottomNav("jar") +
      "</div>"
    );
  }

  /* ---------- about ---------- */
  function renderAbout() {
    const counts = DATA.meta.counts;
    const noticeFirstLine = DATA.meta.sourceNotice.split("\n")[0];
    return (
      '<div class="view about-page">' +
      '<header class="page-head"><p class="page-eyebrow">MEET THE HOUSE</p><h1>门牌</h1><p>关于这间小小收藏馆，以及我们想温柔守住的事。</p></header>' +
      '<main id="app-main" tabindex="-1">' +
      '<section class="door-card" aria-labelledby="door-title">' +
      '<span class="door-star star-one">' + icon("sparkle") + '</span><span class="door-star star-two">' + icon("sparkle") + "</span>" +
      '<img class="door-logo" src="assets/logo-mark.svg" width="75" height="75" alt="馒包之家标志" />' +
      '<h2 id="door-title">馒包之家</h2><p class="door-en">A LITTLE HOME FOR EVERY SPARK</p>' +
      '<div class="door-meta">' + icon("heart") + "<span>" + DATA.meta.dateStart + " — " + DATA.meta.dateEnd + "</span></div>" +
      "</section>" +

      '<div class="about-stats" aria-label="小屋统计">' +
      '<div class="about-stat" style="--dot:#F5806D"><strong>' + counts.moments + "</strong><span>页可以慢慢翻的时光</span></div>" +
      '<div class="about-stat" style="--dot:#68ACCF"><strong>' + counts.images + "</strong><span>张从原表收好的画面</span></div>" +
      '<div class="about-stat" style="--dot:#E7A83A"><strong>' + counts.comments + "</strong><span>条原表里的来客留言</span></div>" +
      '<div class="about-stat" style="--dot:#78A98B"><strong>' + counts.days.toLocaleString("en-US") + "</strong><span>天，故事一直写到今天</span></div>" +
      "</div>" +

      '<section class="paper-card">' +
      '<h2>为什么叫“馒包之家”？</h2>' +
      '<p>2025 年 5 月 10 日的那一页里，原表记下了“可爱捏馒馒包包”。我们把这两个软乎乎的小名画成了小屋的两位小主人：暖黄色的<span class="soft-accent">馒馒</span>和晴空蓝的<span class="soft-accent">包包</span>。</p>' +
      '<p>它们一起翻相册、一起把瞬间收好。这里不替故事下结论，只负责把已经发生的同框、对话和认真，好好地摆在一间温暖的屋子里。</p>' +
      "</section>" +

      '<section class="paper-card principles-card">' +
      '<h2>小屋公约</h2>' +
      '<div class="principle"><span class="principle-num" style="--soft:#FFE2DA">01</span><div><h3>标明来处</h3><p>原表作者在开头写道：“二传请标明出处 @饭饭只兔”。无论转载还是引用，请把署名和原发布者一起带上。</p></div></div>' +
      '<div class="principle"><span class="principle-num" style="--soft:#FFF0C9">02</span><div><h3>把讨论留在小屋里</h3><p>原表提醒不要回复原帖、不要铲帖。喜欢可以收藏，也可以在心里悄悄高兴，不必去别人的评论区敲门。</p></div></div>' +
      '<div class="principle"><span class="principle-num" style="--soft:#DCEFF8">03</span><div><h3>温柔圈地自萌</h3><p>不吵架、不引战、不拉踩，尊重两位选手和其他所有人。原表留言只是来客当时的个人想法，不代表事实，也不代表当事人。</p></div></div>' +
      '<div class="principle"><span class="principle-num" style="--soft:#E2F0E3">04</span><div><h3>只收藏，不替他们定义</h3><p>馒包之家是非官方粉丝向收藏馆，只整理公开物料与原表记录，不对现实关系作判断，也不提供实时评论或爆料。</p></div></div>' +
      "</section>" +

      '<section class="paper-card credits-card">' +
      '<h2>' + icon("quote") + "原表的署名</h2>" +
      "<blockquote>" + esc(noticeFirstLine) + "</blockquote>" +
      '<span class="credit-owner">' + icon("heart") + " 原作者 " + esc(DATA.meta.credit) + " 与 hzp 共创记录者</span>" +
      "</section>" +

      '<section class="paper-card data-card">' +
      '<h2>这一版的数据小注</h2>' +
      '<p>我们只做了一件笨笨的小事：把表格里的文字、配图、原帖和批注，一页一页对回原位。</p>' +
      '<dl class="data-list">' +
      '<div class="data-row"><dt>来源</dt><dd>《' + esc(DATA.meta.sourceFile) + "》，原表标题为“" + esc(DATA.meta.sourceTitle) + "”。</dd></div>" +
      '<div class="data-row"><dt>收录范围</dt><dd>原表有 ' + DATA.meta.sourceNodes + " 个日期节点，其中 " + DATA.meta.omittedEmptyNodes + " 个只有日期或标签、没有正文配图留言的空节点没有单独成页；小屋呈现 " + counts.moments + " 页。</dd></div>" +
      '<div class="data-row"><dt>日期校对</dt><dd>原表 1 处明显年份笔误按上下文校正为 2024.06.29；只记录到月份的条目保留月份精度；多日期合集按首日排入长廊。</dd></div>' +
      '<div class="data-row"><dt>原帖链接</dt><dd>' + counts.links + " 个原帖指路会带你离开小屋，前往微博、抖音、小红书、B站等原发布页面。链接可能随发布者设置而变化。</dd></div>" +
      '<div class="data-row"><dt>版权与隐私</dt><dd>图片与原帖版权属于原发布者；留言来自原表批注，不是实时评论。你的收藏只保存在本机浏览器，不会上传。</dd></div>' +
      "</dl>" +
      "</section>" +

      '<div class="about-signature"><span class="sign-buns" aria-hidden="true"><i></i><i></i></span><span>馒包之家 · 慢慢更新，常常回来</span></div>' +
      "</main>" +
      renderBottomNav("about") +
      "</div>"
    );
  }

  /* ---------- detail ---------- */
  function storyHtml(text) {
    if (!text || !text.trim()) return "";
    return text.trim().split(/\n\s*\n/).map(function (paragraph) {
      return "<p>" + esc(paragraph.trim()).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }

  function authorInitial(author) {
    const chars = Array.from(String(author || "客").trim());
    const first = chars[0] || "客";
    return /[a-z]/i.test(first) ? first.toUpperCase() : first;
  }

  function renderComments(moment) {
    if (!moment.comments.length) {
      return '<div class="comments-empty">这一页没有留下批注，安安静静地收着也很好。</div>';
    }
    return (
      '<div class="comments' + (state.expandedComments[moment.id] ? " expanded" : "") + '">' +
      moment.comments.map(function (comment, index) {
        return (
          '<div class="comment' + (index >= 6 ? " is-extra" : "") + '">' +
          '<div class="comment-avatar tone-' + comment.tone + '" aria-hidden="true">' + esc(authorInitial(comment.author)) + "</div>" +
          '<div class="comment-bubble"><div class="comment-author">' + esc(comment.author) + '</div><p class="comment-text">' + esc(comment.text) + "</p></div>" +
          "</div>"
        );
      }).join("") +
      "</div>" +
      (moment.comments.length > 6
        ? '<button class="comments-more' + (state.expandedComments[moment.id] ? " is-expanded" : "") + '" type="button" data-action="expand-comments" data-id="' + moment.id + '">' +
          '<span class="comments-more-label">' + (state.expandedComments[moment.id] ? "收起留言" : "展开其余 " + (moment.comments.length - 6) + " 条") + "</span>" + icon("chevronDown") + "</button>"
        : "")
    );
  }

  function renderPager(moment) {
    const previous = MOMENTS[moment._index - 1];
    const next = MOMENTS[moment._index + 1];
    return (
      '<nav class="detail-pager" aria-label="前后时光">' +
      (previous
        ? '<a class="pager-link pager-prev" href="#/moment/' + encodeURIComponent(previous.id) + '"><small>← 上一页 · ' + esc(previous.date_label) + "</small><strong>" + esc(previous.title) + "</strong></a>"
        : '<span class="pager-placeholder" aria-hidden="true"></span>') +
      (next
        ? '<a class="pager-link pager-next" href="#/moment/' + encodeURIComponent(next.id) + '"><small>下一页 · ' + esc(next.date_label) + " →</small><strong>" + esc(next.title) + "</strong></a>"
        : '<span class="pager-placeholder" aria-hidden="true"></span>') +
      "</nav>"
    );
  }

  function renderDetail(moment) {
    const chapter = CHAPTER_BY_ID[moment.chapterId];
    const saved = favorites.has(moment.id);
    const mediaHtml = moment.images.length
      ? '<section class="detail-media" aria-label="' + esc(moment.title) + '的配图">' +
        '<div class="media-track" id="media-track" tabindex="0" aria-label="左右滑动查看配图">' +
        moment.images.map(function (image, index) {
          return (
            '<button class="media-slide" type="button" data-action="open-lightbox" data-id="' + moment.id + '" data-index="' + index + '" aria-label="放大查看第 ' + (index + 1) + ' 张配图">' +
            '<img src="' + esc(image.src) + '" width="' + image.width + '" height="' + image.height + '" alt="' + esc(moment.title) + "，第 " + (index + 1) + " 张配图" + (image.label ? "：" + esc(image.label) : "") + '" loading="' + (index === 0 ? "eager" : "lazy") + '"' + (index === 0 ? ' fetchpriority="high"' : ' fetchpriority="low"') + ' decoding="async" /></button>'
          );
        }).join("") +
        "</div>" +
        (moment.images.length > 1
          ? '<span class="carousel-counter" id="carousel-counter">1 / ' + moment.images.length + '</span><div class="carousel-dots" aria-label="配图切换">' +
            moment.images.map(function (_, index) {
              return '<button class="carousel-dot' + (index === 0 ? " is-active" : "") + '" type="button" data-action="carousel-dot" data-index="' + index + '" aria-label="查看第 ' + (index + 1) + ' 张配图"></button>';
            }).join("") + "</div>"
          : "") +
        "</section>"
      : '<section class="detail-noimg" style="--accent:' + chapter.accent + ";--soft:" + chapter.soft + '" aria-label="文字页">' +
        '<span class="detail-noimg-label">NO PHOTO · ONLY WORDS</span><span class="detail-noimg-mark">“</span><p>' + esc(excerptFor(moment)) + "</p></section>";

    const showExtra = moment.extra && compact(moment.extra) !== compact(moment.title);
    const commentsNote = moment.comments.length
      ? "以下文字来自原表批注，是来客当时的个人表达，并非实时评论，也不代表事实或当事人。"
      : "原表在这一页没有留下批注。";
    const inner =
      '<div class="detail-topbar">' +
      '<button class="round-button" type="button" data-action="go-back" aria-label="返回上一页">' + icon("back") + "</button>" +
      '<a class="detail-top-name" href="#/home"><img src="assets/logo-mark.svg" width="27" height="27" alt="" /><span>馒包之家</span></a>' +
      '<button class="round-button" type="button" data-action="share-moment" data-id="' + moment.id + '" aria-label="分享这一页">' + icon("share") + "</button>" +
      "</div>" +
      "<main id=\"app-main\" tabindex=\"-1\">" +
      mediaHtml +
      '<article class="detail-content">' +
      '<div class="detail-meta"><span class="detail-date">' + esc(moment.date_label) + "</span>" + (moment.highlight ? '<span class="detail-highlight">' + icon("star") + "小屋精选</span>" : "") + "</div>" +
      '<h1 class="detail-title">' + esc(moment.title) + "</h1>" +
      (moment.story ? '<div class="story">' + storyHtml(moment.story) + "</div>" : "") +
      (showExtra ? '<div class="detail-extra"><strong>原表小注</strong><span>' + esc(moment.extra) + "</span></div>" : "") +
      (moment.date_note ? '<div class="date-note">' + icon("info") + "<span>" + esc(moment.date_note) + "</span></div>" : "") +
      '<div class="detail-tags" aria-label="内容标签">' + moment.tags.map(function (tag) { return '<span class="detail-tag"># ' + esc(tag) + "</span>"; }).join("") + "</div>" +
      '<div class="detail-actions' + (moment.hasSource ? "" : " is-single") + '">' +
      '<button class="action-btn favorite-action' + (saved ? " is-favorite" : "") + '" type="button" data-action="toggle-favorite" data-id="' + moment.id + '" aria-pressed="' + (saved ? "true" : "false") + '">' +
      icon("heart", saved ? "is-filled" : "") + "<span>" + (saved ? "已经在糖罐里" : "收藏进糖罐") + "</span></button>" +
      (moment.hasSource
        ? '<a class="action-btn source-action" href="' + esc(moment.source_url) + '" target="_blank" rel="noopener noreferrer">' + icon("external") + "<span>原帖指路</span></a>"
        : "") +
      "</div>" +
      (moment.extra_urls && moment.extra_urls.length
        ? '<div class="extra-links">' + moment.extra_urls.map(function (url, index) { return '<a class="extra-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + icon("link") + "补充原帖 " + (index + 1) + "</a>"; }).join("") + "</div>"
        : "") +
      '<section class="comments-section" aria-labelledby="comments-title">' +
      '<div class="comments-heading"><h2 id="comments-title">小屋留言</h2><span class="comments-count">' + moment.comments.length + '</span></div><p class="comments-note">' + commentsNote + "</p>" +
      renderComments(moment) +
      "</section>" +
      "</article>" +
      renderPager(moment) +
      '<div class="detail-footer"><img src="assets/logo-mark.svg" width="29" height="29" alt="" /><span>馒包之家 · 把这一页好好收着</span></div>' +
      "</main>";
    return '<div class="detail-page" style="--detail-accent:' + chapter.accent + ";--soft:" + chapter.soft + ";--accent:" + chapter.accent + '">' + inner + "</div>";
  }

  /* ---------- render + routing ---------- */
  function renderCurrentView() {
    if (currentRoute.view === "timeline") {
      app.innerHTML = renderTimeline();
      bindCarousel();
      if (state.focusSearchOnTimeline) {
        state.focusSearchOnTimeline = false;
        window.setTimeout(function () {
          const input = document.getElementById("timeline-search");
          if (input) input.focus({ preventScroll: true });
        }, 60);
      }
    } else if (currentRoute.view === "jar") {
      app.innerHTML = renderJar();
    } else if (currentRoute.view === "about") {
      app.innerHTML = renderAbout();
    } else if (currentRoute.view === "moment" && BY_ID[currentRoute.id]) {
      app.innerHTML = renderDetail(BY_ID[currentRoute.id]);
      bindCarousel();
    } else if (currentRoute.view === "moment") {
      currentRoute = { view: "home", id: null, params: new URLSearchParams() };
      window.history.replaceState(null, "", "#/home");
      currentRoute.view = "home";
      currentRoute.params = new URLSearchParams();
      app.innerHTML = renderHome();
    } else {
      currentRoute.view = "home";
      currentRoute.params = new URLSearchParams();
      app.innerHTML = renderHome();
    }
  }

  function ensureFullData() {
    if (MOMENTS.length) return Promise.resolve();
    if (fullDataPromise) return fullDataPromise;
    fullDataPromise = new Promise(function (resolve, reject) {
      const script = document.createElement("script");
      script.src = "data/manbao-data.js";
      script.async = true;
      script.onload = function () {
        try {
          if (!window.MANBAO_DATA || !Array.isArray(window.MANBAO_DATA.moments)) {
            throw new Error("Archive payload missing");
          }
          hydrateData(window.MANBAO_DATA);
          resolve();
        } catch (error) {
          fullDataPromise = null;
          reject(error);
        }
      };
      script.onerror = function () {
        fullDataPromise = null;
        script.remove();
        reject(new Error("Archive request failed"));
      };
      document.head.appendChild(script);
    });
    return fullDataPromise;
  }

  function scheduleArchivePrefetch() {
    if (MOMENTS.length || fullDataPromise) return;
    window.setTimeout(function () {
      if (!MOMENTS.length) ensureFullData().catch(function () {});
    }, 600);
  }

  function showArchiveError() {
    if (app.querySelector(".boot-screen")) {
      app.innerHTML =
        '<div class="boot-screen"><img src="assets/logo-mark.svg" width="72" height="72" alt="" /><div class="boot-wordmark">馒包之家</div><div class="boot-note">完整时光暂时没有打开</div><button class="btn btn-primary" type="button" data-action="retry-archive">重新加载</button></div>';
    } else {
      currentRoute = { view: "home", id: null, params: new URLSearchParams() };
      window.history.replaceState(null, "", "#/home");
      showToast("完整时光暂时没有打开，请稍后再试。");
    }
  }

  function completeRoute(route) {
    if (route.view === "moment" && !BY_ID[route.id]) {
      window.history.replaceState(null, "", "#/home");
      route.view = "home";
      route.id = null;
    }
    currentRoute = route;
    closeLightbox(true);
    if (route.view === "timeline") {
      state.filters = filtersFromParams(route.params);
      lastNonDetailHash = window.location.hash || "#/timeline";
    } else if (route.view !== "moment") {
      state.filters = { year: "all", kind: "all", chapter: null, collection: null, query: "" };
      lastNonDetailHash = window.location.hash || "#/home";
    }
    updateDocumentTitle(route);
    renderCurrentView();
    window.scrollTo(0, 0);
    if (route.view === "home" || route.view === "about") scheduleArchivePrefetch();
  }

  function handleRoute() {
    const route = parseRoute();
    const token = ++routeToken;
    const needsArchive = route.view === "timeline" || route.view === "jar" || route.view === "moment";
    if (needsArchive && !MOMENTS.length) {
      ensureFullData().then(function () {
        if (token === routeToken) completeRoute(route);
      }).catch(function () {
        if (token === routeToken) showArchiveError();
      });
    } else {
      completeRoute(route);
    }
  }

  function renderDetailInPlace(momentId) {
    const moment = BY_ID[momentId];
    if (!moment) return;
    currentRoute = { view: "moment", id: momentId, params: new URLSearchParams() };
    const y = window.pageYOffset;
    app.innerHTML = renderDetail(moment);
    updateDocumentTitle(currentRoute);
    window.scrollTo(0, Math.min(y, document.documentElement.scrollHeight - window.innerHeight));
    bindCarousel();
  }

  /* ---------- favorites, carousel, sharing ---------- */
  function updateNavBadge() {
    const jarLink = document.querySelector('.nav-item[data-nav-key="jar"]');
    if (!jarLink) return;
    let badge = jarLink.querySelector(".nav-badge");
    if (!favorites.size) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "nav-badge";
      jarLink.appendChild(badge);
    }
    badge.textContent = navCountText();
  }

  function toggleFavorite(momentId, trigger) {
    const moment = BY_ID[momentId];
    if (!moment) return;
    const nowSaved = !favorites.has(momentId);
    if (nowSaved) favorites.add(momentId);
    else favorites.delete(momentId);
    saveFavorites();
    showToast(nowSaved ? "收好啦，这颗糖已经放进糖罐。" : "已经从糖罐里轻轻取出来了。");
    updateNavBadge();

    if (currentRoute.view === "jar") {
      const y = window.pageYOffset;
      app.innerHTML = renderJar();
      window.scrollTo(0, y);
      return;
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-action="toggle-favorite"][data-id="' + momentId + '"]'), function (button) {
      button.classList.toggle("is-favorite", nowSaved);
      button.classList.remove("just-liked");
      if (nowSaved) {
        void button.offsetWidth;
        button.classList.add("just-liked");
      }
      button.setAttribute("aria-pressed", nowSaved ? "true" : "false");
      const svg = button.querySelector("svg");
      if (svg) svg.classList.toggle("is-filled", nowSaved);
      if (button.classList.contains("action-btn")) {
        button.setAttribute("aria-label", (nowSaved ? "已经在糖罐里：" : "收藏进糖罐：") + moment.title);
        const label = button.querySelector("span");
        if (label) label.textContent = nowSaved ? "已经在糖罐里" : "收藏进糖罐";
      } else {
        button.setAttribute("aria-label", (nowSaved ? "从糖罐取出：" : "收藏进糖罐：") + moment.title);
      }
    });
    if (trigger) trigger.classList.add("just-liked");
  }

  function bindCarousel() {
    const track = document.getElementById("media-track");
    if (!track || track.dataset.bound === "1") return;
    track.dataset.bound = "1";
    let raf = 0;
    track.addEventListener("scroll", function () {
      if (raf) return;
      raf = window.requestAnimationFrame(function () {
        raf = 0;
        const width = track.clientWidth || 1;
        const index = clamp(Math.round(track.scrollLeft / width), 0, track.children.length - 1);
        track.dataset.index = String(index);
        const counter = document.getElementById("carousel-counter");
        if (counter) counter.textContent = (index + 1) + " / " + track.children.length;
        Array.prototype.forEach.call(document.querySelectorAll(".carousel-dot"), function (dot, dotIndex) {
          dot.classList.toggle("is-active", dotIndex === index);
        });
      });
    }, { passive: true });
  }

  function openLightbox(momentId, imageIndex, trigger) {
    const moment = BY_ID[momentId];
    if (!moment || !moment.images[imageIndex]) return;
    const image = moment.images[imageIndex];
    state.lastFocusedElement = trigger || document.activeElement;
    lightboxImage.src = image.src;
    lightboxImage.alt = moment.title + "，第 " + (imageIndex + 1) + " 张配图" + (image.label ? "：" + image.label : "");
    lightboxCaption.textContent = moment.title + " · " + moment.date_label + (moment.images.length > 1 ? " · " + (imageIndex + 1) + " / " + moment.images.length : "");
    lightbox.hidden = false;
    document.body.classList.add("no-scroll");
    window.setTimeout(function () {
      const closeButton = lightbox.querySelector(".lightbox-close");
      if (closeButton) closeButton.focus();
    }, 30);
  }

  function closeLightbox(skipFocus) {
    if (lightbox.hidden) return;
    lightbox.hidden = true;
    lightboxImage.src = "";
    document.body.classList.remove("no-scroll");
    if (!skipFocus && state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
      state.lastFocusedElement.focus({ preventScroll: true });
    }
  }

  function fallbackCopy(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  async function shareMoment(momentId) {
    const moment = BY_ID[momentId];
    if (!moment) return;
    const url = window.location.href;
    const payload = { title: moment.title + " · 馒包之家", text: moment.date_label + "｜" + moment.title, url: url };
    try {
      if (navigator.share) {
        await navigator.share(payload);
        return;
      }
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        showToast("这一页的链接已经复制好啦。");
      } else if (fallbackCopy(url)) {
        showToast("这一页的链接已经复制好啦。");
      } else {
        showToast("当前浏览器不支持自动复制，可以手动复制地址栏。");
      }
    } catch (error) {
      if (error && error.name !== "AbortError") showToast("分享没有完成，可以稍后再试。");
    }
  }

  /* ---------- events ---------- */
  function handleClick(event) {
    if (!lightbox.hidden && event.target === lightbox) {
      closeLightbox();
      return;
    }
    const target = event.target.closest ? event.target.closest("[data-action]") : null;
    if (!target) return;
    const action = target.getAttribute("data-action");

    if (action === "retry-archive") {
      event.preventDefault();
      fullDataPromise = null;
      handleRoute();
    } else if (action === "open-search") {
      event.preventDefault();
      state.focusSearchOnTimeline = true;
      if (currentRoute.view === "timeline") {
        const input = document.getElementById("timeline-search");
        if (input) input.focus();
        state.focusSearchOnTimeline = false;
      } else {
        window.location.hash = "#/timeline";
      }
    } else if (action === "refresh-spotlight") {
      event.preventDefault();
      state.spotlightIndex = (state.spotlightIndex + 1) % DATA.spotlights.length;
      const host = document.getElementById("spotlight-card-host");
      if (host) {
        host.innerHTML = renderSpotlightCard();
        const card = host.querySelector(".spotlight-card");
        if (card) card.classList.add("is-swapping");
      }
      target.classList.remove("is-spinning");
      void target.offsetWidth;
      target.classList.add("is-spinning");
    } else if (action === "refresh-quote") {
      event.preventDefault();
      state.quoteIndex = (state.quoteIndex + 1) % DATA.quotes.length;
      const host = document.getElementById("quote-card-host");
      if (host) host.innerHTML = renderQuoteCard(true);
    } else if (action === "set-year") {
      event.preventDefault();
      state.filters.year = target.getAttribute("data-value") || "all";
      syncTimelineHash();
      refreshTimelineControls();
      updateTimelineResults();
    } else if (action === "set-kind") {
      event.preventDefault();
      state.filters.kind = target.getAttribute("data-value") || "all";
      updateKindChips();
      syncTimelineHash();
      updateTimelineResults();
    } else if (action === "clear-context") {
      event.preventDefault();
      state.filters.chapter = null;
      state.filters.collection = null;
      if (currentRoute.view === "timeline") {
        syncTimelineHash();
        refreshTimelineControls();
        updateTimelineResults();
      } else {
        window.location.hash = "#/timeline";
      }
    } else if (action === "clear-search") {
      event.preventDefault();
      state.filters.query = "";
      const input = document.getElementById("timeline-search");
      if (input) {
        input.value = "";
        input.focus({ preventScroll: true });
      }
      const clear = document.querySelector(".search-clear");
      if (clear) clear.classList.remove("has-query");
      syncTimelineHash();
      updateTimelineResults();
    } else if (action === "reset-timeline") {
      event.preventDefault();
      state.filters = { year: "all", kind: "all", chapter: null, collection: null, query: "" };
      lastNonDetailHash = "#/timeline";
      if (window.location.hash !== "#/timeline") window.history.replaceState(null, "", "#/timeline");
      refreshTimelineControls();
      updateTimelineResults();
      window.scrollTo(0, 0);
    } else if (action === "toggle-favorite") {
      event.preventDefault();
      toggleFavorite(target.getAttribute("data-id"), target);
    } else if (action === "go-back") {
      event.preventDefault();
      if (currentRoute.view === "moment") {
        window.location.hash = lastNonDetailHash && lastNonDetailHash.indexOf("#/moment/") !== 0 ? lastNonDetailHash : "#/home";
      } else if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.hash = "#/home";
      }
    } else if (action === "share-moment") {
      event.preventDefault();
      shareMoment(target.getAttribute("data-id"));
    } else if (action === "open-lightbox") {
      event.preventDefault();
      openLightbox(target.getAttribute("data-id"), parseInt(target.getAttribute("data-index"), 10), target);
    } else if (action === "close-lightbox") {
      event.preventDefault();
      closeLightbox();
    } else if (action === "carousel-dot") {
      event.preventDefault();
      const track = document.getElementById("media-track");
      const dotIndex = parseInt(target.getAttribute("data-index"), 10) || 0;
      if (track) {
        const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        track.scrollTo({ left: dotIndex * track.clientWidth, behavior: reduce ? "auto" : "smooth" });
      }
    } else if (action === "expand-comments") {
      event.preventDefault();
      const id = target.getAttribute("data-id");
      const expanding = !state.expandedComments[id];
      state.expandedComments[id] = expanding;
      const wrapper = target.closest(".comments-section").querySelector(".comments");
      if (wrapper) wrapper.classList.toggle("expanded", expanding);
      target.classList.toggle("is-expanded", expanding);
      const moment = BY_ID[id];
      const label = target.querySelector(".comments-more-label");
      if (label && moment) label.textContent = expanding ? "收起留言" : "展开其余 " + (moment.comments.length - 6) + " 条";
    }
  }

  function handleInput(event) {
    if (!event.target || event.target.id !== "timeline-search") return;
    state.filters.query = event.target.value;
    const clear = document.querySelector(".search-clear");
    if (clear) clear.classList.toggle("has-query", Boolean(state.filters.query));
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(function () {
      syncTimelineHash();
      updateTimelineResults();
    }, 150);
  }

  document.addEventListener("click", handleClick);
  document.addEventListener("load", function (event) {
    const image = event.target;
    if (!image || image.tagName !== "IMG") return;
    const host = image.closest(".spotlight-media,.card-media,.recent-thumb,.chapter-photo,.saved-thumb,.collection-cover");
    if (host) host.classList.add("media-loaded");
  }, true);
  app.addEventListener("input", handleInput);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !lightbox.hidden) closeLightbox();
  });
  window.addEventListener("hashchange", handleRoute);

  if (!window.location.hash) {
    window.history.replaceState(null, "", "#/home");
  }
  handleRoute();

  if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {
        // Offline caching is an enhancement; the app works without it.
      });
    });
  }
})();
