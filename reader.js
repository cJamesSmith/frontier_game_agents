"use strict";
const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const root = document.documentElement;
const menu = $(".mobile-menu");
const theme = $(".theme");

const languageButtons = $$(".languages button");
const tr = (zh, en) => root.lang === "en" ? en : zh;

// In data-zh, {0}, {1}, ... stand for the original inline elements (links,
// emphasis, icons, etc.). Keep the elements and their event handlers intact.
const translations = $$("[data-zh]").map(el => {
  const en = [...el.childNodes];
  const zh = el.dataset.zh.split(/\{(\d+)\}/).map((part, i) =>
    i % 2 ? el.children[Number(part)] : part);
  return () => el.replaceChildren(...tr(zh, en));
});
for (const attr of ["aria-label", "alt", "content"]) {
  const name = "data-zh-" + attr.replace("aria-", "");
  for (const el of $$("[" + name + "]")) {
    const en = el.getAttribute(attr);
    translations.push(() => el.setAttribute(attr, tr(el.getAttribute(name), en)));
  }
}

function translatePage(lang) {
  root.lang = lang;
  translations.forEach(apply => apply());
  languageButtons.forEach(btn => btn.setAttribute("aria-pressed", String(btn.lang === lang)));
}
let preferredLanguage;
try { preferredLanguage = localStorage.getItem("dust-lang"); } catch {}
if (preferredLanguage === "zh-CN") translatePage("zh-CN");

function setMode(dark) {
  root.dataset.theme = dark ? "dark" : "light";
  theme.querySelector("use").setAttribute("href", dark ? "#sun" : "#moon");
  theme.setAttribute("aria-label", dark ? tr("切换到浅色模式", "Switch to light mode") : tr("切换到深色模式", "Switch to dark mode"));
}
setMode(root.dataset.theme === "dark");
theme.onclick = () => {
  setMode(root.dataset.theme !== "dark");
  try { localStorage.setItem("cs-theme", root.dataset.theme); } catch {}
};

function showMenu(open) {
  $(".mast").classList.toggle("open", open);
  menu.querySelector("use").setAttribute("href", open ? "#close" : "#menu");
  menu.setAttribute("aria-expanded", String(open));
  menu.setAttribute("aria-label", open ? tr("关闭导航", "Close menu") : tr("显示导航", "Open menu"));
}
showMenu(false);
menu.onclick = () => showMenu(menu.getAttribute("aria-expanded") !== "true");
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) showMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    showMenu(false);
    menu.focus();
  }
});

const tocLinks = $$(".toc nav a");
const navLinks = $$("#links a");
function updateReading() {
  const end = root.scrollHeight - innerHeight;
  const nearBottom = scrollY >= end - 3;
  $(".progress").style.transform = "scaleX(" + (end > 0 ? scrollY/end : 0) + ")";
  for (const links of [tocLinks, navLinks]) {
    const active = [...links].reverse().find(link => nearBottom ||
      $(link.hash).getBoundingClientRect().top <= Math.min(innerHeight*.32, 210));
    const readingIntro = active?.hash === "#replay" && $("#article").getBoundingClientRect().top < 210;
    links.forEach(link => link.classList.toggle("current", !readingIntro && active === link));
  }
}
addEventListener("scroll", updateReading, {passive: true});
addEventListener("resize", updateReading);
addEventListener("load", updateReading);

// Inline chapter data keeps file:// playback independent of fetch permissions.
const films = {
  human: [
    ["net32", 0, "防守第一分", "Dust2", "V3.2"],
    ["net44", 14, "进攻第一分", "Dust2", "V4.4"],
    ["net57", 30, "拱门前的十秒", "Mirage", "V5.7"],
    ["net64", 40, "从隧道到 B 点", "Dust2", "V6.4"],
    ["net69", 62, "换边后的第一回合", "Dust2", "V6.9c"],
  ],
  computer: [
    ["mir_01", 0, "第一回合，险胜", "Mirage", "V13"],
    ["d2_00", 12, "六秒五杀", "Dust2", "V4.3a"],
    ["d2_01", 20, "9 点血的残局", "Dust2", "V10.6"],
    ["d2_02", 30, "队友进了 B 点", "Dust2", "V10.6"],
    ["d2_07", 38, "从大门到 A 点", "Dust2", "V13"],
    ["d2_06", 48, "小道上的五杀", "Dust2", "V13"],
    ["d2_05", 60, "守住 B 点", "Dust2", "V13"],
    ["mir_05", 70, "拱门前的队友", "Mirage", "V13"],
    ["mir_02", 78, "7 点血的坚持", "Mirage", "V13"],
    ["mir_06", 90, "从二楼到市场", "Mirage", "V13"],
    ["mpov_d2", 104, "同一条街，五个视角", "Dust2", "V10.6"],
    ["mpov_mir", 116, "队友在看哪里？", "Mirage", "V10.6"],
    ["mir_04", 132, "赛点，拿下第 13 分", "Mirage", "V10.6"],
  ]
};
const plainTitles = {
  d2_01: "只剩 9 点生命值", mir_02: "只剩 7 点生命值",
  d2_00: "六秒淘汰五人", d2_06: "小道上淘汰五人", mir_04: "拿下第 13 分"
};
const players = $$("video");
const localVideo = $(".download");
const bigPlay = $(".bigplay");
const list = $("#chapters");
let video, cuts, previous;

