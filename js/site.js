/* Hubert Antony, portfolio
   Two jobs only:
   1. Show a labelled placeholder for any figure whose asset is not in the repo yet,
      so the site never renders a broken image. Drop the file in and it just works:
      no HTML edit required.
   2. Let a reader open any figure at full size.
*/
/* Words the script adds to the page, in the language of the page. */
var DE = document.documentElement.lang === "de";
var T = DE ? {
  fit: "An Breite anpassen", actual: "Originalgröße", close: "Schließen",
  zoom: "Zum Vergrößern auf das Bild klicken", play: "Video abspielen", pause: "Video anhalten", view: "Bildansicht"
} : {
  fit: "Fit to width", actual: "Actual size", close: "Close",
  zoom: "Click on the image to enlarge", play: "Play this clip", pause: "Pause this clip", view: "Image viewer"
};

(function () {
  "use strict";

  function markMissing(fig) {
    if (fig) fig.classList.add("missing");
  }

  /* Images */
  document.querySelectorAll("figure[data-slot] img").forEach(function (img) {
    var fig = img.closest("figure");
    if (img.complete) {
      if (img.naturalWidth === 0) markMissing(fig);
    } else {
      img.addEventListener("error", function () { markMissing(fig); });
    }
  });

  /* Card thumbnails (not wrapped in <figure>) */
  document.querySelectorAll(".thumb img").forEach(function (img) {
    var thumb = img.parentNode;
    var fail = function () { thumb.classList.add("thumb-missing"); };
    if (img.complete) {
      if (img.naturalWidth === 0) fail();
    } else {
      img.addEventListener("error", fail);
    }
  });

  /* Figure videos.
     Click-to-play videos use preload="none", so the browser never requests the file
     and never fires an error. Probe the URL directly instead. */
  document.querySelectorAll("figure[data-slot] video").forEach(function (v) {
    var fig = v.closest("figure");
    v.addEventListener("error", function () { markMissing(fig); }, true);
    v.querySelectorAll("source").forEach(function (s) {
      s.addEventListener("error", function () { markMissing(fig); });
    });
    var src = v.querySelector("source") && v.querySelector("source").getAttribute("src");
    if (src && window.fetch) {
      fetch(src, { method: "HEAD" })
        .then(function (r) { if (!r.ok) markMissing(fig); })
        .catch(function () { markMissing(fig); });
    }
  });

  /* ---------- Click-to-zoom ----------
     Opens the figure at its full pixel size so labels, axes and scale bars are
     readable. Click anywhere, press Escape, or use Close to dismiss. */
  var figs = [].slice.call(document.querySelectorAll("figure[data-slot] img"));
  if (figs.length) {
    var lb = document.createElement("div");
    lb.className = "lb";
    lb.setAttribute("role", "dialog");
    lb.setAttribute("aria-modal", "true");
    lb.setAttribute("aria-label", T.view);
    lb.innerHTML = '<div class="lb-bar"><span class="cap"></span>' +
                   '<button type="button" data-fit>' + T.fit + '</button>' +
                   '<button type="button" data-close>' + T.close + '</button></div><img alt="">';
    document.body.appendChild(lb);
    var lbImg = lb.querySelector("img"),
        lbCap = lb.querySelector(".cap"),
        fitBtn = lb.querySelector("[data-fit]"),
        closeBtn = lb.querySelector("[data-close]"),
        last = null, fitted = false;

    function setFit(on) {
      fitted = on;
      lbImg.style.width = on ? "100%" : "";
      lbImg.style.maxWidth = on ? "1600px" : "none";
      fitBtn.textContent = on ? T.actual : T.fit;
    }
    function open(img) {
      last = img;
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || "";
      var fc = img.closest("figure").querySelector("figcaption");
      /* The caption carries the appended "click to enlarge" hint, which is
         nonsense once you are inside the dialog. Read the caption without it. */
      if (fc) {
        var clone = fc.cloneNode(true);
        /* Drop the hint, and the source markers: their links are not clickable
           once flattened to text, so "[7][8]" would be noise. */
        clone.querySelectorAll(".zoom-hint, .refs").forEach(function (n) { n.remove(); });
        lbCap.textContent = clone.textContent.replace(/\s+/g, " ").trim();
      } else {
        lbCap.textContent = img.alt || "";
      }
      setFit(img.naturalWidth > window.innerWidth);
      lb.classList.add("open");
      document.body.classList.add("lb-open");
      lb.scrollTop = 0;
      /* aria-modal only tells the truth if focus actually goes in and stays. */
      closeBtn.focus();
    }
    function close() {
      lb.classList.remove("open");
      document.body.classList.remove("lb-open");
      lbImg.removeAttribute("src");
      /* An <img> takes focus only with a tabindex, so give the one we came
         from a programmatic-only stop and hand focus back to it. */
      if (last) {
        if (!last.hasAttribute("tabindex")) last.setAttribute("tabindex", "-1");
        last.focus();
        last = null;
      }
    }
    figs.forEach(function (img) {
      var fig = img.closest("figure");
      img.addEventListener("click", function () {
        if (!fig.classList.contains("missing")) open(img);
      });
      var fc = fig.querySelector("figcaption");
      if (fc && !fc.querySelector(".zoom-hint")) {
        var h = document.createElement("span");
        h.className = "zoom-hint";
        h.textContent = T.zoom;
        fc.appendChild(document.createTextNode(" "));
        fc.appendChild(h);
      }
    });
    fitBtn.addEventListener("click", function (ev) { ev.stopPropagation(); setFit(!fitted); });
    closeBtn.addEventListener("click", function (ev) { ev.stopPropagation(); close(); });
    lb.addEventListener("click", close);
    document.addEventListener("keydown", function (ev) {
      if (!lb.classList.contains("open")) return;
      if (ev.key === "Escape") { close(); return; }
      /* Keep Tab inside the dialog; without this it walks the page behind. */
      if (ev.key === "Tab") {
        var stops = [fitBtn, closeBtn],
            i = stops.indexOf(document.activeElement);
        ev.preventDefault();
        stops[(i + (ev.shiftKey ? stops.length - 1 : 1) + stops.length) % stops.length].focus();
      }
    });
  }
})();

