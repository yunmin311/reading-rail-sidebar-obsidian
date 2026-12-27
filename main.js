/* Reading Rail Sidebar
   把"阅读进度 + 标题导航"从浮层搬进右侧栏面板。

   设计原则：
   1. 只用 Obsidian 公开 API —— 标题取自 metadataCache，跳转走 currentMode.applyScroll，
      不依赖任何第三方插件的私有 DOM / class，因此不受 crisp-reading-rail 更新影响。
   2. 所有 DOM 挂在固定前缀 .rrs- 下，样式全部 scoped，不污染其它插件与主题。
   3. 只读地观察阅读视图滚动，不修改正文、不改动任何其它配置。

   与 crisp-reading-rail 的分工：本插件接管"进度 + 标题导航 + 位置记忆"，
   原来的浮层轨道可以自行停用，互不干扰（本插件不会去动它）。
*/

"use strict";

const {
  Plugin,
  PluginSettingTab,
  Setting,
  Notice,
  ItemView,
  MarkdownView,
} = require("obsidian");


/* ============================================================
   【内联模块 · 自动生成，请勿手改这一段】
   ------------------------------------------------------------
   以下两段来自仓库里的 locales.js / i18n.js，
   由打包脚本 bundle-inline.js 拼接到此（脚本在 _scratch/_i18n/）。

   为什么不写 require("./locales")：
   Obsidian 注入的 require 是白名单函数，只认 obsidian / @codemirror /
   @lezer 与 Electron 的 window.require，**不解析插件的相对路径** ——
   require("./x") 会返回 undefined，插件直接加载失败。

   改动流程：改源文件 → node bundle-inline.js <插件目录> → 跑 sync-plugins.ps1
   ============================================================ */

/* ---------- 来自 locales.js ---------- */
/* Reading Rail Sidebar —— 界面字符串表。
   含面板内、弹窗内、Notice 与设置页的全部界面文字。 */

"use strict";

const COMMON = {
  zh: {
    "settings.language.name": "界面语言",
    "settings.language.desc":
      "设置页、命令与提示的显示语言。「跟随 Obsidian」会随界面语言自动切换。",
    "meta.version": "版本",
    "meta.repository": "仓库",
    "common.reset": "恢复默认",
    "common.reset.done": "已恢复默认设置",
    "common.clear": "清除",
  },
  en: {
    "settings.language.name": "Interface language",
    "settings.language.desc":
      'Language for this settings page, commands and notices. "Follow Obsidian" tracks the app language.',
    "meta.version": "Version",
    "meta.repository": "Repository",
    "common.reset": "Restore defaults",
    "common.reset.done": "Settings restored to defaults",
    "common.clear": "Clear",
  },
};

const OWN = {
  zh: {
    "meta.desc": "把阅读进度、标题导航与位置记忆放进右侧栏面板，并在正文右缘铺一列刻度。",

    "view.name": "轨道",

    "command.open": "打开阅读轨道面板",
    "command.toggle": "切换阅读轨道面板",
    "command.resume": "跳回本篇上次阅读位置",

    "notice.noRightLeaf": "无法打开右侧栏",
    "notice.noNote": "没有打开的笔记",
    "notice.noMemory": "这篇笔记还没有阅读记录",
    "notice.lastRead": "上次读到 {pct}%",
    "notice.previewOnly": "切到阅读视图后才能定位",

    "panel.empty": "打开一篇 Markdown 笔记以启用阅读轨道",
    "panel.noHeadings": "这篇笔记里没有可用的 H2 标题",
    "panel.previewHint": "实时预览下不跟踪进度，切到阅读视图即可",
    "panel.sectionCount": "{i} / {n} 节",
    "panel.sectionCountUnknown": "— / {n} 节",
    "panel.atTop": "（文首）",
    "panel.resumeHint": "上次读到 {pct}% · 跳回",

    "settings.diagnostics.name": "诊断",
    "settings.diagnostics.desc": "复制轨道测量的元素和滚动数值，便于反馈问题。",
    "settings.diagnostics.button": "复制诊断信息",
    "settings.diagnostics.copied": "已复制诊断信息",
    "settings.diagnostics.failed": "复制失败，请重试",
    "settings.diagnostics.none": "先打开一条笔记",
    "settings.usage":
      "面板只读地跟踪滚动，不修改正文。刻度条挂在正文容器上，点任意高度即跳到全篇对应位置。",
    "settings.level.name": "标题层级",
    "settings.level.desc": "面板与轨道里显示哪些级别的标题（支持从 H1 或 H2 起）。",
    "settings.level.opt1_2": "H1–H2",
    "settings.level.opt1_3": "H1–H3",
    "settings.level.opt1_4": "H1–H4",
    "settings.level.opt1_6": "H1–H6",
    "settings.level.optTop3": "仅最高的 3 个级别",
    "settings.progress.name": "显示进度",
    "settings.progress.desc": "在面板顶部显示阅读百分比与进度条。",
    "settings.memory.name": "记忆阅读位置",
    "settings.memory.desc": "按文件保存读到的位置，下次打开时提示跳回。",
    "settings.fade.name": "读过的刻度变淡",
    "settings.fade.desc":
      "已滚过部分对应的刻度会缩短并变淡，留下阅读痕迹。默认关闭——开着会让整列刻度显得发灰、不清晰。",
    "settings.reset.name": "恢复默认设置",
    "settings.reset.desc": "将所有设置（原版与扩展）恢复为默认值，并立即刷新当前视图。",
    "settings.reset.ariaName": "将所有设置恢复为默认值",
    "settings.reset.confirmText": "确认将全部设置恢复为默认值？",
    "settings.reset.confirmBtn": "确认重置",
    "settings.reset.cancelBtn": "取消",
    "settings.sliderDefault.sr": "默认值：{value}",
    "rail.ariaLabel": "阅读位置轨道",
    "rail.badge.ariaLabel": "阅读进度",

    "command.toggleStatusBar": "切换阅读模式隐藏状态栏",
    "settings.group.layout": "布局与显示",
    "settings.group.interaction": "交互与反馈",
    "settings.group.appearance": "外观",
    "settings.railMode.name": "轨道模式与内容",
    "settings.railMode.desc": "选择滑块、仅进度条、进度条 + 刻度（默认）或仅刻度。",
    "settings.railMode.slider": "滑块",
    "settings.railMode.progress": "仅进度条",
    "settings.railMode.progress_ticks": "进度条 + 刻度（默认）",
    "settings.railMode.ticks": "仅刻度",
    "settings.railSide.name": "轨道所在边",
    "settings.railSide.desc": "选择轨道挂在屏幕的哪一边：右侧（默认）、左侧，或底部的横向轨道。",
    "settings.railSide.right": "右侧（默认）",
    "settings.railSide.left": "左侧",
    "settings.railSide.bottom": "底部（横向）",
    "settings.railPosition.name": "轨道位置",
    "settings.railPosition.desc": "从屏幕边缘到轨道首个像素的距离：贴齐 (0px，默认)、轻触 (8px)、偏移 (17px) 或底部。",
    "settings.railPosition.flush": "贴齐 (0px，默认)",
    "settings.railPosition.touching": "轻触 (8px)",
    "settings.railPosition.offset": "偏移 (17px)",
    "settings.railPosition.bottom": "底部 (bottom)",
    "settings.railLength.name": "长度 (%)",
    "settings.railLength.desc": "仅控制轨道占用百分比（进度条/刻度模式），不影响刻度大小。底部模式保留左右各 12px 边距；滑块模式铺满可用区域。",
    "settings.size.name": "尺寸 (%)",
    "settings.size.desc": "等比缩放进度线、圆点、滑块、位置条与所有刻度，保持各层级间的固定比例。",
    "settings.badgeContent.name": "气泡显示内容",
    "settings.badgeContent.desc": "选择气泡显示页码、百分比或禁用。",
    "settings.badgeContent.page": "页码",
    "settings.badgeContent.percent": "百分比",
    "settings.badgeContent.disabled": "禁用",
    "settings.pageFormat.name": "页码格式",
    "settings.pageFormat.desc": "选择页码显示样式（仅在气泡设为页码时启用）。",
    "settings.pageFormat.of": "9 of 86",
    "settings.pageFormat.slash": "9 / 86",
    "settings.pageFormat.current": "9",
    "settings.swipePageTurn.name": "横向滑动翻页",
    "settings.swipePageTurn.desc": "在正文区域水平滑动 60px 以上按整页翻页（避开左侧 30px 返回区、轨道、代码/表格与选中文本，默认关闭）。",
    "settings.headingTicks.name": "显示标题刻度",
    "settings.headingTicks.desc": "从 metadataCache 读取标题并按层级绘制更长、更粗的刻度。",
    "settings.currentHeading.name": "突出显示当前章节刻度",
    "settings.currentHeading.desc": "将当前正在阅读的章节的标题刻度用强调色绘制。",
    "settings.barHeadingMarks.name": "在进度条上显示标题标记",
    "settings.barHeadingMarks.desc": "在进度条和滑块轨道内部按标题层级绘制更深的标记线（支持所有含进度条或滑块的模式）。",
    "settings.longPress.name": "长按拖动显示章节标题",
    "settings.longPress.desc": "长按并拖动轨道时在气泡中显示对应章节标题。",
    "settings.hapticStrength.name": "震动反馈与强度",
    "settings.hapticStrength.desc": "拖动跨过标题刻度时的震动模式强度（0 = 关闭；低/中为单脉冲，高为双脉冲）。标尺小刻度不震动。",
    "settings.hideStatusBar.name": "阅读模式隐藏状态栏",
    "settings.hideStatusBar.desc": "仅在阅读视图下隐藏状态栏，保留三点菜单与模式切换按钮。",
    "settings.autoHide.name": "无操作自动隐藏 (秒)",
    "settings.autoHide.desc": "指定秒数无操作后淡出轨道并收回内容留白（0 = 永不隐藏）。",
    "settings.colorPreset.theme": "主题色",
    "settings.colorPreset.gray": "灰色",
    "settings.colorPreset.custom": "自定义颜色",
    "settings.colorCompleted.name": "已完成部分颜色",
    "settings.colorCompleted.desc": "控制进度线已读段、当前激活刻度、圆点与滑块。默认跟随主题色。",
    "settings.colorRemaining.name": "剩余部分颜色",
    "settings.colorRemaining.desc": "控制进度线未读段、未激活标题刻度、标尺小刻度与滑块轨道。默认跟随主题色。",
  },

  en: {
    "meta.desc":
      "Reading progress, heading navigation and position memory in a right-sidebar panel, plus a tick ruler along the note's right edge.",

    "view.name": "Rail",

    "command.open": "Open reading rail panel",
    "command.toggle": "Toggle reading rail panel",
    "command.resume": "Jump to last reading position",

    "notice.noRightLeaf": "Could not open the right sidebar",
    "notice.noNote": "No note is open",
    "notice.noMemory": "This note has no saved reading position yet",
    "notice.lastRead": "Last read {pct}%",
    "notice.previewOnly": "Switch to reading view before jumping",

    "panel.empty": "Open a Markdown note to enable the reading rail",
    "panel.noHeadings": "This note has no usable H2 headings",
    "panel.previewHint": "Progress is not tracked in live preview — switch to reading view",
    "panel.sectionCount": "{i} / {n} sections",
    "panel.sectionCountUnknown": "— / {n} sections",
    "panel.atTop": "(top of note)",
    "panel.resumeHint": "Last read {pct}% · jump back",

    "settings.diagnostics.name": "Diagnostics",
    "settings.diagnostics.desc": "Copies which element the rail measures and its scroll numbers, so a report can be sent without a console.",
    "settings.diagnostics.button": "Copy diagnostics",
    "settings.diagnostics.copied": "Diagnostics copied",
    "settings.diagnostics.failed": "Copy failed, try again",
    "settings.diagnostics.none": "Open a note first",
    "settings.usage":
      "The panel tracks scrolling read-only and never edits the note. The tick ruler hangs off the content container; click any height to jump to that position.",
    "settings.level.name": "Heading levels",
    "settings.level.desc": "Which heading levels appear in the panel and rail (ranges starting at H1 or H2).",
    "settings.level.opt1_2": "H1–H2",
    "settings.level.opt1_3": "H1–H3",
    "settings.level.opt1_4": "H1–H4",
    "settings.level.opt1_6": "H1–H6",
    "settings.level.optTop3": "Top 3 levels only",
    "settings.progress.name": "Show progress",
    "settings.progress.desc": "Show the reading percentage and progress bar at the top of the panel.",
    "settings.memory.name": "Remember reading position",
    "settings.memory.desc":
      "Save the position per file and offer to jump back next time it opens.",
    "settings.fade.name": "Fade read ticks",
    "settings.fade.desc":
      "Ticks you have scrolled past shrink and fade, leaving a reading trail. Off by default — it makes the whole ruler look washed out.",
    "settings.reset.name": "Restore defaults",
    "settings.reset.desc":
      "Restore all original and extension settings to their defaults and repaint immediately.",
    "settings.reset.ariaName": "Restore all settings to defaults",
    "settings.reset.confirmText": "Reset all settings to their defaults?",
    "settings.reset.confirmBtn": "Confirm reset",
    "settings.reset.cancelBtn": "Cancel",
    "settings.sliderDefault.sr": "Default value: {value}",
    "rail.ariaLabel": "Reading position rail",
    "rail.badge.ariaLabel": "Reading progress",

    "command.toggleStatusBar": "Toggle hide status bar in reading view",
    "settings.group.layout": "Layout & display",
    "settings.group.interaction": "Interaction & feedback",
    "settings.group.appearance": "Appearance",
    "settings.railMode.name": "Rail mode & content",
    "settings.railMode.desc": "Choose classic full-height slider, progress bar only, progress + ticks (default), or ticks only.",
    "settings.railMode.slider": "Slider",
    "settings.railMode.progress": "Progress only",
    "settings.railMode.progress_ticks": "Progress + ticks (default)",
    "settings.railMode.ticks": "Ticks only",
    "settings.railSide.name": "Rail side",
    "settings.railSide.desc": "Which edge the rail hangs off: right (default), left, or a horizontal rail along the bottom.",
    "settings.railSide.right": "Right (default)",
    "settings.railSide.left": "Left",
    "settings.railSide.bottom": "Bottom (horizontal)",
    "settings.railPosition.name": "Rail position",
    "settings.railPosition.desc": "Measured from screen edge to the rail's first painted pixel: flush (0px, default), touching (8px), offset (17px), or bottom.",
    "settings.railPosition.flush": "Flush (0px, default)",
    "settings.railPosition.touching": "Touching (8px)",
    "settings.railPosition.offset": "Offset (17px)",
    "settings.railPosition.bottom": "Bottom (above buttons)",
    "settings.railLength.name": "Length (%)",
    "settings.railLength.desc": "Controls rail span percentage without changing tick size. Bottom keeps 12px side margins; slider fills the full available height.",
    "settings.size.name": "Size (%)",
    "settings.size.desc": "Scales progress bar, dot, slider thickness, position bar, and all ticks together while keeping fixed ratios.",
    "settings.badgeContent.name": "Badge content",
    "settings.badgeContent.desc": "Show page number, percentage, or disable the badge completely.",
    "settings.badgeContent.page": "Page number",
    "settings.badgeContent.percent": "Percentage",
    "settings.badgeContent.disabled": "Disabled",
    "settings.pageFormat.name": "Page number format",
    "settings.pageFormat.desc": "Display format for the page indicator (enabled when badge content is Page number).",
    "settings.pageFormat.of": "9 of 86",
    "settings.pageFormat.slash": "9 / 86",
    "settings.pageFormat.current": "9",
    "settings.swipePageTurn.name": "Horizontal swipe page turning",
    "settings.swipePageTurn.desc": "Swipe horizontally over the note (≥60px, |dx|≥1.5×|dy|) to turn one page. Skips left 30px edge, rail, horizontal scrollers, selections, inputs, and modals. Off by default.",
    "settings.headingTicks.name": "Show heading ticks",
    "settings.headingTicks.desc": "Render heading ticks from metadataCache sized and weighted by heading level.",
    "settings.currentHeading.name": "Highlight current section",
    "settings.currentHeading.desc": "Draw the heading mark of the section you are reading in the accent colour.",
    "settings.barHeadingMarks.name": "Show heading marks on bar",
    "settings.barHeadingMarks.desc": "Draw darker heading slices inside the progress bar and slider track, sized by heading level.",
    "settings.longPress.name": "Long-press heading bubble",
    "settings.longPress.desc": "Hold and drag along the rail to preview the section heading.",
    "settings.hapticStrength.name": "Haptic feedback & strength",
    "settings.hapticStrength.desc": "Vibration pattern strength when crossing heading ticks while dragging (0 = off; low/mid single pulse, high double pulse). Base ticks never vibrate.",
    "settings.hideStatusBar.name": "Hide status bar in reading view",
    "settings.hideStatusBar.desc": "Hide the status bar in reading view only while keeping the three-dot menu accessible.",
    "settings.autoHide.name": "Auto-hide rail when idle (s)",
    "settings.autoHide.desc": "Fade out the rail and remove content inset after idle seconds (0 = never hide).",
    "settings.colorPreset.theme": "Theme colour",
    "settings.colorPreset.gray": "Gray",
    "settings.colorPreset.custom": "Custom",
    "settings.colorCompleted.name": "Completed colour",
    "settings.colorCompleted.desc": "Sets the filled bar segment, active tick, dot, and slider thumb. Defaults to theme colour.",
    "settings.colorRemaining.name": "Remaining colour",
    "settings.colorRemaining.desc": "Sets the unfilled bar segment, inactive heading ticks, ruler ticks, and slider track. Defaults to theme colour.",
  },
};

const LOCALES = buildLocales();

/** 把公共表与本插件表合并；插件缺某语言时回落到英语。 */
function buildLocales() {
  const out = {};
  const langs = new Set([...Object.keys(COMMON), ...Object.keys(OWN)]);
  for (const lang of langs) {
    out[lang] = Object.assign(
      {},
      COMMON[lang] || COMMON.en,
      OWN[lang] || OWN.en
    );
  }
  return out;
}

/** 把公共表与本插件表合并；插件缺某语言时回落到英语。 */
function buildLocales() {
  const out = {};
  const langs = new Set([...Object.keys(COMMON), ...Object.keys(OWN)]);
  for (const lang of langs) {
    out[lang] = Object.assign(
      {},
      COMMON[lang] || COMMON.en,
      OWN[lang] || OWN.en
    );
  }
  return out;
}

/* ---------- 来自 i18n.js ---------- */
/* i18n —— 多语言运行时。

   为什么不用 Obsidian 的 moment.locale()：moment 只管日期格式化，不提供
   界面字符串表；而且用户在设置页切语言要即时生效，moment 的切换要等界面重建。

   设计约束：
   - t() 永不抛异常：缺键回落到英语，英语也缺就返回键名本身。
     设置页少一行字，好过整页白屏。
   - 支持 {name} 占位符；参数没给就原样保留，方便定位漏传。
   - 界面字符串全部集中在 locales.js，main.js 里不留字面量。

   这份 i18n.js 在四个自研插件里是同一份（各自复制，因为插件是独立仓库、
   不能互相 require）。改动请四处同步。 */

/** 设置页语言下拉框的定义顺序。 */
const LANGUAGE_OPTIONS = [
  { id: "auto", label: "跟随 Obsidian / Follow Obsidian" },
  { id: "zh", label: "简体中文" },
  { id: "en", label: "English" },
];

/**
 * 把偏好解析成实际语言 id。
 * "auto" 时读 Obsidian 的界面语言；任何异常都回落到英语 ——
 * 语言探测失败不值得让设置页打不开。
 */
function resolveLanguage(pref) {
  if (pref && pref !== "auto" && LOCALES[pref]) return pref;
  try {
    const raw =
      window.localStorage.getItem("language") ||
      document.documentElement.lang ||
      "";
    const short = String(raw).toLowerCase().slice(0, 2);
    if (short && LOCALES[short]) return short;
  } catch (e) {
    /* 忽略：回落英语 */
  }
  return "en";
}

function translate(lang, key, vars) {
  const table = LOCALES[lang] || LOCALES.en;
  let s = table[key];
  if (s === undefined) {
    const fb = LOCALES.en[key];
    s = fb === undefined ? key : fb;
  }
  if (!vars) return s;
  return String(s).replace(/\{(\w+)\}/g, (m, name) =>
    vars[name] === undefined ? m : String(vars[name])
  );
}

/** 绑定插件实例：读 settings.language，暴露 t()。 */
function bindI18n(plugin) {
  const current = () =>
    resolveLanguage(plugin && plugin.settings ? plugin.settings.language : "auto");

  plugin.i18n = {
    get resolved() {
      return current();
    },
    t(key, vars) {
      return translate(current(), key, vars);
    },
    options: LANGUAGE_OPTIONS,
  };
  return plugin.i18n;
}

/* ======================== 内联模块结束 ======================== */
const VIEW_TYPE = "reading-rail-sidebar";
const RIBBON_ICON = "align-vertical-space-around";

const DEFAULTS = {
  maxLevel: 3,
  showProgress: true,
  rememberPosition: true,
  // 「读过的刻度变灰」默认关 —— qy：它会把整列刻度压得看不清。
  // 想要阅读痕迹时，在设置里打开即可（default false，不是删掉）。
  ticksReadFade: false,
  // 界面语言：auto / zh / en（见 i18n.js）。
  language: "auto",
};

const MEMORY_LIMIT = 300;
const SAVE_DELAY_MS = 900;
const ANCHOR_OFFSET = 28;
const RESUME_MIN_DELTA = 0.05;

