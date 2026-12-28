// ==UserScript==
// @name           plus-pax.uc.js
// @description    Nebula Plus Pax: Muse (muse.ai) box in the sidebar + right-side glass chat panel
// ==/UserScript==

// How it works
// - An always-visible Pax box lives in the tab sidebar (left by default,
//   follows the sidebar side): exact muse.ai avatar, name, usage line,
//   last-message preview and a working indicator. Collapsed sidebar keeps
//   avatar + status dot only. It sits above the clock / media dock, not
//   buried under them.
// - Clicking the box (or Ctrl+Shift+P) opens a right-side sidebar panel
//   (Puya's decision 2026-12-28, no centered popup, no backdrop, and
//   NO overlay: like Chrome side panels it sits beside the tab and
//   shrinks the web content area). Verified live Zen 1.28b DOM
//   (2026-12-28, Marionette): #zen-appcontent-wrapper is a vbox
//   (column) holding #zen-tabbox-wrapper, which is flex-direction:row
//   and holds #tabbrowser-tabbox followed by Firefox's native AI
//   sidebar (#ai-window-splitter + #ai-window-box). So the panel is
//   inserted in-flow INSIDE #zen-tabbox-wrapper, after
//   #tabbrowser-tabbox (and after the native AI box when present, so
//   Pax is rightmost) — mirroring the native side-panel pattern.
//   Opening animates its width so the tab smoothly narrows. If that
//   anchor is missing/not a horizontal flex row at runtime it falls
//   back to a fixed overlay so it never breaks. Transparent glass
//   (backdrop blur, no solid fill) so Zen's own glass shows through,
//   Meem font in the panel chrome. Drag its left edge to resize
//   (nplus-pax-panel-w, 320-900). Esc / close button / the box again
//   closes it. The full muse.ai chat lives in a top-level <browser>
//   element (same mechanism as Zen web panels, not an iframe, so
//   X-Frame-Options does not apply) and stays loaded while hidden, so
//   streaming replies and running tasks keep going.
// - Avatar, usage, last message and busy state are read from the panel's
//   own muse.ai DOM by a small frame script (same pattern as the Gemini
//   assistant driver) and cached in prefs, so the box shows the last
//   known values before the panel is first opened. muse.ai is not
//   publicly reachable without auth (403), so there is no public avatar
//   URL to bundle: the exact avatar is extracted at runtime after login,
//   with the inline SVG mark as fallback until then. No host except
//   muse.ai is contacted, no session/credentials are read, no telemetry.
// - The avatar is REAL local MP4s (nebula/plus/assets/pax/): Muse
//   avatars are one WebP still + a short MP4 per state (idle, working,
//   making, waking, milestone; dark + light sets). The box/header
//   avatar is a muted looping <video>: idle normally, working while
//   busy (detected from the muse.ai DOM), waking once in the panel
//   header on open. Theme follows prefers-color-scheme. Paused when
//   not visible; nplus-pax-anim off = still.webp. Runtime extraction
//   from the muse.ai DOM (verified selectors, Puya 2026-12-28) is
//   only a fallback if the local assets fail to load. Usage and status
//   selectors verified; status (span.text-body-status, e.g. "Connected"
//   with a lightning icon) drives the box status line and the avatar
//   idle/working switch. Last message verified too (.hatch-chat-
//   groupable-bubble agent bubble, .prose text). All four box data
//   points verified from the real DOM. See PAX-IN-NEBULA.md.
// - "Ask Pax" in the selection bubble copies the text and opens the
//   panel: muse.ai has no prefill URL we can rely on, paste is honest.