/* ---------------------------------------------------------------------------
   3. Scroll reveal. Sections fade up once as they enter the viewport.
      The .js class is set by an inline script in <head>, so nothing is ever
      hidden for a reader without JavaScript. prefers-reduced-motion is
      honoured in CSS.
   4. Scrollspy. The sticky subnav highlights the section you are reading.
--------------------------------------------------------------------------- */
(function () {
  "use strict";

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---- reveal ---- */
  var targets = document.querySelectorAll(".reveal");
  if (!targets.length) { /* nothing to do */ }
  else if (reduced || !("IntersectionObserver" in window)) {
    Array.prototype.forEach.call(targets, function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });
    Array.prototype.forEach.call(targets, function (el) { io.observe(el); });
    // Anything already on screen at load should not wait for a scroll.
    window.setTimeout(function () {
      Array.prototype.forEach.call(targets, function (el) {
        if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("in");
      });
    }, 60);
  }

  /* ---- project index: sticky, with the project being read marked ----
     The index sits under the sticky header (CSS). Its offsets depend on the
     header's real height, which changes when the nav wraps on a phone, so both
     heights are measured and handed to CSS as --head-h and --subnav-h.
     The project being read is the last one whose top has passed under the two
     bars. Ranking by "most visible" misfires on long projects: a tall article
     that fills the screen scores lower than a short neighbour peeking in. */
  var nav = document.querySelector(".subnav");
  if (!nav) return;
  var head = document.querySelector(".site-head");
  var rootEl = document.documentElement;
  var list = nav.querySelector("ul");
  var measure = function () {
    rootEl.style.setProperty("--head-h", (head ? head.offsetHeight : 0) + "px");
    rootEl.style.setProperty("--subnav-h", nav.offsetHeight + "px");
    if (list) nav.classList.toggle("is-scrollable", list.scrollWidth > list.clientWidth + 1);
  };
  measure();
  window.addEventListener("resize", measure);

  var links = {}, sections = [];
  Array.prototype.forEach.call(nav.querySelectorAll('a[href^="#"]'), function (a) {
    var id = a.getAttribute("href").slice(1);
    var sec = document.getElementById(id);
    if (sec) { links[id] = a; sections.push(sec); }
  });
  if (!sections.length) return;

  var current;
  var setActive = function (id) {
    if (id === current) return;
    current = id;
    Object.keys(links).forEach(function (k) {
      if (k === id) links[k].setAttribute("aria-current", "location");
      else links[k].removeAttribute("aria-current");
    });
    // On a narrow screen the index scrolls sideways; keep the marked one in view.
    var a = id && links[id];
    if (a && list && list.scrollWidth > list.clientWidth + 1) {
      var left = a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2;
      try { list.scrollTo({ left: Math.max(0, left), behavior: reduced ? "auto" : "smooth" }); }
      catch (e) { list.scrollLeft = Math.max(0, left); }
    }
  };
  var update = function () {
    var line = (head ? head.offsetHeight : 0) + nav.offsetHeight + 48;
    var id = null;
    for (var i = 0; i < sections.length; i++) {
      if (sections[i].hidden) continue;
      if (sections[i].getBoundingClientRect().top <= line) id = sections[i].id;
    }
    setActive(id);
  };
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener("resize", update);
  update();
})();

