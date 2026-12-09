import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isVisibleChangelogEntry } from './schema-changes.mjs';

const ROOT = process.cwd();
const SITE = resolve(ROOT, 'site');
const ASSETS = resolve(SITE, 'assets');
const BASE_PATH = (process.env.PAGES_BASE_PATH ?? '/restaurant-api-docs').replace(/\/+$/, '');
const ENVIRONMENTS = ['testing', 'production'];
const BUILT_IN_SCALARS = new Set(['String', 'Boolean', 'Int', 'Float', 'ID']);

const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const sharedStyle = `
@property --ink { syntax: "<color>"; inherits: true; initial-value: #101828; }
@property --muted { syntax: "<color>"; inherits: true; initial-value: #667085; }
@property --navy { syntax: "<color>"; inherits: true; initial-value: #081a33; }
@property --surface { syntax: "<color>"; inherits: true; initial-value: #ffffff; }
@property --canvas { syntax: "<color>"; inherits: true; initial-value: #f7f9fc; }
@property --line { syntax: "<color>"; inherits: true; initial-value: #e4e9f0; }
@property --code { syntax: "<color>"; inherits: true; initial-value: #0b1628; }
@property --soft-blue { syntax: "<color>"; inherits: true; initial-value: #edf8ff; }
:root {
  color-scheme: light;
  --brand: #12bbff;
  --brand-blue: #0056d2;
  --brand-cyan: #00b4d8;
  --ink: #101828;
  --muted: #667085;
  --navy: #081a33;
  --surface: #ffffff;
  --canvas: #f7f9fc;
  --line: #e4e9f0;
  --code: #0b1628;
  --soft-blue: #edf8ff;
  --shadow: 0 16px 40px rgba(16, 24, 40, .08);
  --radius: 14px;
  --font: Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
[data-theme="dark"] {
  color-scheme: dark;
  --ink: #edf4ff;
  --muted: #aab7ca;
  --navy: #050d1a;
  --surface: #101d30;
  --canvas: #091425;
  --line: #263752;
  --code: #060d18;
  --soft-blue: #102a42;
  --shadow: 0 18px 44px rgba(0, 0, 0, .25);
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; transition: --ink 240ms ease-in-out, --muted 240ms ease-in-out, --navy 240ms ease-in-out, --surface 240ms ease-in-out, --canvas 240ms ease-in-out, --line 240ms ease-in-out, --code 240ms ease-in-out, --soft-blue 240ms ease-in-out; }
body { margin: 0; background: var(--canvas); color: var(--ink); font-family: var(--font); -webkit-font-smoothing: antialiased; }
a { color: inherit; }
.site-header { position: sticky; top: 0; z-index: 40; height: 72px; border-bottom: 1px solid var(--line); background: color-mix(in srgb, var(--surface) 92%, transparent); backdrop-filter: blur(16px); }
.nav-wrap { max-width: 1180px; height: 100%; margin: auto; padding: 0 24px; display: flex; align-items: center; gap: 28px; }
.brand { display: flex; align-items: center; flex: 0 0 auto; text-decoration: none; }
.brand img { width: 190px; height: auto; display: block; }
.nav-links { display: flex; align-items: center; gap: 4px; }
.nav-links a { padding: 9px 10px; border-radius: 8px; color: var(--muted); font-size: 14px; font-weight: 650; text-decoration: none; }
.nav-links a:hover, .nav-links a.active { color: var(--ink); background: var(--soft-blue); }
.nav-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.icon-button { height: 38px; border: 1px solid var(--line); border-radius: 9px; background: var(--surface); color: var(--ink); }
.icon-button { width: 38px; display: inline-grid; place-items: center; cursor: pointer; transition: transform .18s ease, border-color .18s ease, background-color .18s ease; }
.icon-button:hover { transform: translateY(-2px); border-color: #8edaff; background: var(--soft-blue); }
.env-switcher { position: relative; }
.env-trigger { min-width: 148px; height: 42px; display: inline-flex; align-items: center; gap: 9px; padding: 5px 11px 5px 7px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--ink); box-shadow: 0 3px 12px rgba(8, 26, 51, .08); font: inherit; text-align: left; cursor: pointer; transition: transform .18s ease, border-color .2s ease, background-color .2s ease, box-shadow .2s ease; }
.env-trigger:hover,.env-switcher[data-open="true"] .env-trigger { transform: translateY(-1px); border-color: color-mix(in srgb, var(--brand-blue) 38%, var(--line)); background: var(--soft-blue); box-shadow: 0 6px 16px rgba(8, 26, 51, .12); }
.env-trigger:focus-visible { border-color: var(--brand-blue); outline: 3px solid color-mix(in srgb, var(--brand) 36%, transparent); outline-offset: 2px; }
.env-control-icon { width: 28px; height: 28px; display: grid; flex: 0 0 auto; place-items: center; border-radius: 9px; background: var(--soft-blue); color: var(--brand-blue); }
.env-control-icon svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; }
.env-trigger-name { font-size: 13px; font-weight: 750; }
.env-chevron { width: 14px; height: 14px; margin-left: auto; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; transition: transform .18s ease; }
.env-switcher[data-open="true"] .env-chevron { transform: rotate(180deg); }
.env-menu { position: absolute; z-index: 60; top: calc(100% + 9px); right: 0; width: 264px; padding: 8px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); box-shadow: 0 16px 40px rgba(8, 26, 51, .20); color: var(--ink); }
.env-menu[hidden] { display: none; }
.env-menu:not([hidden]) { animation: env-menu-enter .16s cubic-bezier(.2,.7,.2,1) both; }
.env-menu-heading { padding: 8px 10px 9px; color: var(--muted); font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.env-option { width: 100%; min-height: 58px; display: grid; grid-template-columns: 32px minmax(0,1fr) auto 18px; align-items: center; gap: 9px; padding: 8px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--ink); text-align: left; cursor: pointer; transition: background-color .16s ease, border-color .16s ease; }
.env-option:hover,.env-option:focus-visible { border-color: var(--line); outline: 0; background: var(--soft-blue); }
.env-option[aria-selected="true"] { border-color: color-mix(in srgb, var(--brand-blue) 20%, var(--line)); background: color-mix(in srgb, var(--soft-blue) 72%, var(--surface)); }
.env-option-mark { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 9px; background: var(--soft-blue); color: var(--brand-blue); font-size: 12px; font-weight: 850; }
.env-option[data-environment="production"] .env-option-mark { background: color-mix(in srgb, #1cc88a 14%, var(--surface)); color: #138458; }
[data-theme="dark"] .env-option[data-environment="production"] .env-option-mark { color: #55d7a2; }
.env-option-copy { min-width: 0; display: grid; gap: 3px; }
.env-option-copy strong { font-size: 13px; line-height: 1.2; }
.env-option-copy small { color: var(--muted); font-size: 11px; line-height: 1.2; }
.env-option-badge { padding: 4px 5px; border-radius: 5px; background: var(--soft-blue); color: var(--muted); font-size: 9px; font-weight: 850; letter-spacing: .06em; }
.env-option-check { width: 16px; height: 16px; color: var(--brand-blue); opacity: 0; }
.env-option-check svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.env-option[aria-selected="true"] .env-option-check { opacity: 1; }
.icon-button:focus-visible, .button:focus-visible, a:focus-visible { outline: 3px solid color-mix(in srgb, var(--brand) 48%, transparent); outline-offset: 3px; }
.theme-toggle { position: relative; overflow: hidden; }
.theme-icon { position: absolute; width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; transition: opacity .22s ease-in-out, transform .22s ease-in-out; }
.theme-icon-moon { opacity: 0; transform: rotate(-90deg) scale(.65); }
[data-theme="dark"] .theme-icon-sun { opacity: 0; transform: rotate(90deg) scale(.65); }
[data-theme="dark"] .theme-icon-moon { opacity: 1; transform: rotate(0) scale(1); }
.menu-button { display: none; }
.layout { min-height: calc(100vh - 72px); }
.container { max-width: 1180px; margin: 0 auto; padding: 64px 24px; }
.hero { position: relative; isolation: isolate; overflow: hidden; padding: 80px 24px 72px; border-bottom: 1px solid var(--line); background:
  radial-gradient(circle at 82% 18%, rgba(18, 187, 255, .11), transparent 24rem),
  linear-gradient(180deg, var(--surface), var(--canvas)); }
.hero::before, .hero::after { position: absolute; z-index: -1; width: 300px; aspect-ratio: 1; border-radius: 50%; content: ""; pointer-events: none; filter: blur(2px); }
.hero::before { top: -150px; right: 12%; background: radial-gradient(circle, rgba(18, 187, 255, .16), rgba(18, 187, 255, 0) 68%); animation: ambient-drift 14s ease-in-out infinite alternate; }
.hero::after { right: 34%; bottom: -240px; width: 380px; background: radial-gradient(circle, rgba(0, 180, 216, .10), rgba(0, 180, 216, 0) 68%); animation: ambient-drift 18s ease-in-out -5s infinite alternate-reverse; }
.hero-inner { max-width: 1180px; margin: auto; display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(280px, .75fr); align-items: center; gap: 56px; animation: rise-in .7s both; }
.eyebrow { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 18px; color: #087da9; font-size: 12px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
[data-theme="dark"] .eyebrow { color: #67cdf5; }
.eyebrow-dot { width: 8px; height: 8px; border-radius: 50%; background: #1cc88a; box-shadow: 0 0 0 4px rgba(28,200,138,.12); animation: status-pulse 2.4s ease-out infinite; }
h1, h2, h3 { letter-spacing: -.03em; }
h1 { max-width: 760px; margin: 0; font-size: clamp(44px, 7vw, 72px); line-height: .98; }
.hero h1 span { color: #087da9; }
.hero-copy { max-width: 620px; margin: 24px 0 28px; color: var(--muted); font-size: 18px; line-height: 1.75; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.button { min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 0 16px; border: 1px solid var(--line); border-radius: 9px; background: var(--surface); color: var(--ink); font-size: 14px; font-weight: 750; text-decoration: none; transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease; }
.button:hover { transform: translateY(-2px); border-color: #8edaff; box-shadow: 0 10px 24px rgba(16, 24, 40, .10); }
.button-primary { border-color: transparent; background: linear-gradient(135deg, var(--brand-blue), var(--brand-cyan)); color: white; box-shadow: 0 10px 24px rgba(0,86,210,.16); }
.button-primary:hover { border-color: transparent; box-shadow: 0 14px 30px rgba(0,86,210,.26); }
.environment-panel { padding: 22px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow); animation: rise-in .7s .12s both; }
.environment-panel-label { color: var(--muted); font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: .09em; }
.environment-row { margin-top: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.environment-option { min-height: 86px; padding: 14px; border: 1px solid var(--line); border-radius: 10px; text-decoration: none; transition: transform .18s ease, border-color .18s ease, background-color .18s ease; }
.environment-option:hover { transform: translateY(-3px); border-color: #8edaff; background: var(--soft-blue); }
.environment-option strong { display: block; margin: 6px 0 4px; }
.environment-option span { color: var(--muted); font-size: 12px; }
.status { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #1cc88a; box-shadow: 0 0 0 4px rgba(28,200,138,.12); }
.section { padding: 72px 24px; }
.section-inner { max-width: 1180px; margin: auto; }
.section-heading { display: flex; align-items: end; justify-content: space-between; gap: 24px; margin-bottom: 24px; }
.section-heading h2 { margin: 0; font-size: 32px; }
.section-heading p { max-width: 520px; margin: 8px 0 0; color: var(--muted); }
.quick-grid, .cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
.quick-card, .card, .entry { border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); }
.quick-card { min-height: 150px; padding: 18px; text-decoration: none; transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease; }
.quick-card:hover, .card:hover { transform: translateY(-2px); border-color: #8edaff; box-shadow: var(--shadow); }
.quick-card .icon { width: 36px; height: 36px; display: grid; place-items: center; border-radius: 9px; background: var(--soft-blue); color: #087da9; font-weight: 800; }
.quick-card h3 { margin: 16px 0 6px; font-size: 15px; }
.quick-card p { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.55; }
.cards { grid-template-columns: repeat(2, 1fr); }
.card { display: block; padding: 22px; text-decoration: none; }
.card h2, .card h3 { margin: 8px 0; }
.card p { color: var(--muted); line-height: 1.65; }
.muted { color: var(--muted); line-height: 1.7; }
.code-example { display: grid; grid-template-columns: .8fr 1.2fr; align-items: stretch; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; background: var(--surface); }
.code-copy { padding: 34px; }
.code-copy h2 { margin: 0 0 12px; font-size: 28px; }
.code-block { position: relative; margin: 0; padding: 28px; overflow: auto; background: var(--code); color: #d9e7f7; font: 13px/1.75 "SFMono-Regular", Consolas, monospace; }
.code-block code { border-radius: 0; background: transparent; color: inherit; padding: 0; }
.code-keyword { color: #66c7ff; }
.code-value { color: #72dfbe; }
.entry { margin: 12px 0; padding: 20px; }
.entry h2 { margin: 8px 0 6px; font-size: 18px; }
.badge { display: inline-flex; align-items: center; height: 24px; margin-right: 6px; padding: 0 8px; border-radius: 999px; background: #e7f6ff; color: #086c96; font-size: 11px; font-weight: 800; }
.badge.breaking { background: #ffe8e8; color: #a51d27; }
.badge.updated { background: #fff0cf; color: #79500a; }
pre { white-space: pre-wrap; }
code { border-radius: 5px; background: var(--soft-blue); padding: 2px 5px; }
.page-layout { max-width: 1180px; min-height: 620px; margin: auto; display: grid; grid-template-columns: 220px minmax(0, 720px) 180px; gap: 36px; padding: 48px 24px 72px; }
.sidebar, .toc { position: sticky; top: 96px; align-self: start; }
.sidebar-title { color: var(--muted); font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: .1em; }
.sidebar a, .toc a { display: block; padding: 7px 10px; border-left: 2px solid transparent; color: var(--muted); font-size: 13px; text-decoration: none; }
.sidebar a.active, .sidebar a:hover, .toc a:hover { border-left-color: var(--brand); color: var(--ink); }
.page-content { min-width: 0; }
.page-content h1 { max-width: none; font-size: clamp(38px, 6vw, 56px); }
.page-content h2 { margin-top: 44px; font-size: 26px; }
.page-content h3 { font-size: 18px; }
.page-content p, .page-content li { color: var(--muted); line-height: 1.75; }
.page-content pre { padding: 18px; border-radius: 12px; background: var(--code); color: #d9e7f7; overflow: auto; }
.page-content pre code { background: transparent; color: inherit; padding: 0; }
.breadcrumb { margin-bottom: 18px; color: var(--muted); font-size: 13px; }
.breadcrumb a { text-decoration: none; }
.prev-next { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 48px; }
.prev-next a { padding: 16px; border: 1px solid var(--line); border-radius: 10px; color: var(--muted); text-decoration: none; }
.prev-next a:last-child { text-align: right; }
.site-footer { border-top: 1px solid var(--line); background: var(--surface); }
.footer-inner { max-width: 1180px; margin: auto; padding: 36px 24px; display: flex; align-items: center; justify-content: space-between; color: var(--muted); font-size: 13px; }
.footer-inner img { width: 150px; }
.footer-inner a { text-decoration: none; }
.schema-catalog { margin: 32px 0 48px; }
.schema-catalog-environment, .schema-catalog-group, .schema-catalog-type { border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
.schema-catalog-environment { margin: 14px 0; overflow: hidden; }
.schema-catalog-environment > summary { padding: 16px 18px; font-size: 16px; font-weight: 800; }
.schema-catalog-group { margin: 10px 14px; padding: 0 14px; }
.schema-catalog-group > summary { padding: 12px 0; color: var(--ink); font-weight: 750; }
.schema-catalog-items { display: grid; gap: 7px; margin: 0; padding: 0 0 12px; list-style: none; }
.schema-catalog-item { padding: 9px 11px; border: 1px solid var(--line); border-radius: 8px; background: var(--canvas); }
.schema-catalog-type { padding: 10px 12px; }
.schema-catalog-type > summary { color: var(--ink); font-weight: 700; }
.schema-catalog-type .schema-catalog-items { margin-top: 10px; }
.schema-catalog-description { margin: 6px 0 0; font-size: 12px; }
.schema-catalog summary { cursor: pointer; }
.schema-catalog summary:focus-visible { outline: 3px solid color-mix(in srgb, var(--brand) 48%, transparent); outline-offset: 2px; }
.schema-catalog-nested-groups { padding-bottom: 8px; }
.schema-catalog-nested-groups .schema-catalog-group { margin: 0 0 10px; }
@keyframes rise-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
@keyframes env-menu-enter { from { opacity: 0; transform: translateY(-5px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes ambient-drift { from { transform: translate3d(-18px, 0, 0) scale(.96); } to { transform: translate3d(22px, 20px, 0) scale(1.06); } }
@keyframes status-pulse { 0%, 100% { box-shadow: 0 0 0 4px rgba(28,200,138,.12); } 50% { box-shadow: 0 0 0 7px rgba(28,200,138,.04); } }
.motion-ready .reveal { opacity: 0; transform: translateY(18px); transition: opacity .55s ease, transform .55s cubic-bezier(.2,.7,.2,1); transition-delay: var(--reveal-delay, 0ms); }
.motion-ready .reveal.is-visible { opacity: 1; transform: translateY(0); }
.quick-card:focus-visible, .environment-option:focus-visible { outline: 3px solid color-mix(in srgb, var(--brand) 48%, transparent); outline-offset: 3px; }
.nav-links a, .sidebar a, .toc a { transition: color .16s ease, background-color .16s ease, border-color .16s ease; }
@media (max-width: 980px) {
  .nav-links { display: none; position: absolute; top: 71px; left: 0; right: 0; padding: 12px 24px 18px; border-bottom: 1px solid var(--line); background: var(--surface); }
  .nav-links.open { display: grid; }
  .menu-button { display: inline-grid; }
  .hero-inner { grid-template-columns: 1fr; }
  .environment-panel { max-width: 520px; }
  .quick-grid { grid-template-columns: repeat(3, 1fr); }
  .page-layout { grid-template-columns: 190px minmax(0, 1fr); }
  .toc { display: none; }
}
@media (max-width: 680px) {
  .site-header { height: 64px; }
  .nav-wrap { height: 64px; padding: 0 16px; gap: 8px; }
  .brand img { width: 145px; }
  .env-trigger { min-width: 102px; height: 38px; padding: 4px 9px; gap: 0; border-radius: 11px; }
  .env-control-icon { display: none; }
  .env-trigger-name { font-size: 12px; }
  .env-chevron { width: 13px; height: 13px; }
  .env-menu { width: min(264px, calc(100vw - 24px)); }
  .hero { padding: 56px 20px; }
  .hero::before { right: -120px; }
  .hero::after { right: 5%; }
  h1 { font-size: 44px; }
  .hero-copy { font-size: 16px; }
  .environment-row, .cards, .code-example { grid-template-columns: 1fr; }
  .quick-grid { grid-template-columns: repeat(2, 1fr); }
  .section { padding: 48px 20px; }
  .section-heading { align-items: start; flex-direction: column; }
  .page-layout { display: block; padding: 36px 20px 56px; }
  .sidebar { position: static; display: grid; grid-template-columns: 1fr 1fr; margin-bottom: 28px; }
  .sidebar-title { grid-column: 1 / -1; }
  .footer-inner { align-items: flex-start; flex-direction: column; gap: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto !important; animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
  html { transition: none !important; }
}
`;