/* ------------------------------------------------------------
   Extension defaults & constants (all values are OPEN DECISION
   recommendations pending owner confirmation; original DEFAULTS
   above are completely untouched).
   ------------------------------------------------------------ */
const EXTENSION_DEFAULTS = {
  railMode: "progress_ticks", // Combined mode + content: slider / progress / progress_ticks / ticks
  railPosition: "offset", // Default offset (17px), same as the original box model
  railSide: "right", // right / left / bottom: which edge the rail hangs off
  sizeScalePct: 100, // Single unified size scale (line, dot, slider, all ticks)
  railLengthPct: 46, // Span percentage for non-slider modes
  badgeContent: "percent", // page / percent / disabled
  pageNumberFormat: "of", // of / slash / current
  maxLevel: "top3", // New installs show the three highest levels in the note; a saved choice is kept
  highlightCurrentHeading: false, // Accent the heading mark of the section being read
  showBarHeadingMarks: true, // Darker heading slices inside the progress bar & slider track
  showLongPressHeading: true, // Long-press section heading bubble toggle
  hapticStrengthMs: 40, // 0 = off, 1..60 = vibration pattern intensity
  railAutoHideSeconds: 0, // 0 = never hide, 1..15 seconds
  hideStatusBarReading: false, // Reading view only
  colorCompletedPreset: "theme",
  colorCompletedCustom: "",
  colorRemainingPreset: "theme",
  colorRemainingCustom: "",
  modeSettings: {}, // Per-(mode, position) remembered slider values
};

const AUTO_HIDE_MIN_S = 0;
const AUTO_HIDE_MAX_S = 15;

const MODE_SETTING_KEYS = [
  "sizeScalePct",
  "railLengthPct",
  "hapticStrengthMs",
];

// Vertical defaults (flush, touching, offset) keep exact original plugin values.
// Horizontal (bottom) defaults use a more compact scale (85%) and wide 95% span inside 12px margins.
const VERTICAL_MODE_DEFAULTS = {
  sizeScalePct: 100,
  railLengthPct: 46,
  hapticStrengthMs: 40,
};

const BOTTOM_MODE_DEFAULTS = {
  sizeScalePct: 85,
  railLengthPct: 95,
  hapticStrengthMs: 40,
};

// Single source of truth keyed by (mode, position): used on first entry, slider markers, and Reset.
const MODE_POSITION_DEFAULTS = {
  slider: {
    flush: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    touching: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    offset: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    bottom: Object.assign({}, BOTTOM_MODE_DEFAULTS),
  },
  progress: {
    flush: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    touching: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    offset: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    bottom: Object.assign({}, BOTTOM_MODE_DEFAULTS),
  },
  progress_ticks: {
    flush: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    touching: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    offset: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    bottom: Object.assign({}, BOTTOM_MODE_DEFAULTS),
  },
  ticks: {
    flush: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    touching: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    offset: Object.assign({}, VERTICAL_MODE_DEFAULTS),
    bottom: Object.assign({}, BOTTOM_MODE_DEFAULTS),
  },
};

const POSITION_GAP_PX = {
  flush: 0,
  touching: 8,
  offset: 17,
};

const MAX_HEAD_RETRIES = 3;
const HEAD_RETRY_DELAY_MS = 350;
const DRAG_MOVE_THRESHOLD_PX = 6;
const RESERVE_MARGIN_PX = 8;
const BOTTOM_CLEARANCE_PX = 68;
const RESERVE_BASE_CROSS_PX = 36;
const RESERVE_BADGE_GAP_PX = 4;
const RESERVE_BADGE_FALLBACK_H = 18;
const BADGE_TOP_OFFSET_PX = 2;
const BADGE_CLEARANCE_GAP_PX = 4;
const HAPTIC_MIN_MS = 0;
const HAPTIC_ACTIVE_MIN_MS = 5;
const HAPTIC_FELT_FLOOR_MS = 20;
const HAPTIC_MAX_MS = 60;
const HAPTIC_MIN_STEP_MS = 3;
const LONG_PRESS_BUILT_IN_MS = 300;
const PAGE_TURN_DURATION_MS = 200;

const BASE_LINE_THICKNESS_PX = 2;
const BASE_SLIDER_THICKNESS_PX = 4;
const BASE_DOT_DIAMETER_PX = 10;

// Final ruler geometry:
//   Filler ticks:  constant 12px x 1px muted @ 0.55 (no density curve)
//   Heading marks: 28 / 24 / 19 / 16px long, 2px thick, var(--text-normal) @ 0.9
//   Position bar:  28px x 2px accent @ 0.58 (shown in progress_ticks only)
//   Bar slices:    width of bar/slider, thickness 4 / 3 / 2 / 1.5px (controlled by showBarHeadingMarks)
const FILLER_TICK_LENGTH_PX = 12;
const FILLER_TICK_THICKNESS_PX = 1;
const FILLER_TARGET_PITCH_PX = 16;
const POSITION_BAR_LENGTH_PX = 28;
const POSITION_BAR_THICKNESS_PX = 2;

const THEME_ACCENT_VAR = "var(--interactive-accent)";
const THEME_ACCENT_HOVER_VAR = "var(--interactive-accent-hover)";
const MUTED_GRAY_VAR = "var(--rrs-muted)";

const RULER_HEAD_THICKNESS = [2, 2, 2, 2];
const RULER_HEAD_LENGTH = [28, 24, 19, 16];
const BAR_MARK_THICKNESS = [4, 3, 2, 1.5];

const VALID_MODES = new Set(["slider", "progress", "progress_ticks", "ticks"]);
const VALID_POSITIONS = new Set(["flush", "touching", "offset", "bottom"]);
const VALID_BADGE_CONTENTS = new Set(["page", "percent", "disabled"]);
const VALID_PAGE_FORMATS = new Set(["slash", "of", "current"]);
const VALID_COLOR_PRESETS = new Set(["theme", "gray", "custom"]);
const VALID_HEADING_RANGES = new Set(["1-2", "1-3", "1-4", "1-6", "top3"]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** Parse Heading levels setting (supports original numbers 2..6 and H1 ranges "1-2".."1-6"). */
function parseHeadingLevelRange(value) {
  if (typeof value === "string") {
    const m = /^([1-6])-([1-6])$/.exec(value.trim());
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      return { minLevel: Math.min(a, b), maxLevel: Math.max(a, b) };
    }
  }
  const n = Number(value);
  if (Number.isFinite(n) && n >= 1 && n <= 6) {
    const clamped = Math.round(n);
    return { minLevel: clamped === 1 ? 1 : 2, maxLevel: Math.max(2, clamped) };
  }
  return { minLevel: 2, maxLevel: 3 };
}

/**
 * Which heading levels to show, plus each level's mark rank (0 = longest mark).
 * "top3" shows the three highest levels that actually exist in the note, in
 * ascending order, and gives them the H1/H2/H3 mark lengths in that order.
 */
function resolveHeadingLevels(headings, setting) {
  const list = Array.isArray(headings) ? headings : [];
  const present = Array.from(
    new Set(
      list
        .map((h) => Math.min(6, Math.max(1, Number(h && h.level) || 1)))
        .filter((n) => Number.isFinite(n))
    )
  ).sort((a, b) => a - b);
  if (String(setting).trim() === "top3") {
    const top = present.slice(0, 3);
    const rank = new Map();
    top.forEach((level, i) => rank.set(level, i));
    return {
      mode: "top3",
      levels: new Set(top),
      rank,
      minLevel: top.length ? top[0] : 1,
      maxLevel: top.length ? top[top.length - 1] : 6,
    };
  }
  const range = parseHeadingLevelRange(setting);
  return { mode: "range", levels: null, rank: null, minLevel: range.minLevel, maxLevel: range.maxLevel };
}

function scrollerCandidates(view) {
  const v = view || null;
  if (!v) return [];
  const container = v.containerEl || null;
  const previewModeEl = v.previewMode && v.previewMode.containerEl ? v.previewMode.containerEl : null;
  const isPreview = v.getMode ? v.getMode() === "preview" : true;
  const cands = [];
  const push = (el) => {
    if (el && cands.indexOf(el) < 0) cands.push(el);
  };
  const q = (root, sel) => {
    try {
      return root && typeof root.querySelector === "function" ? root.querySelector(sel) : null;
    } catch (e) {
      return null;
    }
  };
  if (isPreview) {
    // Upstream 0.2.3: the preview container can itself be the scrolling element.
    try {
      if (previewModeEl && typeof previewModeEl.matches === "function" &&
          previewModeEl.matches(".markdown-preview-view")) push(previewModeEl);
    } catch (e) { /* ignore */ }
    push(q(container, ".markdown-reading-view"));
    push(q(previewModeEl, ".markdown-preview-view"));
    push(q(container, ".markdown-preview-view"));
    push(q(container, ".markdown-preview-sizer"));
  } else {
    push(q(container, ".cm-scroller"));
    push(q(container, ".markdown-source-view .cm-scroller"));
  }
  push(q(container, ".markdown-preview-view"));
  push(q(container, ".cm-scroller"));
  push(container);
  return cands;
}

function resolveScroller(view) {
  const cands = scrollerCandidates(view);
  if (!cands.length) return null;
  const container = (view || {}).containerEl || null;

  const hasRange = (el) => {
    if (!el) return false;
    const sh = Number(el.scrollHeight) || 0;
    const ch = Number(el.clientHeight) || 0;
    return sh > ch + 1;
  };
  const scrollsByStyle = (el) => {
    if (!el) return false;
    try {
      if (typeof getComputedStyle !== "function") return false;
      const oy = getComputedStyle(el).overflowY;
      return oy === "auto" || oy === "scroll" || oy === "overlay";
    } catch (e) {
      return false;
    }
  };

  for (let i = 0; i < cands.length; i++) if (hasRange(cands[i])) return cands[i];
  for (let i = 0; i < cands.length; i++) if (scrollsByStyle(cands[i])) return cands[i];
  // Nothing has scroll range yet (still laying out): prefer the reading view
  // or the source scroller over the leaf container.
  for (let i = 0; i < cands.length; i++) if (cands[i] && cands[i] !== container) return cands[i];
  return container || null;
}


class ReadingRailView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.file = null;
    this.docView = null;
    this.lastView = null;
    this.resumeKey = null;
    this.headings = [];
    this.itemEls = [];
    this.headingEls = [];
    this.activeIndex = -1;
    this.scroller = null;
    this.onScroll = null;
    this.frame = null;
    this.saveTimer = null;
    this.pendingProgress = null;
  }

  getViewType() {
    return VIEW_TYPE;
  }

  getDisplayText() {
    return this.plugin.i18n.t("view.name");
  }

  getIcon() {
    return RIBBON_ICON;
  }

  async onOpen() {
    this.buildSkeleton();

    this.registerEvent(
      this.app.workspace.on("file-open", () => this.refresh())
    );
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (leaf && leaf.view instanceof MarkdownView) this.refresh();
      })
    );
    // 阅读/实时预览切换不会触发上面两个事件，但会触发 layout-change。
    // 同一篇笔记时只重挂滚动监听，避免整棵树重建导致闪烁。
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        if (!this.file) return;
        const view = this.resolveMarkdownView();
        if (view && view.file && this.file && view.file.path === this.file.path) {
          this.docView = view;
          this.attachScroll();
          this.updateProgress();
        } else {
          this.refresh();
        }
      })
    );
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (this.file && file.path === this.file.path) this.refresh();
      })
    );

    this.refresh();
  }

  async onClose() {
    this.detachScroll();
    this.flushMemory();
  }

  /* ---------- 骨架 ---------- */

  buildSkeleton() {
    const root = this.contentEl;
    root.empty();
    root.addClass("rrs-root");

    const head = root.createDiv({ cls: "rrs-head" });
    const row = head.createDiv({ cls: "rrs-head-row" });
    this.percentEl = row.createSpan({ cls: "rrs-percent", text: "—" });
    this.countEl = row.createSpan({ cls: "rrs-count", text: "" });

    this.barEl = head.createDiv({ cls: "rrs-bar" });
    this.barFillEl = this.barEl.createDiv({ cls: "rrs-bar-fill" });

    this.currentEl = head.createDiv({ cls: "rrs-current", text: "" });
    this.resumeEl = head.createDiv({ cls: "rrs-resume" });

    this.treeEl = root.createDiv({ cls: "rrs-tree" });
  }

  /* ---------- 数据 ---------- */

  resolveMarkdownView() {
    const active = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (active) {
      this.lastView = active;
      return active;
    }
    // 点侧栏会把 active leaf 抢走，回退到上一次的 Markdown 视图
    const last = this.lastView;
    if (last && last.containerEl && last.containerEl.isConnected) return last;

    // 面板刚打开时可能还没有 lastView，从已打开的 md 视图里挑一个
    const leaves = this.app.workspace.getLeavesOfType("markdown");
    for (const leaf of leaves) {
      if (leaf.view instanceof MarkdownView && leaf.view.file) {
        this.lastView = leaf.view;
        return leaf.view;
      }
    }
    return null;
  }

  collectHeadings(file) {
    const cache = this.app.metadataCache.getFileCache(file);
    const raw = (cache && cache.headings) || [];
    const plan = resolveHeadingLevels(raw, this.plugin.settings.maxLevel);
    return raw
      .filter((h) =>
        plan.levels
          ? plan.levels.has(Math.min(6, Math.max(1, Number(h.level) || 1)))
          : h.level >= plan.minLevel && h.level <= plan.maxLevel
      )
      .sort((a, b) => a.position.start.line - b.position.start.line);
  }

  /**
   * The element that actually scrolls this note. Reading view on mobile scrolls
   * .markdown-reading-view while .markdown-preview-view stays fixed, and the
   * desktop reading view is the other way round, so the candidate that really
   * has scroll range wins instead of a hardcoded selector.
   */
  scrollerCandidates(view) {
    return scrollerCandidates(view || this.docView);
  }

  resolveScroller(view) {
    return resolveScroller(view || this.docView);
  }

  getScroller() {
    return resolveScroller(this.docView);
  }

  /** One block of text the user can copy from settings and send back. */
  buildDiagnostics() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView) || this.docView;
    const scroller = this.resolveScroller(view);
    const metricsSource = this.plugin && typeof this.plugin.getContentScrollMetrics === "function" ? this.plugin : this;
    const m = typeof metricsSource.getContentScrollMetrics === "function"
      ? metricsSource.getContentScrollMetrics(scroller)
      : { ratio: 0 };
    const label = (el) => {
      if (!el) return "(none)";
      const cls = typeof el.className === "string" ? el.className : "";
      const tag = String(el.tagName || "").toLowerCase();
      return (tag + (cls ? "." + cls.trim().split(/\s+/).join(".") : "")) || tag;
    };
    const line = (el) => {
      if (!el) return "  (none)";
      const sh = Number(el.scrollHeight) || 0;
      const ch = Number(el.clientHeight) || 0;
      return (
        "  " + label(el) +
        "  top=" + (Number(el.scrollTop) || 0) +
        " scrollHeight=" + sh +
        " clientHeight=" + ch +
        " range=" + Math.max(0, sh - ch)
      );
    };
    const cands = this.scrollerCandidates(view);
    const lines = [];
    lines.push("Reading Rail Sidebar diagnostics");
    lines.push("version: " + (this.plugin && this.plugin.manifest ? this.plugin.manifest.version : "?"));
    lines.push("mode: " + (view && view.getMode ? view.getMode() : "?"));
    lines.push("file: " + ((this.plugin && this.plugin.ticksFilePath) || this.ticksFilePath || (view && view.file ? view.file.path : "?")));
    lines.push("measured: " + label(scroller));
    const badgeEl = (this.plugin && this.plugin.ticksPageEl) || this.ticksPageEl || null;
    lines.push("ratio: " + Number(m.ratio || 0).toFixed(4) + "  badge: " + (badgeEl ? badgeEl.textContent : "?"));
    lines.push("candidates:");
    cands.forEach((el) => lines.push(line(el)));
    return lines.join("\n");
  }

  async copyDiagnostics() {
    let text = "";
    try {
      text = this.buildDiagnostics();
    } catch (e) {
      return false;
    }
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      /* fall through to the textarea path */
    }
    try {
      if (typeof document !== "undefined" && document.body) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
        document.body.removeChild(ta);
        return Boolean(ok);
      }
    } catch (e) {
      /* ignore */
    }
    return false;
  }

  /* ---------- 渲染 ---------- */

  refresh() {
    const view = this.resolveMarkdownView();
    const file = view ? view.file : this.app.workspace.getActiveFile();

    if (!view || !file || !file.path || file.extension !== "md") {
      if (this.file) this.flushMemory();
      this.file = null;
      this.docView = null;
      this.detachScroll();
      this.renderEmpty(this.plugin.i18n.t("panel.empty"));
      return;
    }

    const switched = !this.file || this.file.path !== file.path;
    if (switched) this.flushMemory();

    this.file = file;
    this.docView = view;
    this.resumeKey = null;
    this.headings = this.collectHeadings(file);
    this.activeIndex = -1;
    this.renderTree();
    this.attachScroll();
    this.updateProgress();
  }

  renderEmpty(message) {
    this.headings = [];
    this.itemEls = [];
    this.resumeKey = null;
    this.treeEl.empty();
    this.treeEl.createDiv({ cls: "rrs-note", text: message });
      this.percentEl.setText("—");
      this.setBarFill(0);
    this.countEl.setText("");
    this.currentEl.setText("");
    this.resumeEl.empty();
  }

  renderTree() {
    this.treeEl.empty();
    this.itemEls = [];
    this.activeIndex = -1;

    if (!this.headings.length) {
      this.treeEl.createDiv({
        cls: "rrs-note",
        text: this.plugin.i18n.t("panel.noHeadings"),
      });
      return;
    }

    for (let i = 0; i < this.headings.length; i++) {
      const h = this.headings[i];
      const el = this.treeEl.createDiv({ cls: "rrs-item rrs-l" + h.level });
      // metadataCache 给的是原始 markdown 文本：[[页|别名]] 要显示成「别名」、
      // [[页]] 显示成「页」，否则面板里会直接露出双链语法。
      el.createSpan({
        cls: "rrs-item-text",
        text: this.displayHeading(h.heading),
      });
      el.dataset.line = String(h.position.start.line);
      if (typeof el.setAttr === "function") {
        el.setAttr("role", "button");
        el.setAttr("tabindex", "0");
      }
      el.addEventListener("click", () => this.goTo(i));
      el.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          this.goTo(i);
        }
      });
      this.itemEls.push(el);
    }
  }

  /** 把标题里的 wiki 链接还原成可读文本 */
  displayHeading(raw) {
    return String(raw || "")
      .replace(/\[\[[^\]|]*\|([^\]]+)\]\]/g, "$1")
      .replace(/\[\[([^\]]+)\]\]/g, "$1");
  }

  /* ---------- 滚动跟踪 ---------- */

  attachScroll() {
    const scroller = this.getScroller();
    if (scroller === this.scroller) return;
    this.detachScroll();
    this.scroller = scroller;
    if (!scroller) return;

    this.onScroll = () => {
      if (this.frame !== null) return;
      this.frame = window.requestAnimationFrame(() => {
        this.frame = null;
        this.updateProgress();
      });
    };
    scroller.addEventListener("scroll", this.onScroll, { passive: true });
    this.collectHeadingEls();
  }

  detachScroll() {
    if (this.scroller && this.onScroll) {
      this.scroller.removeEventListener("scroll", this.onScroll);
    }
    if (this.frame !== null) {
      window.cancelAnimationFrame(this.frame);
      this.frame = null;
    }
    this.scroller = null;
    this.onScroll = null;
    this.headingEls = [];
  }

  collectHeadingEls() {
    this.headingEls = [];
    if (!this.scroller) return;
    const plan = resolveHeadingLevels(this.headings || [], this.plugin.settings.maxLevel);
    const sel = [];
    if (plan.levels && plan.levels.size) {
      Array.from(plan.levels).sort((a, b) => a - b).forEach((l) => sel.push("h" + l));
    } else if (plan.levels) {
      // top3 with no known levels yet: collect every level, the plan narrows on the next paint
      for (let l = 1; l <= 6; l++) sel.push("h" + l);
    } else {
      for (let l = plan.minLevel; l <= plan.maxLevel; l++) sel.push("h" + l);
    }
    try {
      this.headingEls = Array.from(this.scroller.querySelectorAll(sel.join(",")));
    } catch (e) {
      this.headingEls = [];
    }
  }

  findActiveIndex() {
    if (!this.scroller) return -1;
    if (!this.headingEls.length && this.headings.length) this.collectHeadingEls();
    if (!this.headingEls.length) return -1;

    const scrollerTop = this.scroller.getBoundingClientRect().top;
    const anchor = scrollerTop + ANCHOR_OFFSET;
    let idx = -1;
    for (let i = 0; i < this.headingEls.length; i++) {
      const rect = this.headingEls[i].getBoundingClientRect();
      if (rect.top <= anchor) idx = i;
      else break;
    }
    if (idx >= this.headings.length) idx = this.headings.length - 1;
    return idx;
  }

  /**
   * 进度条填充宽度集中在一处设置。
   *
   * 不把重置写成散落的字面量赋值（形如 元素.style.某属性 = "0%"）：逐元素的静态
   * 样式赋值会被目录审查的 obsidianmd/no-static-styles-assignment 判为错误 ——
   * 值必须是运行时算出来的，或者交给 CSS 类。走一个方法既满足这条，也去掉了重复。
   */
  setBarFill(pct) {
    this.barFillEl.style.width = pct + "%";
  }

  updateProgress() {
    const scroller = this.scroller;

    if (!scroller) {
      this.percentEl.setText("—");
      this.setBarFill(0);
      this.countEl.setText("");
      this.currentEl.setText(this.plugin.i18n.t("panel.previewHint"));
      this.resumeEl.empty();
      return;
    }

    const progress = this.plugin.getContentScrollMetrics(scroller).ratio;

    if (this.plugin.settings.showProgress) {
      const pct = Math.round(progress * 100);
      this.percentEl.setText(pct + "%");
      this.setBarFill(pct);
    }

    this.setActive(this.findActiveIndex());
    this.renderResumeHint(progress);

    if (this.plugin.settings.rememberPosition) {
      this.scheduleMemory(progress);
    }
  }

  setActive(index) {
    if (this.activeIndex === index) return;
    const prev = this.itemEls[this.activeIndex];
    if (prev) prev.removeClass("is-active");

    this.activeIndex = index;
    const el = this.itemEls[index];
    if (el) {
      el.addClass("is-active");
      this.scrollItemIntoView(el);
      this.currentEl.setText(this.headings[index].heading);
      this.countEl.setText(
        this.plugin.i18n.t("panel.sectionCount", {
          i: index + 1,
          n: this.headings.length,
        })
      );
    } else {
      this.currentEl.setText(
        this.headings.length ? this.plugin.i18n.t("panel.atTop") : ""
      );
      this.countEl.setText(
        this.headings.length
          ? this.plugin.i18n.t("panel.sectionCountUnknown", {
              n: this.headings.length,
            })
          : ""
      );
    }
  }

  scrollItemIntoView(el) {
    const tree = this.treeEl;
    if (!tree) return;
    const top = el.offsetTop;
    const bottom = top + el.offsetHeight;
    if (top < tree.scrollTop) {
      tree.scrollTop = Math.max(0, top - 8);
    } else if (bottom > tree.scrollTop + tree.clientHeight) {
      tree.scrollTop = bottom - tree.clientHeight + 8;
    }
  }

  /* ---------- 交互 ---------- */

  goTo(index) {
    const h = this.headings[index];
    const view = this.docView;
    if (!h || !view) return;

    const line = h.position.start.line;
    let ok = false;
    try {
      const mode = view.currentMode;
      if (mode && typeof mode.applyScroll === "function") {
        ok = mode.applyScroll(line) !== false;
      }
    } catch (e) {
      ok = false;
    }
    if (!ok) {
      try {
        view.previewMode.applyScroll(line);
      } catch (e) {
        /* 视图尚未就绪时静默跳过 */
      }
    }
  }

  resumeTo(progress) {
    const scroller = this.scroller;
    if (!scroller) {
      new Notice(this.plugin.i18n.t("notice.previewOnly"));
      return;
    }
    const maxScroll =
      this.plugin && typeof this.plugin.getContentScrollMetrics === "function"
        ? this.plugin.getContentScrollMetrics(scroller).maxScroll
        : scroller.scrollHeight - scroller.clientHeight;
    if (maxScroll <= 0) return;
    const behavior =
      this.plugin &&
      typeof this.plugin.prefersReducedMotion === "function" &&
      this.plugin.prefersReducedMotion()
        ? "auto"
        : "smooth";
    scroller.scrollTo({
      top: Math.round(progress * maxScroll),
      behavior,
    });
  }

  renderResumeHint(progress) {
    const clear = () => {
      if (this.resumeKey !== null) {
        this.resumeEl.empty();
        this.resumeKey = null;
      }
    };

    if (!this.plugin.settings.rememberPosition || !this.file) return clear();

    const mem = this.plugin.getMemory(this.file.path);
    if (!mem || typeof mem.progress !== "number") return clear();
    // 离得够远才值得提示（< 5% 说明本来就在上次的位置附近）
    if (Math.abs(mem.progress - progress) < RESUME_MIN_DELTA) return clear();

    // 滚动是每帧调用的，这里只在百分比真的变化时才重建 DOM
    const key = Math.round(mem.progress * 100);
    if (key === this.resumeKey) return;
    this.resumeKey = key;

    this.resumeEl.empty();
    const btn = this.resumeEl.createSpan({
      cls: "rrs-resume-btn",
      text: this.plugin.i18n.t("panel.resumeHint", { pct: key }),
    });
    if (typeof btn.setAttr === "function") {
      btn.setAttr("role", "button");
      btn.setAttr("tabindex", "0");
    }
    btn.addEventListener("click", () => this.resumeTo(mem.progress));
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        this.resumeTo(mem.progress);
      }
    });
  }

  /* ---------- 位置记忆 ---------- */

  scheduleMemory(progress) {
    this.pendingProgress = progress;
    if (this.saveTimer !== null) return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      this.flushMemory();
    }, SAVE_DELAY_MS);
  }

  flushMemory() {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.pendingProgress === null || !this.file) return;
    const progress = this.pendingProgress;
    this.pendingProgress = null;
    const heading = this.headings[this.activeIndex];
    this.plugin.setMemory(
      this.file.path,
      progress,
      heading ? heading.heading : ""
    );
  }
}

class ReadingRailSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  captureScrollState(containerEl) {
    const saved = [];
    let el = containerEl;
    while (el) {
      if (typeof el.scrollTop === "number") {
        saved.push({ el, top: el.scrollTop });
      }
      el = el.parentElement || null;
    }
    return saved;
  }

  restoreScrollState(saved) {
    if (!saved || !saved.length) return;
    const apply = () => {
      for (const item of saved) {
        if (item.el && item.el.isConnected !== false) {
          item.el.scrollTop = item.top;
        }
      }
    };
    apply();
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(apply);
    }
  }

  display() {
    const { containerEl } = this;
    const t = (k, v) => this.plugin.i18n.t(k, v);
    const scrollState = this.captureScrollState(containerEl);
    containerEl.empty();
    containerEl.createEl("h3", { text: "Reading Rail" });

    new Setting(containerEl)
      .setName(t("settings.language.name"))
      .setDesc(t("settings.language.desc"))
      .addDropdown((drop) => {
        for (const opt of this.plugin.i18n.options) {
          drop.addOption(opt.id, opt.label);
        }
        drop.setValue(this.plugin.settings.language || "auto").onChange(
          async (value) => {
            this.plugin.settings.language = value;
            await this.plugin.saveAll();
            this.refreshViews();
            this.display();
          }
        );
      });

    containerEl.createDiv({ cls: "rrs-usage" }, (el) => {
      el.createEl("p", { text: t("settings.usage") });
    });

    new Setting(containerEl)
      .setName(t("settings.level.name"))
      .setDesc(t("settings.level.desc"))
      .addDropdown((drop) =>
        drop
          .addOption("1-2", t("settings.level.opt1_2"))
          .addOption("1-3", t("settings.level.opt1_3"))
          .addOption("1-4", t("settings.level.opt1_4"))
          .addOption("1-6", t("settings.level.opt1_6"))
          .addOption("top3", t("settings.level.optTop3"))
          .setValue(String(this.plugin.settings.maxLevel))
          .onChange(async (value) => {
            this.plugin.settings.maxLevel = VALID_HEADING_RANGES.has(value)
              ? value
              : Number(value);
            await this.plugin.saveAll();
            this.refreshViews();
            if (typeof this.plugin.applyRailSettingsAndRepaint === "function") {
              this.plugin.applyRailSettingsAndRepaint();
            }
          })
      );

    new Setting(containerEl)
      .setName(t("settings.progress.name"))
      .setDesc(t("settings.progress.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.showProgress)
          .onChange(async (value) => {
            this.plugin.settings.showProgress = value;
            await this.plugin.saveAll();
            this.refreshViews();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.memory.name"))
      .setDesc(t("settings.memory.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.rememberPosition)
          .onChange(async (value) => {
            this.plugin.settings.rememberPosition = value;
            await this.plugin.saveAll();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.fade.name"))
      .setDesc(t("settings.fade.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.ticksReadFade)
          .onChange(async (value) => {
            this.plugin.settings.ticksReadFade = value;
            await this.plugin.saveAll();
            // 关掉时要把已加上的 is-read 全部清掉，否则残留在 DOM 上
            if (!value) {
              const base = this.plugin.ticksBaseEl;
              if (base) {
                for (const tk of base.children) tk.classList.remove("is-read");
              }
            } else {
              this.plugin.updateTicks();
            }
          })
      );

    this.renderExtensionSettings(containerEl, t);

    this.renderFooter(containerEl, t);

    const resetSetting = new Setting(containerEl)
      .setName(t("settings.reset.name"))
      .setDesc(t("settings.reset.desc"));
    const executeReset = async () => {
      // Preserve current UI language, mode, and position so Reset matches the visible slider default markers
      const keepLang = this.plugin.settings.language;
      const keepMode = this.plugin.getRailMode();
      const keepPos = this.plugin.getRailPosition();
      const modePosDefaults = this.plugin.getModeDefaults(keepMode, keepPos);
      this.plugin.settings = Object.assign(
        {},
        DEFAULTS,
        EXTENSION_DEFAULTS,
        modePosDefaults,
        {
          railMode: keepMode,
          railPosition: keepPos,
          modeSettings: {},
          language: keepLang,
        }
      );
      await this.plugin.saveAll();
      if (typeof this.plugin.refreshTicks === "function") {
        this.plugin.refreshTicks();
      }
      this.plugin.applyRailSettingsAndRepaint();
      if (typeof this.plugin.syncImmersiveMode === "function") {
        this.plugin.syncImmersiveMode();
      }
      if (typeof this.plugin.syncAutoHideState === "function") {
        this.plugin.syncAutoHideState();
      }
      this.refreshViews();
      new Notice(t("common.reset.done"));
      this.display();
      if (this.resetStatusEl) this.resetStatusEl.textContent = t("common.reset.done");
    };
    let resetBtnEl = null;
    let confirmBox = null;
    resetSetting.addButton((b) => {
      b.setButtonText(t("common.reset"));
      resetBtnEl = b.buttonEl || null;
      if (resetBtnEl && typeof resetBtnEl.setAttribute === "function") {
        resetBtnEl.setAttribute("aria-label", t("settings.reset.ariaName"));
        resetBtnEl.setAttribute("aria-expanded", "false");
      }
      b.onClick(() => {
        if (!confirmBox) {
          executeReset();
          return;
        }
        const opening = confirmBox.hidden;
        confirmBox.hidden = !opening;
        if (resetBtnEl) resetBtnEl.setAttribute("aria-expanded", opening ? "true" : "false");
        if (opening) {
          const cancelBtn = confirmBox.querySelector(".rrs-reset-cancel");
          if (cancelBtn && typeof cancelBtn.focus === "function") cancelBtn.focus();
        }
      });
    });

    if (typeof document !== "undefined" && resetSetting.settingEl !== null) {
      const hostEl = resetSetting.settingEl || resetSetting.el || containerEl;
      confirmBox = document.createElement("div");
      confirmBox.className = "rrs-reset-confirm";
      confirmBox.hidden = true;
      confirmBox.setAttribute("role", "group");
      confirmBox.setAttribute("aria-label", t("settings.reset.confirmText"));

      const msg = document.createElement("span");
      msg.className = "rrs-reset-confirm-text";
      msg.textContent = "⚠ " + t("settings.reset.confirmText");
      confirmBox.appendChild(msg);

      const actions = document.createElement("span");
      actions.className = "rrs-reset-confirm-actions";

      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.className = "rrs-reset-confirm-btn mod-warning";
      confirmBtn.textContent = t("settings.reset.confirmBtn");
      confirmBtn.addEventListener("click", () => {
        confirmBox.hidden = true;
        if (resetBtnEl) resetBtnEl.setAttribute("aria-expanded", "false");
        executeReset();
      });

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "rrs-reset-cancel";
      cancelBtn.textContent = t("settings.reset.cancelBtn");
      cancelBtn.addEventListener("click", () => {
        confirmBox.hidden = true;
        if (resetBtnEl) {
          resetBtnEl.setAttribute("aria-expanded", "false");
          if (typeof resetBtnEl.focus === "function") resetBtnEl.focus();
        }
      });

      confirmBox.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          cancelBtn.click();
        }
      });

      actions.appendChild(confirmBtn);
      actions.appendChild(cancelBtn);
      confirmBox.appendChild(actions);
      if (hostEl && typeof hostEl.appendChild === "function") {
        hostEl.appendChild(confirmBox);
      }

      const status = document.createElement("div");
      status.className = "rrs-sr-only";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      status.setAttribute("aria-atomic", "true");
      this.resetStatusEl = status;
      containerEl.appendChild(status);
    }

    this.associateSettingLabels(containerEl);
    this.restoreScrollState(scrollState);
  }

  associateSettingLabels(containerEl) {
    if (!containerEl || typeof containerEl.querySelectorAll !== "function") return;
    const rows = containerEl.querySelectorAll(".setting-item");
    let idx = 0;
    for (const row of rows) {
      idx += 1;
      const nameEl = row.querySelector(".setting-item-name");
      const descEl = row.querySelector(".setting-item-description");
      const nameId = nameEl ? nameEl.id || `rrs-set-name-${idx}` : "";
      if (nameEl) nameEl.id = nameId;
      const descId =
        descEl && descEl.textContent && descEl.textContent.trim()
          ? descEl.id || `rrs-set-desc-${idx}`
          : "";
      if (descEl && descId) descEl.id = descId;

      const controls = row.querySelectorAll("select, input");
      for (const ctrl of controls) {
        if (nameId && !ctrl.getAttribute("aria-labelledby")) {
          ctrl.setAttribute("aria-labelledby", nameId);
        }
        if (descId) {
          const existing = ctrl.getAttribute("aria-describedby") || "";
          const parts = existing.split(/\s+/).filter(Boolean);
          if (!parts.includes(descId)) parts.unshift(descId);
          ctrl.setAttribute("aria-describedby", parts.join(" "));
        }
        if (ctrl.type === "checkbox") {
          ctrl.setAttribute("role", "switch");
          ctrl.setAttribute("aria-checked", ctrl.checked ? "true" : "false");
          if (!ctrl.dataset || !ctrl.dataset.rrsSwitchBound) {
            if (ctrl.dataset) ctrl.dataset.rrsSwitchBound = "1";
            ctrl.addEventListener("change", () => {
              ctrl.setAttribute("aria-checked", ctrl.checked ? "true" : "false");
            });
          }
        }
      }
    }
  }

  attachSliderDefaultMarker(sl, min, max, defaultValue, settingKey) {
    const input = sl && sl.sliderEl;
    if (!input || !input.parentNode || typeof document === "undefined") return;
    const span = max - min;
    const ratio =
      Number.isFinite(span) && span > 0
        ? Math.min(1, Math.max(0, (defaultValue - min) / span))
        : 0;
    const pct = Math.round(ratio * 10000) / 100;

    const wrap = document.createElement("span");
    wrap.className = "rrs-slider-wrap";
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    const mark = document.createElement("span");
    mark.className = "rrs-slider-default-mark";
    mark.setAttribute("aria-hidden", "true");
    if (mark.dataset) {
      mark.dataset.defaultKey = settingKey;
      mark.dataset.defaultValue = String(defaultValue);
      mark.dataset.defaultPct = String(pct);
    }
    if (mark.style && typeof mark.style.setProperty === "function") {
      mark.style.setProperty("--rrs-default-ratio", String(ratio));
      mark.style.setProperty("--rrs-default-pct", pct + "%");
    }
    wrap.appendChild(mark);

    const sr = document.createElement("span");
    sr.className = "rrs-sr-only";
    const srId = `rrs-slider-default-${settingKey}`;
    sr.id = srId;
    sr.textContent = this.plugin.i18n.t("settings.sliderDefault.sr", {
      value: defaultValue,
    });
    wrap.appendChild(sr);
    if (typeof input.setAttribute === "function") {
      const existing =
        typeof input.getAttribute === "function"
          ? input.getAttribute("aria-describedby") || ""
          : "";
      const parts = existing.split(/\s+/).filter(Boolean);
      if (!parts.includes(srId)) parts.push(srId);
      input.setAttribute("aria-describedby", parts.join(" "));
    }
  }

  renderExtensionSettings(containerEl, t) {
    const plugin = this.plugin;
    const apply = async () => {
      await plugin.saveAll();
      plugin.applyRailSettingsAndRepaint();
    };
    const mode = plugin.getRailMode();
    const pos = plugin.getRailPosition();
    const modeDefs = plugin.getModeDefaults(mode, pos);

    // Group: Layout & display
    containerEl.createEl("h4", {
      cls: "rrs-settings-group-heading",
      text: t("settings.group.layout"),
    });

    new Setting(containerEl)
      .setName(t("settings.currentHeading.name"))
      .setDesc(t("settings.currentHeading.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(plugin.settings.highlightCurrentHeading)
          .onChange(async (value) => {
            plugin.settings.highlightCurrentHeading = value;
            await apply();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.barHeadingMarks.name"))
      .setDesc(t("settings.barHeadingMarks.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(plugin.settings.showBarHeadingMarks)
          .onChange(async (value) => {
            plugin.settings.showBarHeadingMarks = value;
            await apply();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.railSide.name"))
      .setDesc(t("settings.railSide.desc"))
      .addDropdown((drop) =>
        drop
          .addOption("right", t("settings.railSide.right"))
          .addOption("left", t("settings.railSide.left"))
          .addOption("bottom", t("settings.railSide.bottom"))
          .setValue(plugin.getRailSide())
          .onChange(async (value) => {
            plugin.switchRailSide(value);
            await apply();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.railPosition.name"))
      .setDesc(t("settings.railPosition.desc"))
      .addDropdown((drop) =>
        drop
          .addOption("flush", t("settings.railPosition.flush"))
          .addOption("touching", t("settings.railPosition.touching"))
          .addOption("offset", t("settings.railPosition.offset"))
          .addOption("bottom", t("settings.railPosition.bottom"))
          .setValue(
            VALID_POSITIONS.has(plugin.settings.railPosition)
              ? plugin.settings.railPosition
              : EXTENSION_DEFAULTS.railPosition
          )
          .onChange(async (value) => {
            plugin.switchRailPosition(value);
            await apply();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.railMode.name"))
      .setDesc(t("settings.railMode.desc"))
      .addDropdown((drop) =>
        drop
          .addOption("slider", t("settings.railMode.slider"))
          .addOption("progress", t("settings.railMode.progress"))
          .addOption("progress_ticks", t("settings.railMode.progress_ticks"))
          .addOption("ticks", t("settings.railMode.ticks"))
          .setValue(plugin.getRailMode())
          .onChange(async (value) => {
            plugin.switchRailMode(value);
            await apply();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.size.name"))
      .setDesc(t("settings.size.desc"))
      .addSlider((sl) => {
        sl
          .setLimits(50, 200, 5)
          .setValue(plugin.settings.sizeScalePct)
          .setDynamicTooltip()
          .onChange(async (value) => {
            plugin.setModeSetting("sizeScalePct", value);
            await apply();
          });
        this.attachSliderDefaultMarker(
          sl,
          50,
          200,
          modeDefs.sizeScalePct,
          "sizeScalePct"
        );
      });

    new Setting(containerEl)
      .setName(t("settings.railLength.name"))
      .setDesc(t("settings.railLength.desc"))
      .addSlider((sl) => {
        const isSlider = mode === "slider";
        sl
          .setLimits(20, 100, 1)
          .setValue(plugin.settings.railLengthPct)
          .setDynamicTooltip();
        if (typeof sl.setDisabled === "function") {
          sl.setDisabled(isSlider);
        }
        sl.onChange(async (value) => {
          if (plugin.getRailMode() === "slider") return;
          plugin.setModeSetting("railLengthPct", value);
          await apply();
        });
        this.attachSliderDefaultMarker(
          sl,
          20,
          100,
          modeDefs.railLengthPct,
          "railLengthPct"
        );
      });

    new Setting(containerEl)
      .setName(t("settings.badgeContent.name"))
      .setDesc(t("settings.badgeContent.desc"))
      .addDropdown((drop) =>
        drop
          .addOption("page", t("settings.badgeContent.page"))
          .addOption("percent", t("settings.badgeContent.percent"))
          .addOption("disabled", t("settings.badgeContent.disabled"))
          .setValue(plugin.resolveBadgeContent())
          .onChange(async (value) => {
            plugin.settings.badgeContent = VALID_BADGE_CONTENTS.has(value) ? value : "percent";
            await apply();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.pageFormat.name"))
      .setDesc(t("settings.pageFormat.desc"))
      .addDropdown((drop) => {
        const isPage = plugin.resolveBadgeContent() === "page";
        drop
          .addOption("of", t("settings.pageFormat.of"))
          .addOption("slash", t("settings.pageFormat.slash"))
          .addOption("current", t("settings.pageFormat.current"))
          .setValue(plugin.settings.pageNumberFormat);
        if (typeof drop.setDisabled === "function") {
          drop.setDisabled(!isPage);
        }
        drop.onChange(async (value) => {
          if (plugin.resolveBadgeContent() !== "page") return;
          plugin.settings.pageNumberFormat = value;
          await apply();
        });
      });

    // Group: Interaction & feedback
    containerEl.createEl("h4", {
      cls: "rrs-settings-group-heading",
      text: t("settings.group.interaction"),
    });

    new Setting(containerEl)
      .setName(t("settings.longPress.name"))
      .setDesc(t("settings.longPress.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(plugin.settings.showLongPressHeading)
          .onChange(async (value) => {
            plugin.settings.showLongPressHeading = value;
            await apply();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.hapticStrength.name"))
      .setDesc(t("settings.hapticStrength.desc"))
      .addSlider((sl) => {
        sl
          .setLimits(HAPTIC_MIN_MS, HAPTIC_MAX_MS, 1)
          .setValue(plugin.settings.hapticStrengthMs)
          .setDynamicTooltip()
          .onChange(async (value) => {
            plugin.setModeSetting("hapticStrengthMs", value);
            await apply();
          });
        this.attachSliderDefaultMarker(
          sl,
          HAPTIC_MIN_MS,
          HAPTIC_MAX_MS,
          modeDefs.hapticStrengthMs,
          "hapticStrengthMs"
        );
      });

    new Setting(containerEl)
      .setName(t("settings.autoHide.name"))
      .setDesc(t("settings.autoHide.desc"))
      .addSlider((sl) => {
        sl
          .setLimits(AUTO_HIDE_MIN_S, AUTO_HIDE_MAX_S, 1)
          .setValue(plugin.settings.railAutoHideSeconds)
          .setDynamicTooltip()
          .onChange(async (value) => {
            plugin.settings.railAutoHideSeconds = value;
            await apply();
            if (typeof plugin.syncAutoHideState === "function") {
              plugin.syncAutoHideState();
            }
          });
        this.attachSliderDefaultMarker(
          sl,
          AUTO_HIDE_MIN_S,
          AUTO_HIDE_MAX_S,
          EXTENSION_DEFAULTS.railAutoHideSeconds,
          "railAutoHideSeconds"
        );
      });

    // Group: Appearance
    containerEl.createEl("h4", {
      cls: "rrs-settings-group-heading",
      text: t("settings.group.appearance"),
    });

    this.renderColorPresetSetting(
      containerEl,
      t,
      "settings.colorCompleted",
      "colorCompletedPreset",
      "colorCompletedCustom",
      "completed",
      apply
    );
    this.renderColorPresetSetting(
      containerEl,
      t,
      "settings.colorRemaining",
      "colorRemainingPreset",
      "colorRemainingCustom",
      "remaining",
      apply
    );

    new Setting(containerEl)
      .setName(t("settings.hideStatusBar.name"))
      .setDesc(t("settings.hideStatusBar.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(plugin.settings.hideStatusBarReading)
          .onChange(async (value) => {
            plugin.settings.hideStatusBarReading = value;
            await plugin.saveAll();
            plugin.syncImmersiveMode();
          })
      );

    new Setting(containerEl)
      .setName(t("settings.diagnostics.name"))
      .setDesc(t("settings.diagnostics.desc"))
      .addButton((btn) =>
        btn.setButtonText(t("settings.diagnostics.button")).onClick(async () => {
          const view = this.getRailView ? this.getRailView() : null;
          if (!view || typeof view.copyDiagnostics !== "function") {
            new Notice(t("settings.diagnostics.none"));
            return;
          }
          const ok = await view.copyDiagnostics();
          new Notice(t(ok ? "settings.diagnostics.copied" : "settings.diagnostics.failed"));
        })
      );
  }

  getRailView() {
    try {
      const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE);
      const leaf = leaves && leaves[0];
      return leaf && leaf.view ? leaf.view : null;
    } catch (e) {
      return null;
    }
  }

  readThemeAccentHex() {
    try {
      if (typeof document === "undefined" || typeof getComputedStyle !== "function") return "";
      const raw = getComputedStyle(document.body).getPropertyValue("--interactive-accent").trim();
      if (HEX_COLOR_RE.test(raw)) return raw;
      const m = raw.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
      if (m) {
        const hex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0");
        return "#" + hex(m[1]) + hex(m[2]) + hex(m[3]);
      }
    } catch (e) {
      /* ignore */
    }
    return "";
  }

  renderColorPresetSetting(containerEl, t, labelKey, presetKey, customKey, part, apply) {
    const plugin = this.plugin;
    const setting = new Setting(containerEl)
      .setName(t(labelKey + ".name"))
      .setDesc(t(labelKey + ".desc"));

    setting.addDropdown((drop) =>
      drop
        .addOption("theme", t("settings.colorPreset.theme"))
        .addOption("gray", t("settings.colorPreset.gray"))
        .addOption("custom", t("settings.colorPreset.custom"))
        .setValue(plugin.settings[presetKey])
        .onChange(async (value) => {
          plugin.settings[presetKey] = value;
          if (value === "custom" && !HEX_COLOR_RE.test(plugin.settings[customKey] || "")) {
            plugin.settings[customKey] = this.readThemeAccentHex();
          }
          await apply();
          this.display();
        })
    );

    if (plugin.settings[presetKey] === "custom") {
      const currentHex = HEX_COLOR_RE.test(plugin.settings[customKey] || "")
        ? plugin.settings[customKey]
        : this.readThemeAccentHex() || "#000000";
      setting.addColorPicker((picker) =>
        picker.setValue(currentHex).onChange(async (value) => {
          plugin.settings[customKey] = value;
          await apply();
        })
      );
    }
  }

  renderFooter(containerEl, t) {
    const wrap = containerEl.createDiv({ cls: "rrs-about" });

    const meta = wrap.createDiv({ cls: "rrs-about-meta" });
    meta.createSpan({
      text: `${t("meta.version")} ${this.plugin.manifest.version}`,
    });
    meta.createSpan({ cls: "rrs-about-sep", text: "·" });
    const repo = meta.createEl("a", {
      text: this.plugin.manifest.id,
      href: `https://github.com/yunmin311/${this.plugin.manifest.id}-obsidian`,
    });
    repo.setAttr("target", "_blank");
    repo.setAttr("rel", "noopener");
  }

  refreshViews() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE);
    for (const leaf of leaves) {
      if (leaf.view && typeof leaf.view.refresh === "function") {
        leaf.view.refresh();
      }
    }
  }
}

class ReadingRailSidebarPlugin extends Plugin {
  async onload() {
    const saved = (await this.loadData()) || {};
    this.migrations =
      saved.migrations && typeof saved.migrations === "object"
        ? Object.assign({}, saved.migrations)
        : {};
    this.settings = this.normalizeSettings(saved.settings || {});
    this.memory = saved.memory || {};
    if (this.applyOneTimeMigrations()) {
      await this.saveAll();
    }

    bindI18n(this);
    const t = (k, v) => this.i18n.t(k, v);

    this.registerView(VIEW_TYPE, (leaf) => new ReadingRailView(leaf, this));

    this.setupTicks();

    this.addRibbonIcon(RIBBON_ICON, t("command.open"), () => {
      this.activateView();
    });

    this.addCommand({
      id: "open-rail-panel",
      name: t("command.open"),
      callback: () => this.activateView(),
    });

    this.addCommand({
      id: "toggle-rail-panel",
      name: t("command.toggle"),
      callback: () => this.toggleView(),
    });

    this.addCommand({
      id: "resume-last-position",
      name: t("command.resume"),
      callback: () => this.resumeActiveFile(),
    });

    this.addCommand({
      id: "toggle-hide-status-bar",
      name: t("command.toggleStatusBar"),
      callback: async () => {
        this.settings.hideStatusBarReading = !this.settings.hideStatusBarReading;
        await this.saveAll();
        this.syncImmersiveMode();
      },
    });

    this.addSettingTab(new ReadingRailSettingTab(this.app, this));
  }

  applyOneTimeMigrations() {
    return false;
  }

  onunload() {
    this.teardownTicks();
    this.clearImmersiveMode();
    // 插件被禁用时把面板一并收掉，避免留下一个渲染不出来的空 leaf。
    // 面板位置由 workspace 自己记；重新启用后从 ribbon / 命令再打开即可。
    this.app.workspace.detachLeavesOfType(VIEW_TYPE);
  }

  async saveAll() {
    await this.saveData({
      settings: this.settings,
      memory: this.memory,
      migrations: this.migrations || {},
    });
  }

  getMemory(path) {
    return this.memory[path] || null;
  }

  setMemory(path, progress, heading) {
    this.memory[path] = {
      progress,
      heading: heading || "",
      updatedAt: Date.now(),
    };

    const keys = Object.keys(this.memory);
    if (keys.length > MEMORY_LIMIT) {
      keys.sort(
        (a, b) =>
          ((this.memory[a] && this.memory[a].updatedAt) || 0) -
          ((this.memory[b] && this.memory[b].updatedAt) || 0)
      );
      for (const key of keys.slice(0, keys.length - MEMORY_LIMIT)) {
        delete this.memory[key];
      }
    }
    this.saveAll();
  }

  async activateView() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      if (!leaf) {
        new Notice(this.i18n.t("notice.noRightLeaf"));
        return;
      }
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    workspace.revealLeaf(leaf);
  }

  toggleView() {
    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (leaf) {
      leaf.detach();
    } else {
      this.activateView();
    }
  }

  async resumeActiveFile() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = view ? view.file : this.app.workspace.getActiveFile();
    if (!file || !file.path) {
      new Notice(this.i18n.t("notice.noNote"));
      return;
    }
    const mem = this.getMemory(file.path);
    if (!mem || typeof mem.progress !== "number") {
      new Notice(this.i18n.t("notice.noMemory"));
      return;
    }

    await this.activateView();

    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    const rail = leaf && leaf.view;
    if (rail && typeof rail.resumeTo === "function") {
      // 面板可能是刚创建的，等它走完 onOpen 与首次定位再跳
      window.setTimeout(() => rail.resumeTo(mem.progress), 120);
    } else {
      new Notice(
        this.i18n.t("notice.lastRead", { pct: Math.round(mem.progress * 100) })
      );
    }
  }

  /* ---------- 右侧刻度条 ----------
     在阅读视图右缘铺一列均匀的短横线，用来取代原生的上下滚动条
     （原生滚动条由 styles.css 隐掉）。刻度不带语义，就是一把尺子：
     点任意高度即跳到全篇对应百分比，当前所在位置有一条高亮杠跟着走。 */

  normalizeSettings(raw) {
    const rawObj = raw && typeof raw === "object" ? raw : {};
    const merged = Object.assign({}, DEFAULTS, EXTENSION_DEFAULTS, rawObj);
    const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
    const clampNum = (val, min, max, fallback) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
    };
    const clampStep = (val, min, max, step, fallback) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      const snapped = Math.round(n / step) * step;
      return Math.min(max, Math.max(min, snapped));
    };
    const pickEnum = (val, set, fallback) => (set.has(val) ? val : fallback);
    const pickHex = (val, fallback) =>
      typeof val === "string" && HEX_COLOR_RE.test(val) ? val : fallback;

    // Only H1 ranges are offered now; anything that started below H1 maps to H1–H2.
    if (typeof merged.maxLevel === "string" && VALID_HEADING_RANGES.has(merged.maxLevel.trim())) {
      merged.maxLevel = merged.maxLevel.trim();
    } else {
      merged.maxLevel = "1-2";
    }

    // Silent legacy migration: merge railMode + railContent into single railMode
    if (rawObj.railMode === "progress" && hasOwn(rawObj, "railContent")) {
      if (rawObj.railContent === "progress_ticks") merged.railMode = "progress_ticks";
      else if (rawObj.railContent === "ticks") merged.railMode = "ticks";
      else if (rawObj.railContent === "progress") merged.railMode = "progress";
    }
    merged.railMode = pickEnum(
      merged.railMode,
      VALID_MODES,
      EXTENSION_DEFAULTS.railMode
    );

    merged.sizeScalePct = clampStep(
      merged.sizeScalePct,
      50,
      200,
      5,
      EXTENSION_DEFAULTS.sizeScalePct
    );

    // Silent legacy migration: old positions → flush / touching
    if (rawObj.railPosition === "edge") {
      merged.railPosition = "touching";
    } else if (
      rawObj.railPosition === "top" ||
      rawObj.railPosition === "right" ||
      rawObj.railPosition === "left"
    ) {
      merged.railPosition = "flush";
    }
    merged.railPosition = pickEnum(
      merged.railPosition,
      VALID_POSITIONS,
      EXTENSION_DEFAULTS.railPosition
    );

    merged.railAutoHideSeconds = clampStep(
      merged.railAutoHideSeconds,
      AUTO_HIDE_MIN_S,
      AUTO_HIDE_MAX_S,
      1,
      EXTENSION_DEFAULTS.railAutoHideSeconds
    );
    merged.railLengthPct = clampNum(
      merged.railLengthPct,
      20,
      100,
      EXTENSION_DEFAULTS.railLengthPct
    );

    // Silent legacy migration: showPageNumber:false → badgeContent:"disabled"; "auto" → page/percent
    if (rawObj.showPageNumber === false && rawObj.badgeContent !== "page" && rawObj.badgeContent !== "percent") {
      merged.badgeContent = "disabled";
    } else if (rawObj.badgeContent === "auto") {
      merged.badgeContent = "percent";
    }
    merged.badgeContent = pickEnum(
      merged.badgeContent,
      VALID_BADGE_CONTENTS,
      EXTENSION_DEFAULTS.badgeContent
    );
    merged.pageNumberFormat = pickEnum(
      merged.pageNumberFormat,
      VALID_PAGE_FORMATS,
      EXTENSION_DEFAULTS.pageNumberFormat
    );
    merged.highlightCurrentHeading = Boolean(merged.highlightCurrentHeading);
    merged.showBarHeadingMarks =
      merged.showBarHeadingMarks === undefined ? true : Boolean(merged.showBarHeadingMarks);
    // Legacy: the removed "Show heading level ticks" switch. Marks are drawn by rail mode now.
    if (Object.prototype.hasOwnProperty.call(merged, "showHeadingTicks")) {
      delete merged.showHeadingTicks;
      delete rawObj.showHeadingTicks;
      if (this && typeof this.saveSettings === "function") {
        try { this.saveSettings(); } catch (e) { /* ignore */ }
      }
    }
    merged.showLongPressHeading = Boolean(merged.showLongPressHeading);

    // Silent legacy migration: enableHaptics:false → hapticStrengthMs:0
    if (rawObj.enableHaptics === false) {
      merged.hapticStrengthMs = 0;
    }
    merged.hapticStrengthMs = clampNum(
      merged.hapticStrengthMs,
      HAPTIC_MIN_MS,
      HAPTIC_MAX_MS,
      EXTENSION_DEFAULTS.hapticStrengthMs
    );
    merged.hideStatusBarReading = Boolean(merged.hideStatusBarReading);

    const legacyPresetKey = String.fromCharCode(112, 117, 114, 112, 108, 101);

    // Silent legacy migration from the 6 old colour pairs into completed/remaining
    if (!hasOwn(rawObj, "colorCompletedPreset")) {
      const legacyCompleted = merged.colorProgressPreset || merged.colorBarFilledPreset;
      if (legacyCompleted) {
        merged.colorCompletedPreset =
          legacyCompleted === legacyPresetKey ? "theme" : legacyCompleted;
      }
    }
    if (!hasOwn(rawObj, "colorCompletedCustom")) {
      const legacyCompletedCustom = merged.colorProgressCustom || merged.colorBarFilledCustom;
      if (legacyCompletedCustom) merged.colorCompletedCustom = legacyCompletedCustom;
    }
    if (!hasOwn(rawObj, "colorRemainingPreset")) {
      const legacyRemaining =
        merged.colorBarRemainingPreset ||
        merged.colorTickMajorPreset ||
        merged.colorTickMediumPreset ||
        merged.colorTickMinorPreset;
      if (legacyRemaining) {
        merged.colorRemainingPreset =
          legacyRemaining === legacyPresetKey || legacyRemaining === "gray"
            ? "theme"
            : legacyRemaining;
      }
    }
    if (!hasOwn(rawObj, "colorRemainingCustom")) {
      const legacyRemainingCustom =
        merged.colorBarRemainingCustom ||
        merged.colorTickMajorCustom ||
        merged.colorTickMediumCustom ||
        merged.colorTickMinorCustom;
      if (legacyRemainingCustom) merged.colorRemainingCustom = legacyRemainingCustom;
    }

    for (const [presetKey, customKey] of [
      ["colorCompletedPreset", "colorCompletedCustom"],
      ["colorRemainingPreset", "colorRemainingCustom"],
    ]) {
      if (merged[presetKey] === legacyPresetKey) {
        merged[presetKey] = "theme";
      }
      merged[presetKey] = pickEnum(
        merged[presetKey],
        VALID_COLOR_PRESETS,
        EXTENSION_DEFAULTS[presetKey]
      );
      merged[customKey] = pickHex(
        merged[customKey],
        EXTENSION_DEFAULTS[customKey]
      );
    }

    // Delete all removed legacy keys so zero dead keys survive
    for (const deadKey of [
      "railContent",
      "tickDesign",
      "tickSizeScalePct",
      "advancedSizeControls",
      "sliderThicknessPx",
      "showProgressLine",
      "progressLineAlignment",
      "progressLineThicknessPx",
      "progressMarkerShape",
      "progressDotDiameterPx",
      "showPageNumber",
      "enableHaptics",
      "verticalClearFloatingButtons",
      "railEdgeOffsetPx",
      "collapseCoincidentTicks",
      "rulerPitchPx",
      "headingTickMode",
      "longPressDelayMs",
      "colorProgressPreset",
      "colorProgressCustom",
      "colorBarFilledPreset",
      "colorBarFilledCustom",
      "colorBarRemainingPreset",
      "colorBarRemainingCustom",
      "colorTickMajorPreset",
      "colorTickMajorCustom",
      "colorTickMediumPreset",
      "colorTickMediumCustom",
      "colorTickMinorPreset",
      "colorTickMinorCustom",
    ]) {
      delete merged[deadKey];
    }

    // Sanitize per-(mode, position) remembered settings (only active keys survive)
    const rawModes =
      rawObj.modeSettings && typeof rawObj.modeSettings === "object"
        ? rawObj.modeSettings
        : {};
    const cleanModes = {};
    for (const m of VALID_MODES) {
      for (const p of VALID_POSITIONS) {
        const key = `${m}:${p}`;
        const entry = rawModes[key];
        if (!entry || typeof entry !== "object") continue;
        const md = MODE_POSITION_DEFAULTS[m][p];
        cleanModes[key] = {
          sizeScalePct: clampStep(entry.sizeScalePct, 50, 200, 5, md.sizeScalePct),
          railLengthPct: clampNum(entry.railLengthPct, 20, 100, md.railLengthPct),
          hapticStrengthMs: clampNum(entry.hapticStrengthMs, HAPTIC_MIN_MS, HAPTIC_MAX_MS, md.hapticStrengthMs),
        };
      }
    }
    merged.modeSettings = cleanModes;

    return merged;
  }

  isHorizontalRail() {
    // must follow the effective position: with Rail side = bottom the rail is
    // horizontal even though railPosition still holds a distance (offset etc.)
    return this.getRailPosition() === "bottom";
  }

  getRailSide() {
    const side = this.settings && this.settings.railSide;
    if (side === "left" || side === "bottom" || side === "right") return side;
    // builds that stored the horizontal rail inside railPosition
    return this.settings && this.settings.railPosition === "bottom" ? "bottom" : "right";
  }

  getRailPosition() {
    if (this.getRailSide() === "bottom") return "bottom";
    const p = this.settings && this.settings.railPosition;
    return VALID_POSITIONS.has(p) ? p : EXTENSION_DEFAULTS.railPosition;
  }

  getPositionGapPx(posOverride) {
    const p = posOverride || this.getRailPosition();
    return Object.prototype.hasOwnProperty.call(POSITION_GAP_PX, p)
      ? POSITION_GAP_PX[p]
      : 0;
  }

  getModePositionKey(mode, position) {
    const m = VALID_MODES.has(mode) ? mode : this.getRailMode();
    const p = VALID_POSITIONS.has(position) ? position : this.getRailPosition();
    return `${m}:${p}`;
  }

  getModeDefaults(mode, position) {
    const m = VALID_MODES.has(mode) ? mode : this.getRailMode();
    const p = VALID_POSITIONS.has(position) ? position : this.getRailPosition();
    const byMode = MODE_POSITION_DEFAULTS[m] || MODE_POSITION_DEFAULTS.progress_ticks;
    return Object.assign({}, byMode[p] || byMode.flush);
  }

  saveCurrentModeSettings(modeOverride, posOverride) {
    if (!this.settings) return;
    const mode = VALID_MODES.has(modeOverride) ? modeOverride : this.getRailMode();
    const pos = VALID_POSITIONS.has(posOverride) ? posOverride : this.getRailPosition();
    if (!this.settings.modeSettings || typeof this.settings.modeSettings !== "object") {
      this.settings.modeSettings = {};
    }
    const md = this.getModeDefaults(mode, pos);
    const snap = {};
    for (const key of MODE_SETTING_KEYS) {
      const v = Number(this.settings[key]);
      snap[key] = Number.isFinite(v) ? v : md[key];
    }
    this.settings.modeSettings[this.getModePositionKey(mode, pos)] = snap;
  }

  setModeSetting(key, value) {
    if (!this.settings) return;
    this.settings[key] = value;
    this.saveCurrentModeSettings();
  }

  switchModeOrPosition(nextMode, nextPos) {
    if (!this.settings) return;
    const prevMode = this.getRailMode();
    const prevPos = this.getRailPosition();
    const targetMode = VALID_MODES.has(nextMode) ? nextMode : prevMode;
    const targetPos = VALID_POSITIONS.has(nextPos) ? nextPos : prevPos;
    if (prevMode === targetMode && prevPos === targetPos) return;
    this.saveCurrentModeSettings(prevMode, prevPos);
    this.settings.railMode = targetMode;
    this.settings.railPosition = targetPos;
    const key = this.getModePositionKey(targetMode, targetPos);
    const saved =
      this.settings.modeSettings &&
      this.settings.modeSettings[key] &&
      typeof this.settings.modeSettings[key] === "object"
        ? this.settings.modeSettings[key]
        : null;
    const defaults = this.getModeDefaults(targetMode, targetPos);
    const source = saved ? Object.assign(defaults, saved) : defaults;
    for (const k of MODE_SETTING_KEYS) {
      this.settings[k] = source[k];
    }
  }

  switchRailMode(nextMode) {
    this.switchModeOrPosition(nextMode, this.getRailPosition());
  }

  switchRailSide(nextSide) {
    const side = nextSide === "left" || nextSide === "bottom" ? nextSide : "right";
    this.saveCurrentModeSettings();
    this.settings.railSide = side;
    const defaults = side === "bottom" ? BOTTOM_MODE_DEFAULTS : VERTICAL_MODE_DEFAULTS;
    this.settings.railPosition = side === "bottom" ? "touching" : "offset";
    for (const key of MODE_SETTING_KEYS) {
      this.settings[key] = defaults[key];
    }
    return side;
  }

  switchRailPosition(nextPos) {
    if (nextPos === "bottom") {
      this.saveCurrentModeSettings();
      this.settings.railSide = "bottom";
      this.settings.railPosition = "bottom";
      for (const key of MODE_SETTING_KEYS) {
        this.settings[key] = BOTTOM_MODE_DEFAULTS[key];
      }
      return;
    }
    this.switchModeOrPosition(this.getRailMode(), nextPos);
  }

  getSizeScale() {
    const raw = this.settings && Number(this.settings.sizeScalePct);
    if (!Number.isFinite(raw)) return 1;
    const clamped = Math.min(200, Math.max(50, Math.round(raw / 5) * 5));
    return clamped / 100;
  }

  getTickScale() {
    return this.getSizeScale();
  }

  getEffectiveLineThicknessPx() {
    return Math.min(12, Math.max(0.5, BASE_LINE_THICKNESS_PX * this.getSizeScale()));
  }

  getEffectiveDotDiameterPx() {
    return Math.min(24, Math.max(4, BASE_DOT_DIAMETER_PX * this.getSizeScale()));
  }

  getSliderThicknessPx() {
    return Math.min(28, Math.max(1, BASE_SLIDER_THICKNESS_PX * this.getSizeScale()));
  }

  resolveColor(preset, customHex, part) {
    const isRemaining =
      part === "remaining" ||
      part === "barRemaining" ||
      part === "major" ||
      part === "medium" ||
      part === "minor";
    if (preset === "custom" && typeof customHex === "string" && HEX_COLOR_RE.test(customHex)) {
      return customHex;
    }
    if (preset === "theme") {
      return isRemaining ? MUTED_GRAY_VAR : THEME_ACCENT_VAR;
    }
    if (preset === "gray") {
      return MUTED_GRAY_VAR;
    }
    return isRemaining ? MUTED_GRAY_VAR : THEME_ACCENT_VAR;
  }

  getRailMode() {
    const m = this.settings && this.settings.railMode;
    return VALID_MODES.has(m) ? m : EXTENSION_DEFAULTS.railMode;
  }

  /**
   * Single source of truth for what renders in each merged railMode:
   * - slider: full-height classic scrollbar track/thumb (+ optional dark heading marks)
   * - progress: two-segment line + dot (+ optional dark heading marks, no dash, no ticks)
   * - progress_ticks: two-segment line + dot + moving dash + horizontal heading/ruler ticks (+ optional dark heading marks)
   * - ticks: horizontal heading/ruler ticks only (no line, no dot, no dash, no bar marks)
   */
  getEffectiveRailState() {
    const s = this.settings || {};
    const mode = this.getRailMode();
    const allowTicks = true;
    const allowBarMarks = s.showBarHeadingMarks !== false;

    if (mode === "slider") {
      return {
        mode,
        showSlider: true,
        showLine: false,
        showTicks: false,
        showDot: false,
        showDash: false,
        showBarMarks: allowBarMarks,
      };
    }

    if (mode === "ticks") {
      return {
        mode,
        showSlider: false,
        showLine: false,
        showTicks: allowTicks,
        showDot: false,
        showDash: false,
        showBarMarks: false,
      };
    }

    if (mode === "progress") {
      return {
        mode,
        showSlider: false,
        showLine: true,
        showTicks: false,
        showDot: true,
        showDash: false,
        showBarMarks: allowBarMarks,
      };
    }

    return {
      mode: "progress_ticks",
      showSlider: false,
      showLine: true,
      showTicks: allowTicks,
      showDot: true,
      showDash: true,
      showBarMarks: allowBarMarks,
    };
  }

  /** Single source of truth for content-based scroll height, maxScroll, and progress ratio. */
  /**
   * Progress from Obsidian's own reading position (MarkdownSubView.getScroll),
   * which is a fractional source line and does not move when the reading view
   * re-measures its height on mobile. Pixels are only a fallback for builds
   * where that API is missing.
   */
  getContentScrollMetrics(scroller) {
    if (!scroller) {
      return {
        pageHeight: 1,
        contentHeight: 1,
        rawScrollHeight: 1,
        paddingTop: 0,
        paddingBottom: 0,
        maxScroll: 0,
        scrollTop: 0,
        ratio: 0,
      };
    }
    const pageHeight = Math.max(1, Number(scroller.clientHeight) || 0);
    const rawScrollHeight = Math.max(pageHeight, Number(scroller.scrollHeight) || pageHeight);
    let paddingTop = 0;
    let paddingBottom = 0;
    let measuredContentHeight = null;

    if (typeof scroller.querySelector === "function") {
      try {
        if (typeof getComputedStyle === "function") {
          const cs = getComputedStyle(scroller);
          paddingTop = Math.max(0, parseFloat(cs && cs.paddingTop) || 0);
          paddingBottom = Math.max(0, parseFloat(cs && cs.paddingBottom) || 0);
        }
        const sizer =
          scroller.querySelector(".markdown-preview-sizer") ||
          scroller.querySelector(".cm-content") ||
          scroller.querySelector(".cm-sizer");
        if (sizer) {
          const scrollerRect =
            typeof scroller.getBoundingClientRect === "function"
              ? scroller.getBoundingClientRect()
              : null;
          const scrollerTop = scrollerRect ? scrollerRect.top : 0;
          const curScrollTop = Number(scroller.scrollTop) || 0;
          const children = sizer.children || [];
          let maxBottom = 0;
          let foundReal = false;
          for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (!child) continue;
            if (
              child.classList &&
              typeof child.classList.contains === "function" &&
              (child.classList.contains("rrs-ticks") ||
                child.classList.contains("markdown-preview-pusher"))
            ) {
              continue;
            }
            let bottom = 0;
            let h = 0;
            if (typeof child.getBoundingClientRect === "function") {
              const r = child.getBoundingClientRect();
              h = r ? r.height : 0;
              bottom = r ? r.bottom - scrollerTop + curScrollTop : 0;
            } else if (
              typeof child.offsetTop === "number" &&
              typeof child.offsetHeight === "number"
            ) {
              h = child.offsetHeight;
              bottom = child.offsetTop + child.offsetHeight;
            }
            if (h <= 0.5) continue;
            const text = String(child.textContent || "").trim();
            const tag = String(child.tagName || "").toUpperCase();
            const hasVisualContent =
              text.length > 0 ||
              tag === "HR" ||
              tag === "IMG" ||
              tag === "SVG" ||
              tag === "TABLE" ||
              tag === "CANVAS" ||
              tag === "VIDEO" ||
              tag === "AUDIO" ||
              (typeof child.querySelector === "function" &&
                Boolean(
                  child.querySelector("img, svg, hr, table, canvas, video, audio, iframe")
                ));
            if (!hasVisualContent) continue;
            if (bottom > maxBottom) maxBottom = bottom;
            foundReal = true;
          }
          if (foundReal) {
            measuredContentHeight = Math.max(0, Math.round(maxBottom - paddingTop));
          }
        }
      } catch (e) {
        measuredContentHeight = null;
      }
    }

    const contentHeight =
      measuredContentHeight !== null
        ? measuredContentHeight
        : Math.max(0, rawScrollHeight - paddingTop - paddingBottom);
    // The original plugin's calculation, restored verbatim: the scroller's own
    // range, clamped, and 0 when nothing can scroll.
    const maxScroll = scroller.scrollHeight - scroller.clientHeight;
    const progress =
      maxScroll > 0
        ? Math.min(1, Math.max(0, scroller.scrollTop / maxScroll))
        : 0;
    const scrollTop = Math.max(0, Number(scroller.scrollTop) || 0);
    // Keep the tallest content seen for this note so the slider thumb stops
    // shrinking every time the mobile view re-measures a longer document.
    const key = (this.ticksFilePath || "") + "|" + (this.ticksMode || "");
    const heightKey = key;
    if (this.stableHeightKey !== heightKey) {
      this.stableHeightKey = heightKey;
      this.stableContentHeight = contentHeight;
    } else if (contentHeight > (this.stableContentHeight || 0)) {
      this.stableContentHeight = contentHeight;
    }

    return {
      pageHeight,
      contentHeight,
      rawScrollHeight,
      paddingTop,
      paddingBottom,
      maxScroll,
      scrollTop,
      ratio: progress,
    };
  }

  /** Compute badge clearance band for ticks (mirrored at bottom/end when rail reaches bottom or is horizontal). */
  computeTickClearanceBands() {
    if (!this.isBadgeEnabled()) {
      return { startPx: 0, endPx: 0 };
    }
    const el = this.ticksPageEl;
    const measuredH =
      el && typeof el.getBoundingClientRect === "function"
        ? el.getBoundingClientRect().height
        : el && el.offsetHeight
          ? el.offsetHeight
          : 0;
    const badgeH = measuredH > 0 ? Math.ceil(measuredH) : RESERVE_BADGE_FALLBACK_H;
    const band = BADGE_TOP_OFFSET_PX + badgeH + BADGE_CLEARANCE_GAP_PX;
    const effective = this.getEffectiveRailState();
    const pos = this.getRailPosition();
    // Vertical positions: the badge sits above the rail, so the rail needs no top band.
    if (pos !== "bottom" && !effective.showSlider) {
      return { startPx: 0, endPx: 0 };
    }
    return { startPx: band, endPx: band };
  }

  /** Exact classic scrollbar thumb geometry using shared content-based scroll metrics. */
  computeSliderMetrics(axisLen, scroller) {
    const safeAxis = Math.max(0, Number(axisLen) || 0);
    const m = this.getContentScrollMetrics(scroller);
    const visible = m.pageHeight;
    // Tallest height seen for this note, so a re-measure cannot shrink the thumb mid-scroll.
    const stable = Math.max(visible, Number(this.stableContentHeight) || 0);
    const total = Math.max(visible, m.contentHeight, stable);
    const maxScroll = m.maxScroll;
    const scrollTop = m.scrollTop;
    const thumbRatio = total > 0 ? Math.min(1, Math.max(0, visible / total)) : 1;
    const thumbLen = safeAxis * thumbRatio;
    const maxOffset = Math.max(0, safeAxis - thumbLen);
    const scrollRatio = maxScroll > 0 ? m.ratio : 0;
    const thumbOffset = maxOffset * scrollRatio;
    return {
      axisLen: safeAxis,
      visible,
      total,
      maxScroll,
      scrollTop,
      thumbRatio,
      thumbLen,
      maxOffset,
      scrollRatio,
      thumbOffset,
    };
  }

  /** Measure overlap between .view-header bottom edge and rail host top edge (px >= 0). */
  computeHeaderOffsetPx() {
    const host = this.ticksHost;
    const view = this.ticksView;
    if (!host || typeof host.getBoundingClientRect !== "function") return 0;
    const header =
      (view && view.containerEl && typeof view.containerEl.querySelector === "function"
        ? view.containerEl.querySelector(".view-header")
        : null) ||
      (host.parentElement && typeof host.parentElement.querySelector === "function"
        ? host.parentElement.querySelector(".view-header")
        : null);
    if (!header || typeof header.getBoundingClientRect !== "function") return 0;
    const headerRect = header.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    if (!headerRect || !hostRect || headerRect.height <= 0) return 0;
    const overlap = Math.ceil(headerRect.bottom - hostRect.top);
    return overlap > 0 ? overlap : 0;
  }

  applyRailModifiersAndVars() {
    const el = this.ticksEl;
    if (!el) return;
    // A change of orientation (vertical <-> horizontal) must rebuild the heading
    // lines: they carry inline top/left from the previous axis, so a repaint of the
    // ticks alone would leave them stacked on the wrong axis.
    const orientation = this.isHorizontalRail() ? "horizontal" : "vertical";
    const orientationChanged = this.lastRailOrientation !== orientation;
    this.lastRailOrientation = orientation;
    if (orientationChanged) this.needsHeadRepaint = true;
    const s = this.settings || {};
    const pos = this.getRailPosition();
    const scale = this.getTickScale();
    const effective = this.getEffectiveRailState();
    const hasLine = effective.showLine;
    const hasHeads = effective.showTicks;
    const hasDash = effective.showDash;
    const hasBarMarks = effective.showBarMarks;
    const hasPage = this.isBadgeEnabled();

    if (el.classList) {
      el.classList.add("rrs-ext");
      el.classList.remove(
        "rrs-mode-slider",
        "rrs-mode-progress",
        "rrs-mode-progress_ticks",
        "rrs-mode-ticks",
        "rrs-pos-flush",
        "rrs-pos-touching",
        "rrs-pos-offset",
        "rrs-pos-bottom",
        "rrs-side-right",
        "rrs-side-left",
        "rrs-side-bottom",
        "rrs-has-line",
        "rrs-has-heads",
        "rrs-has-dash",
        "rrs-has-bar-marks",
        "rrs-has-page"
      );
      el.classList.add("rrs-mode-" + effective.mode);
      el.classList.add("rrs-pos-" + pos);
      el.classList.add("rrs-side-" + this.getRailSide());
      if (hasLine) el.classList.add("rrs-has-line");
      if (hasHeads) el.classList.add("rrs-has-heads");
      if (hasDash) el.classList.add("rrs-has-dash");
      if (hasBarMarks) el.classList.add("rrs-has-bar-marks");
      if (hasPage) el.classList.add("rrs-has-page");
    }

    if (typeof el.setAttribute === "function") {
      const label =
        this.i18n && typeof this.i18n.t === "function"
          ? this.i18n.t("rail.ariaLabel")
          : "Reading position rail";
      el.setAttribute("role", effective.showSlider ? "scrollbar" : "slider");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-label", label);
      el.setAttribute("aria-orientation", this.isHorizontalRail() ? "horizontal" : "vertical");
      el.setAttribute("aria-valuemin", "0");
      el.setAttribute("aria-valuemax", "100");
      if (effective.showSlider && this.ticksScroller && this.ticksScroller.id) {
        el.setAttribute("aria-controls", this.ticksScroller.id);
      } else if (typeof el.removeAttribute === "function") {
        el.removeAttribute("aria-controls");
      }
    }

    if (el.style && typeof el.style.setProperty === "function") {
      const railLength = Number.isFinite(Number(s.railLengthPct))
        ? Math.min(100, Math.max(20, Number(s.railLengthPct)))
        : pos === "bottom"
          ? BOTTOM_MODE_DEFAULTS.railLengthPct
          : VERTICAL_MODE_DEFAULTS.railLengthPct;
      const lineThick = this.getEffectiveLineThicknessPx();
      const dotSize = this.getEffectiveDotDiameterPx();
      const headerOffsetPx = this.computeHeaderOffsetPx();
      const bands = this.computeTickClearanceBands();

      el.style.setProperty("--rrs-header-offset", headerOffsetPx + "px");
      el.style.setProperty("--rrs-rail-length", effective.showSlider ? "100%" : railLength + "%");
      el.style.setProperty("--rrs-rail-length-ratio", effective.showSlider ? "1" : String(railLength / 100));
      el.style.setProperty("--rrs-line-thickness", lineThick + "px");
      el.style.setProperty("--rrs-slider-thickness", this.getSliderThicknessPx() + "px");
      el.style.setProperty("--rrs-dot-size", dotSize + "px");
      el.style.setProperty("--rrs-tick-scale", String(scale));
      el.style.setProperty("--rrs-tick-pad-start", bands.startPx + "px");
      el.style.setProperty("--rrs-tick-pad-end", bands.endPx + "px");
      el.style.setProperty("--rrs-progress-hover-color", THEME_ACCENT_HOVER_VAR);

      const completedColor = this.resolveColor(
        s.colorCompletedPreset,
        s.colorCompletedCustom,
        "completed"
      );
      const remainingColor = this.resolveColor(
        s.colorRemainingPreset,
        s.colorRemainingCustom,
        "remaining"
      );

      el.style.setProperty("--rrs-progress-color", completedColor);
      el.style.setProperty("--rrs-bar-filled-color", completedColor);
      el.style.setProperty("--rrs-bar-remaining-color", remainingColor);
      el.style.setProperty("--rrs-tick-major-color", remainingColor);
      el.style.setProperty("--rrs-tick-medium-color", remainingColor);
      el.style.setProperty("--rrs-tick-minor-color", remainingColor);
    }

    this.syncContentReserve(pos);
  }

  computeReserveRightPx() {
    return 0;
  }

  computeReserveBandPx() {
    return 0;
  }

  syncContentReserve() {
    const leaf =
      (this.ticksView && this.ticksView.containerEl) || this.ticksReserveLeaf || null;
    if (this.ticksReserveLeaf && this.ticksReserveLeaf !== leaf) {
      this.clearContentReserve(this.ticksReserveLeaf);
    }
    if (leaf) {
      this.clearContentReserve(leaf);
    }
  }

  clearContentReserve(targetLeaf) {
    const leaf =
      targetLeaf ||
      this.ticksReserveLeaf ||
      (this.ticksView && this.ticksView.containerEl) ||
      null;
    if (!leaf) return;
    if (leaf.classList) {
      leaf.classList.remove("rrs-reserve-active", "rrs-reserve-vertical", "rrs-pos-bottom");
    }
    if (leaf.style && typeof leaf.style.removeProperty === "function") {
      leaf.style.removeProperty("--rrs-reserve-bottom");
      leaf.style.removeProperty("--rrs-reserve-right");
    }
    if (leaf === this.ticksReserveLeaf) {
      this.ticksReserveLeaf = null;
      this.ticksReserveKey = null;
    }
  }

  applyRailSettingsAndRepaint() {
    this.syncImmersiveMode();
    if (!this.ticksEl) {
      this.refreshTicks();
      return;
    }
    this.applyRailModifiersAndVars();
    if (this.needsHeadRepaint && typeof this.paintHeads === "function") {
      this.needsHeadRepaint = false;
      this.paintHeads();
    }
    this.paintTicks();
    this.updateTicks();
  }

  handleEnvironmentChange() {
    if (!this.ticksEl) return;
    if (this.resizeFrame != null) return;
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      this.resizeFrame = window.requestAnimationFrame(() => {
        this.resizeFrame = null;
        if (!this.ticksEl) return;
        this.applyRailModifiersAndVars();
        if (this.needsHeadRepaint && typeof this.paintHeads === "function") {
          this.needsHeadRepaint = false;
          this.paintHeads();
        }
        this.paintTicks();
        this.updateTicks();
      });
    } else {
      this.applyRailModifiersAndVars();
      if (this.needsHeadRepaint && typeof this.paintHeads === "function") {
        this.needsHeadRepaint = false;
        this.paintHeads();
      }
      this.paintTicks();
      this.updateTicks();
    }
  }

  setupTicks() {
    this.app.workspace.onLayoutReady(() => this.refreshTicks());
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => this.refreshTicks())
    );
    this.registerEvent(
      this.app.workspace.on("layout-change", () => this.refreshTicks())
    );
    this.registerEvent(
      this.app.workspace.on("file-open", () => this.refreshTicks())
    );
    this.registerEvent(
      this.app.workspace.on("css-change", () => this.handleEnvironmentChange())
    );
    this.registerEvent(
      this.app.workspace.on("resize", () => this.handleEnvironmentChange())
    );
    if (this.app.metadataCache && typeof this.app.metadataCache.on === "function") {
      this.registerEvent(
        this.app.metadataCache.on("changed", (file) => {
          if (this.ticksFile && file && file.path === this.ticksFile.path) {
            this.invalidateMetadataCache(file.path);
            this.ensureLineCount(file);
            this.paintTicks();
            this.updateTicks();
          }
        })
      );
    }
    // Obsidian may change a Markdown view's mode without changing the active leaf.
    // Compare only the active view/mode here; do not repaint on every interval.
    this.registerInterval(window.setInterval(() => {
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);
      const nextMode = view && view.getMode ? view.getMode() : null;
      if (view && (view !== this.ticksView || nextMode !== this.ticksMode)) {
        this.refreshTicks();
      }
    }, 500));
  }

  /** 找到当前 Markdown 视图与它的 scroller，必要时重挂刻度条 */
  refreshTicks() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || !view.containerEl) {
      return this.teardownTicks();
    }

    if (
      view.file &&
      ((view.file.extension && view.file.extension !== "md") ||
        (view.file.path && !/\.md$/i.test(view.file.path)))
    ) {
      this.clearImmersiveMode();
      return this.teardownTicks();
    }

    // 关键：挂在 .view-content 上，而不是 view.containerEl。
    // containerEl 里包含着顶部的 view-header（文件名 + 编辑/阅读切换按钮），
    // 浮层挂在它上面，一旦位置算不准就会盖住那排按钮、连点都点不到。
    // .view-content 是纯正文容器，边界干净。找不到就干脆不挂。
    const host = view.containerEl.querySelector(".view-content");
    if (!host) {
      return this.teardownTicks();
    }

    const scroller = resolveScroller(view);
    // A freshly opened note may not have laid out yet, and on mobile the element
    // that ends up scrolling can differ from the first one found: look again.
    if (scroller) {
      const hasRange = Number(scroller.scrollHeight) > Number(scroller.clientHeight) + 1;
      if (!hasRange && (this.scrollerRetry || 0) < 5) {
        this.scrollerRetry = (this.scrollerRetry || 0) + 1;
        if (typeof window !== "undefined" && typeof window.setTimeout === "function") {
          if (this.ticksRetryTimer) window.clearTimeout(this.ticksRetryTimer);
          this.ticksRetryTimer = window.setTimeout(() => {
            this.ticksRetryTimer = null;
            this.refreshTicks();
          }, 300);
        }
      } else if (hasRange) {
        this.scrollerRetry = 0;
      }
    }
    if (!scroller) {
      return this.teardownTicks();
    }

    const nextPath = view.file ? view.file.path : "";
    const fileChanged = nextPath !== this.ticksFilePath;
    this.ticksFile = view.file || null;
    this.ticksFilePath = nextPath;
    if (fileChanged) {
      this.scrollerRetry = 0;
      this.ticksHeadRetryCount = 0;
      this.lastHapticTickIndex = -1;
    }

    this.ensureLineCount(this.ticksFile);
    this.syncImmersiveMode(view);

    // 同一视图 + 同一 scroller：只重算尺寸与位置，不重建 DOM
    if (this.ticksHost === host && this.ticksScroller === scroller) {
      this.ticksMode = view.getMode ? view.getMode() : null;
      this.observeContentForHeadings(scroller);
      this.applyRailModifiersAndVars();
      this.paintTicks();
      this.updateTicks();
      this.scheduleHeadingRepaint();
      return;
    }

    this.teardownTicks();
    this.ticksHost = host;
    this.ticksScroller = scroller;
    this.ticksView = view;
    this.ticksMode = view.getMode ? view.getMode() : null;
    this.ticksFile = view.file || null;
    this.ticksFilePath = nextPath;
    this.ticksHeadRetryCount = 0;
    this.syncImmersiveMode(view);

    const el = createDiv();
    el.className = "rrs-ticks";
    host.appendChild(el);
    this.ticksEl = el;
    this.applyRailModifiersAndVars();
    this.attachTicksDrag();

    this.ticksOnScroll = () => {
      this.notifyRailActivity();
      if (this.ticksFrame !== null) return;
      this.ticksFrame = window.requestAnimationFrame(() => {
        this.ticksFrame = null;
        this.updateTicks();
      });
    };
    scroller.addEventListener("scroll", this.ticksOnScroll, { passive: true });

    if (typeof ResizeObserver !== "undefined") {
      try {
        this.resizeObserver = new ResizeObserver(() => this.handleEnvironmentChange());
        this.resizeObserver.observe(host);
        if (scroller !== host) this.resizeObserver.observe(scroller);
        const hdr =
          (view && view.containerEl && typeof view.containerEl.querySelector === "function"
            ? view.containerEl.querySelector(".view-header")
            : null) ||
          (host.parentElement && typeof host.parentElement.querySelector === "function"
            ? host.parentElement.querySelector(".view-header")
            : null);
        if (hdr) this.resizeObserver.observe(hdr);
      } catch (e) {
        this.resizeObserver = null;
      }
    }

    this.observeContentForHeadings(scroller);
    this.paintTicks();
    this.updateTicks();
    this.scheduleHeadingRepaint();
    this.syncAutoHideState();
    if (el.classList && typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => {
        if (this.ticksEl === el && el.classList) el.classList.add("is-ready");
      });
    } else if (el.classList) {
      el.classList.add("is-ready");
    }
  }

  /* ---------- Single idle auto-hide timer (0 = never hide) ---------- */

  clearAutoHideTimer() {
    if (this.autoHideTimer !== null && this.autoHideTimer !== undefined) {
      const clearFn =
        typeof window !== "undefined" && typeof window.clearTimeout === "function"
          ? window.clearTimeout.bind(window)
          : clearTimeout;
      clearFn(this.autoHideTimer);
      this.autoHideTimer = null;
    }
  }

  showRailForAutoHide() {
    if (this.ticksEl && this.ticksEl.classList) {
      const wasHidden = this.ticksEl.classList.contains("is-auto-hidden");
      this.ticksEl.classList.remove("is-auto-hidden");
      if (wasHidden) this.syncContentReserve();
    }
  }

  scheduleAutoHide() {
    this.clearAutoHideTimer();
    const raw = Number(this.settings && this.settings.railAutoHideSeconds);
    const seconds = Number.isFinite(raw) ? Math.min(AUTO_HIDE_MAX_S, Math.max(AUTO_HIDE_MIN_S, Math.round(raw))) : 0;
    if (seconds <= 0 || !this.ticksEl) return;
    const setFn =
      typeof window !== "undefined" && typeof window.setTimeout === "function"
        ? window.setTimeout.bind(window)
        : setTimeout;
    this.autoHideTimer = setFn(() => {
      this.autoHideTimer = null;
      if (this.ticksEl && this.ticksEl.classList) {
        this.ticksEl.classList.add("is-auto-hidden");
        this.clearContentReserve();
      }
    }, seconds * 1000);
  }

  notifyRailActivity() {
    this.showRailForAutoHide();
    this.scheduleAutoHide();
  }

  syncAutoHideState() {
    this.showRailForAutoHide();
    this.scheduleAutoHide();
  }

  /** 铺刻度：轨道线 + 基础刻度（均匀）+ 标题刻度（按文中位置落点） */
  paintTicks() {
    const el = this.ticksEl;
    if (!el) return;

    this.applyRailModifiersAndVars();

    const isHorizontal = this.isHorizontalRail();
    const axisLen = (isHorizontal ? el.clientWidth : el.clientHeight) || 0;
    if (!el.childElementCount || !this.ticksBaseEl || !this.ticksHeadEl || !this.ticksBarMarksEl) {
      el.empty();

      this.ticksBaseEl = el.createDiv({ cls: "rrs-ticks__base" });
      this.ticksHeadEl = el.createDiv({ cls: "rrs-ticks__heads" });
      this.ticksLineEl = el.createDiv({ cls: "rrs-ticks__line" });
      this.ticksLineFillEl = this.ticksLineEl.createDiv({ cls: "rrs-ticks__line-fill" });
      this.ticksLineRemEl = this.ticksLineEl.createDiv({ cls: "rrs-ticks__line-rem" });
      this.ticksSliderEl = el.createDiv({ cls: "rrs-ticks__slider" });
      this.ticksSliderTrackEl = this.ticksSliderEl.createDiv({ cls: "rrs-slider__track" });
      this.ticksSliderThumbEl = this.ticksSliderEl.createDiv({ cls: "rrs-slider__thumb" });
      this.ticksBarMarksEl = el.createDiv({ cls: "rrs-ticks__bar-marks" });
      this.ticksNowEl = el.createDiv({ cls: "rrs-ticks__now" });
      this.ticksDotEl = el.createDiv({ cls: "rrs-ticks__dot" });
      this.ticksPageEl = el.createDiv({ cls: "rrs-ticks__page" });
      if (this.ticksPageEl && typeof this.ticksPageEl.setAttribute === "function") {
        const badgeLabel =
          this.i18n && typeof this.i18n.t === "function"
            ? this.i18n.t("rail.badge.ariaLabel")
            : "Reading progress";
        this.ticksPageEl.setAttribute("role", "status");
        this.ticksPageEl.setAttribute("aria-live", "polite");
        this.ticksPageEl.setAttribute("aria-atomic", "true");
        this.ticksPageEl.setAttribute("aria-label", badgeLabel);
      }
      this.ticksBubbleEl = el.createDiv({ cls: "rrs-ticks__bubble" });
    }

    this.ticksCount = Math.max(24, Math.min(120, Math.round(axisLen / 16) || 24));
    this.paintHeads();
  }

  /**
   * Compute normalized [0..1] positions for constant 12x1 filler ticks dividing
   * each interval between consecutive heading marks evenly so heading-to-filler
   * gap strictly equals filler-to-filler gap.
   */
  computeFillerPositions(headingRatios, spanPx) {
    const safeSpan = Math.max(0, Number(spanPx) || 0);
    if (safeSpan <= 0) return [];
    const sorted = Array.isArray(headingRatios)
      ? headingRatios
          .map((p) => Number(p))
          .filter((p) => Number.isFinite(p))
          .map((p) => Math.min(1, Math.max(0, p)))
          .sort((a, b) => a - b)
      : [];

    const out = [];
    const fillSegment = (a, b) => {
      const segPx = (b - a) * safeSpan;
      if (segPx <= 1) return;
      const k = Math.max(0, Math.round(segPx / FILLER_TARGET_PITCH_PX) - 1);
      if (k <= 0) return;
      const step = (b - a) / (k + 1);
      for (let j = 1; j <= k; j++) {
        out.push(a + j * step);
      }
    };

    if (!sorted.length) {
      const count = Math.max(24, Math.min(120, Math.round(safeSpan / 16) || 24));
      for (let i = 0; i < count; i++) {
        out.push(count > 1 ? i / (count - 1) : 0);
      }
      return out;
    }

    if (sorted.length === 1) {
      fillSegment(0, sorted[0]);
      fillSegment(sorted[0], 1);
      return out;
    }

    for (let i = 0; i < sorted.length - 1; i++) {
      fillSegment(sorted[i], sorted[i + 1]);
    }
    return out;
  }

  /**
   * One grid for the whole rail: heading marks snap to slots, every other slot gets a
   * filler tick, so heading-to-filler equals filler-to-filler everywhere.
   */
  computeRailGrid(headingRatios, spanPx, pitchPx) {
    const span = Math.max(0, Number(spanPx) || 0);
    const ratios = Array.isArray(headingRatios)
      ? headingRatios
          .map((r) => Number(r))
          .filter((r) => Number.isFinite(r))
          .map((r) => Math.min(1, Math.max(0, r)))
          .sort((a, b) => a - b)
      : [];
    const pitch = Number.isFinite(Number(pitchPx)) && Number(pitchPx) > 0
      ? Number(pitchPx)
      : FILLER_TARGET_PITCH_PX;
    if (!span) return { heads: ratios.slice(), fillers: [], steps: 1 };
    const n = ratios.length;
    const steps = Math.max(1, n - 1, Math.round(span / pitch));
    let prev = -1;
    const slots = ratios.map((r, i) => {
      const wanted = Math.round(r * steps);
      prev = Math.min(steps - (n - 1 - i), Math.max(prev + 1, wanted));
      return prev;
    });
    const used = new Set(slots);
    const fillers = [];
    for (let i = 0; i <= steps; i++) if (!used.has(i)) fillers.push(i / steps);
    return { heads: slots.map((sl) => sl / steps), fillers, steps };
  }

  /**
   * Paint constant 12x1 filler ticks (muted @ 0.55) evenly between heading marks.
   */
  paintFillers() {
    const base = this.ticksBaseEl;
    if (!base) return;
    if (typeof base.empty === "function") base.empty();
    else if (Array.isArray(base.children)) base.children.length = 0;

    const effective = this.getEffectiveRailState();
    if (effective.showSlider || !effective.showTicks) return;

    const isHorizontal = this.isHorizontalRail();
    const el = this.ticksEl;
    const rawAxis = el ? (isHorizontal ? el.clientWidth : el.clientHeight) || 0 : 0;
    const bands = this.computeTickClearanceBands();
    const spanPx = Math.max(0, rawAxis - bands.startPx - bands.endPx) || rawAxis || 240;

    const grid = this.computeRailGrid(this.ticksHeadings || [], spanPx);
    this.railGrid = grid;
    const positions = grid.fillers;
    const scale = this.getTickScale();
    const lenPx = (FILLER_TICK_LENGTH_PX * scale).toFixed(1).replace(/\.0$/, "") + "px";
    const thickPx =
      scale === 1
        ? FILLER_TICK_THICKNESS_PX + "px"
        : (FILLER_TICK_THICKNESS_PX * scale).toFixed(2) + "px";

    for (let i = 0; i < positions.length; i++) {
      const tick =
        typeof base.createDiv === "function"
          ? base.createDiv({ cls: "rrs-ticks__tick" })
          : { style: {}, classList: { toggle() {}, remove() {} } };
      const pct = positions[i] * 100 + "%";
      if (isHorizontal) {
        tick.style.top = "";
        tick.style.left = pct;
        tick.style.width = thickPx;
        tick.style.height = lenPx;
      } else {
        tick.style.left = "";
        tick.style.top = pct;
        tick.style.width = lenPx;
        tick.style.height = thickPx;
      }
    }
  }

  /* ---------- metadataCache heading source & line count ---------- */

  cleanHeadingText(raw) {
    return String(raw || "")
      .replace(/\[\[[^\]|]*\|([^\]]+)\]\]/g, "$1")
      .replace(/\[\[([^\]]+)\]\]/g, "$1");
  }

  getMetaHeadings(file, includeAllLevels) {
    if (!file || !this.app || !this.app.metadataCache || !this.app.metadataCache.getFileCache) {
      return [];
    }
    const cache = this.app.metadataCache.getFileCache(file);
    const raw = (cache && cache.headings) || [];
    const range = includeAllLevels
      ? { minLevel: 1, maxLevel: 6 }
      : parseHeadingLevelRange(this.settings && this.settings.maxLevel);
    return raw
      .filter(
        (h) =>
          h &&
          h.position &&
          h.position.start &&
          h.level >= range.minLevel &&
          h.level <= range.maxLevel
      )
      .sort((a, b) => a.position.start.line - b.position.start.line);
  }

  invalidateMetadataCache(path) {
    if (!this.lineCountCache) this.lineCountCache = new Map();
    if (!path) {
      this.lineCountCache.clear();
      return;
    }
    for (const key of Array.from(this.lineCountCache.keys())) {
      if (key.startsWith(path + ":")) this.lineCountCache.delete(key);
    }
  }

  ensureLineCount(file) {
    if (!file || !file.path) return;
    if (!this.lineCountCache) this.lineCountCache = new Map();
    const mtime = (file.stat && file.stat.mtime) || 0;
    const key = file.path + ":" + mtime;
    if (this.lineCountCache.has(key)) return;
    if (!this.app || !this.app.vault || typeof this.app.vault.cachedRead !== "function") return;
    if (this.pendingLineCountKey === key) return;
    this.pendingLineCountKey = key;
    this.app.vault
      .cachedRead(file)
      .then((text) => {
        if (this.pendingLineCountKey === key) this.pendingLineCountKey = null;
        const lines = String(text || "").split("\n").length;
        this.lineCountCache.set(key, Math.max(1, lines));
        if (this.ticksFile && this.ticksFile.path === file.path && this.ticksEl) {
          this.paintHeads();
          this.updateTicks();
        }
      })
      .catch(() => {
        if (this.pendingLineCountKey === key) this.pendingLineCountKey = null;
      });
  }

  getDocumentLineCount(file, metaHeadings) {
    if (file && file.path && this.lineCountCache) {
      const mtime = (file.stat && file.stat.mtime) || 0;
      const key = file.path + ":" + mtime;
      if (this.lineCountCache.has(key)) return this.lineCountCache.get(key);
    }
    if (this.ticksView && this.ticksView.editor && typeof this.ticksView.editor.lineCount === "function") {
      try {
        const count = this.ticksView.editor.lineCount();
        if (count > 0) return count;
      } catch (e) {
        /* ignore */
      }
    }
    let lastLine = 0;
    if (file && this.app && this.app.metadataCache && this.app.metadataCache.getFileCache) {
      const cache = this.app.metadataCache.getFileCache(file);
      const sections = (cache && cache.sections) || [];
      for (const sec of sections) {
        if (sec && sec.position && sec.position.end && sec.position.end.line > lastLine) {
          lastLine = sec.position.end.line;
        }
      }
    }
    if (metaHeadings && metaHeadings.length) {
      const lastHead = metaHeadings[metaHeadings.length - 1].position.start.line;
      if (lastHead > lastLine) lastLine = lastHead;
    }
    return Math.max(1, lastLine + 1);
  }

  /** Strictly linear honest heading position ratio across the entire note [0..1]. */
  computeHeadingScrollRatio(line, totalLines) {
    if (totalLines <= 1) return 0;
    return Math.min(1, Math.max(0, line / (totalLines - 1)));
  }

  /** Normalize heading text for matching metadataCache headings to rendered DOM headings. */
  normalizeHeadingMatchText(raw) {
    return this.cleanHeadingText(raw)
      .replace(/[*_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  /**
   * Match metadataCache headings to rendered h1..h6 elements inside
   * .markdown-preview-sizer in document order, returning each heading's
   * offset from the sizer's top divided by (scrollHeight - clientHeight).
   * Returns null for entries that cannot be matched to a rendered element.
   */
  /**
   * Accent the heading mark of the section currently being read.
   */
  computeCurrentHeadingIndex(ratios, scrollTop, scrollHeight, clientHeight) {
    const list = Array.isArray(ratios) ? ratios : [];
    if (!list.length) return -1;
    const max = Math.max(0, (Number(scrollHeight) || 0) - (Number(clientHeight) || 0));
    const now = max > 0 ? Math.min(1, Math.max(0, ((Number(scrollTop) || 0) + 2) / max)) : 0;
    let idx = -1;
    for (let i = 0; i < list.length; i++) {
      const r = Number(list[i]);
      if (Number.isFinite(r) && r <= now) idx = i;
    }
    return idx;
  }

  markCurrentHead(scroller) {
    if (!this.ticksEl || !this.ticksEl.querySelectorAll) return;
    const sc = scroller || this.ticksScroller;
    let idx = -1;
    if (this.settings && this.settings.highlightCurrentHeading && sc) {
      idx = this.computeCurrentHeadingIndex(
        this.ticksHeadings || [],
        sc.scrollTop,
        sc.scrollHeight,
        sc.clientHeight
      );
    }
    const marks = this.ticksEl.querySelectorAll(".rrs-ticks__head");
    for (let i = 0; i < marks.length; i++) {
      const el = marks[i];
      if (!el) continue;
      const on = i === idx;
      if (el.classList) el.classList.toggle("rrs-is-current", on);
      // Inline so the accent lands on the heading mark whatever the theme cascade does.
      if (el.style) {
        if (on) {
          el.style.backgroundColor = "var(--rrs-accent)";
          el.style.opacity = "1";
        } else if (el.style.backgroundColor) {
          el.style.backgroundColor = "";
          el.style.opacity = "";
        }
      }
    }
  }

  computeRenderedHeadingRatios(meta, scroller) {
    if (!Array.isArray(meta) || !meta.length) return [];
    if (!scroller || typeof scroller.querySelector !== "function") {
      return meta.map(() => null);
    }
    const sizer = scroller.querySelector(".markdown-preview-sizer");
    if (!sizer || typeof sizer.querySelectorAll !== "function") {
      return meta.map(() => null);
    }
    const maxScroll = Math.max(
      0,
      (Number(scroller.scrollHeight) || 0) - (Number(scroller.clientHeight) || 0)
    );
    if (maxScroll <= 0) {
      return meta.map(() => null);
    }
    const domNodes = Array.from(sizer.querySelectorAll("h1, h2, h3, h4, h5, h6") || []);
    if (!domNodes.length) {
      return meta.map(() => null);
    }
    const sizerRect =
      typeof sizer.getBoundingClientRect === "function" ? sizer.getBoundingClientRect() : null;

    let cursor = 0;
    const ratios = [];
    for (let i = 0; i < meta.length; i++) {
      const h = meta[i];
      const level = Math.min(6, Math.max(1, h.level));
      const targetText = this.normalizeHeadingMatchText(h.heading);
      let matchIdx = -1;

      if (targetText) {
        for (let j = cursor; j < domNodes.length; j++) {
          const el = domNodes[j];
          const tagLevel = Number(String((el && el.tagName) || "").slice(1));
          if (tagLevel !== level) continue;
          const elText = this.normalizeHeadingMatchText(
            el.textContent || (el.dataset && el.dataset.heading) || ""
          );
          if (elText === targetText) {
            matchIdx = j;
            break;
          }
        }
      }

      if (matchIdx === -1) {
        for (let j = cursor; j < domNodes.length; j++) {
          const el = domNodes[j];
          const tagLevel = Number(String((el && el.tagName) || "").slice(1));
          if (tagLevel === level) {
            matchIdx = j;
            break;
          }
        }
      }

      if (matchIdx === -1) {
        ratios.push(null);
        continue;
      }

      cursor = matchIdx + 1;
      const el = domNodes[matchIdx];
      let offsetFromSizerTop = null;
      if (sizerRect && typeof el.getBoundingClientRect === "function") {
        const elRect = el.getBoundingClientRect();
        if (elRect && Number.isFinite(elRect.top) && Number.isFinite(sizerRect.top)) {
          offsetFromSizerTop = elRect.top - sizerRect.top;
        }
      }
      if (offsetFromSizerTop === null && typeof el.offsetTop === "number") {
        const sizerOffsetTop = typeof sizer.offsetTop === "number" ? sizer.offsetTop : 0;
        offsetFromSizerTop = el.offsetTop - sizerOffsetTop;
      }
      if (offsetFromSizerTop === null || !Number.isFinite(offsetFromSizerTop)) {
        ratios.push(null);
        continue;
      }
      ratios.push(Math.min(1, Math.max(0, offsetFromSizerTop / maxScroll)));
    }

    return ratios;
  }

  /** Observe .markdown-preview-sizer for resize and content mutations to keep heading marks accurate. */
  observeContentForHeadings(scroller) {
    const sizer =
      scroller && typeof scroller.querySelector === "function"
        ? scroller.querySelector(".markdown-preview-sizer")
        : null;
    if (this.observedSizer === sizer) return;
    if (
      this.contentMutationObserver &&
      typeof this.contentMutationObserver.disconnect === "function"
    ) {
      this.contentMutationObserver.disconnect();
      this.contentMutationObserver = null;
    }
    this.observedSizer = sizer;
    if (!sizer) return;
    if (this.resizeObserver && typeof this.resizeObserver.observe === "function") {
      try {
        this.resizeObserver.observe(sizer);
      } catch (e) {
        /* ignore */
      }
    }
    if (typeof MutationObserver !== "undefined") {
      try {
        this.contentMutationObserver = new MutationObserver(() => this.handleEnvironmentChange());
        this.contentMutationObserver.observe(sizer, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      } catch (e) {
        this.contentMutationObserver = null;
      }
    }
  }

  /** Recompute heading mark offsets on the next frame after layout/paint settles. */
  scheduleHeadingRepaint() {
    if (this.headLayoutFrame !== null && this.headLayoutFrame !== undefined) return;
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      this.headLayoutFrame = window.requestAnimationFrame(() => {
        this.headLayoutFrame = null;
        if (!this.ticksEl) return;
        this.paintHeads();
      });
    }
  }

  /**
   * 标题刻度：优先按 .markdown-preview-sizer 中已渲染标题元素的真实偏移落点，
   * 找不到元素时回退到 metadataCache 行比例。
   */
  paintHeads() {
    const box = this.ticksHeadEl;
    const barMarksBox = this.ticksBarMarksEl;
    if (!box) return;
    box.empty();
    if (barMarksBox && typeof barMarksBox.empty === "function") barMarksBox.empty();
    this.ticksHeadings = [];
    this.ticksHeadingMeta = [];

    const effective = this.getEffectiveRailState();
    const scale = this.getTickScale();
    const isHorizontal = this.isHorizontalRail();

    if (this.ticksFile) {
      const meta = this.getMetaHeadings(this.ticksFile, false);
      if (!meta.length) {
        const cache =
          this.app && this.app.metadataCache && this.app.metadataCache.getFileCache
            ? this.app.metadataCache.getFileCache(this.ticksFile)
            : null;
        const retries = this.ticksHeadRetryCount || 0;
        if (!cache && !this.ticksHeadRetry && retries < MAX_HEAD_RETRIES) {
          this.ticksHeadRetry = true;
          this.ticksHeadRetryCount = retries + 1;
          window.setTimeout(() => {
            this.ticksHeadRetry = false;
            if (this.ticksEl) this.paintHeads();
          }, HEAD_RETRY_DELAY_MS);
        }
      } else {
        const levelPlan = resolveHeadingLevels(meta, this.settings && this.settings.maxLevel);
        const totalLines = this.getDocumentLineCount(this.ticksFile, meta);
        const renderedRatios = this.computeRenderedHeadingRatios(meta, this.ticksScroller);
        const bands =
          typeof this.computeTickClearanceBands === "function"
            ? this.computeTickClearanceBands()
            : { startPx: 0, endPx: 0 };
        const railAxis = this.ticksEl
          ? (isHorizontal ? this.ticksEl.clientWidth : this.ticksEl.clientHeight) || 0
          : 0;
        const spanPx = Math.max(0, railAxis - (bands.startPx || 0) - (bands.endPx || 0));
        const rawRatios = meta.map((h, i) => {
          const dr = renderedRatios[i];
          return dr !== null && dr !== undefined
            ? dr
            : this.computeHeadingScrollRatio(h.position.start.line, totalLines);
        });
        const spanRatios = spanPx > 0
          ? rawRatios.map((r) => Math.min(1, Math.max(0, (r * railAxis - (bands.startPx || 0)) / spanPx)))
          : rawRatios.slice();
        const railGrid = effective.showTicks
          ? this.computeRailGrid(spanRatios, spanPx)
          : { heads: spanRatios.slice(), fillers: [], steps: 1 };
        this.railGrid = railGrid;
        for (let i = 0; i < meta.length; i++) {
          const h = meta[i];
          const line = h.position.start.line;
          const domRatio = renderedRatios[i];
          const p =
            domRatio !== null && domRatio !== undefined
              ? domRatio
              : this.computeHeadingScrollRatio(line, totalLines);
          const level = Math.min(6, Math.max(1, h.level));
          const tier = level <= 2 ? "major" : level === 3 ? "medium" : "minor";
          const rank = levelPlan.rank && levelPlan.rank.has(level) ? levelPlan.rank.get(level) : null;
          const idx = rank !== null ? Math.min(3, rank) : Math.min(3, Math.max(0, level - 1));
          const lenPx = (RULER_HEAD_LENGTH[idx] * scale).toFixed(1).replace(/\.0$/, "") + "px";
          const headThickPx =
            scale === 1
              ? RULER_HEAD_THICKNESS[idx] + "px"
              : (RULER_HEAD_THICKNESS[idx] * scale).toFixed(2) + "px";
          const markThickPx =
            scale === 1
              ? BAR_MARK_THICKNESS[idx] + "px"
              : (BAR_MARK_THICKNESS[idx] * scale).toFixed(2) + "px";

          const snappedSpan =
            effective.showTicks &&
            Array.isArray(railGrid.heads) &&
            railGrid.heads[i] !== undefined
              ? railGrid.heads[i]
              : null;
          const pSpan =
            snappedSpan !== null
              ? snappedSpan
              : spanRatios[i];
          const pSnapped =
            snappedSpan !== null && spanPx > 0 && railAxis > 0
              ? Math.min(1, Math.max(0, ((bands.startPx || 0) + snappedSpan * spanPx) / railAxis))
              : p;

          // Horizontal heading tick (length encodes heading level) inside .rrs-ticks__heads
          if (effective.showTicks) {
            const tick = box.createDiv({ cls: "rrs-ticks__head" });
            tick.dataset.level = String(rank !== null ? idx + 1 : level);
            tick.dataset.tier = tier;
            if (isHorizontal) {
              tick.style.top = "";
              tick.style.left = pSpan * 100 + "%";
              tick.style.width = headThickPx;
              tick.style.height = lenPx;
            } else {
              tick.style.left = "";
              tick.style.top = pSpan * 100 + "%";
              tick.style.width = lenPx;
              tick.style.height = headThickPx;
            }
          }

          // Darker heading notch inside the progress bar or slider track (independent toggle)
          if (effective.showBarMarks && barMarksBox) {
            const mark = barMarksBox.createDiv({ cls: "rrs-ticks__bar-mark" });
            mark.dataset.level = String(rank !== null ? idx + 1 : level);
            mark.dataset.tier = tier;
            const markRatio = effective.showSlider ? p : pSnapped;
            if (isHorizontal) {
              mark.style.top = "";
              mark.style.left = markRatio * 100 + "%";
              mark.style.width = markThickPx;
              mark.style.height = "";
            } else {
              mark.style.left = "";
              mark.style.top = markRatio * 100 + "%";
              mark.style.width = "";
              mark.style.height = markThickPx;
            }
          }

          this.ticksHeadings.push(effective.showSlider ? p : pSnapped);
          this.ticksHeadingMeta.push({
            line,
            level,
            tier,
            text: this.cleanHeadingText(h.heading),
            p: effective.showSlider ? p : pSnapped,
          });
        }
      }
    }

    // No headings in this document: the rail is a plain progress indicator,
    // so the marks and the position bar step aside and only the dot is left.
    if (this.ticksEl && this.ticksEl.classList) {
      this.ticksEl.classList.toggle("rrs-no-heads", this.ticksHeadings.length === 0);
    }

    // Fill intervals between heading marks with constant 12x1 filler ticks (single pass)
    if (typeof this.paintFillers === "function") {
      this.paintFillers();
    }

    // Colour is decided at paint time too, so a heading inside the read part is
    // already the dark shade before any scroll happens.
    if (typeof this.applyHeadFillClasses === "function") {
      this.applyHeadFillClasses(this.lastProgressRatio);
    }

    // Recompute content height / progress / reserve / clearance after headings paint
    if (this.ticksScroller && typeof this.updateTicks === "function") {
      this.updateTicks();
    }
    if (typeof this.markCurrentHead === "function") this.markCurrentHead(this.ticksScroller);
  }

  /**
   * 保留原收集方法（兼容外部调用）。
   */
  collectHeadingEls(scroller) {
    const out = [];
    const seen = new Set();
    const nodes = scroller.querySelectorAll(
      "h1, h2, h3, h4, h5, h6, [data-heading]"
    );
    for (const node of nodes) {
      if (seen.has(node)) continue;
      seen.add(node);
      const tag = String(node.tagName || "").toUpperCase();
      if (!/^H[1-6]$/.test(tag)) continue;
      out.push(node);
    }
    return out;
  }

  /* ---------- Screen-based page calculation ---------- */

  computePageState(scroller) {
    if (!scroller) return { current: 1, total: 1, ratio: 0 };
    const m = this.getContentScrollMetrics(scroller);

    if (m.maxScroll <= 1) {
      return { current: 1, total: 1, ratio: 1 };
    }

    const total = Math.max(1, Math.ceil((m.contentHeight - m.pageHeight) / m.pageHeight) + 1);
    if (m.scrollTop >= m.maxScroll - 1) {
      return { current: total, total, ratio: 1 };
    }

    const current = Math.min(
      total,
      Math.max(1, Math.floor(m.scrollTop / m.pageHeight) + 1)
    );
    return { current, total, ratio: m.ratio };
  }

  resolveBadgeContent() {
    const s = this.settings || {};
    if (VALID_BADGE_CONTENTS.has(s.badgeContent)) {
      return s.badgeContent;
    }
    return EXTENSION_DEFAULTS.badgeContent;
  }

  isBadgeEnabled() {
    return this.resolveBadgeContent() !== "disabled";
  }

  formatPageText(current, total) {
    const fmt = (this.settings && this.settings.pageNumberFormat) || "of";
    if (fmt === "slash") return current + " / " + total;
    if (fmt === "current") return String(current);
    return current + " of " + total;
  }

  formatBadgeText(pageState) {
    const state = pageState || { current: 1, total: 1, ratio: 0 };
    const mode = this.resolveBadgeContent();
    if (mode === "disabled") return "";
    if (mode === "percent") {
      const pct = Math.min(100, Math.max(0, Math.round((state.ratio || 0) * 100)));
      return pct + "%";
    }
    return this.formatPageText(state.current, state.total);
  }

  computePageTargetScrollTop(scroller, deltaPages) {
    if (!scroller || !deltaPages) return null;
    const state = this.computePageState(scroller);
    const pageHeight = Math.max(1, scroller.clientHeight || 0);
    const scrollHeight = Math.max(pageHeight, scroller.scrollHeight || pageHeight);
    const maxScroll = Math.max(0, scrollHeight - pageHeight);
    if (maxScroll <= 1 || state.total <= 1) return null;
    const targetPage = Math.min(state.total, Math.max(1, state.current + deltaPages));
    if (targetPage === state.current) return null;
    const boundary = (targetPage - 1) * pageHeight;
    return Math.min(maxScroll, Math.max(0, boundary));
  }

  isRtlDocument(startTarget) {
    const checkEl = (el) => {
      if (!el) return null;
      if (typeof el.getAttribute === "function") {
        const dir = String(el.getAttribute("dir") || "").toLowerCase();
        if (dir === "rtl") return true;
        if (dir === "ltr") return false;
      }
      if (el.classList && typeof el.classList.contains === "function" && el.classList.contains("mod-rtl")) {
        return true;
      }
      if (typeof getComputedStyle === "function") {
        const cs = getComputedStyle(el);
        if (cs && cs.direction === "rtl") return true;
        if (cs && cs.direction === "ltr") return false;
      }
      return null;
    };
    try {
      let node = startTarget;
      while (node && node !== this.ticksScroller) {
        const res = checkEl(node);
        if (res !== null) return res;
        node = node.parentNode || null;
      }
      const candidates = [
        this.ticksScroller,
        this.ticksView && this.ticksView.containerEl,
        typeof document !== "undefined" ? document.body : null,
        typeof document !== "undefined" ? document.documentElement : null,
      ];
      for (const el of candidates) {
        const res = checkEl(el);
        if (res !== null) return res;
      }
    } catch (e) {
      /* ignore */
    }
    return false;
  }

  prefersReducedMotion() {
    try {
      return Boolean(
        typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
    } catch (e) {
      return false;
    }
  }

  animateScrollTop(scroller, targetTop, durationMs = PAGE_TURN_DURATION_MS) {
    if (!scroller) return;
    if (this.pageTurnFrame !== null && this.pageTurnFrame !== undefined) {
      if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(this.pageTurnFrame);
      }
      this.pageTurnFrame = null;
    }
    const startTop = scroller.scrollTop || 0;
    const delta = targetTop - startTop;
    if (
      Math.abs(delta) < 1 ||
      this.prefersReducedMotion() ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    ) {
      scroller.scrollTop = targetTop;
      return;
    }
    const nowFn =
      typeof performance !== "undefined" && typeof performance.now === "function"
        ? () => performance.now()
        : () => Date.now();
    const startTime = nowFn();
    const step = (ts) => {
      const elapsed = (typeof ts === "number" ? ts : nowFn()) - startTime;
      const t = Math.min(1, Math.max(0, elapsed / durationMs));
      const eased = 1 - Math.pow(1 - t, 3);
      scroller.scrollTop = Math.round(startTop + delta * eased);
      if (t < 1) {
        this.pageTurnFrame = window.requestAnimationFrame(step);
      } else {
        scroller.scrollTop = targetTop;
        this.pageTurnFrame = null;
      }
    };
    this.pageTurnFrame = window.requestAnimationFrame(step);
  }

  turnPage(deltaPages) {
    this.notifyRailActivity();
    const scroller = this.ticksScroller;
    if (!scroller) return false;
    const targetTop = this.computePageTargetScrollTop(scroller, deltaPages);
    if (targetTop === null) return false;
    this.animateScrollTop(scroller, targetTop, PAGE_TURN_DURATION_MS);
    return true;
  }

  applyHeadFillClasses(p, sliderRange) {
    const cutoff = (Number.isFinite(p) ? p : 0) * 100 + 0.001;
    const hasSliderRange =
      sliderRange &&
      Number.isFinite(sliderRange.startPct) &&
      Number.isFinite(sliderRange.endPct);
    const applyTo = (container) => {
      if (!container || !container.children) return;
      const kids = container.children;
      for (let hi = 0; hi < kids.length; hi++) {
        const markEl = kids[hi];
        const raw = (markEl.style && (markEl.style.top || markEl.style.left)) || "";
        const posPct = parseFloat(raw);
        if (!Number.isFinite(posPct)) continue;
        const inFill = hasSliderRange
          ? posPct >= sliderRange.startPct - 0.05 && posPct <= sliderRange.endPct + 0.05
          : posPct <= cutoff;
        if (markEl.classList && typeof markEl.classList.toggle === "function") {
          markEl.classList.toggle("rrs-head--in-fill", inFill);
        }
      }
    };
    applyTo(this.ticksBarMarksEl);
  }

  updateTicks() {
    const scroller = this.ticksScroller;
    const now = this.ticksNowEl;
    if (!scroller || (!now && !this.ticksSliderThumbEl)) return;

    const effective = this.getEffectiveRailState();
    const metrics = this.getContentScrollMetrics(scroller);
    const max = metrics.maxScroll;
    const p = metrics.ratio;

    // A note that reports nothing to scroll may simply not be laid out yet:
    // re-measure a few times instead of freezing a wrong number and thumb size.
    if (max <= 1 && !this.metricsSettleTimer && (this.metricsSettleTries || 0) < 5) {
      this.metricsSettleTries = (this.metricsSettleTries || 0) + 1;
      if (typeof window !== "undefined" && typeof window.setTimeout === "function") {
        this.metricsSettleTimer = window.setTimeout(() => {
          this.metricsSettleTimer = null;
          if (this.ticksEl) this.updateTicks();
        }, 80);
      }
    } else if (max > 1) {
      this.metricsSettleTries = 0;
    }

    const isHorizontal = this.isHorizontalRail();
    const pct = p * 100 + "%";
    const scale = this.getTickScale();

    let sliderRange = null;
    if (effective.showSlider && this.ticksSliderThumbEl && this.ticksEl) {
      const axisLen = (isHorizontal ? this.ticksEl.clientWidth : this.ticksEl.clientHeight) || 0;
      const sliderMetrics = this.computeSliderMetrics(axisLen, scroller);
      if (axisLen > 0) {
        sliderRange = {
          startPct: (sliderMetrics.thumbOffset / axisLen) * 100,
          endPct: ((sliderMetrics.thumbOffset + sliderMetrics.thumbLen) / axisLen) * 100,
        };
      }
      if (isHorizontal) {
        this.ticksSliderThumbEl.style.top = "";
        this.ticksSliderThumbEl.style.height = "";
        this.ticksSliderThumbEl.style.left = sliderMetrics.thumbOffset + "px";
        this.ticksSliderThumbEl.style.width = sliderMetrics.thumbLen + "px";
      } else {
        this.ticksSliderThumbEl.style.left = "";
        this.ticksSliderThumbEl.style.width = "";
        this.ticksSliderThumbEl.style.top = sliderMetrics.thumbOffset + "px";
        this.ticksSliderThumbEl.style.height = sliderMetrics.thumbLen + "px";
      }
    }

    // Position is written as a transform so the bar follows the scroll on the
    // compositor: no transition, no layout write, no debounce between scroll and paint.
    const axisLen = this.ticksEl
      ? (isHorizontal ? this.ticksEl.clientWidth : this.ticksEl.clientHeight) || 0
      : 0;
    const offsetPx = (p * axisLen).toFixed(2) + "px";

    if (now) {
      const barLenPx =
        scale === 1 ? "" : (POSITION_BAR_LENGTH_PX * scale).toFixed(1) + "px";
      const barThickPx =
        scale === 1 ? "" : (POSITION_BAR_THICKNESS_PX * scale).toFixed(2) + "px";
      if (isHorizontal) {
        now.style.top = "";
        now.style.left = "0";
        now.style.width = barThickPx;
        now.style.height = barLenPx;
        now.style.transform = "translate3d(" + offsetPx + ", 0, 0) translateX(-50%)";
      } else {
        now.style.left = "";
        now.style.top = "0";
        now.style.width = barLenPx;
        now.style.height = barThickPx;
        now.style.transform = "translate3d(0, " + offsetPx + ", 0) translateY(-50%)";
      }
    }

    // Each bar heading mark is a darker shade of whatever it sits on: the read
    // (filled) part / slider thumb or the unread remainder / slider track.
    this.lastProgressRatio = p;
    this.applyHeadFillClasses(p, sliderRange);

    if (this.ticksLineFillEl && this.ticksLineRemEl) {
      if (isHorizontal) {
        this.ticksLineFillEl.style.height = "";
        this.ticksLineFillEl.style.width = pct;
        this.ticksLineRemEl.style.top = "";
        this.ticksLineRemEl.style.left = pct;
      } else {
        this.ticksLineFillEl.style.width = "";
        this.ticksLineFillEl.style.height = pct;
        this.ticksLineRemEl.style.left = "";
        this.ticksLineRemEl.style.top = pct;
      }
    }

    const railHasNoHeads = Boolean(
      this.ticksEl && this.ticksEl.classList && this.ticksEl.classList.contains("rrs-no-heads")
    );
    if (this.ticksDotEl && (effective.showDot || railHasNoHeads)) {
      if (isHorizontal) {
        this.ticksDotEl.style.top = "";
        this.ticksDotEl.style.left = "0";
        this.ticksDotEl.style.transform = "translate3d(" + offsetPx + ", 0, 0) translateX(-50%)";
      } else {
        this.ticksDotEl.style.left = "";
        this.ticksDotEl.style.top = "0";
        this.ticksDotEl.style.transform = "translate3d(0, " + offsetPx + ", 0) translateY(-50%)";
      }
    }

    let ariaValueText = Math.round(p * 100) + "%";
    if (this.ticksPageEl && this.isBadgeEnabled()) {
      const pageState = this.computePageState(scroller);
      const nextText = this.formatBadgeText(pageState);
      ariaValueText = nextText;
      const badgeMode = this.resolveBadgeContent();
      const fmt = (this.settings && this.settings.pageNumberFormat) || "of";
      const useTwoLine =
        !isHorizontal &&
        badgeMode === "page" &&
        (fmt === "of" || fmt === "slash") &&
        typeof this.ticksPageEl.appendChild === "function" &&
        typeof document !== "undefined" &&
        typeof document.createElement === "function";
      const renderKey = (useTwoLine ? "2:" : "1:") + nextText;
      if (this.ticksPageKey !== renderKey || this.ticksPageEl.textContent !== nextText) {
        if (useTwoLine) {
          this.ticksPageEl.textContent = "";
          const top = document.createElement("span");
          top.className = "rrs-ticks__page-line";
          top.textContent = String(pageState.current);
          const sep = document.createTextNode(" ");
          const bot = document.createElement("span");
          bot.className = "rrs-ticks__page-line";
          bot.textContent = (fmt === "slash" ? "/ " : "of ") + String(pageState.total);
          this.ticksPageEl.appendChild(top);
          this.ticksPageEl.appendChild(sep);
          this.ticksPageEl.appendChild(bot);
        } else {
          this.ticksPageEl.textContent = nextText;
        }
        this.ticksPageKey = renderKey;
      }
      if (this.ticksEl && this.ticksEl.style && typeof this.ticksEl.style.setProperty === "function") {
        const bands = this.computeTickClearanceBands();
        this.ticksEl.style.setProperty("--rrs-tick-pad-start", bands.startPx + "px");
        this.ticksEl.style.setProperty("--rrs-tick-pad-end", bands.endPx + "px");
      }
    }

    if (this.ticksEl && typeof this.ticksEl.setAttribute === "function") {
      this.ticksEl.setAttribute("aria-valuenow", String(Math.round(p * 100)));
      this.ticksEl.setAttribute("aria-valuetext", ariaValueText);
    }

    const base = this.ticksBaseEl;
    if (base) {
      const ticks = base.children;
      if (max > 0 && this.settings && this.settings.ticksReadFade) {
        const last = ticks.length - 1;
        for (let i = 0; i < ticks.length; i++) {
          const rawPos = (ticks[i].style && (ticks[i].style.top || ticks[i].style.left)) || "";
          const parsedPos = parseFloat(rawPos);
          const at = Number.isFinite(parsedPos)
            ? parsedPos / 100
            : last > 0 ? i / last : 0;
          ticks[i].classList.toggle("is-read", at < p - 0.005);
        }
      } else {
        for (let i = 0; i < ticks.length; i++) {
          ticks[i].classList.remove("is-read");
        }
      }
    }

    this.updateActiveHead(p);
    if (typeof this.markCurrentHead === "function") this.markCurrentHead(this.ticksScroller);
  }

  /** 当前所在的那个标题，让对应的刻度亮起来 */
  updateActiveHead(p) {
    const box = this.ticksHeadEl;
    const positions = this.ticksHeadings;
    if (!box || !positions) return;

    let idx = -1;
    for (let i = 0; i < positions.length; i++) {
      if (positions[i] <= p + 0.001) idx = i;
      else break;
    }

    const nodes = box.children;
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle("is-active", i === idx);
    }
  }

  /* ---------- Reading-view-only status bar hiding ---------- */

  /** The markdown view to judge by: the active one, or any open markdown leaf. */
  findReadingView() {
    const ws = this.app && this.app.workspace;
    if (!ws) return null;
    let view = null;
    try {
      if (typeof ws.getActiveViewOfType === "function") view = ws.getActiveViewOfType(MarkdownView);
    } catch (e) {
      view = null;
    }
    if (view) return view;
    try {
      if (typeof ws.iterateAllLeaves === "function") {
        ws.iterateAllLeaves((leaf) => {
          if (view) return;
          const v = leaf && leaf.view;
          if (v && typeof v.getMode === "function" && v.containerEl) view = v;
        });
      }
    } catch (e) {
      /* keep null */
    }
    return view;
  }

  syncImmersiveMode(activeView) {
    if (typeof document === "undefined" || !document.body || !document.body.classList) return;
    const shouldHide = Boolean(this.settings && this.settings.hideStatusBarReading);
    if (!shouldHide) {
      this.clearImmersiveMode();
      return;
    }
    const view = activeView || this.findReadingView();
    if (!view || typeof view.getMode !== "function") return;
    const isReading = view.getMode() === "preview";
    document.body.classList.toggle("rrs-hide-status-bar", isReading);
  }

  clearImmersiveMode() {
    if (typeof document === "undefined" || !document.body || !document.body.classList) return;
    document.body.classList.remove("rrs-hide-status-bar");
  }

  /* ---------- Heading lookup, bubble, haptics & navigation ---------- */

  findNearestHeadingAtRatio(p) {
    const list = this.ticksHeadingMeta;
    if (!list || !list.length) return null;
    let active = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].p <= p + 0.001) active = list[i];
      else break;
    }
    return active || list[0];
  }

  jumpToHeadingLine(line) {
    const view = this.ticksView;
    if (!view || typeof line !== "number") return false;
    try {
      const mode = view.currentMode;
      if (mode && typeof mode.applyScroll === "function") {
        if (mode.applyScroll(line) !== false) return true;
      }
    } catch (e) {
      /* fallback below */
    }
    try {
      if (view.previewMode && typeof view.previewMode.applyScroll === "function") {
        view.previewMode.applyScroll(line);
        return true;
      }
    } catch (e) {
      /* ignore */
    }
    return false;
  }

  showBubbleAtRatio(p, headingText) {
    const bubble = this.ticksBubbleEl;
    if (!bubble || !this.settings || !this.settings.showLongPressHeading) return;
    if (!headingText) {
      this.hideBubble();
      return;
    }
    bubble.textContent = headingText;
    const clampedPct = Math.min(96, Math.max(4, p * 100)) + "%";
    if (this.isHorizontalRail()) {
      bubble.style.top = "";
      bubble.style.left = clampedPct;
    } else {
      bubble.style.left = "";
      bubble.style.top = clampedPct;
    }
    if (bubble.classList) bubble.classList.add("is-visible");
  }

  hideBubble() {
    if (this.ticksBubbleEl && this.ticksBubbleEl.classList) {
      this.ticksBubbleEl.classList.remove("is-visible");
    }
  }

  computeHapticPattern(headingLevel, masterStrengthMs) {
    const rawMaster =
      masterStrengthMs !== undefined
        ? Number(masterStrengthMs)
        : Number(this.settings && this.settings.hapticStrengthMs);
    const val = Number.isFinite(rawMaster) ? rawMaster : EXTENSION_DEFAULTS.hapticStrengthMs;
    if (val <= 0) return null;
    const master = Math.max(1, Math.min(HAPTIC_MAX_MS, Math.round(val)));
    const level = Math.min(6, Math.max(1, Math.round(Number(headingLevel) || 2)));
    const levelFactor = (6 - level) / 5;
    const floor = HAPTIC_FELT_FLOOR_MS;

    if (master <= 24) {
      // Low end: single pulse (~20..30ms, centered near 25ms)
      const maxPulse = Math.max(floor, Math.round(20 + (master / 24) * 10));
      const pulse = Math.max(floor, Math.round(floor + (maxPulse - floor) * levelFactor));
      return [pulse];
    }

    if (master <= 44) {
      // Middle (incl. default 40): single pulse (~32..55ms; H1 at 40 => 50ms)
      const t = (master - 24) / 20;
      const maxPulse = Math.round(32 + t * 23);
      const minPulse = Math.max(floor, maxPulse - 18);
      const pulse = Math.max(floor, Math.round(minPulse + (maxPulse - minPulse) * levelFactor));
      return [pulse];
    }

    // Top end (45..60): double pulse [0, p1, 40, p2] (H1 at 60 => [0, 45, 40, 60])
    const t = (master - 44) / 16;
    const peak1 = Math.max(floor, Math.round(28 + t * 17));
    const peak2 = Math.max(floor, Math.round(38 + t * 22));
    const p1 = Math.max(floor, Math.round(floor + (peak1 - floor) * (0.4 + 0.6 * levelFactor)));
    const p2 = Math.max(floor, Math.round(floor + (peak2 - floor) * (0.4 + 0.6 * levelFactor)));
    return [0, p1, 40, p2];
  }

  computeHapticDurationMs(headingLevel, masterStrengthMs) {
    const pattern = this.computeHapticPattern(headingLevel, masterStrengthMs);
    if (!pattern || !pattern.length) return 0;
    return Math.max(...pattern);
  }

  maybeTriggerTickHaptic(p) {
    const heads = this.ticksHeadings;
    // Strictly NO haptics on base ticks — vibrate ONLY when crossing a heading tick
    if (!heads || !heads.length) return;
    let idx = -1;
    for (let i = 0; i < heads.length; i++) {
      if (heads[i] <= p + 0.001) idx = i;
      else break;
    }
    if (idx === this.lastHapticTickIndex) return;
    const prevIdx = this.lastHapticTickIndex;
    this.lastHapticTickIndex = idx;
    if (idx < 0 && prevIdx < 0) return;
    const strength = this.settings ? Number(this.settings.hapticStrengthMs) : 0;
    if (!Number.isFinite(strength) || strength <= 0) return;
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      const crossedIdx = idx > prevIdx ? idx : prevIdx;
      const meta =
        this.ticksHeadingMeta && crossedIdx >= 0 ? this.ticksHeadingMeta[crossedIdx] : null;
      const level = meta && Number.isFinite(Number(meta.level)) ? Number(meta.level) : 2;
      const pattern = this.computeHapticPattern(level, strength);
      if (!pattern || !pattern.length) return;
      try {
        navigator.vibrate(pattern);
      } catch (e) {
        /* ignore blocked vibration */
      }
    }
  }

  ratioFromClientCoord(clientX, clientY) {
    const el = this.ticksEl;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (this.isHorizontalRail()) {
      if (!rect.width) return 0;
      return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    }
    if (!rect.height) return 0;
    return Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
  }

  scrollToRatio(p) {
    const scroller = this.ticksScroller;
    if (!scroller) return;
    const max = this.getContentScrollMetrics(scroller).maxScroll;
    if (max <= 0) return;
    scroller.scrollTop = Math.round(Math.min(1, Math.max(0, p)) * max);
  }

  /* ---------- 刻度条拖拽（支持 long-press 预览、水平/垂直、Android touch 拦截） ---------- */

  attachTicksDrag() {
    const el = this.ticksEl;
    if (!el || typeof el.addEventListener !== "function") return;

    const clearTimer = () => {
      if (this.longPressTimer !== null && this.longPressTimer !== undefined) {
        window.clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
    };

    const sliderRatioAtClient = (clientX, clientY, grabOffset) => {
      const rect = el.getBoundingClientRect();
      const isHoriz = this.isHorizontalRail();
      const axisLen = isHoriz ? rect.width : rect.height;
      const coord = isHoriz ? clientX - rect.left : clientY - rect.top;
      const m = this.computeSliderMetrics(axisLen, this.ticksScroller);
      if (m.maxOffset <= 0) return 0;
      const nextOffset = Math.min(m.maxOffset, Math.max(0, coord - grabOffset));
      return nextOffset / m.maxOffset;
    };

    const startGesture = (clientX, clientY) => {
      if (!this.ticksScroller) return;
      this.notifyRailActivity();
      this.ticksGestureActive = true;
      this.ticksDragging = false;
      this.ticksPreviewing = false;
      this.ticksStartX = clientX;
      this.ticksStartY = clientY;
      this.ticksStartRatio = this.ratioFromClientCoord(clientX, clientY);
      this.lastHapticTickIndex = -1;
      clearTimer();

      if (this.settings && this.settings.showLongPressHeading) {
        this.longPressTimer = window.setTimeout(() => {
          this.longPressTimer = null;
          if (!this.ticksGestureActive || this.ticksDragging) return;
          this.ticksPreviewing = true;
          const head = this.findNearestHeadingAtRatio(this.ticksStartRatio);
          if (head) this.showBubbleAtRatio(this.ticksStartRatio, head.text);
        }, LONG_PRESS_BUILT_IN_MS);
      }

      if (this.getEffectiveRailState().showSlider) {
        const rect = el.getBoundingClientRect();
        const isHoriz = this.isHorizontalRail();
        const axisLen = isHoriz ? rect.width : rect.height;
        const coord = isHoriz ? clientX - rect.left : clientY - rect.top;
        const m = this.computeSliderMetrics(axisLen, this.ticksScroller);
        if (coord >= m.thumbOffset && coord <= m.thumbOffset + m.thumbLen) {
          this.sliderGrabOffset = coord - m.thumbOffset;
        } else {
          this.sliderGrabOffset = m.thumbLen / 2;
          this.scrollToRatio(sliderRatioAtClient(clientX, clientY, this.sliderGrabOffset));
        }
        return;
      }

      this.sliderGrabOffset = null;
    };

    const moveGesture = (clientX, clientY) => {
      if (!this.ticksGestureActive || !this.ticksScroller) return;
      this.notifyRailActivity();
      if (this.getEffectiveRailState().showSlider) {
        if (!this.ticksDragging) {
          this.ticksDragging = true;
          el.classList.add("is-dragging");
          clearTimer();
        }
        const grab =
          typeof this.sliderGrabOffset === "number" ? this.sliderGrabOffset : 0;
        this.scrollToRatio(sliderRatioAtClient(clientX, clientY, grab));
        return;
      }

      const delta = this.isHorizontalRail()
        ? Math.abs(clientX - this.ticksStartX)
        : Math.abs(clientY - this.ticksStartY);
      const p = this.ratioFromClientCoord(clientX, clientY);

      if (delta >= DRAG_MOVE_THRESHOLD_PX) {
        if (!this.ticksDragging) {
          this.ticksDragging = true;
          el.classList.add("is-dragging");
          clearTimer();
        }
        const head = this.findNearestHeadingAtRatio(p);
        if (head && (this.ticksPreviewing || (this.settings && this.settings.showLongPressHeading))) {
          this.showBubbleAtRatio(p, head.text);
        }
        this.maybeTriggerTickHaptic(p);
        this.scrollToRatio(p);
      } else if (this.ticksPreviewing) {
        const head = this.findNearestHeadingAtRatio(p);
        if (head) this.showBubbleAtRatio(p, head.text);
      }
    };

    const endGesture = (clientX, clientY, cancelled) => {
      if (!this.ticksGestureActive) return;
      clearTimer();
      const wasSlider = this.getEffectiveRailState().showSlider;
      const wasDragging = this.ticksDragging;
      const wasPreviewing = this.ticksPreviewing;
      this.ticksGestureActive = false;
      this.ticksDragging = false;
      this.ticksPreviewing = false;
      this.sliderGrabOffset = null;
      el.classList.remove("is-dragging");
      this.hideBubble();

      if (cancelled || wasSlider) return;
      if (!wasDragging && !wasPreviewing) {
        const p = this.ratioFromClientCoord(clientX, clientY);
        this.scrollToRatio(p);
      } else if (wasPreviewing && !wasDragging) {
        const head = this.findNearestHeadingAtRatio(this.ticksStartRatio);
        if (!head || !this.jumpToHeadingLine(head.line)) {
          this.scrollToRatio(this.ticksStartRatio);
        }
      }
    };

    this.ticksOnDown = (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      if (!this.ticksScroller) return;
      ev.preventDefault();
      ev.stopPropagation();
      try {
        el.setPointerCapture(ev.pointerId);
      } catch (e) {
        /* 指针捕获失败也不影响后续 move */
      }
      startGesture(ev.clientX, ev.clientY);
    };

    this.ticksOnMove = (ev) => {
      if (!this.ticksGestureActive) return;
      ev.preventDefault();
      ev.stopPropagation();
      moveGesture(ev.clientX, ev.clientY);
    };

    this.ticksOnUp = (ev) => {
      if (!this.ticksGestureActive) return;
      ev.stopPropagation();
      endGesture(ev.clientX, ev.clientY, ev.type === "pointercancel");
      try {
        el.releasePointerCapture(ev.pointerId);
      } catch (e) {
        /* 忽略 */
      }
    };

    // Android gesture shield: block Obsidian swipe-back and pull-to-refresh
    this.ticksOnTouchStart = (ev) => {
      if (!this.ticksScroller || !ev.touches || !ev.touches.length) return;
      ev.preventDefault();
      ev.stopPropagation();
      const touch = ev.touches[0];
      if (!this.ticksGestureActive) startGesture(touch.clientX, touch.clientY);
    };

    this.ticksOnTouchMove = (ev) => {
      if (!ev.touches || !ev.touches.length) return;
      ev.preventDefault();
      ev.stopPropagation();
      const touch = ev.touches[0];
      moveGesture(touch.clientX, touch.clientY);
    };

    this.ticksOnTouchEnd = (ev) => {
      ev.stopPropagation();
      const touch = (ev.changedTouches && ev.changedTouches[0]) || null;
      endGesture(
        touch ? touch.clientX : this.ticksStartX,
        touch ? touch.clientY : this.ticksStartY,
        ev.type === "touchcancel"
      );
    };

    this.ticksOnFocus = () => {
      this.notifyRailActivity();
    };

    this.ticksOnKeyDown = (ev) => {
      this.notifyRailActivity();
      if (!this.ticksScroller) return;
      const scroller = this.ticksScroller;
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 0) return;
      const cur = Math.min(1, Math.max(0, scroller.scrollTop / max));
      const key = ev.key;
      if (key === "ArrowUp" || key === "ArrowLeft") {
        ev.preventDefault();
        this.scrollToRatio(cur - 0.05);
      } else if (key === "ArrowDown" || key === "ArrowRight") {
        ev.preventDefault();
        this.scrollToRatio(cur + 0.05);
      } else if (key === "PageUp") {
        ev.preventDefault();
        this.turnPage(-1);
      } else if (key === "PageDown") {
        ev.preventDefault();
        this.turnPage(1);
      } else if (key === "Home") {
        ev.preventDefault();
        this.scrollToRatio(0);
      } else if (key === "End") {
        ev.preventDefault();
        this.scrollToRatio(1);
      }
    };

    el.addEventListener("pointerdown", this.ticksOnDown);
    el.addEventListener("pointermove", this.ticksOnMove);
    el.addEventListener("pointerup", this.ticksOnUp);
    el.addEventListener("pointercancel", this.ticksOnUp);
    el.addEventListener("focus", this.ticksOnFocus);
    el.addEventListener("keydown", this.ticksOnKeyDown);
    el.addEventListener("touchstart", this.ticksOnTouchStart, { passive: false });
    el.addEventListener("touchmove", this.ticksOnTouchMove, { passive: false });
    el.addEventListener("touchend", this.ticksOnTouchEnd);
    el.addEventListener("touchcancel", this.ticksOnTouchEnd);
  }

  /** 把指针的纵向位置换算成文档百分比，直接设 scrollTop（拖动时不做平滑动画） */
  scrollToTicksY(clientY) {
    const p = this.ratioFromClientCoord(0, clientY);
    this.scrollToRatio(p);
  }

  teardownTicks() {
    if (this.ticksRetryTimer) {
      try { window.clearTimeout(this.ticksRetryTimer); } catch (e) {}
      this.ticksRetryTimer = null;
    }
    if (this.ticksScroller && this.ticksOnScroll) {
      this.ticksScroller.removeEventListener("scroll", this.ticksOnScroll);
    }
    if (this.pageTurnFrame !== null && this.pageTurnFrame !== undefined) {
      if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(this.pageTurnFrame);
      }
      this.pageTurnFrame = null;
    }
    this.clearAutoHideTimer();
    this.showRailForAutoHide();
    if (this.ticksEl && typeof this.ticksEl.removeEventListener === "function") {
      if (this.ticksOnFocus) this.ticksEl.removeEventListener("focus", this.ticksOnFocus);
      if (this.ticksOnKeyDown) this.ticksEl.removeEventListener("keydown", this.ticksOnKeyDown);
      if (this.ticksOnTouchStart) this.ticksEl.removeEventListener("touchstart", this.ticksOnTouchStart);
      if (this.ticksOnTouchMove) this.ticksEl.removeEventListener("touchmove", this.ticksOnTouchMove);
      if (this.ticksOnTouchEnd) {
        this.ticksEl.removeEventListener("touchend", this.ticksOnTouchEnd);
        this.ticksEl.removeEventListener("touchcancel", this.ticksOnTouchEnd);
      }
    }
    if (this.resizeObserver && typeof this.resizeObserver.disconnect === "function") {
      this.resizeObserver.disconnect();
    }
    if (
      this.contentMutationObserver &&
      typeof this.contentMutationObserver.disconnect === "function"
    ) {
      this.contentMutationObserver.disconnect();
    }
    if (this.longPressTimer !== null && this.longPressTimer !== undefined) {
      window.clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
    if (this.resizeFrame !== null && this.resizeFrame !== undefined) {
      window.cancelAnimationFrame(this.resizeFrame);
      this.resizeFrame = null;
    }
    if (this.headLayoutFrame !== null && this.headLayoutFrame !== undefined) {
      window.cancelAnimationFrame(this.headLayoutFrame);
      this.headLayoutFrame = null;
    }
    this.ticksGestureActive = false;
    this.ticksDragging = false;
    this.ticksPreviewing = false;
    this.ticksOnDown = null;
    this.ticksOnMove = null;
    this.ticksOnUp = null;
    this.ticksOnFocus = null;
    this.ticksOnKeyDown = null;
    this.ticksOnTouchStart = null;
    this.ticksOnTouchMove = null;
    this.ticksOnTouchEnd = null;
    this.swipeOnTouchStart = null;
    this.swipeOnTouchMove = null;
    this.swipeOnTouchEnd = null;
    this.swipeOnTouchCancel = null;
    if (this.ticksFrame !== null) {
      window.cancelAnimationFrame(this.ticksFrame);
      this.ticksFrame = null;
    }
    if (this.metricsSettleTimer) {
      window.clearTimeout(this.metricsSettleTimer);
      this.metricsSettleTimer = null;
    }
    if (this.ticksEl && this.ticksEl.parentNode) {
      this.ticksEl.parentNode.removeChild(this.ticksEl);
    }
    this.clearContentReserve();
    this.ticksHost = null;
    this.ticksScroller = null;
    this.ticksView = null;
    this.ticksMode = null;
    this.ticksFile = null;
    this.ticksFilePath = null;
    this.ticksEl = null;
    this.ticksNowEl = null;
    this.ticksHeadEl = null;
    this.ticksBaseEl = null;
    this.ticksLineEl = null;
    this.ticksLineFillEl = null;
    this.ticksLineRemEl = null;
    this.ticksSliderEl = null;
    this.ticksSliderTrackEl = null;
    this.ticksSliderThumbEl = null;
    this.ticksBarMarksEl = null;
    this.sliderGrabOffset = null;
    this.ticksDotEl = null;
    this.ticksPageEl = null;
    this.ticksPageKey = null;
    this.ticksBubbleEl = null;
    this.ticksHeadings = null;
    this.ticksHeadingMeta = null;
    this.ticksOnScroll = null;
    this.resizeObserver = null;
    this.contentMutationObserver = null;
    this.observedSizer = null;
    this.ticksReserveLeaf = null;
    this.ticksReserveKey = null;
    this.ticksCount = 0;
    this.ticksHeadRetryCount = 0;
    this.lastHapticTickIndex = -1;
  }
}

module.exports = ReadingRailSidebarPlugin;