/* ---- projects: filter, and details that open from a link ----
   A link such as projects.html#gasflow scrolls to the project and opens its
   technical details. If a filter has hidden that project, the filter resets. */
(function () {
  "use strict";
  var projects = [].slice.call(document.querySelectorAll("article.project"));
  if (!projects.length) return;
  var bar = document.querySelector(".filters");
  var buttons = bar ? [].slice.call(bar.querySelectorAll("button")) : [];
  var status = bar && bar.querySelector("[role=status]");
  var earlier = document.getElementById("earlier");
  var further = document.querySelector(".further");

  function matches(el, f) { return f === "all" || (" " + el.dataset.cat + " ").indexOf(" " + f + " ") > -1; }
  function apply(f, quiet) {
    var shown = 0, late = 0;
    projects.forEach(function (p) {
      var on = matches(p, f);
      p.hidden = !on;
      if (on) { shown++; p.classList.add("in"); }
      if (on && earlier && earlier.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING) late++;
      var a = document.querySelector('.subnav a[href="#' + p.id + '"]');
      if (a) a.parentNode.hidden = !on;
    });
    if (further) further.hidden = !matches(further, f);
    if (earlier) earlier.hidden = !late;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filter === f)); });
    if (status && !quiet) status.textContent = shown + " " + (shown === 1 ? status.dataset.one : status.dataset.many);
    window.dispatchEvent(new Event("resize"));
  }
  buttons.forEach(function (b) {
    b.addEventListener("click", function () { apply(b.dataset.filter); });
  });

  function openFromHash() {
    var id = window.location.hash.slice(1), p = id && document.getElementById(id);
    if (!p || projects.indexOf(p) < 0) return;
    if (p.hidden) apply("all", true);
    p.classList.add("in");
    var d = p.querySelector("details.tech");
    if (d) d.open = true;
    p.scrollIntoView({ block: "start" });
  }
  window.addEventListener("hashchange", openFromHash);
  /* The same link clicked twice changes no hash, so listen for the click too. */
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href^="#"]');
    if (a && a.getAttribute("href") === window.location.hash) openFromHash();
  });
  openFromHash();
  /* Once fonts and pictures are in, line the project up again, unless the
     reader has already started to scroll. */
  var moved = false;
  ["wheel", "touchstart", "keydown"].forEach(function (n) {
    window.addEventListener(n, function () { moved = true; }, { passive: true, once: true });
  });
  window.addEventListener("load", function () { if (!moved) openFromHash(); });
})();

/* ---- silent clips (WCAG 2.2.2) ----
   Marked data-autoplay with preload="none": nothing is downloaded until a
   third of the clip is on screen. It then plays silently with a pause button and
   stops off screen. With reduced motion it never starts by itself. Without
   JavaScript the native controls stay. */
(function () {
  "use strict";
  var vids = document.querySelectorAll("video[data-autoplay]");
  if (!vids.length) return;
  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  Array.prototype.forEach.call(vids, function (v) {
    /* The button sits on the clip itself, never on the caption below it. */
    var holder = document.createElement("span");
    holder.className = "vhold";
    v.parentNode.insertBefore(holder, v);
    holder.appendChild(v);
    v.removeAttribute("controls");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vbtn";
    var sync = function () {
      btn.classList.toggle("is-paused", v.paused);
      btn.setAttribute("aria-label", v.paused ? T.play : T.pause);
    };
    btn.addEventListener("click", function () {
      if (v.paused) { delete v.dataset.userPaused; v.play().catch(function () {}); }
      else { v.dataset.userPaused = "1"; v.pause(); }
    });
    v.addEventListener("play", sync);
    v.addEventListener("pause", sync);
    sync();
    holder.appendChild(btn);
  });
  if (!("IntersectionObserver" in window)) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) { if (!calm && !v.dataset.userPaused) v.play().catch(function () {}); }
      else if (!v.paused) { v.pause(); }
    });
  }, { threshold: 0.35 });
  /* After the load event, so the first screen never competes with a clip. */
  var watch = function () { Array.prototype.forEach.call(vids, function (v) { io.observe(v); }); };
  if (document.readyState === "complete") watch();
  else window.addEventListener("load", watch);
})();
