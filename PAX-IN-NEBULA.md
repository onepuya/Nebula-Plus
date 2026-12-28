# Pax in Nebula Plus 🫪

Pax (Muse, muse.ai) living inside your Zen Browser — redesigned
2026-12-28 per your direction: **browser-only, Pax Desktop dropped.**
Instead of the Gemini thing, the left sidebar always carries a dedicated
Pax box; clicking it opens a right-side glass sidebar panel with the
full chat (changed 2026-12-28: no centered popup, and no overlay —
the panel sits beside the tab and shrinks the web area, Chrome
side-panel style).

## What you got

- **Always-visible Pax box** in the tab sidebar (left by default, follows
  the sidebar if you move it right), placed **above the clock and the
  media dock**, not buried under them: exact muse.ai avatar with status
  dot (green idle, pulsing amber while Pax is working), "Pax", usage line,
  last-message preview (2 lines), and a «در حال کار…» indicator when a
  task/stream is running. Collapsed sidebar → avatar + dot only.
- **Right-side chat panel**: click the box or **Ctrl+Shift+P** (every
  Ctrl+Alt letter was taken) → a sidebar panel opens beside the tab:
  it is inserted in-flow inside `#zen-tabbox-wrapper`, after
  `#tabbrowser-tabbox` (verified live Zen 1.28b DOM 2026-12-28:
  `#zen-appcontent-wrapper` is a column vbox holding
  `#zen-tabbox-wrapper`, a flex row holding `#tabbrowser-tabbox`
  then Firefox's native AI sidebar `#ai-window-splitter` +
  `#ai-window-box`; Pax mounts after those when present, rightmost,
  mirroring the native side-panel pattern — anchoring after
  `#zen-tabbox-wrapper` itself landed in the column parent and fell
  back to overlay). Its width animates 0 → `nplus-pax-panel-w`, and
  the web content area shrinks to make room (never overlays the
  page). If that anchor is missing or not a horizontal flex row, it
  falls back to a fixed right overlay so it never breaks.
  edge (`--nplus-ease-spring`), full height with 8px margin/radius,
  default 480px wide, **transparent colorless glass** (backdrop blur +
  saturate, no solid fill) so Zen's own glass shows through, **Meem**
  font in the panel chrome (bundled in `nebula/plus/assets/fonts/`,
  system Meem wins if installed). No backdrop dimming — it's a sidebar,
  not a modal. **Full muse.ai chat, all features.** Header: avatar,
  name, usage, reload, open-in-tab, close. Drag the panel's **left
  edge** to resize (320–900px); width is remembered
  (`nplus-pax-panel-w`). Esc, the box again, or ✕ closes it. The frame
  script also best-effort injects transparent html/body background +
  Meem into the muse.ai page (guarded to html/body only so chat
  surfaces stay readable; unverified in real Zen — the page may still
  paint its own background).
- **Stays alive hidden**: the web view is created on first open and kept
  loaded, so streaming replies and running tasks finish while closed —
  and the box keeps updating from it.
- **Selection bubble**: «از Pax بپرس» copies selected text (+ title/URL),
  opens the panel, toast tells you to paste (Ctrl+V). No prefill API
  exists that we can rely on; none was invented.
- **Command palette** (Ctrl+K): "Pax (Muse)" toggles the panel.
- **Toggle**: Settings → Nebula Plus → 🧭 Sidebar & islands → Pax box
  (`nplus-pax`, default on).

## Avatar, usage, last message — how, honestly