const englishTitles = {
  net32: "First point on defense", net44: "First point on offense",
  net57: "Ten seconds at the arch", net64: "Tunnels to B", net69: "After the side switch",
  mir_01: "A close first round", d2_00: "Five in six seconds",
  d2_01: "Only 9 HP left", d2_02: "A teammate reaches B",
  d2_07: "From the doors to A", d2_06: "Five on Short",
  d2_05: "Holding B", mir_05: "Teammates at the arch",
  mir_02: "Only 7 HP left", mir_06: "Apartments to Market",
  mpov_d2: "One street, five views", mpov_mir: "What teammates see",
  mir_04: "The 13th point"
};
const englishMap = map => map === "Dust2" ? "Dust II" : map;
const mapName = map => tr(map === "Dust2" ? "沙城 II" : "荒漠迷城", englishMap(map));

// The English cut is also available without JavaScript. Both editions
// share the same chapter boundaries.
const editions = players.map(player => ({
  player, zh: player.dataset.zhSrc, en: player.getAttribute("src")
}));
function selectEdition() {
  for (const {player, zh, en} of editions) {
    const src = tr(zh, en);
    if (player.getAttribute("src") === src) continue;
    const resume = !player.paused;
    const position = player.currentTime;
    const rate = player.playbackRate;
    player.preload = player.controls ? "auto" : "none";
    player.src = src;
    player.playbackRate = rate;
    if (position > 0) player.currentTime = position;
    if (resume) player.play().catch(() => {});
  }
}

function translateFilm() {
  const english = root.lang === "en";
  const name = video.id === "human" ? "Online" : "Offline";
  localVideo.href = video.src;
  if (localVideo.protocol === "file:") {
    localVideo.target = "_blank";
    localVideo.rel = "noopener";
    localVideo.querySelector("use").setAttribute("href","#play");
  } else {
    localVideo.download = "DUST-" + name + (english ? "-EN" : "") + ".mp4";
  }
  bigPlay.setAttribute("aria-label", tr("播放", "Play ") + video.getAttribute("aria-label"));
  localVideo.lastChild.textContent = localVideo.hasAttribute("download")
    ? tr("下载视频", "Download") : tr("打开视频", "Open video");
  cuts.forEach(([key,,title,map,ver], i) => {
    const row = list.children[i];
    const thumb = english ? key + "-en" : key;
    row.querySelector("img").src = `media/${thumb}.webp`;
    row.querySelector("b").textContent = tr(plainTitles[key] || title, englishTitles[key]);
    row.querySelector("small").textContent = mapName(map) + " · " + ver;
  });
}