const appScript = `
(() => {
  const root = document.documentElement;
  const saved = localStorage.getItem('softwave-theme');
  if (saved) root.dataset.theme = saved;
  const themeToggle = document.querySelector('[data-theme-toggle]');
  const updateThemeToggle = () => {
    const isDark = root.dataset.theme === 'dark';
    themeToggle?.setAttribute('aria-label', \`Switch to \${isDark ? 'light' : 'dark'} theme\`);
    themeToggle?.setAttribute('aria-pressed', String(isDark));
  };
  updateThemeToggle();
  themeToggle?.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    localStorage.setItem('softwave-theme', theme);
    updateThemeToggle();
  });
  const envSwitchers = [...document.querySelectorAll('[data-env-switcher]')];
  const setEnvironmentMenu = (switcher, open) => {
    const trigger = switcher.querySelector('[data-env-trigger]');
    const menu = switcher.querySelector('[data-env-menu]');
    switcher.dataset.open = String(open);
    trigger.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
  };
  const focusEnvironmentOption = (switcher, index) => {
    const options = [...switcher.querySelectorAll('[data-env-option]')];
    options[(index + options.length) % options.length]?.focus();
  };
  envSwitchers.forEach((switcher) => {
    const trigger = switcher.querySelector('[data-env-trigger]');
    const menu = switcher.querySelector('[data-env-menu]');
    const options = [...switcher.querySelectorAll('[data-env-option]')];
    trigger.addEventListener('click', () => setEnvironmentMenu(switcher, switcher.dataset.open !== 'true'));
    trigger.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      setEnvironmentMenu(switcher, true);
      const selectedIndex = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');
      focusEnvironmentOption(switcher, selectedIndex < 0 ? 0 : selectedIndex);
    });
    menu.addEventListener('keydown', (event) => {
      const currentIndex = options.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        focusEnvironmentOption(switcher, currentIndex + (event.key === 'ArrowDown' ? 1 : -1));
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        focusEnvironmentOption(switcher, event.key === 'Home' ? 0 : options.length - 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setEnvironmentMenu(switcher, false);
        trigger.focus();
      }
    });
    menu.addEventListener('click', (event) => {
      const option = event.target.closest('[data-env-option]');
      if (!option) return;
      setEnvironmentMenu(switcher, false);
      if (option.getAttribute('aria-selected') !== 'true') window.location.href = option.dataset.envHref;
    });
    switcher.addEventListener('focusout', (event) => {
      if (!switcher.contains(event.relatedTarget)) setEnvironmentMenu(switcher, false);
    });
  });
  const navGroups = [...document.querySelectorAll('#nav .nav-group')];
  const operationsNav = navGroups.find((group) => group.querySelector('.nav-group-title')?.textContent.trim() === 'Operations');
  const typesNav = navGroups.find((group) => group.querySelector('.nav-group-title')?.textContent.trim() === 'Types');
  const addNavCount = (element, count) => {
    if (!element) return;
    const badge = document.createElement('span');
    badge.className = 'api-nav-count';
    badge.textContent = String(count);
    element.append(badge);
  };
  const operationLinks = [...(operationsNav?.querySelectorAll('.nav-group-section-items a') ?? [])];
  const typeLinks = [...(typesNav?.querySelectorAll('a[href^="#definition-"]') ?? [])];
  addNavCount(operationsNav?.querySelector('.nav-group-title'), operationLinks.length);
  addNavCount(typesNav?.querySelector('.nav-group-title'), typeLinks.length);
  operationsNav?.querySelectorAll('.nav-group-section').forEach((section) => {
    const title = section.querySelector('.nav-group-section-title');
    addNavCount(title, section.querySelectorAll('.nav-group-section-items a').length);
  });
  const operationLabels = { query: 'Query', mutation: 'Mutation', subscription: 'Subscription' };
  document.querySelectorAll('#docs .operation').forEach((operation) => {
    const className = [...operation.classList].find((name) => name.startsWith('operation-'));
    const kind = className?.slice('operation-'.length);
    const heading = operation.querySelector('.operation-heading');
    if (!operationLabels[kind] || !heading) return;
    operation.dataset.operationKind = kind;
    heading.dataset.operationKind = kind;
    const badge = document.createElement('span');
    badge.className = 'api-kind-badge';
    badge.textContent = operationLabels[kind];
    heading.append(badge);
  });
  const typeMetadata = {
    object: { label: 'Object', plural: 'Objects' },
    'input-object': { label: 'Input', plural: 'Inputs' },
    enum: { label: 'Enum', plural: 'Enums' },
    scalar: { label: 'Scalar', plural: 'Scalars' },
    union: { label: 'Union', plural: 'Unions' },
    interface: { label: 'Interface', plural: 'Interfaces' },
    other: { label: 'Other', plural: 'Other' },
  };
  const typeCounts = new Map();
  typeLinks.forEach((link) => {
    const definition = document.getElementById(link.getAttribute('href').slice(1));
    const className = [...(definition?.classList ?? [])].find((name) => name.startsWith('definition-') && name !== 'definition');
    const kind = className?.slice('definition-'.length) ?? 'other';
    const normalizedKind = typeMetadata[kind] ? kind : 'other';
    const metadata = typeMetadata[normalizedKind];
    const item = link.closest('li');
    if (item) item.dataset.typeKind = normalizedKind;
    if (!definition) return;
    definition.dataset.typeKind = normalizedKind;
    const heading = definition.querySelector('.definition-heading');
    if (heading) {
      heading.dataset.typeKind = normalizedKind;
      const badge = document.createElement('span');
      badge.className = 'api-kind-badge';
      badge.textContent = metadata.label;
      heading.append(badge);
    }
    typeCounts.set(normalizedKind, (typeCounts.get(normalizedKind) ?? 0) + 1);
  });
  if (typesNav && typeLinks.length) {
    const typeList = typesNav.querySelector('.nav-group-items');
    const filters = document.createElement('div');
    filters.className = 'type-kind-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Filter types by GraphQL kind');
    if (typeList && !typeList.id) typeList.id = 'api-type-navigation';
    const filterOptions = [
      { kind: 'all', label: 'All', count: typeLinks.length },
      ...Object.entries(typeMetadata)
        .filter(([kind]) => (typeCounts.get(kind) ?? 0) > 0)
        .map(([kind, metadata]) => ({ kind, label: metadata.plural, count: typeCounts.get(kind) })),
    ];
    filterOptions.forEach(({ kind, label, count }, index) => {
      const button = document.createElement('button');
      button.className = 'type-kind-filter';
      button.type = 'button';
      button.dataset.typeKindFilter = kind;
      button.setAttribute('aria-pressed', String(index === 0));
      button.setAttribute('aria-controls', typeList?.id ?? 'api-type-navigation');
      const labelNode = document.createElement('span');
      labelNode.textContent = label;
      const countNode = document.createElement('span');
      countNode.className = 'type-kind-filter-count';
      countNode.textContent = String(count);
      button.append(labelNode, countNode);
      button.addEventListener('click', () => {
        filters.querySelectorAll('.type-kind-filter').forEach((filter) => {
          filter.setAttribute('aria-pressed', String(filter === button));
        });
        typeList?.querySelectorAll('li[data-type-kind]').forEach((item) => {
          item.hidden = kind !== 'all' && item.dataset.typeKind !== kind;
        });
      });
      filters.append(button);
    });
    typeList?.before(filters);
  }
  const nav = document.querySelector('#nav');
  const typeFilters = typesNav?.querySelector('.type-kind-filters');
  const navListAnimations = new WeakMap();
  const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const setListHidden = (list, hidden, animate = true) => {
    if (!list) return;
    const previousAnimation = navListAnimations.get(list);
    const wasHidden = list.hidden;
    const startHeight = wasHidden ? 0 : list.getBoundingClientRect().height;
    const startOpacity = wasHidden ? 0 : Number.parseFloat(getComputedStyle(list).opacity);
    previousAnimation?.cancel();
    if (!animate || prefersReducedMotion() || typeof list.animate !== 'function') {
      list.hidden = hidden;
      list.style.removeProperty('overflow');
      return;
    }
    list.hidden = false;
    const endHeight = hidden ? 0 : list.scrollHeight;
    if ((hidden && startHeight === 0) || (!hidden && startHeight === endHeight)) {
      list.hidden = hidden;
      list.style.removeProperty('overflow');
      return;
    }
    list.style.overflow = 'hidden';
    const animation = list.animate([
      { height: startHeight + 'px', opacity: Number.isFinite(startOpacity) ? startOpacity : 1 },
      { height: endHeight + 'px', opacity: hidden ? 0 : 1 },
    ], {
      duration: Math.min(280, Math.max(150, Math.max(startHeight, endHeight) * 0.06)),
      easing: 'cubic-bezier(.22,.68,0,1)',
    });
    navListAnimations.set(list, animation);
    animation.onfinish = () => {
      if (navListAnimations.get(list) !== animation) return;
      list.hidden = hidden;
      list.style.removeProperty('overflow');
      navListAnimations.delete(list);
    };
  };
  const setGroupCollapsed = (group, collapsed, animate = true) => {
    group.dataset.collapsed = String(collapsed);
    const list = group.querySelector(':scope > .nav-group-items');
    const filters = group.querySelector(':scope > .type-kind-filters');
    const toggle = group.querySelector('[data-nav-group-toggle]');
    setListHidden(list, collapsed, animate);
    setListHidden(filters, collapsed, animate);
    toggle?.setAttribute('aria-expanded', String(!collapsed));
    toggle?.setAttribute('aria-label', (collapsed ? 'Expand ' : 'Collapse ') + group.dataset.navLabel);
  };
  const setSectionCollapsed = (section, collapsed, animate = true) => {
    section.dataset.collapsed = String(collapsed);
    const list = section.querySelector(':scope > .nav-group-section-items');
    const toggle = section.querySelector('[data-nav-section-toggle]');
    setListHidden(list, collapsed, animate);
    toggle?.setAttribute('aria-expanded', String(!collapsed));
    toggle?.setAttribute('aria-label', (collapsed ? 'Expand ' : 'Collapse ') + section.querySelector('.nav-group-section-title a')?.textContent.trim());
  };
  navGroups.forEach((group, index) => {
    const title = group.querySelector('.nav-group-title');
    const label = title.firstChild?.textContent.trim() || title.textContent.trim();
    const count = title.querySelector('.api-nav-count');
    const list = group.querySelector(':scope > .nav-group-items');
    if (!list.id) list.id = 'api-nav-group-' + index;
    group.dataset.navLabel = label;
    const toggle = document.createElement('button');
    toggle.className = 'nav-collapse-toggle';
    toggle.type = 'button';
    toggle.dataset.navGroupToggle = '';
    toggle.setAttribute('aria-controls', list.id);
    const labelNode = document.createElement('span');
    labelNode.className = 'nav-collapse-label';
    labelNode.textContent = label;
    const icon = document.createElement('span');
    icon.className = 'nav-collapse-icon';
    icon.setAttribute('aria-hidden', 'true');
    toggle.append(labelNode);
    if (count) toggle.append(count);
    toggle.append(icon);
    title.replaceChildren(toggle);
    toggle.addEventListener('click', () => setGroupCollapsed(group, group.dataset.collapsed !== 'true'));
    setGroupCollapsed(group, group.dataset.navLabel !== 'Introduction', false);
  });
  operationsNav?.querySelectorAll('.nav-group-section').forEach((section, index) => {
    const title = section.querySelector('.nav-group-section-title');
    const list = section.querySelector(':scope > .nav-group-section-items');
    const count = title.querySelector('.api-nav-count');
    if (!list.id) list.id = 'api-nav-section-' + index;
    const toggle = document.createElement('button');
    toggle.className = 'nav-section-toggle';
    toggle.type = 'button';
    toggle.dataset.navSectionToggle = '';
    toggle.setAttribute('aria-controls', list.id);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Expand ' + title.querySelector('a')?.textContent.trim());
    const icon = document.createElement('span');
    icon.className = 'nav-collapse-icon';
    icon.setAttribute('aria-hidden', 'true');
    title.append(toggle);
    toggle.append(icon);
    toggle.addEventListener('click', () => setSectionCollapsed(section, section.dataset.collapsed !== 'true'));
    setSectionCollapsed(section, true, false);
  });
  const searchControl = document.createElement('div');
  searchControl.className = 'api-nav-search';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.placeholder = 'Search operations and types';
  searchInput.setAttribute('aria-label', 'Search API operations and types');
  searchInput.setAttribute('aria-controls', 'nav');
  const searchStatus = document.createElement('div');
  searchStatus.className = 'api-nav-search-status';
  searchStatus.setAttribute('role', 'status');
  searchControl.append(searchInput, searchStatus);
  if (nav) nav.insertBefore(searchControl, nav.firstChild);
  const resetTypeFilter = () => {
    const allFilter = typeFilters?.querySelector('[data-type-kind-filter="all"]');
    if (allFilter?.getAttribute('aria-pressed') !== 'true') allFilter?.click();
  };
  let lastExpandedSection = null;
  let hasUserScrolled = window.scrollY > 0 || Boolean(location.hash);
  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim().toLocaleLowerCase();
    if (!query) {
      navGroups.forEach((group) => {
        group.querySelectorAll('.nav-group-items li').forEach((item) => { item.hidden = false; });
        group.querySelectorAll('.nav-group-section').forEach((section) => {
          section.hidden = false;
          setSectionCollapsed(section, true);
        });
        setGroupCollapsed(group, group.dataset.navLabel !== 'Introduction');
      });
      if (typeFilters) typeFilters.hidden = true;
      resetTypeFilter();
      searchStatus.textContent = '';
      lastExpandedSection = null;
      if (hasUserScrolled) requestAnimationFrame(applyCurrentSection);
      return;
    }
    resetTypeFilter();
    if (typeFilters) typeFilters.hidden = true;
    let totalMatches = 0;
    navGroups.forEach((group) => {
      let groupMatches = 0;
      if (group === operationsNav) {
        group.querySelectorAll('.nav-group-section').forEach((section) => {
          let sectionMatches = 0;
          section.hidden = false;
          section.querySelectorAll('.nav-group-section-items > li').forEach((item) => {
            const matches = item.querySelector('a')?.textContent.toLocaleLowerCase().includes(query) ?? false;
            item.hidden = !matches;
            if (matches) sectionMatches += 1;
          });
          section.hidden = sectionMatches === 0;
          setSectionCollapsed(section, sectionMatches === 0);
          groupMatches += sectionMatches;
        });
      } else {
        group.querySelectorAll(':scope > .nav-group-items > li').forEach((item) => {
          const matches = item.querySelector('a')?.textContent.toLocaleLowerCase().includes(query) ?? false;
          item.hidden = !matches;
          if (matches) groupMatches += 1;
        });
      }
      totalMatches += groupMatches;
      setGroupCollapsed(group, groupMatches === 0);
      if (group === typesNav && typeFilters) typeFilters.hidden = true;
    });
    searchStatus.textContent = totalMatches ? totalMatches + ' matching entries' : 'No matching operations or types';
  });
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && searchInput.value) {
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input'));
    }
  });
  const navLinkByHref = new Map(nav ? [...nav.querySelectorAll('a[href^="#"]')].map((link) => [link.getAttribute('href'), link]) : []);
  const contentSections = nav ? [...document.querySelectorAll('#introduction, #docs .operation, #docs .definition')] : [];
  const expandForSection = (section) => {
    if (searchInput.value.trim()) return;
    const link = navLinkByHref.get('#' + section.id);
    if (!link) return;
    const group = link.closest('.nav-group');
    const sectionGroup = link.closest('.nav-group-section');
    const typeItem = link.closest('li');
    if (lastExpandedSection === section) return;
    lastExpandedSection = section;
    navGroups.forEach((candidate) => setGroupCollapsed(candidate, candidate !== group));
    operationsNav?.querySelectorAll('.nav-group-section').forEach((candidate) => {
      setSectionCollapsed(candidate, candidate !== sectionGroup);
    });
    if (group === typesNav) {
      const typeVisible = !typeItem?.hidden
        && typeFilters?.querySelector('[aria-pressed="true"]')?.dataset.typeKindFilter === 'all';
      if (!typeVisible) resetTypeFilter();
    }
    nav.querySelectorAll('a.api-nav-selected').forEach((candidate) => candidate.classList.remove('api-nav-selected'));
    link.classList.add('api-nav-selected');
  };
  const visibleSections = new Set();
  const applyCurrentSection = () => {
    if (!hasUserScrolled || searchInput.value.trim()) return;
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const activeSection = atBottom
      ? contentSections[contentSections.length - 1]
      : [...visibleSections].sort((left, right) => left.getBoundingClientRect().top - right.getBoundingClientRect().top)[0];
    if (activeSection) expandForSection(activeSection);
  };
  if ('IntersectionObserver' in window && contentSections.length) {
    const activeSectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visibleSections.add(entry.target);
        else visibleSections.delete(entry.target);
      });
      applyCurrentSection();
    }, { rootMargin: '-145px 0px -72% 0px', threshold: 0 });
    contentSections.forEach((section) => activeSectionObserver.observe(section));
    window.addEventListener('scroll', () => {
      hasUserScrolled = true;
      applyCurrentSection();
    }, { passive: true });
    window.addEventListener('hashchange', () => {
      hasUserScrolled = true;
      applyCurrentSection();
    });
  }
  const menuToggle = document.querySelector('[data-menu-toggle]');
  const navLinks = document.querySelector('[data-nav-links]');
  menuToggle?.addEventListener('click', () => {
    const isOpen = navLinks?.classList.toggle('open') ?? false;
    menuToggle.setAttribute('aria-expanded', String(isOpen));
  });
  document.addEventListener('click', (event) => {
    if (navLinks?.classList.contains('open') && !navLinks.contains(event.target) && !menuToggle?.contains(event.target)) {
      navLinks.classList.remove('open');
      menuToggle?.setAttribute('aria-expanded', 'false');
    }
    envSwitchers.forEach((switcher) => {
      if (!switcher.contains(event.target)) setEnvironmentMenu(switcher, false);
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      navLinks?.classList.remove('open');
      menuToggle?.setAttribute('aria-expanded', 'false');
      envSwitchers.forEach((switcher) => {
        if (switcher.dataset.open === 'true') {
          setEnvironmentMenu(switcher, false);
          switcher.querySelector('[data-env-trigger]').focus();
        }
      });
    }
  });
  const motionTargets = document.querySelectorAll('.section-heading, .quick-card, .code-example, .entry, .card, .page-content > h2');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    root.classList.add('motion-ready');
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          currentObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -40px 0px', threshold: 0.08 });
    motionTargets.forEach((target, index) => {
      target.classList.add('reveal');
      if (target.matches('.quick-card')) target.style.setProperty('--reveal-delay', \`\${(index % 5) * 55}ms\`);
      observer.observe(target);
    });
  }
})();
`;