- **Exact, animated avatar — real local MP4s**: a Muse avatar is one
  WebP still + a short MP4 per state. Pax's current (Christmas outfit,
  set 2026-12-24) files live in `nebula/plus/assets/pax/` — dark set
  `idle.mp4` (755 KB), `working.mp4` (691 KB), `making.mp4` (870 KB),
  `waking.mp4` (563 KB), `milestone.mp4` (847 KB), `still.webp`
  (1.14 MB), plus light equivalents (`idle-light.mp4` 732 KB,
  `working-light.mp4` 685 KB, `making-light.mp4` 859 KB,
  `waking-light.mp4` 547 KB, `milestone-light.mp4` 839 KB,
  `still-light.webp` 1.14 MB). **Total 9.3 MB.** The box/header avatar
  is a real muted looping `<video>` (HTML namespace, loaded via
  `chrome://sine/content/Nebula/nebula/plus/assets/pax/…`, the same
  asset path plus-orb uses) over the still poster, crossfading on
  state change: **idle** normally, **working** while busy is detected
  in the muse.ai DOM, **waking** once in the panel header on open,
  then back to idle/working. Dark/light set follows
  `prefers-color-scheme` live. Playback pauses when the sidebar is
  collapsed with the panel closed, or the window is hidden; it resumes
  when visible. `nplus-pax-anim` off (Settings → Nebula Plus →
  Sidebar & islands → "Animate Pax's avatar") = `still.webp` only.
  `making`/`milestone` are bundled for future states, not wired yet.
  Runtime extraction from the muse.ai DOM (avatar frame cached in
  `nplus-pax-avatar`) and the inline SVG mark remain **only as
  fallback** if the local assets fail to load. **These assets are
  personal** (your avatar, your mod): do not push them to the public
  repo — add `nebula/plus/assets/pax/` to `.gitignore` before any
  push. **Outfit change?** Copy the new state's MP4s from
  `~/workspace/avatars/` over the same clean names (dark:
  `*-darkmode-<state>-attempt-*.mp4`, light: `*-<state>-attempt-*.mp4`,
  idle light is the plain `*-attempt-*.mp4` sharing the idle hash;
  stills `*-darkmode.webp` / `*-1.webp`) and restart Zen. **Not yet
  run in real Zen** — first restart verifies playback + switching.
- **Usage / status / last message / busy**: same frame script (the pattern
  plus-assistant uses for Gemini), polled every 15s and on open/close.
  Values cache in `nplus-pax-usage` / `nplus-pax-status` /
  `nplus-pax-last` prefs, so the box shows last-known state before the
  panel is first opened after restart. The status line (sidebar box +
  panel header) shows muse.ai's own lightning-in-circle icon + status
  text, tone-colored (success green / warning amber / error red);
  busy pulses amber, and busy drives the avatar idle↔working switch.
- **Selectors**: usage, status, avatar and last message are **verified from the real DOM**
  (Puya inspected muse.ai, 2026-12-28): usage is
  `span[data-slot="text"]` whose text matches `NN% used` (tried first,
  older `[class*=usage/quota]` / aria-label / leaf-text fallbacks after
  it); status is `span.text-body-status` — inner `span[title]` gives the
  text (e.g. "Connected"), the icon wrapper's `text-text-success` /
  `-warning` / `-error` class gives the tone (first real-Zen run showed
  «—»: multiple copies of the element exist and the first match was not
  the live one, so all candidates are now scored — tone +2, visible +2,
  non-empty text +1 — and the best wins; retry polls at 2s/5s/10s after
  panel load cover late mounting), and busy derives from the
  status text (`working|thinking|running|busy|generating` vs
  `connected|idle|ready`) with stop/cancel-button / `[aria-busy=true]`
  as fallback; avatar extraction (fallback only) is
  `video[data-hatch-avatar-slot="current"]` (fallback
  `video[data-hatch-media-owner="avatar-layer"]`), one frame captured
  to a cached PNG; last message is the last
  `.hatch-chat-groupable-bubble` whose class includes `agent`
  (`bg-[var(--hatch-agent-bubble-bg)]`), text from its `.prose`
  (paragraphs joined; `data-hatch-markdown-streaming="true"` partials
  count, so the preview updates live while Pax writes), with
  `[data-message-author-role=assistant]` and friends as fallback.
  **All four box data points (avatar, usage, status, last message) are
  now verified from the real DOM.** Anything not found shows «—» / the
  fallback line, never fake data. **After your first real run**, if a
  field stays «—», open muse.ai, inspect that element, and adjust the
  matching selector list in `STATE_READER` — that's the one expected
  tweak. Tell Pax what you see and he'll patch it.
