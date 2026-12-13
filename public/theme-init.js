// Runs before the first paint (classic script, allowed by the CSP) so the saved colour scheme is set
// before the app loads and the page does not flash the wrong theme. Keep the colours in sync with
// THEME_PAPER in src/core/theme.js (a unit test checks this).
(function () {
  try {
    var paper = { light: '#f5f7fa', dark: '#121620', sepia: '#f1e8d4', contrast: '#ffffff' };
    var saved = JSON.parse(localStorage.getItem('speedr.settings.v1') || '{}').theme;
    var root = document.documentElement;
    var chosen = paper[saved] ? saved : null;
    if (chosen) root.setAttribute('data-theme', chosen);
    var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var shown = chosen || (dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', paper[shown]);
  } catch { /* private mode or damaged storage: the app falls back to the device setting */ }
})();