const themeInitializer = `<script>
    (() => {
      const savedTheme = localStorage.getItem('softwave-theme');
      if (savedTheme === 'dark' || savedTheme === 'light') document.documentElement.dataset.theme = savedTheme;
    })();
  </script>`;

function environmentSelector(currentEnvironment = 'testing') {
  const environments = [
    { id: 'testing', label: 'Testing', description: 'Test your integration', badge: 'TEST' },
    { id: 'production', label: 'Production', description: 'Live API environment', badge: 'LIVE' },
  ];
  const selected = environments.some(({ id }) => id === currentEnvironment) ? currentEnvironment : 'testing';
  const selectedLabel = environments.find(({ id }) => id === selected).label;
  return `<div class="env-switcher" data-env-switcher data-open="false">
    <button class="env-trigger" data-env-trigger type="button" aria-label="API environment: ${selectedLabel}" aria-haspopup="listbox" aria-expanded="false" aria-controls="environment-options">
      <span class="env-control-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"></path></svg></span>
      <span class="env-trigger-name">${selected === 'testing' ? 'Testing' : 'Production'}</span>
      <svg class="env-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"></path></svg>
    </button>
    <div class="env-menu" id="environment-options" data-env-menu role="listbox" aria-label="Choose API environment" hidden>
      <div class="env-menu-heading">Switch environment</div>
      ${environments.map(({ id, label, description, badge }) => `<button class="env-option" data-env-option data-env-href="${BASE_PATH}/${id}/" data-environment="${id}" type="button" role="option" aria-selected="${id === selected}" tabindex="-1">
        <span class="env-option-mark" aria-hidden="true">${id === 'testing' ? 'T' : 'P'}</span>
        <span class="env-option-copy"><strong>${label}</strong><small>${description}</small></span>
        <span class="env-option-badge">${badge}</span>
        <span class="env-option-check" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3 8 3.2 3.2L13 4.5"></path></svg></span>
      </button>`).join('')}
    </div>
  </div>`;
}