- No host except muse.ai is contacted; no session or credentials are
  read (only fallback avatar frame, usage text, status text/tone, last message text, busy flag);
  no telemetry. Login happens inside muse.ai with profile cookies.

## How it embeds

Top-level XUL `<browser type="content" remote="true">` — the mechanism
Zen's own web panels use, **not an iframe**, so X-Frame-Options /
frame-ancestors don't apply. Honest limits until you run it:

- If muse.ai auth refuses the panel context, log in once via the
  header's open-in-tab button (same profile/cookies), then reopen.
- Esc / Ctrl+Shift+P may not reach chrome while focus is inside the
  muse.ai page; backdrop click, the box, and ✕ always work.
- OAuth popups from muse.ai may open as normal tabs.

## Install / update on your Arch Zen

Installs through Sine: mod at `<profile>/chrome/sine-mods/Nebula`
(plus-core loads `chrome://sine/content/Nebula/js/plus/…`). The repo's
`scripts/install-dev.ps1` is Windows-only; on Arch, once:

```bash
ls ~/.zen/*/chrome/sine-mods/
mv ~/.zen/<profile>/chrome/sine-mods/Nebula ~/.zen/<profile>/chrome/sine-mods/Nebula.bak
ln -s ~/path/to/nebula-plus ~/.zen/<profile>/chrome/sine-mods/Nebula
```

Already symlinked/same folder? Just pull/copy the changed files — the
loader list in `plus-core.uc.js` picks the module up, no Sine reinstall.
**Restart Zen** (`.uc.js` loads at startup).

## Test checklist

1. Restart Zen → Pax box above clock/player, **avatar already moving**
   (local idle.mp4, no login needed) + «—» usage until first poll.
2. Click box → right panel slides in, header avatar plays **waking**
   once then settles; muse.ai loads, log in if asked.
3. Close, wait a few seconds → usage line + last message preview fill
   in (if any stays «—», see selectors note). Collapse sidebar →
   avatar pauses; expand → resumes.
4. Send Pax something long, close panel mid-stream → dot turns amber,
   «در حال کار…» shows and the box avatar switches to **working.mp4**;
   when done it crossfades back to idle. Reopen → reply finished.
5. Ctrl+Shift+P toggles; Esc and backdrop click close; drag corner →
   size sticks after restart.
6. Select text → «از Pax بپرس» → panel opens, Ctrl+V pastes + source.
7. Ctrl+K → "Pax" → toggles. Collapse sidebar → avatar + dot only.

## Files changed

- `js/plus/plus-pax.uc.js` — module: box, right panel, frame-script reader
- `nebula/plus/modules/pax.css` — box + right glass panel/spring + Meem @font-face
- `nebula/plus/plus.css` — imports pax.css
- `js/plus/plus-core.uc.js` — loader entry + pref defaults
- `js/plus/plus-bubble.uc.js` — «از Pax بپرس» button
- `js/plus/plus-palette.uc.js` — "Pax (Muse)" command
- `preferences.json` — `nplus-pax` + `nplus-pax-anim` checkboxes
- `nebula/plus/assets/pax/` — personal avatar MP4s/WebP (9.3 MB,
  gitignore before pushing; see avatar section)

Syntax-checked with `node --check`; preferences.json valid JSON.
Not run in Zen yet — first restart on your laptop is the real test.

## Remove

Turn off `nplus-pax`, or fully: delete `plus-pax.uc.js`, `pax.css`,
`nebula/plus/assets/pax/` and
revert the one-line entries in `plus.css`, `plus-core.uc.js`,
`plus-bubble.uc.js`, `plus-palette.uc.js`, `preferences.json`
(`git diff` shows them). Restart Zen.
