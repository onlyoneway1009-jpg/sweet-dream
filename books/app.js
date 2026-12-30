/* ==========================================================================
   Sweet Dream Book's — app.js
   · data/posts.js 의 데이터만으로 글 · 서재 목록 · 태그 필터 · 이전/다음 글을 렌더링
   · 해시 라우팅(#/day-01) — 주소 하나로 홈(최신 글)과 각 글을 모두 열 수 있음
   · 읽기 진행 바 · 체크리스트(localStorage) · Liquid Glass 서재 슬라이드오버
   ========================================================================== */
(function () {
  "use strict";

  var DATA = window.SWEET_DREAM_BOOKS;
  var doc = document;

  if (!DATA || !Array.isArray(DATA.posts) || DATA.posts.length === 0) {
    if (window.console && console.error) {
      console.error("[Sweet Dream Book's] data/posts.js 데이터를 불러오지 못했습니다.");
    }
    return;
  }

  var SITE = DATA.site || {};
  var POSTS = DATA.posts; /* 최신 글이 [0] — 홈은 항상 최신 글 */
  var BRAND = SITE.brand || "Sweet Dream Book's";
  var SVG_NS = "http://www.w3.org/2000/svg";

  doc.documentElement.classList.add("js");

  /* ── DOM refs ─────────────────────────────────────────────────────────── */
  var header = doc.getElementById("siteHeader");
  var progress = doc.getElementById("progress");
  var progressFill = doc.getElementById("progressFill");
  var dayBadge = doc.getElementById("dayBadge");
  var article = doc.getElementById("article");

  var library = doc.getElementById("library");
  var panel = doc.getElementById("libraryPanel");
  var openBtn = doc.getElementById("openLibrary");
  var closeBtn = doc.getElementById("closeLibrary");
  var filtersEl = doc.getElementById("libraryFilters");
  var listEl = doc.getElementById("libraryList");
  var countEl = doc.getElementById("libraryCount");
  var filterNoteEl = doc.getElementById("libraryFilterNote");
  var emptyEl = doc.getElementById("libraryEmpty");

  var state = {
    postId: null,
    activeTag: null,
    libraryOpen: false,
    lastFocus: null
  };

  /* ── tiny DOM helpers ─────────────────────────────────────────────────── */
  function append(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
      for (var i = 0; i < child.length; i++) append(node, child[i]);
      return;
    }
    if (typeof child === "string" || typeof child === "number") {
      node.appendChild(doc.createTextNode(String(child)));
      return;
    }
    node.appendChild(child);
  }

  function h(tag, attrs) {
    var node = doc.createElement(tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else node.setAttribute(k, v === true ? "" : String(v));
      }
    }
    for (var j = 2; j < arguments.length; j++) append(node, arguments[j]);
    return node;
  }

  function icon(id, cls) {
    var svg = doc.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", cls || "icon");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var use = doc.createElementNS(SVG_NS, "use");
    use.setAttribute("href", "#i-" + id);
    svg.appendChild(use);
    return svg;
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /* ── 데이터 조회 ──────────────────────────────────────────────────────── */
  function indexOfPost(id) {
    for (var i = 0; i < POSTS.length; i++) {
      if (POSTS[i].id === id) return i;
    }
    return -1;
  }

  function postFromHash() {
    var raw = "";
    try {
      raw = decodeURIComponent(String(location.hash || "").replace(/^#\/?/, ""));
    } catch (e) {
      raw = String(location.hash || "").replace(/^#\/?/, "");
    }
    raw = raw.trim().toLowerCase();
    if (!raw) return POSTS[0];
    for (var i = 0; i < POSTS.length; i++) {
      var p = POSTS[i];
      if (String(p.id).toLowerCase() === raw) return p;
      if (p.day && String(p.day).toLowerCase().replace(/\s+/g, "-") === raw) return p;
    }
    return POSTS[0];
  }

  /* ── 읽기 진행 바 (0% → 100%) ─────────────────────────────────────────── */
  var progressRaf = null;

  function updateProgress() {
    progressRaf = null;
    var docEl = doc.documentElement;
    var max = docEl.scrollHeight - window.innerHeight;
    var y = window.pageYOffset || docEl.scrollTop || 0;
    var p = max > 8 ? Math.min(1, Math.max(0, y / max)) : 0;
    progressFill.style.transform = "scaleX(" + p.toFixed(4) + ")";
    progress.setAttribute("aria-valuenow", String(Math.round(p * 100)));
    if (header) header.classList.toggle("is-scrolled", y > 8);
  }

  function requestProgress() {
    if (progressRaf !== null) return;
    progressRaf = window.requestAnimationFrame(updateProgress);
  }

  /* ── 스크롤 등장 (절제된 reveal) ──────────────────────────────────────── */
  var revealObserver = null;

  function initReveal() {
    var items = article.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window) || prefersReducedMotion()) {
      for (var i = 0; i < items.length; i++) items[i].classList.add("is-in");
      return;
    }
    if (revealObserver) revealObserver.disconnect();
    revealObserver = new IntersectionObserver(
      function (entries) {
        for (var k = 0; k < entries.length; k++) {
          var entry = entries[k];
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.08 }
    );
    for (var j = 0; j < items.length; j++) revealObserver.observe(items[j]);
  }

  /* ── 체크리스트 (localStorage 저장) ───────────────────────────────────── */
  function checklistKey(postId) {
    return (SITE.checklistKeyPrefix || "sdb.checklist.v1:") + postId;
  }

  function readChecklist(postId) {
    try {
      var raw = window.localStorage.getItem(checklistKey(postId));
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function writeChecklist(postId, arr) {
    try {
      window.localStorage.setItem(checklistKey(postId), JSON.stringify(arr));
    } catch (e) {
      /* 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)에서는 이번 방문 동안만 유지 */
    }
  }

  function initChecklist(post) {
    var inputs = article.querySelectorAll(".check__input");
    var countEl = doc.getElementById("checklistCount");
    if (!inputs.length) return;
    var saved = readChecklist(post.id);

    function refreshCount() {
      var done = 0;
      for (var i = 0; i < inputs.length; i++) if (inputs[i].checked) done++;
      if (countEl) countEl.textContent = done + " / " + inputs.length + " 완료";
    }

    function persist() {
      var next = [];
      for (var i = 0; i < inputs.length; i++) next.push(!!inputs[i].checked);
      writeChecklist(post.id, next);
    }

    for (var i = 0; i < inputs.length; i++) {
      inputs[i].checked = !!saved[i];
      inputs[i].addEventListener("change", function () {
        persist();
        refreshCount();
      });
    }
    refreshCount();
  }

  /* ── 글 렌더링 ────────────────────────────────────────────────────────── */
  function buildHero(post) {
    var hero = h("header", { class: "post-hero reveal" });
    hero.appendChild(
      h("p", { class: "kicker" }, h("span", { class: "kicker__dot", "aria-hidden": "true" }), post.kicker || "하루 한 권")
    );

    var hook = h("h1", { class: "post-hook", id: "postHook" });
    String(post.hook || "").split("\n").forEach(function (line, i) {
      if (i > 0) hook.appendChild(h("br"));
      hook.appendChild(doc.createTextNode(line));
    });
    hero.appendChild(hook);
    hero.appendChild(h("p", { class: "post-title", text: post.title || "" }));

    var meta = h("p", { class: "post-meta" });
    meta.appendChild(h("span", { text: post.day || "" }));
    meta.appendChild(h("span", { "aria-hidden": "true", text: "·" }));
    if (post.dateLabel) meta.appendChild(h("span", { text: post.dateLabel }));
    if (post.dateLabel && post.readingTime) meta.appendChild(h("span", { "aria-hidden": "true", text: "·" }));
    if (post.readingTime) meta.appendChild(h("span", { text: post.readingTime + " 읽기" }));
    hero.appendChild(meta);
    return hero;
  }

  function buildIntro(post) {
    if (!Array.isArray(post.intro) || !post.intro.length) return null;
    var section = h("section", { class: "intro reveal", "aria-label": "도입" });
    post.intro.forEach(function (line) {
      section.appendChild(h("p", { text: line }));
    });
    return section;
  }

  function buildBook(post) {
    var b = post.book || {};
    var rows = [
      ["도서명", b.title, "title"],
      ["저자", b.author, ""],
      ["옮긴이", b.translator, ""],
      ["출판사", b.publisher, ""],
      ["출간일", b.published, ""],
      ["쪽수", b.pages, ""],
      ["ISBN", b.isbn, "isbn"]
    ];
    var dl = h("dl", { class: "book-list" });
    var count = 0;
    rows.forEach(function (r) {
      if (!r[1]) return;
      count++;
      var cls = "book-row" + (r[2] ? " book-row--" + r[2] : "");
      dl.appendChild(h("div", { class: cls }, h("dt", { text: r[0] }), h("dd", { text: r[1] })));
    });
    if (!count) return null;
    return h(
      "section",
      { class: "section reveal", "aria-labelledby": "bookInfoTitle" },
      h("h2", { class: "section-label", id: "bookInfoTitle" }, h("span", { class: "sq", "aria-hidden": "true" }), "책 정보"),
      h("div", { class: "book-card" }, dl)
    );
  }

  /* 이 책의 줄거리 · 전체 흐름 — 파트별 세로 타임라인 */
  function buildStory(post) {
    var s = post.story;
    if (!s || !Array.isArray(s.items) || !s.items.length) return null;
    var section = h(
      "section",
      { class: "section", "aria-labelledby": "storyTitle" },
      h("p", { class: "section-eyebrow reveal", text: s.eyebrow || "BOOK OUTLINE" }),
      h("h2", { class: "section-title reveal", id: "storyTitle", text: s.heading || "이 책의 줄거리 · 전체 흐름" })
    );
    if (s.lead) section.appendChild(h("p", { class: "story-lead reveal", text: s.lead }));

    var ol = h("ol", { class: "story" });
    s.items.forEach(function (item, idx) {
      var li = h("li", { class: "story__item reveal" });
      li.style.setProperty("--reveal-delay", Math.min(idx, 3) * 60 + "ms");
      li.appendChild(h("span", { class: "story__dot", "aria-hidden": "true" }));

      var card = h("div", { class: "story__card" });
      if (item.part) card.appendChild(h("span", { class: "story__part", text: item.part }));
      card.appendChild(h("h3", { class: "story__title", text: item.title || "" }));

      if (Array.isArray(item.toc) && item.toc.length) {
        var toc = h("ul", { class: "story__toc", "aria-label": "이 파트의 목차" });
        item.toc.forEach(function (t) {
          toc.appendChild(h("li", { text: t }));
        });
        card.appendChild(toc);
      }

      if (item.summary) card.appendChild(h("p", { class: "story__summary", text: item.summary }));
      if (item.takeaway) {
        card.appendChild(
          h(
            "p",
            { class: "story__takeaway" },
            h("span", { class: "story__takeaway-tag", text: "한 줄 정리" }),
            h("span", { class: "story__takeaway-text", text: item.takeaway })
          )
        );
      }
      li.appendChild(card);
      ol.appendChild(li);
    });
    section.appendChild(ol);
    return section;
  }

  function buildLawCell(kind, tag, title, desc) {
    var cell = h("div", { class: "lawcell lawcell--" + kind });
    cell.appendChild(h("span", { class: "lawcell__tag", text: tag }));
    cell.appendChild(h("strong", { class: "lawcell__title", text: title || "" }));
    if (desc) cell.appendChild(h("span", { class: "lawcell__desc", text: desc }));
    return cell;
  }

  /* 4가지 법칙 한눈에 보기 — 좋은 습관 만들기 vs 나쁜 습관 깨기 2열 비교 */
  function buildLawsBoard(post) {
    var lb = post.lawsBoard;
    if (!lb || !Array.isArray(lb.rows) || !lb.rows.length) return null;
    var section = h(
      "section",
      { class: "section", "aria-labelledby": "lawsBoardTitle" },
      h("p", { class: "section-eyebrow reveal", text: lb.eyebrow || "4 LAWS CHEAT SHEET" }),
      h("h2", { class: "section-title reveal", id: "lawsBoardTitle", text: lb.heading || "4가지 법칙 한눈에 보기" })
    );
    if (lb.sub) section.appendChild(h("p", { class: "lawboard__sub reveal", text: lb.sub }));

    var board = h("div", { class: "lawboard" });
    lb.rows.forEach(function (row, idx) {
      var card = h("div", { class: "lawrow reveal" });
      card.style.setProperty("--reveal-delay", idx * 50 + "ms");
      card.appendChild(
        h(
          "div",
          { class: "lawrow__head" },
          h("span", { class: "lawrow__no", text: row.law || "" }),
          row.stage ? h("span", { class: "lawrow__stage", text: row.stage + " 단계" }) : null
        )
      );
      var grid = h("div", { class: "lawrow__grid" });
      grid.appendChild(buildLawCell("good", lb.goodLabel || "좋은 습관 · 만들기", row.good, row.goodDesc));
      grid.appendChild(buildLawCell("bad", lb.badLabel || "나쁜 습관 · 깨기", row.bad, row.badDesc));
      card.appendChild(grid);
      board.appendChild(card);
    });
    section.appendChild(board);
    return section;
  }

  /* 이런 분께 추천해요 */
  function buildRecommend(post) {
    var r = post.recommend;
    if (!r || !Array.isArray(r.items) || !r.items.length) return null;
    var section = h(
      "section",
      { class: "section", "aria-labelledby": "recoTitle" },
      h("p", { class: "section-eyebrow reveal", text: r.eyebrow || "FOR YOU" }),
      h("h2", { class: "section-title reveal", id: "recoTitle", text: r.heading || "이런 분께 추천해요" })
    );
    var ul = h("ul", { class: "reco" });
    r.items.forEach(function (text) {
      ul.appendChild(
        h(
          "li",
          { class: "reco__item reveal" },
          h("span", { class: "reco__mark", "aria-hidden": "true" }, icon("check")),
          h("span", { class: "reco__text", text: text })
        )
      );
    });
    section.appendChild(ul);
    return section;
  }

  function buildPoints(post) {
    if (!Array.isArray(post.points) || !post.points.length) return null;
    var section = h(
      "section",
      { class: "section", "aria-labelledby": "pointsTitle" },
      h("p", { class: "section-eyebrow reveal", text: "KEY POINTS" }),
      h("h2", { class: "section-title reveal", id: "pointsTitle", text: "핵심 포인트 3가지" })
    );
    var ol = h("ol", { class: "points" });
    var allowedIcons = ["growth", "identity", "laws"];

    post.points.forEach(function (pt, idx) {
      var iconName = allowedIcons.indexOf(pt.icon) >= 0 ? pt.icon : "growth";
      var li = h("li", { class: "point reveal" });
      li.style.setProperty("--reveal-delay", idx * 70 + "ms");

      li.appendChild(
        h(
          "div",
          { class: "point__top" },
          h("span", { class: "icon3d icon3d--" + iconName, "aria-hidden": "true" }, icon(iconName, "icon3d__glyph")),
          h("span", { class: "point__no", text: pt.no || paddedNo(idx) })
        )
      );
      li.appendChild(h("h3", { class: "point__title", text: pt.title || "" }));
      if (pt.lead) li.appendChild(h("p", { class: "point__lead", text: pt.lead }));
      if (pt.body) li.appendChild(h("p", { class: "point__body", text: pt.body }));

      if (Array.isArray(pt.laws) && pt.laws.length) {
        var ul = h("ul", { class: "laws" });
        pt.laws.forEach(function (law) {
          ul.appendChild(h("li", null, h("strong", { text: law.label || "" }), h("span", { text: law.example || "" })));
        });
        li.appendChild(ul);
      }
      if (pt.example) {
        li.appendChild(
          h(
            "p",
            { class: "point__example" },
            h("span", { class: "point__example-tag", "aria-hidden": "true", text: "예" }),
            h("span", { class: "point__example-text", text: pt.example })
          )
        );
      }
      ol.appendChild(li);
    });

    section.appendChild(ol);
    return section;
  }

  function paddedNo(i) {
    var n = String(i + 1);
    return n.length < 2 ? "0" + n : n;
  }

  function buildChecklist(post) {
    if (!Array.isArray(post.actions) || !post.actions.length) return null;
    var list = h("ul", { class: "checklist__list" });

    post.actions.forEach(function (text, i) {
      var id = "check-" + post.id + "-" + i;
      var input = h("input", { class: "check__input", type: "checkbox", id: id, "data-index": String(i) });
      var label = h(
        "label",
        { class: "check", for: id },
        input,
        h("span", { class: "check__box", "aria-hidden": "true" }, icon("check")),
        h("span", { class: "check__text", text: text })
      );
      list.appendChild(h("li", null, label));
    });

    var card = h(
      "div",
      { class: "checklist" },
      h(
        "div",
        { class: "checklist__head" },
        h(
          "h2",
          { class: "checklist__title", id: "actionsTitle" },
          h("span", { class: "sq", "aria-hidden": "true" }),
          post.actionsTitle || "오늘 바로 써먹을 3가지"
        ),
        h("span", { class: "checklist__count", id: "checklistCount", "aria-live": "polite", text: "0 / " + post.actions.length + " 완료" })
      ),
      list,
      h("p", { class: "checklist__hint", text: "눌러서 체크하면 이 기기에 자동으로 저장돼요." })
    );

    return h("section", { class: "section reveal", "aria-labelledby": "actionsTitle" }, card);
  }

  function buildClosing(post) {
    if (!post.closing) return null;
    return h("div", { class: "closing reveal" }, h("hr", { class: "rule rule--short" }), h("p", { class: "closing__line", text: post.closing }));
  }

  function buildWallpaper(post) {
    var wp = post.wallpaper;
    if (!wp || !wp.preview) return null;

    var fig = h("figure", { class: "wallpaper__figure reveal" });
    fig.appendChild(
      h("img", {
        class: "wallpaper__img",
        src: wp.preview,
        width: String(wp.width || 1080),
        height: String(wp.height || 1920),
        alt: wp.alt || post.title + " 명언 배경화면",
        decoding: "async",
        loading: "lazy"
      })
    );
    if (wp.quote) {
      fig.appendChild(
        h("figcaption", { class: "sr-only", text: "“" + wp.quote + "” — " + (wp.quoteSource || "") })
      );
    }

    var ctaText = wp.cta || "배경화면 무료 저장하기";
    var ctaAttrs = {
      class: "cta reveal",
      href: wp.file,
      download: wp.filename || "",
      "aria-label": ctaText + " (고화질 PNG, " + (wp.width || 1080) + " × " + (wp.height || 1920) + ")"
    };
    /* 로컬 파일(file://)로 열면 브라우저가 download 속성을 무시하고 이미지로 이동해 버리므로
       그때만 새 탭으로 고화질 원본을 띄워 글 화면이 닫히지 않게 한다.
       http/https 로 배포하면 download 속성이 그대로 동작해 파일로 저장된다. */
    if (location.protocol === "file:") {
      ctaAttrs.target = "_blank";
      ctaAttrs.rel = "noopener";
    }
    var cta = h("a", ctaAttrs, h("span", { text: ctaText }), icon("download"));

    var note = h("p", { class: "wallpaper__note reveal", text: wp.widthLabel || "1080 × 1920 PNG · 무료" });

    var tags = null;
    if (Array.isArray(post.tags) && post.tags.length) {
      tags = h("ul", { class: "wallpaper__tags reveal", "aria-label": "태그" });
      post.tags.forEach(function (t) {
        tags.appendChild(h("li", { text: t }));
      });
    }

    return h(
      "section",
      { class: "section wallpaper", id: "wallpaper", "aria-labelledby": "wallpaperTitle" },
      h("p", { class: "section-eyebrow reveal", text: wp.eyebrow || "TODAY'S QUOTE WALLPAPER" }),
      h("h2", { class: "section-title reveal", id: "wallpaperTitle", text: wp.heading || "오늘의 명언 배경화면" }),
      h("p", { class: "wallpaper__caption reveal", text: wp.caption || "" }),
      fig,
      cta,
      note,
      tags
    );
  }

  function buildNavCard(kind, target, emptyLabel) {
    var isPrev = kind === "prev";
    var label = h(
      "span",
      { class: "nav-card__label" },
      isPrev ? icon("arrow-left") : null,
      isPrev ? "이전 글" : "다음 글",
      isPrev ? null : icon("arrow-right")
    );

    if (target) {
      var a = h("a", { class: "nav-card nav-card--" + kind, href: "#/" + encodeURIComponent(target.id), rel: isPrev ? "prev" : "next" });
      a.appendChild(label);
      a.appendChild(h("span", { class: "nav-card__title", text: target.day + " · " + target.title }));
      return a;
    }

    var span = h("span", { class: "nav-card nav-card--" + kind + " is-disabled", "aria-disabled": "true" });
    span.appendChild(label);
    span.appendChild(h("span", { class: "nav-card__title", text: emptyLabel }));
    return span;
  }

  function buildPostNav(post) {
    var idx = indexOfPost(post.id);
    var older = idx >= 0 ? POSTS[idx + 1] : null; /* 이전 글 = 더 먼저 쓴 글 */
    var newer = idx >= 0 ? POSTS[idx - 1] : null; /* 다음 글 = 더 최근 글 */

    return h(
      "nav",
      { class: "post-nav reveal", "aria-label": "글 이동" },
      h(
        "div",
        { class: "post-nav__grid" },
        buildNavCard("prev", older, "아직 이전 글이 없어요"),
        buildNavCard("next", newer, "다음 글은 준비 중이에요")
      ),
      h(
        "div",
        { class: "post-nav__library" },
        h(
          "button",
          { class: "glass-btn glass-btn--wide", type: "button", "data-open-library": "" },
          icon("list", "icon icon--sm"),
          h("span", { text: "목록으로" })
        )
      )
    );
  }

  function renderPost(post) {
    state.postId = post.id;

    var fragment = doc.createDocumentFragment();
    var parts = [
      buildHero(post),
      h("hr", { class: "rule reveal" }),
      buildIntro(post),
      buildBook(post),
      buildStory(post),
      buildPoints(post),
      buildLawsBoard(post),
      buildRecommend(post),
      buildChecklist(post),
      buildClosing(post),
      buildWallpaper(post),
      buildPostNav(post)
    ];
    parts.forEach(function (node) {
      if (node) fragment.appendChild(node);
    });

    article.textContent = "";
    article.setAttribute("data-post-id", post.id);
    article.setAttribute("aria-labelledby", "postHook");
    article.appendChild(fragment);

    if (dayBadge) dayBadge.textContent = post.day || "";
    doc.title = (post.kicker ? post.kicker + " · " : "") + String(post.hook || post.title || "").replace(/\n/g, " ") + " | " + BRAND;
    var desc = doc.querySelector('meta[name="description"]');
    if (desc && post.title) {
      desc.setAttribute("content", post.day + " — " + post.title + " · " + (post.closing || SITE.description || ""));
    }

    initChecklist(post);
    initReveal();
    requestProgress();
  }

  /* ── 서재 목록 (슬라이드오버 · 태그 필터) ─────────────────────────────── */
  function presentTags() {
    var seen = {};
    var out = [];
    var i, j, t;

    function add(tag) {
      if (!tag || seen[tag]) return;
      seen[tag] = true;
      out.push(tag);
    }

    /* SITE.filterTags 순서를 우선하되, 실제 글이 가진 태그만 노출 */
    var used = {};
    POSTS.forEach(function (p) {
      (p.tags || []).forEach(function (tag) {
        used[tag] = true;
      });
    });
    (SITE.filterTags || []).forEach(function (tag) {
      if (used[tag]) add(tag);
    });
    POSTS.forEach(function (p) {
      (p.tags || []).forEach(add);
    });
    return out;
  }

  function renderFilters() {
    if (!filtersEl) return;
    var tags = presentTags();
    if (state.activeTag && tags.indexOf(state.activeTag) < 0) state.activeTag = null;

    filtersEl.textContent = "";
    var allBtn = h("button", {
      class: "chip-filter",
      type: "button",
      "aria-pressed": String(state.activeTag === null),
      text: "전체"
    });
    allBtn.addEventListener("click", function () {
      state.activeTag = null;
      renderFilters();
      renderLibraryList();
    });
    filtersEl.appendChild(allBtn);

    tags.forEach(function (tag) {
      var btn = h("button", {
        class: "chip-filter",
        type: "button",
        "aria-pressed": String(state.activeTag === tag),
        text: tag
      });
      btn.addEventListener("click", function () {
        state.activeTag = state.activeTag === tag ? null : tag;
        renderFilters();
        renderLibraryList();
      });
      filtersEl.appendChild(btn);
    });
  }

  function renderLibraryList() {
    if (!listEl) return;
    var items = POSTS.filter(function (p) {
      if (!state.activeTag) return true;
      return (p.tags || []).indexOf(state.activeTag) >= 0;
    });

    listEl.textContent = "";
    if (countEl) countEl.textContent = "총 " + items.length + "편";
    if (filterNoteEl) filterNoteEl.textContent = state.activeTag ? state.activeTag : "전체";
    if (emptyEl) emptyEl.hidden = items.length !== 0;

    items.forEach(function (p) {
      var current = p.id === state.postId;
      var btn = h("button", { class: "lib-item", type: "button" });
      if (current) btn.setAttribute("aria-current", "true");

      btn.appendChild(
        h(
          "span",
          { class: "lib-item__top" },
          h("span", { class: "lib-item__day", text: p.day || "" }),
          h("span", { class: "lib-item__date", text: p.dateLabel || "" }),
          current ? h("span", { class: "lib-item__now", text: "지금 읽는 중" }) : null
        )
      );
      btn.appendChild(h("span", { class: "lib-item__title", text: p.title || "" }));
      btn.appendChild(h("span", { class: "lib-item__hook", text: String(p.hook || "").replace(/\n/g, " ") }));

      if (Array.isArray(p.tags) && p.tags.length) {
        var tagsWrap = h("span", { class: "lib-item__tags" });
        p.tags.slice(0, 5).forEach(function (t) {
          tagsWrap.appendChild(h("span", { text: t }));
        });
        btn.appendChild(tagsWrap);
      }

      btn.addEventListener("click", function () {
        closeLibrary(false);
        navigateTo(p.id);
      });

      listEl.appendChild(h("li", null, btn));
    });
  }

  function onLibraryKeydown(e) {
    if (!state.libraryOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeLibrary(true);
      return;
    }
    if (e.key !== "Tab") return;

    var focusables = panel.querySelectorAll(
      'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (!focusables.length) {
      e.preventDefault();
      panel.focus();
      return;
    }
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    var active = doc.activeElement;
    var inside = panel.contains(active);

    if (e.shiftKey) {
      if (active === first || !inside) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !inside) {
      e.preventDefault();
      first.focus();
    }
  }

  function openLibrary() {
    if (state.libraryOpen || !library) return;
    state.libraryOpen = true;
    state.lastFocus = doc.activeElement;
    renderFilters();
    renderLibraryList();

    library.setAttribute("data-open", "true");
    library.setAttribute("aria-hidden", "false");
    if (openBtn) openBtn.setAttribute("aria-expanded", "true");
    doc.body.classList.add("is-locked");
    doc.addEventListener("keydown", onLibraryKeydown, true);

    window.setTimeout(function () {
      if (!state.libraryOpen) return;
      try {
        (closeBtn || panel).focus({ preventScroll: true });
      } catch (err) {
        (closeBtn || panel).focus();
      }
    }, 70);
  }

  function closeLibrary(restoreFocus) {
    if (!state.libraryOpen || !library) return;
    state.libraryOpen = false;
    doc.removeEventListener("keydown", onLibraryKeydown, true);
    doc.body.classList.remove("is-locked");
    if (openBtn) openBtn.setAttribute("aria-expanded", "false");

    /* aria-hidden을 걸기 전에 포커스를 패널 밖으로 빼야 브라우저 경고가 없다 */
    if (restoreFocus !== false) {
      var back = state.lastFocus && typeof state.lastFocus.focus === "function" ? state.lastFocus : openBtn;
      if (back) {
        try {
          back.focus({ preventScroll: true });
        } catch (err2) {
          back.focus();
        }
      }
    }

    library.setAttribute("data-open", "false");
    library.setAttribute("aria-hidden", "true");
    state.lastFocus = null;
  }

  /* ── 해시 라우팅 ──────────────────────────────────────────────────────── */
  function navigateTo(id) {
    var target = "#/" + encodeURIComponent(id);
    if (location.hash === target) {
      renderFromHash();
    } else {
      location.hash = target;
    }
  }

  function renderFromHash() {
    var post = postFromHash();
    if (state.postId !== post.id || !article.childElementCount) {
      renderPost(post);
    }
    window.scrollTo(0, 0);
    requestProgress();
  }

  /* ── init ─────────────────────────────────────────────────────────────── */
  function init() {
    if (openBtn) openBtn.addEventListener("click", openLibrary);
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        closeLibrary(true);
      });
    }
    if (library) {
      library.addEventListener("click", function (e) {
        var t = e.target;
        if (t && t.closest && t.closest("[data-close-library]")) closeLibrary(true);
      });
    }
    doc.addEventListener("click", function (e) {
      var t = e.target;
      if (t && t.closest && t.closest("[data-open-library]")) {
        e.preventDefault();
        openLibrary();
      }
    });

    window.addEventListener("hashchange", renderFromHash);
    window.addEventListener("scroll", requestProgress, { passive: true });
    window.addEventListener("resize", requestProgress);
    window.addEventListener("load", requestProgress);
    if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === "function") {
      doc.fonts.ready.then(requestProgress).catch(function () {});
    }

    renderFromHash();
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