function header(active = '') {
  return `<header class="site-header">
  <nav class="nav-wrap" aria-label="Main navigation">
    <a class="brand" href="${BASE_PATH}/" aria-label="Softwave developer portal home"><img src="${BASE_PATH}/softwave-header-logo.webp" alt="SOFTWAVE Integrated Solutions"></a>
    <div class="nav-links" data-nav-links>
      <a class="${active === 'docs' ? 'active' : ''}" href="${BASE_PATH}/guide/">Documentation</a>
      <a class="${active === 'testing' ? 'active' : ''}" href="${BASE_PATH}/testing/">Testing</a>
      <a class="${active === 'production' ? 'active' : ''}" href="${BASE_PATH}/production/">Production</a>
      <a class="${active === 'changelog' ? 'active' : ''}" href="${BASE_PATH}/changelog/">Changelog</a>
    </div>
    <div class="nav-actions">
      ${environmentSelector(active === 'production' ? 'production' : 'testing')}
      <button class="icon-button theme-toggle" data-theme-toggle type="button" aria-label="Switch to dark theme" aria-pressed="false">
        <svg class="theme-icon theme-icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg>
        <svg class="theme-icon theme-icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.6A8.5 8.5 0 0 1 8.4 3.8 8.5 8.5 0 1 0 20.2 15.6Z"></path></svg>
      </button>
      <button class="icon-button menu-button" data-menu-toggle type="button" aria-label="Toggle navigation" aria-expanded="false">☰</button>
    </div>
  </nav>
</header>`;
}