function clock(t) {
  return [Math.floor(t/60), t%60].map(d => String(d).padStart(2,"0")).join(":");
}
function markChapter() {
  const i = cuts.reduce((index,cut,j) => cut[1] <= video.currentTime ? j : index, 0);
  if (previous === i) return;
  if (previous >= 0) list.children[previous].removeAttribute("aria-current");
  const row = list.children[i];
  row.setAttribute("aria-current", "true");
  $("#counter").textContent = String(i+1).padStart(2,"0") + " / " + String(cuts.length).padStart(2,"0");
  if (row.offsetTop < list.scrollTop || row.offsetTop+row.offsetHeight > list.scrollTop+list.clientHeight)
    list.scrollTop = Math.max(0, row.offsetTop - row.offsetHeight);
  previous = i;
}
function revealPlayer() {
  bigPlay.hidden = true;
  $(".on-film").hidden = true;
  video.controls = true;
}
function playFrom(t) {
  revealPlayer();
  video.currentTime = t;
  video.play().catch(() => {});
}
function selectFilm(id) {
  const next = document.getElementById(id);
  if (next === video) return;
  if (video) video.pause();
  video = next;
  players.forEach(player => player.hidden = player !== video);
  $$("[data-film]").forEach(b => b.setAttribute("aria-pressed",String(b.dataset.film === id)));
  $$("[data-caption]").forEach(c => c.hidden = c.dataset.caption !== id);
  bigPlay.hidden = $(".on-film").hidden = video.controls;
  $(".on-film").textContent = video.dataset.duration;
  previous = -1;
  cuts = films[id];
  list.replaceChildren();
  cuts.forEach(([,t]) => {
    const btn = document.createElement("button");
    btn.className = "clip";
    btn.innerHTML = `<img width="96" height="54" alt="">
      <span><b></b><small></small></span><time>${clock(t)}</time>`;
    btn.onclick = () => playFrom(t);
    list.appendChild(btn);
  });
  translateFilm();
  markChapter();
}
for (const player of players) {
  player.controls = false;
  for (const event of ["play","error"])
    player.addEventListener(event, () => { if (player === video) revealPlayer(); });
  for (const event of ["timeupdate","seeking"])
    player.addEventListener(event, () => { if (player === video) markChapter(); });
}
selectEdition();
selectFilm("human");
bigPlay.onclick = () => playFrom(0);
$$("[data-film]").forEach(btn => btn.onclick = () => selectFilm(btn.dataset.film));
document.addEventListener("click", event => {
  const link = event.target.closest("[data-seek]");
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  selectFilm(link.dataset.source || "computer");
  playFrom(Number(link.dataset.seek));
});

// Each diagram owns its controls, SVG layers and caption.
for (const diagram of $$(".tech-demo")) {
  const buttons = diagram.querySelectorAll("button[data-state]");
  const layers = diagram.querySelectorAll("svg [data-state], figcaption [data-state]");
  for (const button of buttons) {
    button.onclick = () => {
      const step = button.dataset.state;
      diagram.dataset.step = step;
      buttons.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
      layers.forEach(layer => layer.toggleAttribute("hidden", layer.dataset.state !== step));
    };
  }
}

// Native details keep the open versions and their deep links across languages.
const releases = $$("#releases .release");
const allButton = $("#show-all");
function syncVersions() {
  const expanded = releases.every(row => row.open);
  allButton.setAttribute("aria-expanded", String(expanded));
  allButton.textContent = expanded ? tr("收起全部明细","Collapse all") : tr("展开全部明细","Expand all");
  updateReading();
}
allButton.onclick = () => {
  const expand = !releases.every(row => row.open);
  releases.forEach(row => { row.open = expand; });
  syncVersions();
};
releases.forEach(row => row.addEventListener("toggle", syncVersions));
allButton.hidden = false;
syncVersions();

// Match the same reading block after reflow.
function rememberReadingPosition() {
  if (scrollY === 0) return () => {};
  if (innerHeight + scrollY >= root.scrollHeight - 3)
    return () => scrollTo({top: root.scrollHeight, behavior: "instant"});
  const blocks = ".hero,.screen-head,.screen,.screening .caption p,.screening p[data-caption]," +
    ".byline,article h2,article h3,article p,.overview,.tech-demo,.version-nav,.release summary," +
    ".record tr,.rates,.examples,footer";
  const before = $$(blocks);
  const edge = $(".mast").offsetHeight + 32;
  const i = before.findIndex(el => el.getBoundingClientRect().bottom > edge);
  if (i < 0) return () => {};
  const top = before[i].getBoundingClientRect().top;
  return () => {
    const after = $$(blocks)[i];
    if (after) scrollBy({top: after.getBoundingClientRect().top - top, behavior: "instant"});
  };
}

for (const btn of languageButtons) {
  btn.onclick = () => {
    if (root.lang === btn.lang) return;
    const restore = rememberReadingPosition();
    const chapter = list.children[previous];
    const offset = chapter.offsetTop - list.scrollTop;
    translatePage(btn.lang);
    setMode(root.dataset.theme === "dark");
    showMenu(false);
    selectEdition();
    translateFilm();
    list.scrollTop = chapter.offsetTop - offset;
    syncVersions();
    restore();
    updateReading();
    try { localStorage.setItem("dust-lang", btn.lang); } catch {}
  };
}
$(".languages").hidden = false;