(function () {
  "use strict";

  const NP = window.NebulaPlus;
  if (!NP) return;

  NP.DEFAULTS["nplus-pax"] = true;
  NP.DEFAULTS["nplus-pax-anim"] = true;
  NP.DEFAULTS["nplus-pax-panel-w"] = 480; // right sidebar width, drag left edge
  NP.DEFAULTS["nplus-pax-avatar"] = "";
  NP.DEFAULTS["nplus-pax-usage"] = "";
  NP.DEFAULTS["nplus-pax-last"] = "";
  NP.DEFAULTS["nplus-pax-status"] = "";

  const HOME = "https://muse.ai";
  const ASSETS = "chrome://sine/content/Nebula/nebula/plus/assets/pax/";
  const HTML_NS = "http://www.w3.org/1999/xhtml";
  const ZI = (n) => `chrome://browser/skin/zen-icons/${n}.svg`;

  // Fallback Pax mark until the real avatar is extracted: chrome cap over
  // iridescent shades, drawn inline (no fetch).
  const MARK = `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="nplus-pax-chrome" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#f4f6fb"/><stop offset=".45" stop-color="#9aa7bd"/>
          <stop offset=".72" stop-color="#e8ecf4"/><stop offset="1" stop-color="#6f7d94"/>
        </linearGradient>
        <linearGradient id="nplus-pax-lens" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#7aa2ff"/><stop offset=".5" stop-color="#ff8ad8"/>
          <stop offset="1" stop-color="#ffd97a"/>
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="rgb(16 17 24)"/>
      <path d="M10 21c1-8 7-13 14-13s13 5 14 13c-4.5-2.2-9.2-3.2-14-3.2S14.5 18.8 10 21z" fill="url(#nplus-pax-chrome)"/>
      <rect x="7" y="20.4" width="34" height="3.4" rx="1.7" fill="url(#nplus-pax-chrome)"/>
      <path d="M11 27.5h26l-2.4 7.2a3 3 0 0 1-2.9 2.1H16.3a3 3 0 0 1-2.9-2.1z" fill="url(#nplus-pax-lens)"/>
      <path d="M15 40.5c2.8 1.8 5.8 2.7 9 2.7s6.2-.9 9-2.7" fill="none" stroke="url(#nplus-pax-chrome)" stroke-width="2" stroke-linecap="round"/>
    </svg>`;

  // Status icon: the exact lightning-in-circle muse.ai shows beside
  // "Connected" (Puya inspected the DOM, 2026-12-28). Colored by tone
  // via CSS currentColor.
  const STATUS_ICON = `
    <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14" aria-hidden="true">
      <path fill-rule="evenodd" clip-rule="evenodd" d="M12 1.13C18.01 1.13 22.88 5.99 22.88 12C22.88 18.01 18.01 22.88 12 22.88C5.99 22.88 1.13 18.01 1.13 12C1.13 5.99 5.99 1.13 12 1.13ZM12.6 5.3C12.28 5.18 11.93 5.28 11.73 5.56L6.93 12.1C6.77 12.33 6.74 12.63 6.87 12.88C7 13.14 7.26 13.3 7.54 13.3H10.98L10.49 17.92C10.46 18.26 10.65 18.58 10.97 18.7C11.29 18.82 11.64 18.72 11.84 18.44L16.64 11.9C16.8 11.67 16.83 11.37 16.7 11.12C16.57 10.86 16.31 10.7 16.03 10.7H12.6L13.08 6.08C13.11 5.74 12.92 5.42 12.6 5.3Z"/>
    </svg>`;

  // ---------- frame script (ASCII only: it travels as a data: URL) ----------
  // Runs inside the panel's muse.ai page. Chrome polls it; it only reads.
  // Selector lists are best-effort: first hit wins, empty means "unknown".
  const STATE_READER = `
    (function () {
      if (content.__nplusPaxReader) return;
      content.__nplusPaxReader = true;
      const d = () => content.document;
      const txt = (el) => (el && el.innerText ? el.innerText.replace(/\\s+/g, " ").trim() : "");
      const first = (sels) => {
        for (const s of sels) { const el = d().querySelector(s); if (el) return el; }
        return null;
      };
      const avatar = () => {
        // Verified 2026-12-28: the avatar is a looping <video> with a
        // blob: src. Capture one frame as a PNG data URL; cache keyed by
        // the blob src so polls do not re-capture the same avatar.
        const video = first([
          "video[data-hatch-avatar-slot='current']",
          "video[data-hatch-media-owner='avatar-layer']",
          "video[data-hatch-avatar-layer]",
        ]);
        if (video && video.src) {
          const cache = content.__nplusPaxAvatarCache;
          if (cache && cache.src === video.src && cache.data) return cache.data;
          try {
            const size = 128;
            const canvas = d().createElement("canvas");
            canvas.width = size; canvas.height = size;
            const ctx = canvas.getContext("2d");
            const vw = video.videoWidth, vh = video.videoHeight;
            if (vw && vh) {
              const side = Math.min(vw, vh); // square center crop
              ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, size, size);
              const data = canvas.toDataURL("image/png");
              content.__nplusPaxAvatarCache = { src: video.src, data };
              return data;
            }
          } catch (e) { /* tainted/not ready: fall through to img/SVG */ }
          if (cache && cache.data) return cache.data;
        }
        const img = first([
          "img[alt*='Pax' i]", "img[alt*='avatar' i]", "[class*='avatar' i] img",
          "header img", "[class*='header' i] img",
        ]);
        if (img && img.src && !img.src.startsWith("data:image/svg")) return img.src;
        // largest roughly-square image near the top of the page
        let best = "", area = 0;
        for (const im of d().querySelectorAll("img")) {
          const r = im.getBoundingClientRect();
          if (r.top > 320 || r.width < 24 || Math.abs(r.width - r.height) > 8) continue;
          if (r.width * r.height > area && im.src) { area = r.width * r.height; best = im.src; }
        }
        return best;
      };
      const usage = () => {
        // Verified 2026-12-28: <span data-slot="text" ...>33% used</span>
        for (const n of d().querySelectorAll("span[data-slot='text']")) {
          const s = txt(n);
          if (/^\\d+(\\.\\d+)?%\\s*used$/i.test(s)) return s;
        }
        const el = first([
          "[class*='usage' i]", "[class*='quota' i]", "[aria-label*='usage' i]",
          "[aria-label*='limit' i]", "[data-testid*='usage' i]",
        ]);
        const t = txt(el) || (el && el.getAttribute("aria-label")) || "";
        if (t) return t.slice(0, 80);
        for (const n of d().querySelectorAll("span, div, p, button")) {
          const s = txt(n);
          if (s.length < 90 && /(\\d+\\s*%|resets? (in|at)|tokens? left|usage)/i.test(s) && n.children.length === 0)
            return s;
        }
        return "";
      };
      const lastMessage = () => {
        // Verified 2026-12-28: assistant bubble is
        // <div class="hatch-chat-groupable-bubble ... bg-[var(--hatch-agent-bubble-bg)] ...">
        //   <div class="flex flex-col gap-2"><div class="prose" data-hatch-markdown-streaming="false">
        //     <div class="ur-sm"><p>...</p></div></div></div></div>
        // Take the LAST agent bubble with prose text; streaming="true"
        // still counts (live partial preview is desirable).
        const bubbles = [...d().querySelectorAll(".hatch-chat-groupable-bubble")];
        const bubbleText = (b) => {
          const prose = b.querySelector(".prose");
          if (!prose) return "";
          const ps = [...prose.querySelectorAll("p")].map(txt).filter(Boolean);
          return (ps.length ? ps.join(" ") : txt(prose)).replace(/\\s+/g, " ").trim();
        };
        for (const agentOnly of [true, false]) {
          for (let i = bubbles.length - 1; i >= 0; i--) {
            const b = bubbles[i];
            if (agentOnly && !/agent/.test(b.className || "")) continue;
            const t = bubbleText(b);
            if (t) return t.slice(0, 300);
          }
        }
        const sels = [
          "[data-message-author-role='assistant']", "[data-role='assistant']",
          "[class*='assistant' i] [class*='markdown' i]", "[class*='message' i][class*='assistant' i]",
          "article", "[class*='prose' i]",
        ];
        for (const s of sels) {
          const all = d().querySelectorAll(s);
          const t = txt(all[all.length - 1]);
          if (t) return t.slice(0, 300);
        }
        return "";
      };
      const status = () => {
        // Verified 2026-12-28: <span class="... text-body-status ...">
        //   <span class="... text-text-success"><svg lightning/></span>
        //   <span title="Connected">Connected</span></span>
        // Real-Zen test same day: usage/last read fine but status stayed
        // empty, so the FIRST match is not the live one (hidden/template
        // copies exist). Score every candidate and take the best:
        // tone class +2, visible +2, non-empty title/text +1.
        const cands = [...d().querySelectorAll(
          "span.text-body-status, [class*='text-body-status']")];
        let best = null;
        for (const el of cands) {
          let text = "";
          for (const n of el.querySelectorAll("[title]")) {
            const t = (n.getAttribute("title") || "").trim();
            if (t) { text = t; break; }
          }
          if (!text) text = txt(el);
          text = text.slice(0, 80);
          let tone = "";
          for (const n of [el, ...el.querySelectorAll("[class*='text-text-']")]) {
            const cls = typeof n.className === "string" ? n.className : "";
            const m = cls.match(/text-text-(success|warning|error|danger)/);
            if (m) { tone = m[1] === "danger" ? "error" : m[1]; break; }
          }
          const visible = !!(el.offsetParent || el.getClientRects().length);
          const score = (tone ? 2 : 0) + (visible ? 2 : 0) + (text ? 1 : 0);
          if (!best || score > best.score) best = { status: text, tone, score };
        }
        if (!best || !best.status) return { status: "", tone: "" };
        if (!best.tone)
          best.tone = /connected|idle|ready/i.test(best.status) ? "success"
            : /working|thinking|running|busy|generating/i.test(best.status) ? "warning" : "";
        return { status: best.status, tone: best.tone };
      };
      const busy = (st) => {
        // Verified status text first; DOM heuristics as fallback.
        if (st && /working|thinking|running|busy|generating/i.test(st)) return true;
        if (st && /connected|idle|ready/i.test(st)) return false;
        if (d().querySelector("[aria-busy='true']")) return true;
        return [...d().querySelectorAll("button[aria-label]")].some((b) =>
          /stop|cancel/i.test(b.getAttribute("aria-label")));
      };
      // Glass: best-effort transparent page background so Zen's glass
      // shows through the panel; Meem for page text if installed.
      // Guarded to html/body only, chat surfaces keep their own fills
      // so text stays readable. Unverified in real Zen.
      try {
        if (!d().getElementById("nplus-pax-glass")) {
          const st = d().createElement("style");
          st.id = "nplus-pax-glass";
          st.textContent = "html,body{background:transparent !important}" +
            "body{font-family:Meem,system-ui,sans-serif !important}";
          (d().head || d().documentElement).appendChild(st);
        }
      } catch (e) { /* non-fatal */ }
      addMessageListener("nplus:pax:read", () => {
        try {
          const st = status();
          sendAsyncMessage("nplus:pax:state", {
            avatar: avatar(), usage: usage(), last: lastMessage(),
            status: st.status, tone: st.tone, busy: busy(st.status),
            href: content.location.href,
          });
        } catch (e) { /* page mid-navigation: chrome polls again */ }
      });
    })();
  `;
  const dataURL = (code) => "data:application/javascript," + encodeURIComponent(code);

  NP.feature({
    name: "Pax",
    init() {
      const foot = document.getElementById("zen-sidebar-foot-buttons");
      if (!foot) return;
      this.state = {
        avatar: NP.prefs.get("nplus-pax-avatar") || "",
        usage: NP.prefs.get("nplus-pax-usage") || "",
        last: NP.prefs.get("nplus-pax-last") || "",
        status: NP.prefs.get("nplus-pax-status") || "",
        tone: "",
        busy: false,
      };

      // ---- always-visible sidebar box ----
      this.box = NP.html("div", { id: "nplus-pax-row", role: "button", title: "Pax — Muse (Ctrl+Shift+P)" }, [
        NP.html("div", { class: "nplus-pax-avatar-wrap" }, [
          NP.html("div", { class: "nplus-pax-avatar" }),
          NP.html("div", { class: "nplus-pax-dot" }),
        ]),
        NP.html("div", { class: "nplus-pax-meta" }, [
          NP.html("div", { class: "nplus-pax-top" }, [
            NP.html("div", { class: "nplus-pax-name", text: "Pax" }),
            NP.html("div", { class: "nplus-pax-usage", text: "—" }),
          ]),
          NP.html("div", { class: "nplus-pax-last", dir: "auto", text: "همیشه اینجام 🫪" }),
          NP.html("div", { class: "nplus-pax-status" }, [
            NP.html("span", { class: "nplus-pax-status-icon" }),
            NP.html("span", { class: "nplus-pax-status-text", dir: "auto", text: "—" }),
          ]),
        ]),
      ]);
      this.box.addEventListener("click", () => this.toggle());
      foot.before(this.box);
      // Prominent: above the clock (and the media dock floats above the
      // footer). The clock module may mount after us, so re-place once
      // it appears.
      this.place = () => {
        const clock = document.getElementById("nplus-clock");
        if (clock && clock.parentElement === this.box.parentElement &&
            this.box.compareDocumentPosition(clock) & Node.DOCUMENT_POSITION_PRECEDING)
          clock.before(this.box);
      };
      this.place();
      this.placeObs = new MutationObserver(() => this.place());
      this.placeObs.observe(foot.parentElement, { childList: true });

      // ---- right-side glass sidebar panel ----
      const iconBtn = (cls, title, url, fn) => {
        const b = NP.html("button", { class: `pax-icon-btn ${cls}`, title, onclick: fn });
        b.style.setProperty("--ico", `url("${url}")`);
        return b;
      };
      this.panel = NP.html("div", { id: "nplus-pax", hidden: "true" }, [
        NP.html("div", { class: "pax-head" }, [
          NP.html("div", { class: "pax-head-avatar" }),
          NP.html("div", { class: "pax-title-box" }, [
            NP.html("div", { class: "pax-title", text: "Pax" }),
            NP.html("div", { class: "pax-sub nplus-pax-status" }, [
              NP.html("span", { class: "nplus-pax-status-icon" }),
              NP.html("span", { class: "nplus-pax-status-text", dir: "auto", text: "muse.ai" }),
            ]),
          ]),
          NP.html("div", { class: "pax-head-usage", text: "—" }),
          iconBtn("pax-reload", "Reload", ZI("reload"), () => this.browser?.reload()),
          iconBtn("pax-tab", "Open in a tab", ZI("open"), () => this.openInTab()),
          iconBtn("pax-close", "Close (Esc)", ZI("close"), () => this.close()),
        ]),
        NP.html("div", { class: "pax-body" }),
        NP.html("div", { class: "pax-resize", title: "Drag to resize" }),
      ]);
      this.mountPanel();
      this.body = this.panel.querySelector(".pax-body");
      for (const icon of document.querySelectorAll(
        "#nplus-pax-row .nplus-pax-status-icon, #nplus-pax .nplus-pax-status-icon"))
        icon.innerHTML = STATUS_ICON;
      this.applySize(NP.prefs.get("nplus-pax-panel-w"));
      this.dragResize(this.panel.querySelector(".pax-resize"));
      this.render();

      this.onKey = (e) => {
        if (e.key === "Escape" && !this.panel.hidden) this.close();
      };
      window.addEventListener("keydown", this.onKey, true);
      this.offKey = NP.hotkey?.("ctrl+shift+p", () => this.toggle());

      NP.pax = {
        open: () => this.open(),
        close: () => this.close(),
        toggle: () => this.toggle(),
        ask: (text, url, title) => this.ask(text, url, title),
      };

      NP.prefs.watch("nplus-pax", (on) => {
        this.box.hidden = !on;
        if (!on) this.close();
        this.syncPlayback();
      });
      NP.prefs.watch("nplus-pax-anim", () => this.render());
      this.themeMq = window.matchMedia("(prefers-color-scheme: dark)");
      this.onTheme = () => this.render();
      this.themeMq.addEventListener?.("change", this.onTheme);
      // sidebar expand/collapse + window visibility gate playback
      this.sideObs = new MutationObserver(() => this.syncPlayback());
      this.sideObs.observe(document.documentElement, {
        attributes: true, attributeFilter: ["zen-sidebar-expanded"],
      });
      this.onVis = () => this.syncPlayback();
      document.addEventListener("visibilitychange", this.onVis);
    },

    // Real local avatar MP4s: idle normally, working while busy,
    // waking once in the panel header on open. Dark/light set follows
    // prefers-color-scheme. still.webp is the poster and the
    // nplus-pax-anim-off face; runtime-extracted avatar / SVG mark
    // only if the local assets fail to load.
    dark() {
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    },
    asset(name) {
      return ASSETS + name + (this.dark() ? "" : "-light") +
        (name === "still" ? ".webp" : ".mp4");
    },
    avatarState(header) {
      if (header && this.waking) return "waking";
      return this.state.busy ? "working" : "idle";
    },
    renderAvatar(el, header) {
      if (!el) return;
      if (!el._paxBuilt) {
        el._paxBuilt = true;
        const img = document.createElementNS(HTML_NS, "img");
        img.alt = "Pax";
        img.className = "pax-avatar-still";
        img.addEventListener("error", () => {
          // local still missing: extracted avatar, else SVG mark
          if (this.state.avatar && img.src !== this.state.avatar)
            img.src = this.state.avatar;
          else if (!el.querySelector("svg")) el.innerHTML = MARK;
        });
        const video = document.createElementNS(HTML_NS, "video");
        video.className = "pax-avatar-video";
        video.muted = true;
        video.loop = true;
        video.autoplay = true;
        video.setAttribute("playsinline", "");
        video.setAttribute("aria-hidden", "true");
        video.addEventListener("canplay", () => video.classList.add("on"));
        video.addEventListener("error", () => {
          this.assetFailed = true;
          video.classList.remove("on");
          video.removeAttribute("src");
          if (this.state.avatar) img.src = this.state.avatar;
        }, true);
        video.addEventListener("ended", () => {
          if (this.waking) { this.waking = false; this.render(); }
        });
        el.replaceChildren(img, video);
        el._paxImg = img;
        el._paxVideo = video;
      }
      const img = el._paxImg, video = el._paxVideo;
      const still = this.assetFailed && this.state.avatar
        ? this.state.avatar : this.asset("still");
      if (img.getAttribute("src") !== still) img.src = still;
      const anim = NP.prefs.get("nplus-pax-anim") && !this.assetFailed;
      const state = this.avatarState(header);
      video.loop = state !== "waking";
      if (anim) {
        const src = this.asset(state);
        if (video.getAttribute("src") !== src) {
          video.classList.remove("on"); // crossfade via poster beneath
          video.src = src;
          video.load();
        }
      } else {
        video.classList.remove("on");
        video.pause();
      }
      this.syncPlayback();
    },

    // Play only while visible: sidebar box expanded or panel open,
    // module + animation prefs on, window visible.
    syncPlayback() {
      const base = NP.prefs.get("nplus-pax") &&
        NP.prefs.get("nplus-pax-anim") && !document.hidden && !this.assetFailed;
      const expanded =
        document.documentElement.getAttribute("zen-sidebar-expanded") === "true";
      const jobs = [
        [this.box?.querySelector(".nplus-pax-avatar"), base && expanded],
        [this.panel?.querySelector(".pax-head-avatar"), base && !this.panel.hidden],
      ];
      for (const [el, want] of jobs) {
        const video = el?._paxVideo;
        if (!video) continue;
        if (want && video.paused) video.play().catch(() => {});
        if (!want && !video.paused) video.pause();
      }
    },

    render() {
      this.renderAvatar(this.box.querySelector(".nplus-pax-avatar"));
      this.renderAvatar(this.panel.querySelector(".pax-head-avatar"), true);
      const usage = this.state.usage || "—";
      this.box.querySelector(".nplus-pax-usage").textContent = usage;
      this.panel.querySelector(".pax-head-usage").textContent = usage;
      this.box.querySelector(".nplus-pax-last").textContent =
        this.state.last || "همیشه اینجام 🫪";
      // Status line: verified muse.ai status + lightning icon, tone
      // colored. Busy without a status text falls back to «در حال کار…»
      // pulsing amber; never read yet shows «—».
      const tone = this.state.tone || (this.state.busy ? "warning"
        : /connected|idle|ready/i.test(this.state.status) ? "success" : "");
      const statusText = this.state.status ||
        (this.state.busy ? "در حال کار…" : "—");
      for (const line of [this.box.querySelector(".nplus-pax-status"),
                          this.panel.querySelector(".nplus-pax-status")]) {
        if (!line) continue;
        line.dataset.tone = tone;
        line.toggleAttribute("busy", this.state.busy);
        line.querySelector(".nplus-pax-status-text").textContent =
          line.closest("#nplus-pax") && !this.state.status && !this.state.busy
            ? "muse.ai" : statusText;
      }
      this.box.toggleAttribute("busy", this.state.busy);
    },

    // Created on first open, kept alive hidden: streaming/tasks continue.
    ensureBrowser() {
      if (this.browser) return this.browser;
      const browser = document.createXULElement("browser");
      browser.setAttribute("type", "content");
      browser.setAttribute("remote", "true");
      browser.setAttribute("maychangeremoteness", "true");
      browser.setAttribute("flex", "1");
      browser.setAttribute("class", "pax-browser");
      browser.setAttribute("src", HOME);
      this.body.append(browser);
      this.browser = browser;
      this.onState = (msg) => this.applyState(msg.data || {});
      browser.messageManager.addMessageListener("nplus:pax:state", this.onState);
      browser.addEventListener("load", () => {
        this.poll();
        // Status element can mount after usage/last; retry while empty.
        for (const ms of [2000, 5000, 10000])
          setTimeout(() => { if (!this.state.status) this.poll(); }, ms);
      }, true);
      this.pollTimer = setInterval(() => this.poll(), 15_000);
      setTimeout(() => this.poll(), 2500);
      return browser;
    },

    poll() {
      if (!this.browser) return;
      try {
        this.browser.messageManager.loadFrameScript(dataURL(STATE_READER), false);
        this.browser.messageManager.sendAsyncMessage("nplus:pax:read", {});
      } catch { /* browser not ready yet; next poll */ }
    },

    applyState(s) {
      let changed = false;
      for (const key of ["avatar", "usage", "last", "status"]) {
        if (s[key] && s[key] !== this.state[key]) {
          this.state[key] = s[key];
          NP.prefs.set(`nplus-pax-${key}`, s[key]);
          changed = true;
        }
      }
      if (typeof s.tone === "string" && s.tone !== this.state.tone) {
        this.state.tone = s.tone;
        changed = true;
      }
      if (typeof s.busy === "boolean" && s.busy !== this.state.busy) {
        this.state.busy = s.busy;
        changed = true;
      }
      if (changed) this.render();
    },

    // In-flow mount: panel becomes a flex sibling beside the tab
    // content, so opening it shrinks the web area instead of
    // overlaying it (Chrome side-panel behavior).
    // Verified live Zen 1.28b DOM (2026-12-28): #zen-tabbox-wrapper
    // is flex-direction:row and holds #tabbrowser-tabbox, then the
    // native AI sidebar (#ai-window-splitter + #ai-window-box).
    // Anchoring after #zen-tabbox-wrapper was wrong: its parent
    // #zen-appcontent-wrapper is a column vbox, so the horizontal
    // check failed and the panel overlaid the page. Anchor INSIDE
    // #zen-tabbox-wrapper, after #tabbrowser-tabbox — and after the
    // native AI box/splitter when present, so Pax stays rightmost
    // (native AI box is left alone, never removed).
    // Only when the parent is a horizontal row (hbox / flex-row);
    // otherwise fall back to the fixed overlay in pax.css.
    mountPanel() {
      const tabbox = document.getElementById("tabbrowser-tabbox");
      if (this.panel.dataset.paxInflow === "true" && this.panel.isConnected &&
          tabbox && this.panel.parentElement === tabbox.parentElement) return;
      const anchor = tabbox || document.getElementById("appcontent");
      const parent = anchor?.parentElement;
      if (anchor && parent) {
        const cs = getComputedStyle(parent);
        const horizontal = parent.localName === "hbox" ||
          (cs.display.includes("flex") && cs.flexDirection.startsWith("row")) ||
          cs.display === "-moz-box";
        if (horizontal) {
          anchor.style.minWidth = "0"; // let the tab area actually shrink
          // rightmost: after native AI sidebar pieces if they share
          // our parent, else straight after the tabbox
          let after = anchor;
          for (const id of ["ai-window-splitter", "ai-window-box"]) {
            const el = document.getElementById(id);
            if (el && el.parentElement === parent) after = el;
          }
          after.after(this.panel);
          this.panel.dataset.paxInflow = "true";
          return;
        }
      }
      delete this.panel.dataset.paxInflow;
      document.body.append(this.panel); // fallback: fixed overlay
    },

    open() {
      if (!NP.prefs.get("nplus-pax")) return;
      this.mountPanel(); // retry in-flow mount if Zen rebuilt the DOM
      this.ensureBrowser();
      this.panel.hidden = false;
      this.panel.getBoundingClientRect(); // flush, so the spring runs
      this.panel.setAttribute("open", "true");
      this.box.setAttribute("open", "true");
      this.waking = true; // header avatar wakes up, then settles
      this.render();
      this.poll();
      this.syncPlayback();
    },

    close() {
      this.panel.removeAttribute("open");
      this.box.removeAttribute("open");
      setTimeout(() => {
        if (!this.panel.hasAttribute("open")) this.panel.hidden = true;
      }, 520);
      this.poll(); // refresh box with whatever just happened
      // panel closing: header video pauses once hidden
      setTimeout(() => this.syncPlayback(), 540);
    },

    toggle() {
      this.panel.hasAttribute("open") ? this.close() : this.open();
    },

    openInTab() {
      const url = this.browser?.currentURI?.spec || HOME;
      gBrowser.selectedTab = gBrowser.addTab(url, {
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        relatedToCurrent: true,
      });
      this.close();
    },

    // Selection bubble: copy + open + toast. No invented prefill API.
    ask(text, url, title) {
      const payload = url ? `${text}\n\n— ${title || url}\n${url}` : text;
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(payload);
      this.open();
      NP.island?.show({
        title: "کپی شد 🫪",
        subtitle: "تو چت Pax پیست کن (Ctrl+V)",
        duration: 3500,
      });
    },

    applySize(w) {
      const width = Math.min(900, Math.max(320, Number(w) || 480));
      this.panel.style.setProperty("--pax-panel-w", `${width}px`);
      return width;
    },

    // Drag the panel's left edge; width persists in nplus-pax-panel-w.
    dragResize(handle) {
      handle.addEventListener("mousedown", (e) => {
        e.preventDefault();
        this.panel.dataset.resizing = "true";
        const right = this.panel.getBoundingClientRect().right;
        const move = (ev) => this.applySize(right - ev.clientX);
        const up = () => {
          delete this.panel.dataset.resizing;
          window.removeEventListener("mousemove", move, true);
          window.removeEventListener("mouseup", up, true);
          NP.prefs.set("nplus-pax-panel-w",
            Math.round(this.panel.getBoundingClientRect().width));
        };
        window.addEventListener("mousemove", move, true);
        window.addEventListener("mouseup", up, true);
      });
    },

    destroy() {
      window.removeEventListener("keydown", this.onKey, true);
      this.offKey?.();
      this.placeObs?.disconnect();
      this.sideObs?.disconnect();
      document.removeEventListener("visibilitychange", this.onVis);
      clearInterval(this.pollTimer);
      this.themeMq?.removeEventListener?.("change", this.onTheme);
      this.browser?.messageManager.removeMessageListener("nplus:pax:state", this.onState);
      this.box?.remove();
      this.panel?.remove();
      delete NP.pax;
    },
  });
})();