function footer() {
  return `<footer class="site-footer"><div class="footer-inner">
    <img src="${BASE_PATH}/softwave-header-logo.webp" alt="SOFTWAVE">
    <span>Softwave Restaurant API documentation</span>
  </div></footer>`;
}

function referenceHeader(environment) {
  return `<header class="site-header reference-site-header">
  <nav class="nav-wrap" aria-label="API reference navigation">
    <a class="brand" href="${BASE_PATH}/" aria-label="Softwave developer portal home"><img src="${BASE_PATH}/softwave-header-logo.webp" alt="SOFTWAVE Integrated Solutions"></a>
    <div class="nav-links" data-nav-links>
      <a href="${BASE_PATH}/guide/">Documentation</a>
      <a class="${environment === 'testing' ? 'active' : ''}" href="${BASE_PATH}/testing/">Testing</a>
      <a class="${environment === 'production' ? 'active' : ''}" href="${BASE_PATH}/production/">Production</a>
      <a href="${BASE_PATH}/changelog/">Changelog</a>
    </div>
    <div class="nav-actions">
      ${environmentSelector(environment)}
      <button class="icon-button theme-toggle" data-theme-toggle type="button" aria-label="Switch to dark theme" aria-pressed="false">
        <svg class="theme-icon theme-icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg>
        <svg class="theme-icon theme-icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.6A8.5 8.5 0 0 1 8.4 3.8 8.5 8.5 0 1 0 20.2 15.6Z"></path></svg>
      </button>
      <button class="icon-button menu-button" data-menu-toggle type="button" aria-label="Toggle navigation" aria-expanded="false">☰</button>
    </div>
  </nav>
</header>`;
}

function document(title, content, active = '') {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#081a33">
  <title>${escapeHtml(title)} | Softwave Restaurant API</title>
  ${themeInitializer}
  <link rel="icon" type="image/png" href="${BASE_PATH}/softwave-favicon.png">
  <link rel="stylesheet" href="${BASE_PATH}/assets/softwave.css">
</head>
<body>
${header(active)}
<main class="layout">${content}</main>
${footer()}
<script src="${BASE_PATH}/assets/softwave.js" defer></script>
</body>
</html>`;
}

async function readSnapshot(environment) {
  try {
    const snapshot = JSON.parse(await readFile(resolve(ROOT, `snapshots/${environment}.json`), 'utf8'));
    const schema = snapshot?.data?.__schema;
    if (!schema) return { queries: [], mutations: [], types: [], catalog: null };
    const queryFields = schema.queryType
      ? schema.types.find((type) => type.name === schema.queryType.name)?.fields ?? []
      : [];
    const mutationFields = schema.mutationType
      ? schema.types.find((type) => type.name === schema.mutationType.name)?.fields ?? []
      : [];
    const subscriptionFields = schema.subscriptionType
      ? schema.types.find((type) => type.name === schema.subscriptionType.name)?.fields ?? []
      : [];
    const operationRoots = new Set([
      schema.queryType?.name,
      schema.mutationType?.name,
      schema.subscriptionType?.name,
    ].filter(Boolean));
    return {
      queries: queryFields.map((field) => field.name).sort(),
      mutations: mutationFields.map((field) => field.name).sort(),
      types: schema.types
        .filter((type) => !type.name.startsWith('__') && !operationRoots.has(type.name))
        .map((type) => type.name)
        .sort(),
      catalog: {
        queries: queryFields,
        mutations: mutationFields,
        subscriptions: subscriptionFields,
        types: schema.types.filter((type) => !type.name.startsWith('__') && !operationRoots.has(type.name)),
        directives: schema.directives ?? [],
      },
    };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { queries: [], mutations: [], types: [], catalog: null };
  }
}

function formatType(type) {
  if (!type) return 'Unknown';
  if (type.kind === 'NON_NULL') return `${formatType(type.ofType)}!`;
  if (type.kind === 'LIST') return `[${formatType(type.ofType)}]`;
  return type.name ?? 'Unknown';
}

function namedType(type) {
  if (!type) return null;
  return type.name ?? namedType(type.ofType);
}

function catalogTypeLink(type, environment) {
  const name = namedType(type);
  if (!name || BUILT_IN_SCALARS.has(name)) return `<code>${escapeHtml(formatType(type))}</code>`;
  return `<a href="${BASE_PATH}/${environment}/#definition-${escapeHtml(name)}"><code>${escapeHtml(formatType(type))}</code></a>`;
}

function catalogArguments(args, environment) {
  if (!args?.length) return '';
  return `(${args.map((arg) => `${escapeHtml(arg.name)}: ${catalogTypeLink(arg.type, environment)}${arg.defaultValue == null ? '' : ` = <code>${escapeHtml(arg.defaultValue)}</code>`}`).join(', ')})`;
}

function catalogField(field, environment, anchor) {
  const args = catalogArguments(field.args, environment);
  const signature = `<a href="${BASE_PATH}/${environment}/#${escapeHtml(anchor)}"><code>${escapeHtml(field.name)}</code></a>${args}: ${catalogTypeLink(field.type, environment)}`;
  const description = field.description
    ? `<p class="muted schema-catalog-description">${escapeHtml(field.description)}</p>`
    : '';
  return `<li class="schema-catalog-item"><div>${signature}</div>${description}</li>`;
}

function catalogType(type, environment) {
  const members = [];
  if (type.interfaces?.length) {
    members.push(`<p class="muted schema-catalog-description">Implements ${type.interfaces.map((implemented) => catalogTypeLink(implemented, environment)).join(', ')}</p>`);
  }
  if (type.fields?.length) {
    members.push(`<ul class="schema-catalog-items">${type.fields.map((field) => catalogField(field, environment, `definition-${type.name}`)).join('')}</ul>`);
  }
  if (type.inputFields?.length) {
    members.push(`<ul class="schema-catalog-items">${type.inputFields.map((field) => catalogField(field, environment, `definition-${type.name}`)).join('')}</ul>`);
  }
  if (type.enumValues?.length) {
    members.push(`<ul class="schema-catalog-items">${type.enumValues.map((value) => {
      const description = value.description
        ? `<p class="muted schema-catalog-description">${escapeHtml(value.description)}</p>`
        : '';
      return `<li class="schema-catalog-item"><a href="${BASE_PATH}/${environment}/#definition-${escapeHtml(type.name)}"><code>${escapeHtml(value.name)}</code></a>${description}</li>`;
    }).join('')}</ul>`);
  }
  if (type.possibleTypes?.length) {
    members.push(`<ul class="schema-catalog-items">${type.possibleTypes.map((possibleType) => `<li class="schema-catalog-item">${catalogTypeLink(possibleType, environment)}</li>`).join('')}</ul>`);
  }
  const description = type.description
    ? `<p class="muted schema-catalog-description">${escapeHtml(type.description)}</p>`
    : '';
  return `<li><details class="schema-catalog-type"><summary><code>${escapeHtml(type.name)}</code> <span class="muted">${escapeHtml(type.kind.toLowerCase().replaceAll('_', ' '))}</span></summary>${description}${members.join('') || '<p class="muted schema-catalog-description">No members.</p>'}</details></li>`;
}

function catalogGroup(title, items, renderItem) {
  if (!items.length) return '';
  return `<details class="schema-catalog-group"><summary>${escapeHtml(title)} (${items.length})</summary><ul class="schema-catalog-items">${items.map(renderItem).join('')}</ul></details>`;
}

function renderSchemaCatalog(environment, catalog) {
  if (!catalog) return '';
  const operations = catalog.queries.length + catalog.mutations.length + catalog.subscriptions.length;
  const typeGroups = [
    ['Object and interface types', catalog.types.filter((type) => type.kind === 'OBJECT' || type.kind === 'INTERFACE')],
    ['Input types', catalog.types.filter((type) => type.kind === 'INPUT_OBJECT')],
    ['Enums', catalog.types.filter((type) => type.kind === 'ENUM')],
    ['Scalars', catalog.types.filter((type) => type.kind === 'SCALAR')],
    ['Unions', catalog.types.filter((type) => type.kind === 'UNION')],
  ];
  const operationMarkup = [
    catalogGroup('Queries', catalog.queries, (field) => catalogField(field, environment, `query-${field.name}`)),
    catalogGroup('Mutations', catalog.mutations, (field) => catalogField(field, environment, `mutation-${field.name}`)),
    catalogGroup('Subscriptions', catalog.subscriptions, (field) => catalogField(field, environment, `subscription-${field.name}`)),
  ].join('');
  const operationsMarkup = operations
    ? `<details class="schema-catalog-group"><summary>Operations (${operations})</summary><div class="schema-catalog-nested-groups">${operationMarkup}</div></details>`
    : '';
  const typeMarkup = typeGroups
    .map(([title, types]) => catalogGroup(title, types, (type) => catalogType(type, environment)))
    .join('');
  const directiveMarkup = catalogGroup('Directives', catalog.directives, (directive) => {
    const args = catalogArguments(directive.args, environment);
    const locations = directive.locations?.length ? `<span class="muted"> on ${directive.locations.map(escapeHtml).join(' | ')}</span>` : '';
    const description = directive.description
      ? `<p class="muted schema-catalog-description">${escapeHtml(directive.description)}</p>`
      : '';
    return `<li class="schema-catalog-item"><div><code>@${escapeHtml(directive.name)}</code>${args}${locations}</div>${description}</li>`;
  });
  return `<details class="schema-catalog-environment">
    <summary>${environment === 'testing' ? 'Testing' : 'Production'} — ${operations} operations and ${catalog.types.length} types</summary>
    ${operationsMarkup}
    ${typeMarkup}
    ${directiveMarkup}
  </details>`;
}

async function injectReferenceBranding(environment) {
  const directory = resolve(SITE, environment);
  let files;
  try {
    files = await readdir(directory);
  } catch {
    return;
  }
  if (!files.includes('index.html')) return;

  const indexPath = resolve(directory, 'index.html');
  let html = await readFile(indexPath, 'utf8');
  if (!html.includes('</html>')) return;

  const isPlaceholder = html.includes('reference will be available');
  if (isPlaceholder) {
    const content = `<section class="section"><div class="section-inner">
      <div class="breadcrumb"><a href="${BASE_PATH}/">Documentation</a> / API Reference</div>
      <h1>${environment === 'testing' ? 'Testing' : 'Production'} API</h1>
      <p class="muted">The ${environment === 'testing' ? 'Testing' : 'Production'} GraphQL reference will be available after the first successful schema generation.</p>
      <div class="cards" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <a class="card" href="${BASE_PATH}/guide/"><h2>Getting started</h2><p>Learn how to choose an environment and prepare your first GraphQL request.</p></a>
        <a class="card" href="${BASE_PATH}/changelog/"><h2>Schema changelog</h2><p>Review additions, updates and breaking schema changes.</p></a>
      </div>
    </div></section>`;
    await writeFile(indexPath, document(`${environment === 'testing' ? 'Testing' : 'Production'} API`, content, environment));
    return;
  }

  const stylesheet = `<link rel="stylesheet" href="${BASE_PATH}/assets/softwave.css">`;
  const referenceStylesheet = `<link rel="stylesheet" href="${BASE_PATH}/assets/softwave-spectaql.css">`;
  const favicon = `<link rel="icon" type="image/png" href="${BASE_PATH}/softwave-favicon.png">`;
  const appScriptTag = `<script src="${BASE_PATH}/assets/softwave.js" defer></script>`;
  html = html
    .replace(/<header class="reference-header">[\s\S]*?<\/header>/g, '')
    .replace(/<header class="site-header reference-site-header">[\s\S]*?<\/header>/g, '')
    .replaceAll(themeInitializer, '')
    .replaceAll('<main class="reference-shell">', '')
    .replaceAll(`</main>${appScriptTag}`, '')
    .replaceAll(`${stylesheet}\n`, '')
    .replaceAll(stylesheet, '')
    .replaceAll(`${referenceStylesheet}\n`, '')
    .replaceAll(referenceStylesheet, '')
    .replaceAll(appScriptTag, '');
  if (!/<head\b[^>]*>/.test(html)) throw new Error(`Could not find the head element in ${environment} API documentation.`);
  html = html.replace(/<head\b[^>]*>/, (headTag) => `${headTag}\n${themeInitializer}`);
  html = html.replace('</head>', `${favicon}\n${stylesheet}\n${referenceStylesheet}\n</head>`);
  if (!/<body\b[^>]*>/.test(html)) throw new Error(`Could not find the body element in ${environment} API documentation.`);
  html = html.replace(/<body\b[^>]*>/, (bodyTag) => `${bodyTag}${referenceHeader(environment)}`);
  html = html.replace('</body>', `${appScriptTag}</body>`);
  await writeFile(indexPath, html);
}

await mkdir(resolve(SITE, 'changelog'), { recursive: true });
await mkdir(resolve(SITE, 'guide'), { recursive: true });
await mkdir(ASSETS, { recursive: true });
await mkdir(resolve(SITE, 'testing'), { recursive: true });
await mkdir(resolve(SITE, 'production'), { recursive: true });

await copyFile(resolve(ROOT, 'assets/softwave-favicon.png'), resolve(SITE, 'softwave-favicon.png'));
await writeFile(resolve(ASSETS, 'softwave.css'), sharedStyle);
await writeFile(resolve(ASSETS, 'softwave.js'), appScript);
await writeFile(resolve(ASSETS, 'softwave-spectaql.css'), `
.reference-site-header .nav-wrap{gap:20px}
.reference-site-header .env-trigger{flex-shrink:0}
html{transition:none!important}
.reference-site-header .theme-icon{transition-duration:.14s}
#spectaql{background:var(--canvas);color:var(--ink)}
#spectaql #page,#spectaql #docs{background:var(--canvas)}
#spectaql #sidebar,#spectaql #mobile-navbar{background:var(--surface)}
#spectaql #sidebar{border-right:1px solid var(--line)}
#spectaql #sidebar a,#spectaql #sidebar a.nav-scroll-active,#spectaql .close-button{color:var(--ink)}
#spectaql #sidebar a:hover{color:var(--brand-cyan)}
#spectaql #mobile-navbar .sidebar-open-button::after{color:var(--ink)}
#spectaql a{color:var(--brand-blue)}
#spectaql a:hover,#spectaql a:active,#spectaql a:focus{color:var(--brand-cyan)}
[data-theme="dark"] #spectaql a{color:#67cdf5}
[data-theme="dark"] #spectaql a:hover,[data-theme="dark"] #spectaql a:active,[data-theme="dark"] #spectaql a:focus{color:#9be2ff}
#spectaql .sidebar-open-button .hamburger::after{background:var(--ink);box-shadow:0 5px 0 var(--ink),0 10px 0 var(--ink)}
#spectaql #nav .nav-group-title,#spectaql .definition-group-name,#spectaql .group-heading,#spectaql .operation-group-name,#spectaql .doc-copy .doc-copy-section>h5,#spectaql .field-arguments h5.field-arguments-heading{color:var(--muted)}
#spectaql .definition-group-name,#spectaql .group-heading,#spectaql .operation-group-name{border-color:var(--line)}
#spectaql .doc-copy table tr th,#spectaql .doc-copy table tr td,#spectaql .field-arguments .field-argument{border-color:var(--line)}
#spectaql .field-arguments{background:var(--soft-blue);border-color:var(--line)}
#spectaql pre,#spectaql pre code{background:var(--code);color:#d9e7f7}
#spectaql .doc-examples .example-section-is-code h5{background:var(--code);color:var(--muted)}
#spectaql #nav .nav-group-title{display:flex;align-items:center;justify-content:space-between;padding:9px 10px;border-bottom:1px solid var(--line);font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}
#spectaql #nav .nav-collapse-toggle{width:100%;display:flex;align-items:center;gap:8px;padding:0;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
#spectaql #nav .nav-collapse-label{flex:1}
#spectaql #nav .nav-collapse-icon{width:8px;height:8px;flex:0 0 auto;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;transform:rotate(-45deg);transition:transform .16s ease}
#spectaql #nav [aria-expanded="true"]>.nav-collapse-icon{transform:rotate(45deg)}
#spectaql #nav .nav-group-section-title .nav-section-toggle{width:28px;height:28px;display:grid;flex:0 0 auto;place-items:center;margin-left:6px;border:0;border-radius:6px;background:transparent;color:var(--muted);cursor:pointer}
#spectaql #nav .nav-group-section-title .nav-section-toggle:hover{background:var(--surface);color:var(--ink)}
#spectaql #nav .nav-group-items[hidden],#spectaql #nav .nav-group-section-items[hidden],#spectaql #nav .nav-group-section[hidden]{display:none!important}
#spectaql #nav .nav-group-section-items:not([hidden]){display:block}
#spectaql #nav .type-kind-filters[hidden]{display:none!important}
#spectaql #nav .api-nav-search{position:sticky;top:0;z-index:3;padding:10px 8px;background:var(--surface)}
#spectaql #nav .api-nav-search input{width:100%;height:38px;padding:0 11px;border:1px solid var(--line);border-radius:9px;background:var(--canvas);color:var(--ink);font:inherit;font-size:12px;outline:none}
#spectaql #nav .api-nav-search input::placeholder{color:var(--muted)}
#spectaql #nav .api-nav-search input:focus{border-color:var(--brand-blue);box-shadow:0 0 0 3px color-mix(in srgb,var(--brand) 22%,transparent)}
#spectaql #nav .api-nav-search-status{padding:5px 3px 0;color:var(--muted);font-size:10px}
#spectaql #nav .api-nav-search-status:empty{display:none}
#spectaql #nav a.api-nav-selected{border-radius:7px;background:var(--soft-blue);color:var(--ink);font-weight:750}
#spectaql .api-nav-count{display:inline-grid;min-width:22px;height:20px;place-items:center;padding:0 6px;border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--muted);font-size:10px;font-weight:750;letter-spacing:0}
#spectaql #nav .nav-group-section-title{display:flex;align-items:center;justify-content:space-between;margin:8px 0 4px;padding:0}
#spectaql #nav .nav-group-section-title a{display:flex;flex:1;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;background:var(--soft-blue);color:var(--ink);font-size:12px;font-weight:750;text-decoration:none}
#spectaql .type-kind-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:8px 8px 12px}
#spectaql .type-kind-filter{min-width:0;display:flex;align-items:center;justify-content:space-between;gap:3px;padding:6px 7px;border:1px solid var(--line);border-radius:7px;background:var(--surface);color:var(--muted);font:inherit;font-size:10px;font-weight:700;cursor:pointer}
#spectaql .type-kind-filter:hover,#spectaql .type-kind-filter[aria-pressed="true"]{border-color:color-mix(in srgb,var(--brand-blue) 30%,var(--line));background:var(--soft-blue);color:var(--ink)}
#spectaql .type-kind-filter-count{font-size:9px;font-weight:650;opacity:.72}
#spectaql #nav .nav-group-items li[hidden]{display:none!important}
#spectaql #nav .nav-group-items li[data-type-kind]>a{border-left:2px solid transparent}
#spectaql #nav .nav-group-items li[data-type-kind="object"]>a{border-left-color:#1681d5}
#spectaql #nav .nav-group-items li[data-type-kind="input-object"]>a{border-left-color:#06a5ad}
#spectaql #nav .nav-group-items li[data-type-kind="enum"]>a{border-left-color:#8b6bd6}
#spectaql #nav .nav-group-items li[data-type-kind="scalar"]>a{border-left-color:#d9942d}
#spectaql #nav .nav-group-items li[data-type-kind="union"]>a,#spectaql #nav .nav-group-items li[data-type-kind="interface"]>a{border-left-color:#209b70}
#spectaql .operation{margin:20px 0 28px;padding:20px 22px;border:1px solid var(--line);border-left:4px solid #1681d5;border-radius:14px;background:var(--surface);box-shadow:0 8px 24px rgba(8,26,51,.08)}
#spectaql .operation[data-operation-kind="mutation"]{border-left-color:#d9942d}
#spectaql .operation[data-operation-kind="subscription"]{border-left-color:#209b70}
#spectaql .operation-heading,#spectaql .definition-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
#spectaql .operation-heading{margin:0 0 16px}
#spectaql .api-kind-badge{display:inline-flex;flex:0 0 auto;align-items:center;min-height:22px;padding:3px 8px;border:1px solid var(--line);border-radius:999px;background:var(--soft-blue);color:var(--muted);font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
#spectaql .operation-heading[data-operation-kind="query"] .api-kind-badge,#spectaql .definition-heading[data-type-kind="object"] .api-kind-badge{border-color:rgba(22,129,213,.2);background:rgba(22,129,213,.1);color:#1681d5}
#spectaql .operation-heading[data-operation-kind="mutation"] .api-kind-badge{border-color:rgba(217,148,45,.25);background:rgba(217,148,45,.12);color:#a46b10}
#spectaql .operation-heading[data-operation-kind="subscription"] .api-kind-badge,#spectaql .definition-heading[data-type-kind="union"] .api-kind-badge,#spectaql .definition-heading[data-type-kind="interface"] .api-kind-badge{border-color:rgba(32,155,112,.24);background:rgba(32,155,112,.12);color:#16805b}
#spectaql .definition-heading[data-type-kind="input-object"] .api-kind-badge{border-color:rgba(6,165,173,.22);background:rgba(6,165,173,.1);color:#087d83}
#spectaql .definition-heading[data-type-kind="enum"] .api-kind-badge{border-color:rgba(139,107,214,.22);background:rgba(139,107,214,.12);color:#7050b6}
#spectaql .definition-heading[data-type-kind="scalar"] .api-kind-badge{border-color:rgba(217,148,45,.25);background:rgba(217,148,45,.12);color:#a46b10}
[data-theme="dark"] #spectaql .operation-heading[data-operation-kind="mutation"] .api-kind-badge,[data-theme="dark"] #spectaql .definition-heading[data-type-kind="scalar"] .api-kind-badge{color:#f0c16d}
[data-theme="dark"] #spectaql .operation-heading[data-operation-kind="subscription"] .api-kind-badge,[data-theme="dark"] #spectaql .definition-heading[data-type-kind="union"] .api-kind-badge,[data-theme="dark"] #spectaql .definition-heading[data-type-kind="interface"] .api-kind-badge{color:#70dcb0}
[data-theme="dark"] #spectaql .definition-heading[data-type-kind="input-object"] .api-kind-badge{color:#62d5d9}
[data-theme="dark"] #spectaql .definition-heading[data-type-kind="enum"] .api-kind-badge{color:#c1a8ff}
[data-theme="dark"] #spectaql .operation-heading[data-operation-kind="query"] .api-kind-badge,[data-theme="dark"] #spectaql .definition-heading[data-type-kind="object"] .api-kind-badge{color:#75c9ff}
#spectaql .definition{margin:16px 0 24px;padding:18px 20px;border:1px solid var(--line);border-left:4px solid #1681d5;border-radius:13px;background:var(--surface)}
#spectaql .definition[data-type-kind="input-object"]{border-left-color:#06a5ad}
#spectaql .definition[data-type-kind="enum"]{border-left-color:#8b6bd6}
#spectaql .definition[data-type-kind="scalar"]{border-left-color:#d9942d}
#spectaql .definition[data-type-kind="union"],#spectaql .definition[data-type-kind="interface"]{border-left-color:#209b70}
@media(max-width:980px){.reference-site-header .nav-wrap{gap:8px}}
@media(max-width:680px){.reference-site-header .nav-wrap{gap:6px;padding:0 12px}.reference-site-header .brand img{width:118px}}
@media(max-width:680px){#spectaql .operation{margin:14px 0 20px;padding:14px}#spectaql .definition{padding:14px}}
@media(prefers-reduced-motion:reduce){#spectaql #nav .nav-collapse-icon{transition:none}}
`);

const testing = await readSnapshot('testing');
const production = await readSnapshot('production');

const operationCount = (schema) => schema.queries.length + schema.mutations.length;
await writeFile(resolve(SITE, 'index.html'), document('Developer Portal', `
<section class="hero">
  <div class="hero-inner">
    <div>
      <div class="eyebrow"><span class="eyebrow-dot"></span> Developer platform</div>
      <h1>Build smarter with <span>Softwave.</span></h1>
      <p class="hero-copy">Everything you need to integrate your applications with the Softwave Restaurant System through a powerful GraphQL API.</p>
      <div class="hero-actions">
        <a class="button button-primary" href="${BASE_PATH}/guide/">Get started <span aria-hidden="true">→</span></a>
        <a class="button" href="${BASE_PATH}/testing/">Explore API reference</a>
      </div>
    </div>
    <aside class="environment-panel" aria-label="API environments">
      <div class="environment-panel-label">Active environments</div>
      <div class="environment-row">
        <a class="environment-option" href="${BASE_PATH}/testing/"><span class="status"></span><strong>Testing</strong><span>${testing.queries.length + testing.mutations.length ? `${operationCount(testing)} operations` : 'Reference pending'}</span></a>
        <a class="environment-option" href="${BASE_PATH}/production/"><span class="status"></span><strong>Production</strong><span>${production.queries.length + production.mutations.length ? `${operationCount(production)} operations` : 'Reference pending'}</span></a>
      </div>
    </aside>
  </div>
</section>
<section class="section"><div class="section-inner">
  <div class="section-heading"><div><h2>Developer quick access</h2><p>Start with the essentials, then explore the schema by operation and type.</p></div></div>
  <div class="quick-grid">
    <a class="quick-card" href="${BASE_PATH}/guide/"><span class="icon">01</span><h3>Quick start</h3><p>Choose an environment and send your first request.</p></a>
    <a class="quick-card" href="${BASE_PATH}/guide/#authentication"><span class="icon">02</span><h3>Authentication</h3><p>Configure headers and use environment credentials safely.</p></a>
    <a class="quick-card" href="${BASE_PATH}/testing/"><span class="icon">03</span><h3>GraphQL reference</h3><p>Browse testing queries, mutations and types.</p></a>
    <a class="quick-card" href="${BASE_PATH}/production/"><span class="icon">04</span><h3>Production reference</h3><p>Verify operations in the production schema.</p></a>
    <a class="quick-card" href="${BASE_PATH}/changelog/"><span class="icon">05</span><h3>Changelog</h3><p>Review newly published and breaking changes.</p></a>
  </div>
</div></section>
<section class="section" style="padding-top:0"><div class="section-inner">
  <div class="code-example">
    <div class="code-copy"><h2>One GraphQL endpoint</h2><p class="muted">Send operations and variables with a JSON request body. Use the endpoint and credentials issued for the selected environment.</p><a class="button" href="${BASE_PATH}/guide/">Read the guide</a></div>
    <pre class="code-block"><code><span class="code-keyword">query</span> APIConnectionCheck {
  __typename
}</code></pre>
  </div>
</div></section>
${operationCount(testing) || operationCount(production) ? `<section class="section" style="padding-top:0"><div class="section-inner">
  <div class="section-heading"><div><h2>API capabilities</h2><p>Operations and types published in the available environment snapshots.</p></div></div>
  <div class="cards">
    ${ENVIRONMENTS.map((environment) => {
      const schema = environment === 'testing' ? testing : production;
      if (!operationCount(schema)) return '';
      const operations = [...schema.queries.map((name) => `query ${name}`), ...schema.mutations.map((name) => `mutation ${name}`)].slice(0, 8);
      return `<a class="card" href="${BASE_PATH}/${environment}/"><h3>${environment === 'testing' ? 'Testing' : 'Production'} operations</h3><p>${escapeHtml(operations.join(' · ') || 'No operations published')}</p></a>`;
    }).join('')}
  </div>
</div></section>` : ''}
`, ''));

const changelogSections = [];
for (const environment of ENVIRONMENTS) {
  let data;
  try {
    data = JSON.parse(await readFile(resolve(ROOT, `changelog/${environment}.json`), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    data = { entries: [] };
  }
  const entries = (data.entries ?? []).filter((entry) => isVisibleChangelogEntry(entry));
  const content = entries.length
    ? entries.map((entry) => {
      const badgeClass = entry.badge === 'BREAKING' ? 'breaking' : entry.badge === 'UPDATED' ? 'updated' : '';
      return `<article class="entry">
        <span class="badge ${badgeClass}">${escapeHtml(entry.badge)}</span>
        <span class="badge">${escapeHtml(entry.category)}</span>
        <h2>${escapeHtml(entry.name)}</h2>
        <p class="muted">${escapeHtml(entry.description)}</p>
        <p class="muted">First published <time datetime="${escapeHtml(entry.firstPublishedAt)}">${escapeHtml(new Date(entry.firstPublishedAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }))} UTC</time></p>
      </article>`;
    }).join('\n')
    : '<p class="muted">No recent changes. BREAKING entries remain available here.</p>';
  changelogSections.push(`<section><h2>${environment === 'testing' ? 'Testing' : 'Production'}</h2>${content}</section>`);
}

await writeFile(resolve(SITE, 'changelog/index.html'), document('Changelog', `
<section class="section"><div class="section-inner">
  <div class="breadcrumb"><a href="${BASE_PATH}/">Documentation</a> / Changelog</div>
  <h1>Schema changelog</h1>
  <p class="muted">The change history compares each environment's current schema snapshot with its previous snapshot. New operations, types, and fields are marked NEW; removals and incompatible changes are BREAKING. A first snapshot establishes the baseline and does not create change entries. NEW and UPDATED changes are visible for seven days; BREAKING changes remain available permanently. The catalog below lists the complete current schema, whether items changed or not.</p>
  <section aria-labelledby="documentation-links-heading">
    <h2 id="documentation-links-heading">Browse the documentation</h2>
    <div class="cards">
      <a class="card" href="${BASE_PATH}/guide/"><h3>Getting started</h3><p>Setup, authentication, and your first GraphQL request.</p></a>
      <a class="card" href="${BASE_PATH}/testing/"><h3>Testing API reference</h3><p>Explore Testing queries, mutations, and types.</p></a>
      <a class="card" href="${BASE_PATH}/production/"><h3>Production API reference</h3><p>Browse the Production schema and operations.</p></a>
    </div>
  </section>
  <section class="schema-catalog" aria-labelledby="schema-catalog-heading">
    <h2 id="schema-catalog-heading">Complete API schema catalog</h2>
    <p class="muted">Open an environment, then expand a group or type to browse operations, arguments, fields, input fields, enum values, scalars, unions, and directives.</p>
    ${renderSchemaCatalog('testing', testing.catalog)}
    ${renderSchemaCatalog('production', production.catalog)}
  </section>
  <h2>Schema change history</h2>
  ${changelogSections.join('\n')}
</div></section>
`, 'changelog'));

await writeFile(resolve(SITE, 'guide/index.html'), document('Getting Started', `
<div class="page-layout">
  <aside class="sidebar" aria-label="Documentation navigation">
    <div class="sidebar-title">Getting started</div>
    <a class="active" href="#overview">Overview</a>
    <a href="#authentication">Authentication</a>
    <a href="#first-request">First request</a>
    <a href="#websocket">WebSocket subscriptions</a>
    <a href="#headers">Request headers</a>
    <a href="#variables">Variables</a>
    <a href="#errors">Error handling</a>
  </aside>
  <article class="page-content">
    <div class="breadcrumb"><a href="${BASE_PATH}/">Documentation</a> / Getting started</div>
    <h1 id="overview">Build with the Softwave GraphQL API</h1>
    <p>Use the Testing reference while developing, then validate integrations against the Production schema. Both environment references are generated from their own public-safe introspection snapshots.</p>
    <h2 id="authentication">Authentication</h2>
    <p>For endpoints that require authentication, send the environment-specific credential as a Bearer token. Obtain credentials through your approved Softwave channel and keep Production credentials private.</p>
    <pre><code>Authorization: Bearer &lt;YOUR_TOKEN&gt;
Content-Type: application/json</code></pre>
    <h2 id="first-request">Send a GraphQL request</h2>
    <p>Send a <code>POST</code> request with a JSON body containing <code>query</code> and, when needed, <code>variables</code>. Use the endpoint supplied for your account and environment.</p>
    <pre><code>{
  "query": "query Example { __typename }"
}</code></pre>
    <h2 id="websocket">WebSocket subscriptions</h2>
    <p>Use the standalone secure WebSocket server at <code>wss://softwaveis.cloud:6001</code> to receive subscription events. The channel name comes from your backend GraphQL subscription; the WebSocket server provides the socket ID needed to authorize that channel.</p>
    <ol>
      <li><strong>Request a subscription from your backend.</strong> Run the relevant GraphQL subscription and wait for the response containing the channel name.</li>
      <li><strong>Connect to the WebSocket server.</strong> Open <code>wss://softwaveis.cloud:6001</code>, wait for the connection handshake, and obtain the socket ID from the WebSocket server's connection message.</li>
      <li><strong>Authorize the channel.</strong> Call <code>&lt;BACKEND_BASE_URL&gt;/auth/subscription</code> with the channel name and socket ID. Use the HTTP method, headers, and request format required by your backend.</li>
      <li><strong>Authorize the socket.</strong> Read the auth token from the backend response and send it over the open WebSocket using the server's authorization message format. Wait for the server's authorization or subscription confirmation before relying on events.</li>
    </ol>
    <p>An example authorization request body is shown below. Match the exact field names and any required wrapper to your backend's contract.</p>
    <pre><code>{
  "channel_name": "&lt;CHANNEL_NAME_FROM_SUBSCRIPTION&gt;",
  "socket_id": "&lt;SOCKET_ID_FROM_WEBSOCKET&gt;"
}</code></pre>
    <p>The WebSocket authorization frame and auth-token response field are protocol-specific; use the formats defined by your backend and WebSocket server. Do not persist or log auth tokens, and never expose backend credentials in browser code.</p>
    <h2 id="headers">Request headers</h2>
    <ul>
      <li><code>Content-Type: application/json</code></li>
      <li><code>Authorization: Bearer &lt;YOUR_TOKEN&gt;</code> when the environment requires authentication</li>
    </ul>
    <h2 id="variables">Variables and input objects</h2>
    <p>Separate operation variables from the query text and pass input values through the GraphQL <code>variables</code> object. Consult the environment reference for the exact argument and input types.</p>
    <h2 id="errors">Error handling</h2>
    <p>Inspect the GraphQL <code>errors</code> array and HTTP status from each response. Do not assume an integration failure is a credential issue before checking both.</p>
    <div class="prev-next">
      <a href="${BASE_PATH}/testing/">← Testing reference</a>
      <a href="${BASE_PATH}/changelog/">Changelog →</a>
    </div>
  </article>
  <aside class="toc" aria-label="On this page">
    <div class="sidebar-title">On this page</div>
    <a href="#overview">Overview</a>
    <a href="#authentication">Authentication</a>
    <a href="#first-request">First request</a>
    <a href="#websocket">WebSocket subscriptions</a>
    <a href="#headers">Request headers</a>
    <a href="#variables">Variables</a>
    <a href="#errors">Error handling</a>
  </aside>
</div>
`, 'docs'));

await injectReferenceBranding('testing');
await injectReferenceBranding('production');

console.log(`Built Pages site with base path "${BASE_PATH || '/'}".`);
