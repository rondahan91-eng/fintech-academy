// ══════════════════════════════════════════════════════════════════════
//  FinTech Academy · פרוסה אנכית של שבוע 1
//
//  מה יש כאן:  Pyodide · עורך · הרצה · בדיקות גלויות · פאנל אלעד
//  מה אין:     LLM · שרת · הגשה · חנות · ציונים · שאר 29 השבועות
//
//  ‏Pyodide נטען מ-vendor/pyodide/ המקומי. אפס תלות ברשת חיצונית.
//     ‏עדכון גרסה = החלפת חמשת הקבצים שם + שינוי המספר ב-README.
// ══════════════════════════════════════════════════════════════════════

import { WEEKS, DEFAULT_WEEK } from './content.js';
import { api, session, health, onHealthChange, saveOnExit, reportMachine,
         flushQueue, pending } from './api.js';
import { highlight } from './highlight.js';
import { enableCompletion } from './complete.js';

// §16.2 — הכניסה אינה תפריט, היא המשך. בלי אסימון אין מסך עבודה.
if (!session.token) location.replace('login.html');

// ⚠️ **כבוי אצל תלמידים.** התלמיד ראה קופסה שחורה עם מספרים בפינה
//    ולא ידע מה היא. נדלק רק עם ‏?debug=1 בכתובת.
//
//    ⚠️ **ומוגדר כאן ולא ליד probe().** הוא נקרא מ-setResults בשורה
//       456, ו-const בסוף הקובץ הוא אזור מת זמני — ReferenceError
//       שמפיל את כל המודול.
const DEBUG = new URLSearchParams(location.search).has('debug');

const $ = (id) => document.getElementById(id);

const el = {
  chat: $('chat'), chatForm: $('chat-form'), chatText: $('chat-text'),
  askLine: $('ask-line'), askLineNo: $('ask-line-no'),
  askLineText: $('ask-line-text'), askLineClear: $('ask-line-clear'),
  eladDock: $('elad-dock'), eladBubble: $('elad-bubble'),
  eladPanel: $('elad-panel'), eladClose: $('elad-close'),
  eladPeek: $('elad-peek'), peekText: $('elad-peek-text'),
  eladBadge: $('elad-badge'), eladRing: $('elad-ring'),
  eladFace: $('elad-face'),
  code: $('code'), gutter: $('gutter'), saved: $('saved'),
  handle: $('handle'), results: $('results'),
  rbTests: $('rb-tests'), rbOut: $('rb-out'), rbIn: $('rb-in'),
  rtabIn: $('rtab-in'), stdinBox: $('stdin-box'), rhint: $('rhint'),
  testsCount: $('tests-count'),
  btnRun: $('btn-run'), btnTests: $('btn-tests'),
  btnReset: $('btn-reset'), btnSubmit: $('btn-submit'),
  taskTitle: $('task-title'), taskBody: $('task-body'),
  steps: $('steps'), stepLabel: $('step-label'), stepTitle: $('step-title'),
  taskSwitch: $('task-switch'), swTask: $('sw-task'), swExt: $('sw-ext'),
  stepPrev: $('step-prev'), stepNext: $('step-next'),
  tbWeek: $('tb-week'), probe: $('probe'), btnLogout: $('btn-logout'),
  pay: $('tb-pay'), xpTask: $('tf-xp-task'),
  extOffer: $('ext-offer'), btnExt: $('btn-ext'),
  xp: $('tf-xp'), tbRank: $('tb-rank'),
  avatar: $('avatar'), avatarImg: $('avatar-img'),
  avatarFallback: $('avatar-fallback'), avatarNote: $('avatar-note'),
  mirror: $('mirror'), starterView: $('starter-view'), codeHl: $('code-hl'),
  unlockPill: $('unlock-pill'),
  btnFocus: $('btn-focus'), focusLabel: $('focus-label'), focusPip: $('focus-pip'),
};

// כל טקסט שמגיע מהתלמיד או מקובץ תוכן עובר כאן לפני innerHTML.
const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ⚠️ **המפתח חייב לשאת את מזהה התלמיד.** הגרסה הקודמת הייתה
//    `fintech:week-1:code` — גלובלי. במעבדה עם פרופיל Chrome משותף
//    התלמיד של שיעור שלישי היה פותח ורואה את הקוד של השיעור השני,
//    מתחיל לערוך, והשמירה האוטומטית הייתה דורסת אותו לתמיד.
// ══ איזה שבוע פתוח ═══════════════════════════════════════════════════
//
// ⚠️ **השרת מחליט, לא הקובץ.** ‏content.js אורז את כל השבועות שנכתבו,
//    והשרת מחזיר activeWeek. כך פתיחת שבוע לכיתה היא לחיצה בגיליון,
//    בלי בנייה, בלי דחיפה ובלי להמתין ל-GitHub Pages.
//
// ⚠️ **נקרא לפני הכל**, כי STORE, מסך המשימה וקוד ההתחלה תלויים בו.
//    ‏takeBoot רץ כאן ולא בהמשך הקובץ מאותה סיבה.
const bootState = (() => {
  try {
    const raw = sessionStorage.getItem('fintech:boot');
    if (!raw) return null;
    sessionStorage.removeItem('fintech:boot');
    return JSON.parse(raw);
  } catch { return null; }
})();

// ⚠️ **זיכרון מקומי לשבוע הפעיל.** בלעדיו, רענון בלי מצב מהשרת היה
//    מקפיץ את התלמיד לשבוע ברירת המחדל לרגע, ואז חזרה — ריצוד מיותר.
const WEEK_CACHE = 'fintech:activeWeek';

function chooseWeek() {
  const fromServer = Number(bootState && bootState.activeWeek);
  let n;
  try { n = Number(localStorage.getItem(WEEK_CACHE)); } catch { n = 0; }
  const pick = WEEKS[fromServer] ? fromServer : (WEEKS[n] ? n : DEFAULT_WEEK);
  try { localStorage.setItem(WEEK_CACHE, String(pick)); } catch { /* חסום */ }
  return WEEKS[pick] || WEEKS[DEFAULT_WEEK];
}

const WEEK = chooseWeek();

const STORE = `fintech:${session.student?.id ?? 'anon'}:week-${WEEK.week}:code`;

// ⚠️ **כל גישה ל-localStorage עטופה.** מדיניות ארגונית שחוסמת אחסון
//    אתרים גורמת ל-getItem לזרוק — והמודול היה מת בשורה הזאת, לפני
//    שנרשם ולו מאזין אחד. המסך היה נראה תקין ולא מגיב לכלום.
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
};

// ══ המשימה · עמודה ימנית ══════════════════════════════════════════════

el.tbWeek.textContent = `שבוע ${WEEK.week}`;
el.taskTitle.textContent = WEEK.title;

// ⚠️ **דף המשימה המלא, ולא שליפה של טבלאות.** עד 2026-10-06 הלוח נבנה
//    מ-requirements, שנשלף בצורה שהתאימה לשבוע 1 בלבד — ושבועות 2–4
//    הגיעו לתלמיד **ריקים**, בלי טבלת הממשק ובלי ההוראות. ‏taskHtml
//    מיוצר מ-task.md בכלי הבנייה; הטקסט שם כבר עבר escaping.
// ══ המשימה במנות ══════════════════════════════════════════════════════
//
// ⚠️ **כלי הבנייה קובע איפה מותר לחתוך; הדפדפן קובע כמה נכנס.**
//    ניסיתי להעריך גבהים בבנייה ונכשלתי פעמיים — טבלה בת ארבע שורות
//    אינה שווה לשלוש פסקאות, וגובה החלון, גודל הגופן והזום של
//    התלמיד אינם ידועים שם בכלל. כאן אפשר **למדוד**, ולכן האריזה
//    נעשית כאן, מחדש בכל שינוי גודל.
//
// ⚠️ **שבוע בלי כותרות עדיין עובד**: הוא מגיע כגושים, והם נארזים
//    לפי אותו כלל. אין מסלול שחוזר לגלילה.
const BLOCKS = (WEEK.taskBlocks && WEEK.taskBlocks.length)
  ? WEEK.taskBlocks
  : [{ sec: '', html: WEEK.taskHtml || WEEK.requirements.map((sec) => `
      <h2>${esc(sec.section)}</h2>
      ${sec.items.map((it) => `
        <div class="req"><span>${esc(it.label)}</span><b dir="auto">${esc(it.value)}</b></div>
      `).join('')}
    `).join('') }];

// ⚠️ **המקום נשמר לפי שבוע.** תלמיד שרענן את הדף או חזר אחרי שיעור
//    חוזר למנה שבה היה, ולא לתחילת המשימה.
// ⚠️ **שני אוספים, ולא אחד שמתארך.** ההרחבה נדחפה פעם ל-BLOCKS,
//    ואז רצועת הנקודות הציגה שלושים מנות ברצף — המשימה וההרחבה
//    בלי גבול ביניהן. כאן כל אחת היא תצוגה בפני עצמה, עם המנות
//    שלה ועם המקום השמור שלה, והמתג מחליף ביניהן.
const TASK_BLOCKS = BLOCKS;
let EXT_BLOCKS = [];
let view = 'task';                       // task · ext

const activeBlocks = () => (view === 'ext' ? EXT_BLOCKS : TASK_BLOCKS);
const stepKey = () =>
  `fintech:step:week-${WEEK.week}${view === 'ext' ? ':ext' : ''}`;
let STEPS = [];
let step = 0;
let packedRoom = 0;      // הגובה שלפיו נארזו המנות שמוצגות עכשיו

/**
 * אורז את הגושים למנות לפי הגובה שבאמת יש.
 *
 * מוסיף גוש, מודד, וכשחורגים — הגוש האחרון פותח מנה חדשה. מקטע
 * חדש תמיד פותח מנה, כדי ששם המנה יתאר את מה שבתוכה.
 */
function packSteps() {
  const box = el.taskBody;

  // ⚠️ **המד ושורת הכותרת נחשפים לפני המדידה.** בטעינה הם עדיין
  //    מוסתרים, ואז הגוף מודד כ-45 פיקסלים יותר ממה שיישאר לו
  //    ברגע שהם יופיעו — וכל המנות נארזות נדיבות מדי. זה בדיוק
  //    מה שהחזיר גלילה לשתי מנות אחרי שהאריזה כבר עברה לדפדפן.
  if (activeBlocks().length > 1) {
    el.steps.hidden = false;
    el.stepLabel.hidden = false;
    if (!el.steps.children.length) el.steps.append(document.createElement('button'));
    if (!el.stepTitle.textContent) el.stepTitle.textContent = activeBlocks()[0].sec || '—';
  }

  // ⚠️ **מסך נמוך מקבל תחתית דחוסה, לפני המדידה.** בחלון בגובה 560
  //    העמודה היא 476 פיקסלים ומתוכם 124 הם התחתית — רבע — והגוף
  //    נשאר עם 238. שם נולדות 17 ו-19 מנות באותה משימה שבמסך גדול
  //    מתחלקת ל-9. הדחיסה מחזירה 24 פיקסלים בלי לוותר על שום נתון:
  //    מד ה-XP עובר לשורה אחת במקום שתיים.
  // ⚠️ **הסף נבדק על העמודה ולא על הגוף.** הדחיסה מגדילה את הגוף,
  //    ולכן סף על הגוף היה מדליק ומכבה את עצמו לסירוגין.
  const aside = box.closest('.task');
  if (aside) aside.classList.toggle('compact', aside.clientHeight < 620);

  const room = box.clientHeight;
  if (!room) return;                       // העמודה עדיין לא נפרסה
  packedRoom = room;

  // ⚠️ **טבלה גבוהה מהעמודה נחתכת לשורות, עם כותרת חוזרת.** בכלי
  //    הבנייה אי אפשר לדעת כמה שורות נכנסות — תא עם טקסט ארוך
  //    נשבר לשלוש שורות מסך, ותא קצר לאחת. כאן מודדים.
  // ⚠️ **טבלה נחתכת כשהיא גדולה מחצי עמודה, לא רק כשהיא חורגת.**
  //    טבלה בגובה 240 מתוך 262 נכנסת לבדה — ומשאירה את מה שלפניה
  //    לבד במנה כמעט ריקה. נמדד: מנה אחת בשבוע 4 הגיעה ל-9% מילוי
  //    בדיוק ככה. חתיכות קטנות יותר מתמלאות טוב יותר.
  // ⚠️ **טבלה ורשימה נחתכות; פסקה לא.** שורת טבלה ופריט רשימה הם
  //    יחידות עצמאיות — עם כותרת חוזרת בטבלה, כל חלק נקרא לבדו.
  //    פסקה שנחתכת באמצע פשוט נהרסת, ולכן היא נשארת שלמה גם
  //    במחיר מנה שנגללת.
  //
  // ⚠️ **שני חלקים, לא אחד.** חיתוך לשורה בודדת מייצר מנה עם כותרת
  //    טבלה ושורה אחת מתחתיה — זה נראה כמו תקלה, ולכן least=2 כשיש
  //    כבר תוכן במנה. ‏least=1 שמור למקרה אחד: טבלה שגבוהה מהעמודה
  //    **כולה**. שם האפשרות השנייה אינה מנה יפה אלא מנה שנגללת.
  const splitParts = (blk, least) => {
    const holder = document.createElement('div');
    holder.innerHTML = blk.html;
    const table = holder.querySelector('table');
    const list = table ? null : holder.querySelector('ul, ol');
    if (!table && !list) return null;
    const rows = table ? [...table.rows] : [...list.children];
    const head = table ? (rows[0] ? rows[0].outerHTML : '') : '';
    const body = (table ? rows.slice(1) : rows).map((r) => r.outerHTML);
    if (body.length < least * 2) return null;
    const tag = table ? 'table' : list.tagName.toLowerCase();
    return { body,
             wrap: (items) => ({ sec: blk.sec,
                                 html: `<${tag}>${head}${items.join('')}</${tag}>` }) };
  };

  const before = box.innerHTML;
  const out = [];
  let cur = [];

  // ⚠️ **מנה נמלאת עד הסוף, גם על פני כותרות.** הגרסה הראשונה פתחה
  //    מנה חדשה בכל כותרת, ואז מקטע בן משפט אחד קיבל מנה שלמה
  //    כמעט ריקה. הכותרת היא רמז לקיבוץ, לא גבול — מה שקובע הוא
  //    כמה נכנס, והשם מתאר את מה שבפנים.
  // ⚠️ **מקטע שמתחיל באמצע מנה מקבל כותרת בתוך התוכן.** שם המקטע
  //    נבלע כנקודת החיתוך ואינו חלק ב-HTML, ולכן בלי זה התלמיד
  //    רואה תוכן של "מה לבנות" בלי שום סימן שהוא כבר שם.
  //    המקטע הראשון במנה אינו מקבל כותרת כזאת — הוא שם המנה.
  // ⚠️ **המדידה והציור משתמשים באותה פונקציה.** כשהן נפרדו, הכותרת
  //    הפנימית נוספה רק בציור — והמנה שנמדדה כנכנסת יצאה גולשת.
  const render = (list) => {
    let html = '';
    list.forEach((b, i) => {
      if (i > 0 && b.sec && b.sec !== list[i - 1].sec) {
        html += `<h2 class="step-sec">${esc(b.sec)}</h2>`;
      }
      html += b.html;
    });
    return html;
  };

  const flush = () => {
    if (!cur.length) return;
    const html = render(cur);
    // ⚠️ **"· המשך" ירד מהכותרת והפך לשלוש נקודות.** המילה עלתה 46
    //    פיקסלים בשורה שממילא חסרה מקום, והיא בדיוק מה שדחף את סופן
    //    של הכותרות הארוכות אל מחוץ לתצוגה. הסימן נשאר כי בלעדיו
    //    התלמיד רואה את אותו שם מקטע פעמיים וחושב שחזר אחורה.
    const mid = out.length && out[out.length - 1].lastSec === cur[0].sec;
    out.push({ title: cur[0].sec || '', cont: !!mid,
               html, lastSec: cur[cur.length - 1].sec });
    cur = [];
  };

  const fits = (list) => { box.innerHTML = render(list); return box.scrollHeight <= room + 1; };

  // ⚠️ **הטבלה נחתכת מול מה שנשאר במנה, לא מול סף קבוע.** הגרסה
  //    הקודמת חתכה מראש כל גוש שעבר 55% מהעמודה, ולכן גוש שנשאר
  //    שלם — למשל טבלה בת שתי שורות — פשוט לא נכנס למה שנותר,
  //    והמנה נסגרה על משפט מקדים לבדו. **זה מה שהחזיר מנה שמכילה
  //    שורה אחת ושלושה רבעי חלון ריקים.** כאן נמדד כמה שורות
  //    נכנסות **עכשיו**, והשאר ממשיך למנה הבאה.
  const queue = activeBlocks().slice();
  while (queue.length) {
    const blk = queue.shift();
    if (fits([...cur, blk])) { cur.push(blk); continue; }

    const least = cur.length ? 2 : 1;
    const parts = splitParts(blk, least);
    if (parts) {
      let best = 0;
      for (let n = least; n <= parts.body.length - least; n++) {
        if (!fits([...cur, parts.wrap(parts.body.slice(0, n))])) break;
        best = n;
      }
      if (best) {
        cur.push(parts.wrap(parts.body.slice(0, best)));
        queue.unshift(parts.wrap(parts.body.slice(best)));
        flush();
        continue;
      }
    }

    // ⚠️ גוש בודד שגדול מהעמודה נשאר לבדו ונגלל. זה עדיף על חיתוך
    //    באמצע פסקה, וקורה רק כשאין בה שום נקודת חיתוך חוקית.
    if (!cur.length) { cur.push(blk); flush(); continue; }

    // ⚠️ **גוש מסומן glue נלקח יחד עם הקודם לו.** הפסקה שלפני
    //    טבלה היא הכותרת שלה, וחיתוך ביניהן משאיר טבלה בלי הסבר
    //    בראש מנה. אם השתיים יחד עדיין לא נכנסות — הן נפרדות,
    //    כי מנה שנגללת גרועה יותר מטבלה בלי משפט מקדים.
    if (blk.glue && cur.length > 1 && fits([cur[cur.length - 1], blk])) {
      const prev = cur.pop();
      flush();
      cur = [prev, blk];
      continue;
    }

    flush();
    queue.unshift(blk);
  }
  flush();

  box.innerHTML = before;
  STEPS = out.length ? out
    : [{ sec: '', title: '', html: activeBlocks().map((b) => b.html).join('') }];
  step = Math.min(Math.max(0, Number(store.get(stepKey())) || 0), STEPS.length - 1);
}

function drawSteps() {
  const many = STEPS.length > 1;
  el.steps.hidden = !many;
  el.stepLabel.hidden = !many;

  el.taskBody.innerHTML = STEPS[step].html;
  el.taskBody.scrollTop = 0;

  if (!many) return;

  const now = STEPS[step];
  // ⚠️ **אין סימן "המשך" בתוך הכותרת.** קודם היה " · המשך" שאכל 46
  //    פיקסלים, ואחריו שלוש נקודות — ומכיוון שרוב המנות הן המשך של
  //    המקטע שלפניהן, הן הופיעו כמעט בכל כותרת ונראו כמו תקלה.
  //    ההמשכיות נאמרת בצבע הכותרת ובריחוף, ורצועת הנקודות ממילא
  //    מראה שהמיקום התקדם.
  el.stepTitle.textContent = now.title;
  el.stepTitle.classList.toggle('cont', !!now.cont);
  el.stepTitle.classList.toggle('ext', view === 'ext');
  // הכותרת עדיין יכולה להיחתך בשם ארוך במיוחד. ‏title נותן אותה במלואה
  // בריחוף, וגם אומר באיזו מנה אנחנו — מה שהמונה היה אומר.
  el.stepTitle.title =
    `${now.cont ? 'המשך · ' : ''}${now.title} — מנה ${step + 1} מתוך ${STEPS.length}`;
  el.stepPrev.disabled = step === 0;
  el.stepNext.disabled = step === STEPS.length - 1;

  el.steps.textContent = '';
  STEPS.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = (i === step ? 'now' : (i < step ? 'seen' : '')) + (view === 'ext' ? ' ext' : '');
    b.setAttribute('aria-label', `מנה ${i + 1} מתוך ${STEPS.length}: ${s.title}`);
    b.addEventListener('click', () => goStep(i));
    el.steps.append(b);
  });
}

function goStep(i) {
  step = Math.max(0, Math.min(STEPS.length - 1, i));
  store.set(stepKey(), String(step));
  drawSteps();
}

// ⚠️ **נארז מחדש בשינוי גודל**, אחרת חלון שהוקטן מחזיר את הגלילה.
//    הפתיחה והסגירה של אלעד משנות רק את הרוחב של העורך, לא של
//    עמודת המשימה — ולכן אין צורך לארוז שם.
let packTimer;
const repack = () => {
  clearTimeout(packTimer);
  packTimer = setTimeout(() => { packSteps(); drawSteps(); }, 150);
};
addEventListener('resize', repack);

// ⚠️ **העמודה משנה גובה גם בלי ששום דבר השתנה בחלון.** שורת הבדיקה
//    של המחשב נעלמת, הארנק מגיע מהשרת ומוסיף שורה, הסרגל העליון
//    נשבר לשתי שורות — וכל אחד מאלה משנה את מה שנשאר לתוכן. האריזה
//    רצה פעם אחת בטעינה, ומאז החזיקה חלוקה שהתאימה לגובה **אחר**.
//    ככה נוצרה מנה עם משפט אחד וחלון ריק מתחתיו: היא נארזה כשהיה
//    שם פחות מקום. ‏ResizeObserver סוגר את הפער — האריזה עוקבת אחרי
//    הגובה האמיתי במקום לנחש אותו פעם אחת.
if (window.ResizeObserver) {
  new ResizeObserver(() => {
    if (Math.abs(el.taskBody.clientHeight - packedRoom) > 6) repack();
  }).observe(el.taskBody);
}

el.swTask?.addEventListener('click', () => setView('task'));
el.swExt?.addEventListener('click', () => setView('ext'));

el.stepPrev.addEventListener('click', () => goStep(step - 1));
el.stepNext.addEventListener('click', () => goStep(step + 1));

// ⚠️ **לא כשהמיקוד בעורך או בשדה של אלעד.** חץ בתוך קוד מזיז סמן,
//    ואסור שהוא יחליף מנה מתחת לידיים של התלמיד.
addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const t = e.target;
  if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) return;
  goStep(step + (e.key === 'ArrowLeft' ? 1 : -1));   // ‏RTL: שמאלה = הבא
});

packSteps();
drawSteps();

// ⚠️ **ואריזה שנייה אחרי שהגופן נטען.** המדידה הראשונה רצה בזמן
//    שהדפדפן עדיין מציג גופן גיבוי צר יותר, ולכן היא מעריכה בחסר —
//    נמדד: שתי מנות חרגו ב-18 וב-43 פיקסלים בדיוק מהסיבה הזאת.
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => { packSteps(); drawSteps(); });
}

// ══ הארנק וההרחבה ═════════════════════════════════════════════════════
//
// ⚠️ **הצבירה אינה המשכורת.** היא ברוטו שנצבר בין תלוש לתלוש, ולכן
//    היא יושבת בפאנל המשימה ולא בסרגל העליון — הסרגל מציג את מה
//    ששולם בפועל, והוא זז רק ביום התלוש.

let extensionState = '';     // '' · pending · offered · accepted · done
let extensionOpen = false;   // הגושים שלה כבר נכנסו ל-BLOCKS

// ══ שדרוגי דרגה ═══════════════════════════════════════════════════════
// שדרוג נפתח בעלייה בדרגה ונשאר פתוח. **לא פריט חנות ולא הגדרה** —
// התלמיד לא בוחר בו, הוא מקבל אותו, וזה כל העניין: הדרגה משנה את
// הכלי שבו עובדים ולא רק את המספר בסרגל.
//
// ⚠️ **נשמר מקומית כי הארנק מגיע מהשרת באיחור.** בלי זה התלמיד היה
//    רואה חצי שנייה של עורך לבן בכל טעינה, ובמחשב מעבדה בלי רשת
//    היה מאבד את השדרוג לגמרי. דרגה לא יורדת, ולכן מטמון בטוח כאן.
// ⚠️⚠️ **המפתח נושא את מזהה התלמיד, ופעם אחת הוא לא נשא.** הוא נקרא
//    ‏'fintech.upgrades' גלובלית, ו-localStorage שייך לדפדפן ולא
//    למשתמש — כלומר במחשב מעבדה שבו ישב פעם אחת תלמיד בדרגה D2,
//    **כל מי שהתחבר אחריו קיבל עורך צבעוני.** ככה מפתח זוטר קיבל
//    מתנה של דרגה שלא הגיע אליה. המפתח הישן נמחק כאן כדי לנקות את
//    המחשבים שכבר נדבקו.
const UPGRADE_KEY = `fintech:${session.student?.id ?? 'anon'}:upgrades`;
const SEEN_KEY = `fintech:${session.student?.id ?? 'anon'}:upgrades.seen`;
try {
  localStorage.removeItem('fintech.upgrades');
  localStorage.removeItem('fintech.upgrades.seen');
} catch { /* אחסון חסום — אין מה לנקות */ }

// ⚠️ **מוכרז כאן ולא לצד paintCode, למרות ששם מקומו העניינית.**
//    ‏showWallet רץ כבר בעליית הדף מ-bootState, והוא מגיע דרך
//    ‏applyUpgrades אל setHighlight שקורא את המשתנה הזה. ‏let בתחתית
//    הקובץ היה באזור המת הזמני באותו רגע, וזורק ReferenceError —
//    **בדיוק אצל תלמידי D2**, היחידים שהענף הזה בכלל רץ אצלם.
let hlOn = false;

function rankIndex(id) {
  const n = Number(String(id || 'D1').replace(/\D/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

// ⚠️ **השרת קובע; המטמון רק מונע הבזק.** הגרסה הקודמת לקחה
//    ‏Math.max של השרת והמטמון — כלומר המטמון יכול היה רק להעלות
//    דרגה, לעולם לא להוריד, ושום דבר לא כיבה את הצבע אחרי שנדלק.
//    שדרוג שנדלק בטעות נשאר דלוק לנצח, גם אחרי שהשרת ענה D1.
// ⚠️ **השלמת המשתנים נכבית כשהדרגה יורדת, בדיוק כמו הצבע.** אותו
//    לקח: שדרוג שאי אפשר לכבות נשאר דלוק אצל מי שלא הגיע אליו.
let acOff = null;

function applyUpgrades(rank) {
  const fromServer = rank && rank.id;
  const level = fromServer ? rankIndex(rank.id) : rankIndex(store.get(UPGRADE_KEY));
  if (fromServer) store.set(UPGRADE_KEY, `D${level}`);
  setHighlight(level >= 2);
  if (level >= 2) announceUnlock('D2', 'צבע קוד · נפתח בדרגה D2');

  // D3 — השלמת שמות משתנים שהתלמיד עצמו כתב.
  if (level >= 3 && !acOff) {
    acOff = enableCompletion(el.code);
    announceUnlock('D3', 'השלמת משתנים · נפתחה בדרגה D3');
  } else if (level < 3 && acOff) {
    acOff(); acOff = null;
  }
}

// ההודעה מופיעה פעם אחת לכל שדרוג. אחרי שנראתה, הוא מדבר בעד עצמו.
// ⚠️ **העברה מהמפתח הישן.** עד D3 הייתה הודעה אחת ומפתח אחד בלי
//    סיומת. בלי השורה הזאת כל תלמיד ב-D2 היה רואה שוב "נפתח צבע קוד"
//    שנפתח לו לפני שבועות.
try {
  if (localStorage.getItem(SEEN_KEY) && !localStorage.getItem(`${SEEN_KEY}.D2`)) {
    localStorage.setItem(`${SEEN_KEY}.D2`, '1');
  }
} catch { /* אחסון חסום */ }

function announceUnlock(which, text) {
  const key = `${SEEN_KEY}.${which}`;
  if (!el.unlockPill || store.get(key)) return;
  store.set(key, '1');
  el.unlockPill.textContent = text;
  el.unlockPill.hidden = false;
  setTimeout(() => { el.unlockPill.hidden = true; }, 12000);
}

// ══ מסך הקידום ════════════════════════════════════════════════════════
// ⚠️ **הערכים מגיעים מתשובת ההגשה, הניסוח מגיע אחר כך.** הדרגה, ה-10%
//    והמתנה אמיתיים ברגע שהמסך נפתח; המשפט של אלעד נטען לתוכו כשהוא
//    חוזר. כך נפילה של המודל אינה מעכבת את הקידום ואינה מבטלת אותו.
const CONFETTI = ['#3D6FE5', '#8B5CF6', '#16A34A', '#F2B873', '#B8860B', '#FFFFFF'];

function rainConfetti(n) {
  const sky = document.getElementById('promo-sky');
  if (!sky) return;
  sky.textContent = '';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const w = 6 + Math.round(Math.random() * 7);
    const tall = Math.random() > 0.45;
    const p = document.createElement('i');
    p.style.cssText =
      `left:${(Math.random() * 100).toFixed(2)}%;` +
      `width:${w}px;height:${tall ? w + 4 + Math.round(Math.random() * 8) : w}px;` +
      `background:${CONFETTI[Math.floor(Math.random() * CONFETTI.length)]};` +
      `border-radius:${Math.random() > 0.78 ? '999px' : '2px'};` +
      `--dx:${Math.round(Math.random() * 260 - 130)}px;` +
      `--rot:${Math.round(360 + Math.random() * 900)}deg;` +
      `animation-duration:${(2.2 + Math.random() * 1.9).toFixed(2)}s;` +
      `animation-delay:${(Math.random() * 1.1).toFixed(2)}s;`;
    frag.append(p);
  }
  sky.append(frag);
}

async function showPromotion(promo) {
  const box = document.getElementById('promo');
  if (!box || !promo) return;

  document.getElementById('promo-from').textContent = promo.from || '';
  document.getElementById('promo-to').textContent = `${promo.to} · ${promo.title}`;
  document.getElementById('promo-pay').textContent =
    `${(promo.taskPay || 0).toLocaleString('he-IL')} ₪ על משימה מהיום`;

  const giftRow = document.getElementById('promo-gift-row');
  if (promo.gift) {
    document.getElementById('promo-gift').textContent = `מתנה · ${promo.gift}`;
    document.getElementById('promo-gift-sub').textContent =
      'מחכה לך בעורך — תראה אותו ברגע שתסגור את החלון';
    giftRow.hidden = false;
  } else {
    giftRow.hidden = true;
  }

  const say = document.getElementById('promo-say');
  say.textContent = '…';
  const img = document.getElementById('promo-img');
  img.src = `${AVATAR_DIR}/${AVATARS.get('impressed') || AVATARS.get(AVATAR_DEFAULT)}`;

  // ⚠️ **רגע 3 מתוך 3.** אלעד כותב את הודעת הקידום לתוך השיחה,
  //    והיא צריכה להיות שם כשהתלמיד סוגר את מסך הקידום.
  openElad();
  box.hidden = false;
  rainConfetti(78);
  document.getElementById('promo-go').focus();

  // הניסוח של אלעד. נכשל — נשאר המשפט שהשרת מחזיר כגיבוי.
  try {
    const res = await api.promo(promo.from);
    if (res && res.text) say.textContent = res.text;
    if (res && res.wallet) showWallet(res.wallet);
  } catch {
    say.textContent = `קודמת ל-${promo.to} · ${promo.title}. ` +
      'השכר עולה ב-10% על כל משימה מהיום.';
  }
}

document.getElementById('promo-go')?.addEventListener('click', () => {
  const box = document.getElementById('promo');
  if (box) box.hidden = true;
  document.getElementById('promo-sky').textContent = '';   // עוצר את האנימציות
  el.code.focus();
});

function showWallet(wallet) {
  if (!wallet) return;
  if (el.pay) {
    el.pay.textContent = `${wallet.total.toLocaleString('he-IL')} ₪`;
    const earned = wallet.rows.filter((r) => r.done).length;
    el.pay.title = earned
      ? `סך הכול שהרווחת עד היום · ${earned} משימות שהושלמו`
      : 'סך הכול שהרווחת עד היום · עדיין לא הושלמה משימה';
  }

  // ⚠️ **המספרים מגיעים מהשרת ולא מ-meta.yml.** ‏XP_FULL_TASK יושב
  //    ב-Code.gs, והוא זה שבאמת נזקף; עותק שני בקובץ תוכן היה נפרד
  //    ממנו בשקט ביום שבו אחד מהם ישתנה. ‏WEEK.xp הוא רק רשת ביטחון
  //    לשרת שלא ענה.
  if (el.xpTask) {
    const xpTask = Number(wallet.xpTask) || Number(WEEK.xp) || 0;
    el.xpTask.textContent = xpTask ? `${xpTask.toLocaleString('he-IL')} XP` : '—';
    const half = Number(wallet.xpPartial) || 0;
    const ext = Number(wallet.xpExtension) || 0;
    el.xpTask.title = [
      `${xpTask.toLocaleString('he-IL')} XP כשכל הבדיקות עוברות`,
      half ? `${half.toLocaleString('he-IL')} XP מחצי מהבדיקות ומעלה` : '',
      ext ? `ועוד ${ext.toLocaleString('he-IL')} XP על משימת הרחבה` : '',
    ].filter(Boolean).join('\n');
  }

  const rank = wallet.rank;
  if (!rank) return;

  const chip = document.getElementById('tb-rank');
  if (chip) chip.textContent = `${rank.id} · ${rank.title}`;

  applyUpgrades(rank);

  const xp = wallet.xp || 0;
  const now = document.getElementById('xp-now');
  const next = document.getElementById('xp-next');
  const fill = document.getElementById('xp-fill');
  if (now) now.textContent = `${xp.toLocaleString('he-IL')} XP`;

  if (!rank.nextAt) {                       // D5 — אין יעד הבא
    if (next) next.textContent = 'הדרגה הגבוהה ביותר';
    if (fill) fill.style.width = '100%';
    return;
  }
  if (next) {
    next.textContent = `עוד ${rank.toNext.toLocaleString('he-IL')} ל-${rank.next}`;
  }
  // ⚠️ **המד נמתח מסף הדרגה הנוכחית ולא מאפס**, אחרת תלמיד שעלה
  //    לדרגה חדשה היה רואה מד כמעט מלא ומתקדם לאט — חוויה הפוכה.
  if (fill) {
    const from = rank.at || 0;
    const span = Math.max(1, rank.nextAt - from);
    const pct = Math.max(2, Math.min(100, Math.round(((xp - from) / span) * 100)));
    fill.style.width = `${pct}%`;
  }
}

function showExtension(state) {
  extensionState = state || '';
  const box = el.extOffer || document.getElementById('ext-offer');
  if (!box) return;
  // ההצעה מופיעה רק אחרי שאלעד באמת הציע אותה בשיחה.
  box.hidden = extensionState !== 'offered';
  const btn = box.querySelector('#btn-ext');
  if (btn) btn.onclick = () => acceptExtension(btn);
  if (extensionState === 'accepted' || extensionState === 'done') openExtension();
}

/**
 * פותח את ההרחבה בפאנל המשימה, כמנות נוספות בסוף.
 *
 * ⛔ **הגרסה הקודמת דחפה את ההרחבה לתוך el.taskBody ישירות.** זה עבד
 *    כשהגוף היה דף אחד ארוך — ומאז שהוא מציג **מנה אחת בכל רגע**,
 *    ‏drawSteps דרס את ההדבקה בכל מעבר מנה, והדגל dataset.ext מנע
 *    פתיחה חוזרת. כלומר: ההרחבה נפתחה, ונעלמה בלחיצה הראשונה על
 *    החץ — **בלי שום הודעה.** זה מה שקרה בשבוע 5.
 *
 * כאן היא נכנסת ל-BLOCKS ונארזת יחד עם המשימה, ולכן היא שורדת כל
 * מעבר מנה, כל שינוי גודל וכל אריזה מחדש.
 */
function openExtension() {
  if (!WEEK.extension || extensionOpen) return;
  EXT_BLOCKS = (WEEK.extension.blocks && WEEK.extension.blocks.length
    ? WEEK.extension.blocks
    // רשת ביטחון לחבילה ישנה שאין בה גושים: מנה אחת שנגללת עדיפה
    // על הרחבה שלא נפתחת.
    : [{ sec: 'ההרחבה', html: WEEK.extension.html }]).map((b) => ({ ...b }));
  extensionOpen = true;
  if (el.extOffer) el.extOffer.hidden = true;
  if (el.taskSwitch) el.taskSwitch.hidden = false;
  // ההרחבה נפתחת מוצגת. התלמיד ביקש אותה עכשיו, וזה מה שהוא רוצה לראות.
  setView('ext');
}

/**
 * מחליף בין המשימה השבועית לבין ההרחבה.
 *
 * ⚠️ **כל תצוגה אורזת מחדש ושומרת את המקום שלה בנפרד.** המנות נגזרות
 *    מהגובה שיש, וגובה זהה אינו אומר חלוקה זהה לשני אוספי גושים
 *    שונים — ולכן אין כאן "אותו אינדקס" לשתיהן.
 */
function setView(next) {
  view = next;
  if (el.swTask) el.swTask.setAttribute('aria-selected', String(next === 'task'));
  if (el.swExt) el.swExt.setAttribute('aria-selected', String(next === 'ext'));
  document.body.classList.toggle('view-ext', next === 'ext');
  packSteps();
  drawSteps();
}


/**
 * ⚠️ **מתחבר ברגע החשיפה, ולא בעליית המודול.** ‏el נתפס פעם אחת
 *    בהתחלה, וכפתור שלא היה שם אז נשאר בלי מאזין — בשקט. ‏onclick
 *    ולא addEventListener: קריאה חוזרת מחליפה ולא מכפילה.
 */
async function acceptExtension(btn) {
  btn.disabled = true;
  btn.textContent = 'פותח…';
  try {
    await api.extensionAccept();
    showExtension('accepted');
    say('יופי. ההרחבה נפתחה לך מתחת למשימה.');
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'קבל את ההרחבה';
    alert('לא הצלחתי לפתוח את ההרחבה: ' + err.message);
  }
}

// ══ מצגת השיעור ═══════════════════════════════════════════════════════
//
// אותה מצגת שהוצגה על המקרן, זמינה לתלמיד בלוח העבודה. ⚠️ **העיגול
// מופיע רק בשבוע שיש לו מצגת** — כלי הבנייה שולח נתיב רק אם הקובץ
// באמת יושב ב-app/slides, ואחרת העיגול אינו קיים במסך.
const slidesBubble = $('slides-bubble');
const slidesModal = $('slides-modal');

if (slidesBubble && slidesModal && WEEK.slides) {
  const frame = $('slides-frame');
  const tab = $('slides-tab');
  const title = $('slides-title');

  slidesBubble.hidden = false;
  tab.href = WEEK.slides;
  title.textContent = `מצגת · ${WEEK.title}`;

  const openSlides = () => {
    // ⚠️ **נטען כאן ולא בעליית הדף.** רבע מגהבייט שלא נדרש הוא רבע
    //    מגהבייט שגונב רוחב פס ממה שכן — הבדיקות, הקוד, אלעד.
    if (!frame.src) frame.src = WEEK.slides;
    slidesModal.hidden = false;
    $('slides-close').focus();
  };
  const closeSlides = () => {
    slidesModal.hidden = true;
    slidesBubble.focus();
  };

  slidesBubble.addEventListener('click', openSlides);
  $('slides-close').addEventListener('click', closeSlides);

  // ⚠️⚠️ **‏stopImmediatePropagation, ולא stopPropagation.** המאזין של
  //    אלעד יושב על אותו חלון ובאותו שלב לכידה, ו-stopPropagation
  //    **אינו** עוצר מאזין אחר על אותו צומת ואותו שלב — רק את מה
  //    שאחרי. התוצאה שנמדדה: ‏Escape אחד סגר גם את המצגת וגם את
  //    אלעד. גם בדיקה אצל אלעד "האם המצגת פתוחה" לא הספיקה, כי
  //    המאזין הזה רץ ראשון וכבר סגר אותה — הוא קרא מצב שהשתנה.
  //    סדר הקדימויות נשמר: קודם נסגר מה שנפתח אחרון.
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || slidesModal.hidden) return;
    e.stopImmediatePropagation();
    closeSlides();
  }, true);
}

// ══ האווטאר ═══════════════════════════════════════════════════════════
// המצבים מגיעים מ-assets/persona/manifest.yml דרך סקריפט הבנייה.
// **נטען מ-panel/ ולא מהמקור** — המקורות הם פריים רחב 2816×1536 שבו
// הראש היה יוצא בגודל 40 פיקסלים. ‏tools/crop_persona.py מנרמל אותם.

const AVATAR_DIR = '../assets/persona/panel';
const AVATARS = new Map((WEEK.avatars || []).map((a) => [a.id, a.file]));
const AVATAR_DEFAULT = (WEEK.avatars || []).find((a) => a.default)?.id ?? 'neutral';

function setAvatar(state) {
  const file = AVATARS.get(state) ?? AVATARS.get(AVATAR_DEFAULT);
  if (!file) return;
  el.avatar.dataset.state = state;
  el.avatarImg.src = `${AVATAR_DIR}/${file}`;
  // ⚠️ אותו קובץ גם בעיגול. הוא 64 פיקסלים ולכן המצב הרגשי כמעט
  //    ואינו נקרא שם — אבל פנים שמתחלפות עדיין אומרות "משהו קרה".
  if (el.eladFace) el.eladFace.src = `${AVATAR_DIR}/${file}`;
}

el.avatarImg.addEventListener('load', () => {
  el.avatarImg.hidden = false;
  el.avatarFallback.hidden = true;
  el.avatarNote.textContent = '';
});
el.avatarImg.addEventListener('error', () => {
  el.avatarImg.hidden = true;
  el.avatarFallback.hidden = false;
  el.avatarNote.textContent =
    `חסר: ${AVATAR_DIR}/${AVATARS.get(el.avatar.dataset.state) ?? '?'}\n` +
    `הרץ  py tools/crop_persona.py`;
});

setAvatar('presenting');   // מסירת המשימה — manifest.yml → presenting.use_for

// בפרוסה אין מודל שיבחר מצב, ואי אפשר לאמת "הראש לא קופץ" בלי להחליף.
// לחיצה על האווטאר עוברת למצב הבא. **כלי פיתוח — יורד עם ה-stub.**
el.avatar.addEventListener('click', () => {
  const ids = [...AVATARS.keys()];
  const next = ids[(ids.indexOf(el.avatar.dataset.state) + 1) % ids.length];
  setAvatar(next);
  el.avatarNote.textContent = next;
});

// ══ אלעד ══════════════════════════════════════════════════════════════
// בפרוסה אין LLM. הטקסט כאן הוא **stub** שמחזיק את המקום ומראה את
// הפריסה. בייצור הוא נוצר מ-manager.yml + persona.yml דרך המודל.

// הודעת הפתיחה נאמרת פעם אחת, כשאין עדיין שיחה. משם והלאה אלעד עונה
// מהשרת, שמחזיק את הפרומפט ואת המפתח. **המפתח לעולם לא מגיע לכאן.**
const OPENING = [
  'הכרטיס והתלוש. שני חלקים, ובכל אחד כמה שורות — כל פרט בשורה משלו.',
  'את הנטו אתה מחשב בעצמך ומקליד. בשבוע 4 המחשב יעשה את זה במקומך.',
  'תתחיל. נדבר תוך כדי.',
];

// השם מופיע רק כשהדובר מתחלף. שלוש הודעות רצופות של אלעד עם השם שלו
// מעל כל אחת קוראות כשלושה אנשים, ובפאנל של 344 זה גם בזבוז שליש.
let lastSpeaker = null;

// ══ אלעד הצף ══════════════════════════════════════════════════════════
//
// ⚠️ **החלון נפתח מעצמו בשלושה רגעים בלבד**, וזה התנאי שבלעדיו המעבר
//    לצף שובר את המערכת: מסירת המשימה בתחילת שבוע, הצעת ההרחבה אחרי
//    הגשה, והקידום. בעמודה הקבועה אי אפשר היה לפספס את אלעד; בפינה
//    אפשר, ו"אתה כאן?" של ההרחבה היה נעלם בלי שאיש ישים לב.
//    בכל שאר הזמן: חיווי שקט, ותצוגה מקדימה שנסגרת לבד.

let eladOpen = false;
let eladUnread = 0;
let peekTimer;
let restoring = false;

function paintElad() {
  el.eladBadge.textContent = eladUnread > 99 ? '99+' : String(eladUnread);
  el.eladBadge.hidden = eladUnread === 0 || eladOpen;
  el.eladRing.hidden = el.eladBadge.hidden;
  el.eladBubble.setAttribute('aria-expanded', String(eladOpen));
  el.eladBubble.setAttribute('aria-label', eladOpen
    ? 'סגור את השיחה עם אלעד שגב'
    : (eladUnread
        ? `פתח את השיחה עם אלעד שגב · ${eladUnread} שלא נקראו`
        : 'פתח את השיחה עם אלעד שגב'));
}

function hidePeek() {
  clearTimeout(peekTimer);
  el.eladPeek.hidden = true;
}

// ⚠️ **נסגרת ברגע שנוגעים בעורך.** היא יכולה להיפתח רגע לפני
//    שהתלמיד חוזר להקליד, ואז היא יושבת על השורה שלו.
// ⚠️ ארבעה אירועים ולא אחד: ‏focus אינו נורה כשהמיקוד כבר בעורך,
//    ו-input אינו נורה על חץ או על גלילה. כל נגיעה בעורך סוגרת.
['focus', 'input', 'keydown', 'pointerdown'].forEach((ev) =>
  el.code.addEventListener(ev, hidePeek));

// ⚠️ **פתיחה וסגירה משנות את רוחב העורך**, ולכן drawGutter חייב לרוץ
//    אחריהן: רוחב אחר שובר שורות במקום אחר, ומונה השורות היה נשאר
//    מוסט. הוא נקרא אחרי ה-transition ולא לפניו.
function reflowAfterElad() {
  document.body.classList.toggle('elad-open', eladOpen);
  setTimeout(drawGutter, 200);
}

function openElad({ focusInput = false } = {}) {
  eladOpen = true;
  eladUnread = 0;
  hidePeek();
  el.eladPanel.hidden = false;
  paintElad();
  reflowAfterElad();
  el.chat.scrollTop = el.chat.scrollHeight;
  if (focusInput) el.chatText.focus();
}

function closeElad() {
  eladOpen = false;
  el.eladPanel.hidden = true;
  paintElad();
  reflowAfterElad();
}

el.eladBubble.addEventListener('click', () => {
  if (eladOpen) closeElad(); else openElad({ focusInput: true });
});
el.eladClose.addEventListener('click', () => { closeElad(); el.code.focus(); });
el.eladPeek.addEventListener('click', () => openElad({ focusInput: true }));

// ⚠️ ‏Escape סוגר את החלון ולא את מסך מלא, כשהחלון פתוח. סדר הקדימויות
//    הזה הוא מה שהתלמיד מצפה לו: קודם נסגר מה שנפתח אחרון.
// ⚠️ **ולכן גם המצגת גוברת על אלעד.** שני המאזינים רשומים על window
//    באותו שלב לכידה, ו-stopPropagation **אינו** עוצר מאזין נוסף על
//    אותו צומת ואותו שלב — רק stopImmediatePropagation היה עוצר, והוא
//    לא יעזור כאן כי המאזין הזה נרשם ראשון. **נבדק: Escape אחד סגר את
//    שניהם.** הבדיקה כאן היא מה שמחזיר את סדר הקדימויות.
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !eladOpen) return;
  const slides = document.getElementById('slides-modal');
  if (slides && !slides.hidden) return;        // המצגת נפתחה אחרונה
  e.stopPropagation();
  closeElad();
}, true);

function say(text, who = 'אלעד') {
  if (who !== lastSpeaker) {
    const name = document.createElement('div');
    name.className = 'who';
    name.textContent = who;
    el.chat.append(name);
    lastSpeaker = who;
  }
  const bubble = document.createElement('div');
  bubble.className = who === 'אתה' ? 'bubble me' : 'bubble';
  bubble.textContent = text;               // ולא innerHTML — התלמיד מקליד לכאן
  el.chat.append(bubble);
  el.chat.scrollTop = el.chat.scrollHeight;

  // אלעד דיבר והחלון סגור — חיווי שקט ותצוגה מקדימה. לא מודאל, לא צליל.
  if (who === 'אלעד' && !eladOpen && !restoring) {
    eladUnread += 1;
    paintElad();
    // ⚠️ **לא בזמן שהתלמיד מקליד.** הכרטיסייה רחבה 300 ונוחתת בתוך
    //    שטח העורך — היא כיסתה שורות קוד בדיוק כשהן נכתבו. כשהמיקוד
    //    בעורך נשארים הטבעת והמונה על העיגול, והתצוגה המקדימה
    //    מחכה. אלעד לא נעלם; הוא רק לא מדבר לתוך היד.
    if (document.activeElement !== el.code) {
      el.peekText.textContent = text;
      el.eladPeek.hidden = false;
      clearTimeout(peekTimer);
      peekTimer = setTimeout(hidePeek, 6000);
    }
  }

  // אלעד דיבר והפאנל מקופל — נקודה על הכפתור. לא מודאל, לא צליל.
  if (who === 'אלעד' && document.body.classList.contains('focus')) {
    el.focusPip.hidden = false;
  }
}

// ══ שאלה על שורה ══════════════════════════════════════════════════════
//
// לחיצה על מספר שורה בשוליים מצמידה את השורה להודעה הבאה. **זה המקום
// היחיד שבו התלמיד מצביע על משהו** — בלעדיו הוא כותב "השורה עם
// ההדפסה" ואלעד מנחש איזו.
let askLine = 0;

function setAskLine(n) {
  askLine = n;
  el.askLine.hidden = !n;
  if (!n) return;
  const text = el.code.value.split('\n')[n - 1] || '';
  el.askLineNo.textContent = n;
  el.askLineText.textContent = text.trim() || '(שורה ריקה)';
}

el.askLineClear.addEventListener('click', () => { setAskLine(0); el.chatText.focus(); });

// ⚠️ **השורה נגזרת מה-Y ולא מהטקסט שבשוליים.** מספרי השורות הם טקסט
//    אחד ארוך, ושורה שנשברת לשתיים תופסת שתי שורות מסך — ספירה לפי
//    התווים הייתה מחטיאה בדיוק אצל מי שכתב שורה ארוכה.
el.gutter.addEventListener('click', (e) => {
  const lh = parseFloat(getComputedStyle(el.code).lineHeight);
  const top = el.gutter.getBoundingClientRect().top;
  const row = Math.floor((e.clientY - top + el.gutter.scrollTop) / lh);
  const nums = el.gutter.textContent.split('\n');
  // אותו מערך ששורטט: תא עם מספר, ואחריו שורות ריקות לפי הגלישה.
  let n = 0;
  for (let i = 0; i <= row && i < nums.length; i++) {
    const v = Number(nums[i]);
    if (v) n = v;
  }
  if (!n || n > el.code.value.split('\n').length) return;
  setAskLine(n);
  openElad({ focusInput: true });
});

el.chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = el.chatText.value.trim();
  if (!t) return;

  // ⚠️ **מספר השורה נכנס לטקסט עצמו ולא רק לבקשה.** ההיסטוריה, יומן
  //    השיחות בגיליון ופאנל המורה קוראים את הטקסט — בלי זה, "למה זה
  //    נופל?" בלי הקשר הוא כל מה שיישאר שם מחר.
  const line = askLine;
  const msg = line ? `[שורה ${line}] ${t}` : t;
  setAskLine(0);
  say(msg, 'אתה');
  el.chatText.value = '';

  const input = el.chatText;
  input.disabled = true;
  input.placeholder = 'אלעד כותב…';
  setAvatar('thinking');
  try {
    const { reply, extension } = await api.chat(WEEK.week, msg, el.code.value, line);
    say(reply);
    setAvatar('neutral');
    // אלעד הציע את ההרחבה בהודעה הזאת — הכפתור נפתח עכשיו.
    if (extension) showExtension(extension);
  } catch (err) {
    // ההודעה של התלמיד כבר על המסך. לא מוחקים אותה ולא מעמידים פנים.
    say(/fetch|Failed|NetworkError|abort/i.test(err.message)
      ? 'אין לי חיבור כרגע. תמשיך לעבוד — הקוד שלך נשמר. קרא למורה אם זה נמשך.'
      : err.message);
    setAvatar('concerned');
  } finally {
    input.disabled = false;
    input.placeholder = 'כתוב לאלעד…';
    input.focus();
  }
});

// ══ אתחול · מקומי קודם, שרת אחר כך ════════════════════════════════════
//
// **הכלל: מה שיש במחשב הזה מנצח.** התלמיד יכול היה להקליד כאן דקה
// לפני שהרשת נפלה, ולמשוך מהשרת אחרי זה היה דורס את זה. השרת נכנס
// רק כשאין כלום מקומית — וזה בדיוק המקרה של מחשב חדש, שהוא הסיבה
// שיש שרת מלכתחילה.

// ⚠️ **שחזור היסטוריה אינו "הודעה חדשה".** בלי הדגל הזה כל הודעה
//    ישנה של אלעד הייתה נספרת כלא-נקראה, והחלון היה נפתח מעצמו בכל
//    טעינה מחדש — בדיוק ההתנהגות שהמעבר לצף בא למנוע.
function restoreChat(turns) {
  restoring = true;
  try {
    turns.forEach((t) => say(String(t.text), t.role === 'elad' ? 'אלעד' : 'אתה'));
  } finally {
    restoring = false;
  }
}

function applyState(state, { force = false } = {}) {
  if (!state) return false;

  // ⛔ **שבוע בחינה מנתב החוצה, לפני כל דבר אחר.** הבחינה היא שבוע
  //    כמו כל שבוע, ולכן אין כאן תפריט ואין בחירה — מי שהמורה פתח
  //    לו בחינה מגיע אליה, ולא למסך העבודה עם משימה שאינה קיימת.
  if (state.exam) { location.replace('../exam/'); return false; }

  showWallet(state.wallet);
  // ⚠️ **קידום שנולד מבדיקת המורה מגיע עם מצב הכניסה ולא עם הגשה.**
  //    ציון הבחינה נקבע כשהמורה בודק, ואין אז שום בקשה של התלמיד
  //    שאפשר לתלות עליה את המסך הקופץ.
  if (state.promotion) showPromotion(state.promotion);
  showExtension(state.extension);
  const localCode = store.get(STORE);
  if (state.code && (force || !localCode)) {
    const clean = scrub(state.code);      // ראה ההערה ליד scrub
    el.code.value = clean;
    store.set(STORE, clean);
    drawGutter();
  }
  if (state.chat && state.chat.length && !el.chat.children.length) {
    restoreChat(state.chat);
    return true;
  }
  return false;
}

if (bootState) { showWallet(bootState.wallet); showExtension(bootState.extension); }

// ══ תווים בלתי נראים ══════════════════════════════════════════════════
// ⚠️ **נצפה בכיתה · רועי, שבוע 6.** השורה
//    ‏print("ריבית דריבית:", compound_interest) הוצגה כשהסוגר הפותח
//    בקצה הימני, ובמקביל הבדיקה דיווחה שהתווית **חסרה** — כשהיא על
//    המסך מול העיניים. שתי התופעות הן אותו דבר אחד: בתוך המחרוזת ישב
//    תו כיווניות בלתי נראה (‏RLE/RLM ודומיהם) שהגיע בהדבקה מטקסט
//    עברי. התו הופך את פריסת השורה כולה — וזה **לא** עניין של
//    ‏unicode-bidi ב-CSS, שורה כזו נפרסת הפוך גם עם isolate וגם עם
//    ‏plaintext — והוא גם חלק מהמחרוזת, ולכן `"תווית:" in OUTPUT`
//    יוצא False. **התלמיד אינו יכול לראות את התו ואינו יכול למחוק
//    אותו**, והוא מקליד את השורה שוב ושוב.
//
// ⚠️ ‏U+00A0 מגיע מאותה הדבקה ושובר אחרת: פייתון זורק עליו
//    ‏SyntaxError: invalid non-printable character, והתלמיד מחפש
//    שגיאת תחביר בשורה שנראית תקינה לגמרי.
const INVISIBLE = /[​-‏‪-‮⁦-⁩؜﻿]/g;
const scrub = (s) => s.replace(INVISIBLE, '').replace(/ /g, ' ');

// ‏bootState נקרא למעלה, לפני בחירת השבוע — ראה chooseWeek
//
// ⚠️ **|| ולא ??** — השרת מחזיר מחרוזת ריקה כשאין עבודה שמורה לשבוע
//    הפעיל, ומחרוזת ריקה אינה null. עם ?? היא הייתה "מנצחת" את קוד
//    ההתחלה, והתלמיד היה פותח שבוע חדש מול עורך ריק לגמרי.
//
// ‏scrub כאן מרפא טיוטה שכבר נשמרה עם תו כזה — בלעדיו התלמיד שנתקע
// נשאר תקוע גם אחרי התיקון.
el.code.value = scrub(store.get(STORE) || (bootState && bootState.code) || WEEK.starter);

const student = session.student;
if (student && student.name) {
  const chip = document.createElement('span');
  chip.className = 'tb';
  chip.textContent = student.name;
  el.tbWeek.after(chip, Object.assign(document.createElement('span'), { className: 'sep' }));
}

if (!(bootState && applyState(bootState))) OPENING.forEach((t) => say(t));

// ⚠️ **רגע 1 מתוך 3.** ‏applyState מחזיר true רק כששוחזרה היסטוריה,
//    והשחזור שקט — ולכן unread גדול מאפס כאן פירושו דבר אחד: אלעד
//    בדיוק מסר את המשימה של השבוע. זו ההודעה היחידה שהתלמיד חייב
//    לקרוא לפני שהוא מתחיל. בכל טעינה אחרת החלון נשאר סגור.
if (eladUnread > 0) openElad(); else paintElad();

// מחשב חדש בלי היסטוריה מקומית — מושכים מהשרת
if (!bootState) {
  api.state()
    .then(({ state }) => {
      // סימנייה ישירה למסך העבודה לא מדלגת על הקליטה
      if (!state.onboarded) { location.replace('onboarding.html'); return; }
      if (switchedWeek(state)) return;
      applyState(state);
    })
    .catch(() => { /* השרת אופציונלי. הבאנר כבר יודיע */ });
}

/**
 * ⚠️ **המורה פתח שבוע אחר בזמן שהדף היה פתוח.** המסך מציג משימה אחת
 *    והשרת מדבר על אחרת; טעינה מחדש היא הדרך הנקייה היחידה, כי
 *    המשימה, קוד ההתחלה והבדיקות כולם נגזרו מהשבוע שנבחר בעלייה.
 *    העבודה עצמה שמורה מקומית תחת מפתח שנושא את מספר השבוע.
 */
function switchedWeek(state) {
  const n = Number(state && state.activeWeek);
  if (!WEEKS[n] || n === WEEK.week) return false;
  try { localStorage.setItem(WEEK_CACHE, String(n)); } catch { /* חסום */ }
  location.reload();
  return true;
}

// ══ העורך ═════════════════════════════════════════════════════════════

// ── מונה השורות ───────────────────────────────────────────────────────
// שורה לוגית אחת יכולה לתפוס כמה שורות מסך: §2 קובע ששבירת שורות
// מופעלת מתחת ל-1220. ‏1..N נאיבי היה מוצג מוסט כלפי מעלה מהשורה 20
// והלאה בדיוק במסכים הצרים. המראה מודדת, ומספר מקבל את הרווח שלו.
function drawGutter() {
  const lines = el.code.value.split('\n');

  el.mirror.style.width = `${el.code.clientWidth}px`;
  el.mirror.textContent = '';
  const probes = lines.map((ln) => {
    const d = document.createElement('div');
    d.textContent = ln || ' ';     // שורה ריקה עדיין תופסת שורה אחת
    el.mirror.append(d);
    return d;
  });

  const lh = parseFloat(getComputedStyle(el.code).lineHeight);
  let out = '';
  probes.forEach((d, i) => {
    const rows = Math.max(1, Math.round(d.offsetHeight / lh));
    out += `${i + 1}${'\n'.repeat(rows)}`;
  });
  el.gutter.textContent = out;
  el.gutter.scrollTop = el.code.scrollTop;
  paintCode();
}

// ── צביעת התחביר · שדרוג D2 ───────────────────────────────────────────
// ⚠️ **נצבע כאן ולא במאזין נפרד.** ‏drawGutter כבר רץ בכל נקודה שבה
//    הטקסט או הרוחב משתנים — הקלדה, איפוס, טעינת קוד מהשרת, החלפת
//    שבוע, מסך מלא, שינוי גודל חלון. מאזין משלו היה מפספס חלק מהן,
//    והצבע היה נשאר על הקוד הקודם.
//    ‏hlOn עצמו מוכרז למעלה, ליד שדרוגי הדרגה — ראה ההערה שם.

function paintCode() {
  if (!hlOn || !el.codeHl) return;
  // הרוחב נלקח מה-textarea ולא מ-CSS: פס הגלילה שלו גונב רוחב, ועם
  // רוחב אחר השורות נשברות במקום אחר ושתי השכבות מתפצלות.
  el.codeHl.style.width = `${el.code.clientWidth}px`;
  el.codeHl.innerHTML = highlight(el.code.value);
  el.codeHl.scrollTop = el.code.scrollTop;
}

function setHighlight(on) {
  if (hlOn === on) return;
  hlOn = on;
  document.body.classList.toggle('hl', on);
  if (el.codeHl) {
    el.codeHl.hidden = !on;
    if (!on) el.codeHl.innerHTML = '';
  }
  if (on) paintCode();
}

// ── שמירה ─────────────────────────────────────────────────────────────
// ⚠️ ‏saveNow חייב לקרוא את el.code.value **ברגע הקריאה**. טיימר שנשאר
//    תלוי אחרי שהערך הוחלף היה כותב את הערך החדש על העבודה של התלמיד.
let saveTimer;
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  // ⚠️ QuotaExceededError היה משאיר את הסטטוס על "שומר…" לנצח,
  //    והתלמיד היה מאמין שהעבודה נשמרת.
  el.saved.textContent = store.set(STORE, el.code.value)
    ? 'נשמר אוטומטית' : '⚠ לא נשמר במחשב';
  dirty = true;
}

// ── סנכרון לשרת ───────────────────────────────────────────────────────
//
// ⚠️ **לא על כל הקשה.** שלושים תלמידים שכותבים בו-זמנית היו מייצרים
//    מאות קריאות בדקה, ו-Apps Script מגביל הרצות מקבילות הרבה לפני
//    שהגיליון נחנק. מקומי הוא רציף; השרת מקבל תמונת מצב כל 30 שניות,
//    וגם ביציאה מהעורך ובהגשה.
let dirty = false;

async function pushToServer() {
  if (!dirty) return;
  const code = el.code.value;
  try {
    await api.save(WEEK.week, code);
    dirty = false;
  } catch { /* נשאר dirty, ננסה בסבב הבא */ }
}

// ══ יציאה ═════════════════════════════════════════════════════════════
//
// ⚠️ **שומרים לפני שמנתקים.** אחרי session.clear אין אסימון, ו-api.save
//    כבר לא יעבור — כל מה שנכתב מאז השמירה האחרונה היה הולך לאיבוד.
// ⚠️ **שואלים לפני.** לחיצה בטעות על סרגל צפוף מוציאה תלמיד באמצע
//    עבודה, והכניסה חזרה דורשת את הקוד שלו שלא תמיד נמצא עליו.
// הטיוטה המקומית נשארת — המפתח נושא את מזהה התלמיד, ולכן היא לא
// תיפתח אצל התלמיד הבא.
el.btnLogout?.addEventListener('click', async () => {
  const who = session.student?.name;
  if (!confirm(who ? `לצאת מהחשבון של ${who}?` : 'לצאת מהחשבון?')) return;
  el.btnLogout.disabled = true;
  el.btnLogout.textContent = 'שומר…';
  try { await pushToServer(); } catch { /* יציאה לא נעצרת בגלל רשת */ }
  session.clear();
  try { sessionStorage.removeItem('fintech:boot'); } catch { /* חסום */ }
  location.replace('login.html');
});

setInterval(pushToServer, 30000);
el.code.addEventListener('blur', pushToServer);
addEventListener('pagehide', () => { if (dirty) saveOnExit(WEEK.week, el.code.value); });

el.code.addEventListener('input', () => {
  drawGutter();
  el.saved.textContent = 'שומר…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
});
el.code.addEventListener('blur', () => { if (saveTimer) saveNow(); });
addEventListener('pagehide', () => { if (saveTimer) saveNow(); });

// ההדבקה היא הדרך שבה תווי הכיווניות נכנסים לעורך — ראה ההערה ליד
// ‏scrub. ‏execCommand ולא השמה ל-value, מאותה סיבה כמו ב-Tab: השמה
// מוחקת את מחסנית הביטול של הדפדפן.
el.code.addEventListener('paste', (e) => {
  const text = e.clipboardData && e.clipboardData.getData('text/plain');
  if (!text) return;
  const clean = scrub(text);
  if (clean === text) return;      // נקי — שההדבקה תתנהג כרגיל
  e.preventDefault();
  document.execCommand('insertText', false, clean);
});

el.code.addEventListener('scroll', () => {
  el.gutter.scrollTop = el.code.scrollTop;
  if (hlOn && el.codeHl) el.codeHl.scrollTop = el.code.scrollTop;
});
addEventListener('resize', drawGutter);     // שינוי רוחב משנה את השבירה

// ‏Tab מזיז פוקוס בדפדפן. בעורך הוא צריך להזיח. ‏4 רווחים — PEP 8.
//
// ⚠️ הגרסה הראשונה כתבה ארבעה רווחים **במקום** הבחירה. תלמיד שסימן
//    שלוש שורות והקיש Tab כדי להזיח אותן — איבד אותן. משבוע 6 יש
//    לולאות, וזו הפעולה הכי שגרתית בעורך.
//
// ‏execCommand ולא השמה ישירה ל-value: השמה מוחקת את מחסנית הביטול
// של הדפדפן, כלומר Ctrl+Z מפסיק לעבוד אחרי כל הזחה.
const UNIT = '    ';

el.code.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || el.code.readOnly) return;
  e.preventDefault();

  const { selectionStart: s, selectionEnd: t, value: v } = el.code;

  if (s === t && !e.shiftKey) {              // אין בחירה — פשוט מזיחים
    document.execCommand('insertText', false, UNIT);
    return;
  }

  // בחירה, או Shift — פועלים על כל שורה שהבחירה נוגעת בה
  const from = v.lastIndexOf('\n', s - 1) + 1;
  const toNl = v.indexOf('\n', t === s ? t : t - 1);
  const to = toNl === -1 ? v.length : toNl;

  const lines = v.slice(from, to).split('\n');
  const next = e.shiftKey
    ? lines.map((ln) => ln.replace(/^ {1,4}/, ''))
    : lines.map((ln) => (ln.trim() ? UNIT + ln : ln));

  el.code.setSelectionRange(from, to);
  document.execCommand('insertText', false, next.join('\n'));
  el.code.setSelectionRange(from, from + next.join('\n').length);
});

// ⚠️ **לפני drawGutter.** השדרוג השמור נדלק כאן כדי שהציור הראשון
//    כבר ייצא צבוע; אחרת יש הבזק של עורך לא צבוע עד שהארנק חוזר.
applyUpgrades(null);
drawGutter();

// ══ מסך מלא לעריכה ════════════════════════════════════════════════════
// ‏§3 קובע שאלעד אינו מתקפל ושהמשימה גלויה תמיד, **וזה נשאר ברירת
// המחדל.** ההבדל הוא מי מקפל: קיפול אוטומטי מסתיר מהתלמיד דברים
// שהוא לא ביקש להסתיר; קיפול יזום הוא בחירה שלו, והוא יודע לבטל.
//
// ⚠️ ואלעד הוא ערוץ ההוראה (SPEC §7). להסתיר אותו בלי סימן פירושו
//    שתלמיד יפספס הסבר. לכן הכפתור נושא נקודה כשנאמר משהו בזמן קיפול.
const FOCUS_KEY = 'fintech:focus';
let focused = false;

function setFocus(on) {
  focused = on;
  document.body.classList.toggle('focus', on);
  el.focusLabel.textContent = on ? '⤡ יציאה · Esc' : '⤢ מסך מלא';
  el.btnFocus.title = on ? 'חזרה לתצוגה מלאה (Esc)' : 'מסך מלא לעריכה';
  if (!on) el.focusPip.hidden = true;
  store.set(FOCUS_KEY, on ? '1' : '');
  drawGutter();          // הרוחב השתנה — השבירה, ולכן גם מונה השורות
  probe();
}

el.btnFocus.addEventListener('click', () => setFocus(!focused));

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && focused) { setFocus(false); el.code.focus(); }
});

if (store.get(FOCUS_KEY)) setFocus(true);

el.btnReset.addEventListener('click', () => {
  if (!confirm('לאפס לקוד הפתיחה? מה שכתבת יימחק.')) return;
  el.code.value = WEEK.starter;
  saveNow();
  drawGutter();
});

// ══ טאבים ═════════════════════════════════════════════════════════════

function showTab(which) {
  document.querySelectorAll('.rtab').forEach((b) =>
    b.classList.toggle('is-active', b.dataset.rtab === which));
  el.rbTests.hidden = which !== 'tests';
  el.rbOut.hidden = which !== 'out';
  if (el.rbIn) el.rbIn.hidden = which !== 'in';
}
document.querySelectorAll('.rtab').forEach((b) =>
  b.addEventListener('click', () => {
    showTab(b.dataset.rtab);
    if (isCollapsed()) setResults(lastOpenH);   // הרצועה היא גם הידית
  }));
// הרמז עצמו לחיץ — הוא זה שאומר "לחץ לפתיחה"
el.rhint.addEventListener('click', () => {
  if (isCollapsed()) setResults(lastOpenH);
});
showTab('tests');

// ⚠️ הטאב **אינו נוגע** ב-textarea. הגרסה הקודמת דרסה את הערך שלו
//    ושמה readOnly בלי שום סימן על המסך — התלמיד ראה קוד, הקליד,
//    ושום דבר לא קרה. וגרוע מזה: טיימר שמירה תלוי היה כותב את קוד
//    הפתיחה על העבודה שלו. קוד הפתיחה מקבל משטח משלו.
document.querySelectorAll('.tab').forEach((b) =>
  b.addEventListener('click', () => {
    const starter = b.dataset.tab === 'starter';
    document.querySelectorAll('.tab').forEach((x) =>
      x.classList.toggle('is-active', x === b));
    el.starterView.textContent = starter ? WEEK.starter : '';
    el.starterView.hidden = !starter;
    el.saved.textContent = starter ? 'לקריאה בלבד' : 'נשמר אוטומטית';
    if (!starter) el.code.focus();
  }));

// ══ הידית · 196–376 ═══════════════════════════════════════════════════

// ‏R_TAB — רצועת הטאבים בלבד: 36 של הרצועה + 1 הגבול שלה + 1 הגבול
// התחתון של .results. פחות מזה, והרצועה עצמה נחתכת.
// ‏R_TAB היא הרצפה **תמיד**, גם אחרי שנפתח. ‏R_MIN הוא ברירת המחדל
// שאליה נפתחים, לא גבול תחתון.
//
// ⚠️ גרסה קודמת העלתה את הרצפה ל-196 ברגע שהיה מה להראות, ומאותו
//    רגע התלמיד לא יכול היה להחזיר את האזור לרצועה. **במסך מלא זה
//    בדיוק הפוך מהכוונה** — מי שביקש את כל הרוחב לעריכה רוצה גם את
//    כל הגובה. המיקום הוא של התלמיד, ולכן גם הקיפול.
const R_TAB = 38, R_FLOOR = 76, R_MIN = 196, R_MAX = 376;
let resultsH = R_TAB, opened = false, autoOpened = false;
let lastOpenH = R_MIN;                 // לאן לחזור כשפותחים מחדש

const isCollapsed = () => resultsH <= R_TAB;

function setResults(h) {
  const v = Math.round(h);
  // מתחת ל-76 אין מה להציג בכל מקרה — נצמד לרצועה במקום להשאיר חריץ
  resultsH = v < R_FLOOR ? R_TAB : Math.max(R_FLOOR, Math.min(R_MAX, v));
  if (resultsH > R_TAB) lastOpenH = resultsH;
  el.results.style.height = `${resultsH}px`;
  el.results.classList.toggle('is-collapsed', isCollapsed());
  if (!isCollapsed()) markFresh(false);
  probe();
}

function openResults() {
  if (opened) return;
  opened = true;
  setResults(R_MIN);
}

// פלט חדש נכתב בזמן שהאזור מקופל. **לא פותחים בכוח** — המיקום שלו.
// אבל הוא חייב לדעת שיש שם משהו, אחרת "הרצה" נראית כאילו לא עשתה כלום.
function markFresh(on) {
  el.results.classList.toggle('has-fresh', on);
  el.rhint.textContent = on
    ? 'יש פלט חדש — לחץ לפתיחה'
    : 'הרצה → פלט · בדיקות → בדיקות';
}

setResults(R_TAB);

let dragging = null;
el.handle.addEventListener('pointerdown', (e) => {
  dragging = { y: e.clientY, h: resultsH };
  el.handle.setPointerCapture(e.pointerId);
});
el.handle.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  opened = true;              // גרירה פותחת גם לפני ההרצה הראשונה
  setResults(dragging.h - (e.clientY - dragging.y));  // גרירה למעלה = הגדלה
  autoOpened = true;                                  // התלמיד בחר — לא נתערב
});
el.handle.addEventListener('pointerup', () => { dragging = null; });
el.handle.addEventListener('keydown', (e) => {
  const step = { ArrowUp: 24, ArrowDown: -24 }[e.key];
  if (step === undefined) return;
  e.preventDefault();
  opened = true;
  setResults(resultsH + step);
  autoOpened = true;
});

// פתיחה אוטומטית **פעם אחת בלבד**, ו-§2 מדייק מתי: "בפעם הראשונה
// שפלט חורג מהאזור... עד לגובה שמכיל את הפלט או עד 376, הנמוך מביניהם."
//
// ⚠️ הגרסה הראשונה קפצה ל-300 קבוע על כל כישלון — גם על שתי שורות
//    שנכנסו ממילא ב-196, וגזלה חמש שורות קוד בלי סיבה. **התנאי הוא
//    חריגה, לא כישלון**, והגובה נמדד ולא נבחר.
function openOnce() {
  if (autoOpened) return;
  const body = el.rbOut.hidden ? el.rbTests : el.rbOut;
  const overflow = body.scrollHeight - body.clientHeight;
  if (overflow <= 0) return;                 // נכנס — לא נוגעים, ולא שורפים
  autoOpened = true;
  setResults(resultsH + overflow);           // ‏setResults תוחמת ל-376
}

// ══ Pyodide ═══════════════════════════════════════════════════════════

// שם הקובץ הפיקטיבי נשאר לטיני בכוונה — הודעת השגיאה היא בלוק LTR,
// ושם עברי בתוכה מתהפך ומבלבל. ‏expected_friction של שבוע 1 מזהיר מזה.
const HARNESS = `
import sys, io, json, time, traceback

FILE = "your_code.py"

def _fintech_error(e):
    """שורה + סוג + הודעה. בלי מסגרות של המנוע — התלמיד לא כתב אותן."""
    if isinstance(e, SyntaxError):
        caret = "\\n    " + e.text.strip() if e.text else ""
        return f'File "{FILE}", line {e.lineno}{caret}\\n{type(e).__name__}: {e.msg}'
    tb, line = e.__traceback__, None
    while tb:
        if tb.tb_frame.f_code.co_filename == FILE:
            line = tb.tb_lineno
        tb = tb.tb_next
    head = f'File "{FILE}", line {line}\\n' if line else ""
    return f'{head}{type(e).__name__}: {e}'

# ⚠️ **לולאה אינsופית מקפיאה את הלשונית לצמיתות.** הקוד רץ על החוט
#    הראשי, ולכן while True: מביא את Chrome ל-"הדף אינו מגיב", התלמיד
#    לוחץ "המתן" כי זה הכפתור המרגיע, והלשונית אבודה.
#    בשבוע 1 אין לולאות; **משבוע 6 זה כמעט ודאי בכל שיעור.**
#    ‏settrace עולה בערך פי 2 בזמן ריצה, וזה לא משנה למשימות האלה.
LIMIT_SECONDS = 5
OUTPUT_CAP = 200000

class _Capped(io.StringIO):
    """‏while True: print(x) היה מנפח זיכרון עד שהלשונית נהרגת."""
    def write(self, s):
        if self.tell() > OUTPUT_CAP:
            raise KeyboardInterrupt(
                "התוכנית הדפיסה יותר מדי והופסקה. אולי יש לולאה שלא נגמרת?")
        return io.StringIO.write(self, s)

def _deadline_tracer(deadline):
    def local(frame, event, arg):
        if time.monotonic() > deadline:
            raise KeyboardInterrupt(
                "הקוד רץ יותר מ-%d שניות והופסק. אולי יש לולאה אינסופית?"
                % LIMIT_SECONDS)
        return local
    def top(frame, event, arg):
        return local
    return top

# ⚠️ **מחרוזת ריקה היא "אין", ולא None ולא null.** בשדרוג ל-Pyodide 314
#    ‏null של JS הפסיק להתרגם ל-None ומגיע כאובייקט JsNull, ואז הבדיקה
#    "tests_src is None" הייתה False והקוד ניסה להדר אותו:
#    "compile() arg 1 must be a string". ‏execute שולח תמיד מחרוזות,
#    ו-_has חוסם כל ערך זר אחר שיגיע מ-JS בעתיד.
def _has(s):
    return isinstance(s, str) and s.strip() != ""

def _fintech_run(src, tests_src="", inject_src=""):
    buf, old = _Capped(), sys.stdout
    sys.stdout = buf
    ns, err = {"__name__": "__main__"}, None

    # ⚠️ **קוד התשתית רץ באותו namespace ולפני קוד התלמיד** — בדיוק
    #    כמו ב-tools/run_week.py, אחרת ההגשה נבדקת אחרת ממה שרץ במסך.
    #    משבוע 2 זו המחלקה Account, והתלמיד אינו כותב אותה.
    # ⚠️ **מחוץ למגבלת חמש השניות ומחוץ ל-settrace.** השעון הוא של
    #    התלמיד; קוד שהפלטפורמה הזריקה לא יגזול ממנו ולא ייעצר כאילו
    #    הוא הלולאה האינסופית שלו.
    if _has(inject_src):
        try:
            exec(compile(inject_src, "מודול הבנק", "exec"), ns)
        except BaseException as e:
            sys.stdout = old
            return json.dumps({
                "output": "",
                # ⚠️ **באשמת הפלטפורמה, ולא באשמת התלמיד.** בלי המשפט
                #    הזה הוא יחפש את הבאג שלו בקוד שלא כתב.
                # ⚠️ ‏chr(10) ולא רצף בריחה: המחרוזת הזאת חיה בתוך
                #    תבנית JS, ושם רצף בריחה הופך לירידת שורה אמיתית
                #    ושובר את קוד הפייתון. זה הניב בכל הקובץ.
                "error": "תקלה בקוד התשתית של המערכת, לא בקוד שלך. "
                         "קרא למורה." + chr(10) + _fintech_error(e),
                "tests": [],
            }, ensure_ascii=False)

    try:
        sys.settrace(_deadline_tracer(time.monotonic() + LIMIT_SECONDS))
        exec(compile(src, FILE, "exec"), ns)
    except BaseException as e:
        err = _fintech_error(e)
    finally:
        sys.settrace(None)
        sys.stdout = old

    out = buf.getvalue()
    res = {"output": out, "error": err, "tests": []}
    if not _has(tests_src):
        return json.dumps(res, ensure_ascii=False)

    g = {"OUTPUT": out, "LINES": out.split(chr(10)),
         "VARS": {k: v for k, v in ns.items() if not k.startswith("__")}}
    exec(compile(tests_src, "בדיקות", "exec"), g)

    for name, fn in list(g.items()):
        if not (name.startswith("test_") and callable(fn)):
            continue
        row = {"name": name, "label": (fn.__doc__ or name).strip(), "ok": True, "why": ""}
        try:
            fn()
        except AssertionError as e:
            row["ok"], row["why"] = False, str(e)
        except BaseException as e:
            row["ok"], row["why"] = False, f"{type(e).__name__}: {e}"
        res["tests"].append(row)
    return json.dumps(res, ensure_ascii=False)
`;

let py = null;

// ⚠️ **עלייה שנכשלת חייבת להגיד את זה.** בלי ה-catch, כל תקלה — קובץ
//    vendor חסר, ‏MIME שגוי שחוסם את המודול, זיכרון — משאירה את
//    הכפתורים מנוטרלים ואת הרמז על "טוען את פייתון…" **לנצח.**
//    שלושים תלמידים אומרים למורה "זה עוד נטען", ואי אפשר להבחין בין
//    איטי למת. **קוד השגיאה הוא העיקר** — הוא מה שמאפשר למורה לאבחן
//    מקדמת הכיתה במקום ללכת ממסך למסך.
// שורה אחת שהמורה יכול להקריא בטלפון. בלי זה "זה לא עובד" הוא כל המידע
// שמגיע אליו משלושים מחשבים, והאבחון נעשה בניחוש.
// ‏machine-check.js הוא מקור האמת; זו רק נפילה לאחור אם התג לא נטען.
function diagLine() {
  if (window.MachineCheck) { try { return window.MachineCheck.line(); } catch (e) {} }
  const ua = navigator.userAgent || '';
  const m = ua.match(/(Edg|Chrome|Firefox|Safari)\/(\d+)/);
  return (m ? `${m[1]} ${m[2]}` : 'דפדפן לא מזוהה') +
         ' · wasm:' + (typeof WebAssembly === 'object' ? 'יש' : 'אין');
}

// ⚠️ **"PYO-2: WebAssembly.instantiate(): Out of memory" לא אומר כלום
//    למורה.** כשהעלייה נכשלת, הבדיקה רצה מאליה ומחליפה את השגיאה
//    הגולמית בסיבה ובפעולה: דפדפן ישן · wasm חסום · סינון שקטע קובץ ·
//    זיכרון. זה ההבדל בין "קרא למורה" לבין "עבור למחשב אחר".
function diagnose(code, err) {
  const tail = (title, detail) => {
    el.rbOut.textContent = el.rbOut.textContent.replace(
      /מחפש את הסיבה…$/, `${title}\n${detail}`);
  };
  if (!window.MachineCheck) {
    tail('אבחון מלא: פתח את check.html מאותה כתובת.', '');
    return;
  }
  try {
    window.MachineCheck.full('vendor/pyodide/', (d) => {
      tail(d.title, `${d.detail}\n\nקוד: ${code} · ${d.code}`);
      report('fail', `${code} · ${d.code}`, `${d.title} — ${d.detail} | ${err.message}`);
    });
  } catch (e) {
    tail('אבחון מלא: פתח את check.html מאותה כתובת.', '');
    report('fail', code, err.message);
  }
}

// ⚠️ **הבדיקה ברקע היא הטעינה עצמה.** כל תלמיד שנכנס מפעיל את פייתון
//    ממילא, אז אין הורדה נוספת ואין בדיקה נפרדת — רק דיווח לגיליון
//    machines על מה שכבר קרה. המורה לא צריך לעבור בין המחשבים.
let bootT0 = 0, bootDone = false;
function report(result, code = '', detail = '') {
  reportMachine({
    result, code, detail,
    browser: diagLine(),
    sec: Math.round((performance.now() - bootT0) / 100) / 10,
  });
}

async function boot() {
  el.btnRun.disabled = el.btnTests.disabled = true;
  el.rhint.textContent = 'טוען את פייתון…';
  bootT0 = performance.now();
  // טעינה שלא מסתיימת לא מגיעה לשום catch. אחרי 60 שניות מדווחים
  // "תקוע" — אם היא תסתיים אחר כך, יגיע גם דיווח ok שיחליף אותו.
  setTimeout(() => { if (!bootDone) report('stuck', 'SLOW', 'פייתון לא סיים לעלות תוך 60 שניות'); }, 60000);
  try {
    if (typeof loadPyodide !== 'function') throw new Error('הקובץ vendor/pyodide/pyodide.js לא נטען');
    // ‏indexURL מוחלט ביחס לעמוד — משם Pyodide שולף בעצמו את
    // ‏pyodide.asm.js · pyodide.asm.wasm · python_stdlib.zip · pyodide-lock.json.
    // ‏חייב להסתיים בלוכסן.
    py = await loadPyodide({
      indexURL: new URL('vendor/pyodide/', document.baseURI).href,
      // ⚠️ **‏input() היה מחזיר מחרוזת ריקה תמיד.** משבוע 7 המשימה
      //    קוראת קלט, ובלי זה אי אפשר ללמד אותו בכלל. השורות מגיעות
      //    מהתיבה שבטאב "קלט", או מהקלט הרשמי של המשימה כשרצות
      //    הבדיקות — ראה execute().
      stdin: () => (STDIN.length ? STDIN.shift() : ''),
    });
    py.runPython(HARNESS);
  } catch (err) {
    bootDone = true;
    const code = typeof loadPyodide !== 'function' ? 'PYO-1' : 'PYO-2';
    el.rhint.textContent = `פייתון לא נטען · ${code}`;
    // ⚠️ **הנוסח הקודם גרם למורה להתקין פייתון על מחשבי הכיתה.**
    //    "פייתון לא עלה במחשב הזה" נקרא בדיוק כמו "פייתון לא מותקן כאן".
    //    פייתון רץ **בתוך הדפדפן** (Pyodide/WebAssembly) ואין מה להתקין.
    //    השלילה חייבת להיות במשפט הראשון, לפני כל פרט טכני.
    el.rbOut.textContent =
      `הדפדפן לא הצליח להפעיל את פייתון.\n\n` +
      `אין מה להתקין. פייתון רץ בתוך הדפדפן עצמו —\n` +
      `התקנת פייתון על המחשב לא תפתור את זה ואינה נדרשת.\n\n` +
      `קרא למורה. מה שכתבת נשמר ולא ילך לאיבוד.\n\n` +
      `─────────────  לדיווח למורה  ─────────────\n` +
      `${code}  ${err.name || 'Error'}\n${err.message}\n` +
      `${diagLine()}\n\n` +
      `מחפש את הסיבה…`;
    showTab('out');
    openResults();
    diagnose(code, err);          // רץ מאליו. לא ממתינים לו כאן
    return;                       // הכפתורים נשארים מנוטרלים, וזה נכון
  }
  bootDone = true;
  report('ok');
  el.btnRun.disabled = el.btnTests.disabled = false;
  el.rhint.textContent = 'הרצה → פלט · בדיקות → בדיקות';
  probe();
}

// השורות שהריצה הבאה תקרא. ‏Pyodide שואב מכאן שורה-שורה.
let STDIN = [];

/** הקלט הרשמי של המשימה — מה שהבדיקות מריצות עליו. */
const fixtureStdin = () => (WEEK.stdin || []).map(String);

function execute(withTests) {
  // ⚠️ **הבדיקות רצות על הקלט של המשימה ולא על מה שהתלמיד הקליד.**
  //    אחרת כל שינוי בתיבת הקלט היה מפיל אותן, והתלמיד היה מחפש
  //    את הבאג בקוד שלו.
  STDIN = withTests
    ? fixtureStdin()
    : (el.stdinBox && el.stdinBox.value.trim()
        ? el.stdinBox.value.split('\n').map((s) => s.replace(/\r$/, ''))
        : fixtureStdin());
  const fn = py.globals.get('_fintech_run');
  // ⚠️ **תמיד מחרוזות, לעולם לא null.** ‏null של JS אינו None של פייתון
  //    מאז Pyodide 314 — ראה ההערה ליד _fintech_run.
  // ‏WEEK.inject הוא קוד התשתית של השבוע (משבוע 2: המחלקה Account).
  // ⚠️ **תלמיד שקיבל הרחבה נבדק גם עליה.** שתי החבילות רצות יחד, כי
  //    ההרחבה ממשיכה את אותה תוכנית ולא מחליפה אותה.
  let tests = withTests ? (WEEK.testsVisible || '') : '';
  if (withTests && WEEK.extension && extensionState === 'accepted') {
    tests += '\n\n' + (WEEK.extension.tests || '');
  }
  // ⚠️ **קו ההגנה האחרון.** ההדבקה אינה הדרך היחידה להכניס תו כיווניות
  //    בלתי נראה, והטיוטה עשויה להגיע מהשרת. מה שרץ חייב להיות מה
  //    שכתוב על המסך — ולכן מתקנים גם את העורך עצמו, לא רק את הקלט.
  const source = scrub(el.code.value);
  if (source !== el.code.value) {
    const at = el.code.selectionStart;
    el.code.value = source;
    el.code.setSelectionRange(at, at);
    drawGutter();
    paintCode();
    saveNow();
  }
  const raw = fn(source, tests, WEEK.inject || '');
  fn.destroy();
  return JSON.parse(raw);
}

// ⚠️ **הטאב מופיע רק כשהמשימה קוראת קלט.** בשבועות שאין בהם input
//    הוא היה טאב ריק שמזמין בלבול.
if (el.rtabIn && (WEEK.stdin || []).length) {
  el.rtabIn.hidden = false;
  // נפתח עם הקלט של המשימה, כדי שהריצה הראשונה תעבוד בלי שאיש
  // ימלא כלום — ומשם התלמיד משנה ומנסה ערכים משלו.
  el.stdinBox.value = fixtureStdin().join('\n');
}

// ══ הרצה ══════════════════════════════════════════════════════════════

el.btnRun.addEventListener('click', () => {
  const r = execute(false);
  el.rbOut.textContent = r.error ? `${r.output}\n${r.error}` : (r.output || '(אין פלט)');
  openResults();       // בפעם הראשונה בלבד — הרצועה נפרשת ל-196
  showTab('out');
  if (isCollapsed()) markFresh(true);   // התלמיד קיפל. מסמנים, לא פותחים
  else openOnce();     // אחרי showTab — הפאנל הנמדד חייב להיות הגלוי
});

// ══ בדיקות ════════════════════════════════════════════════════════════

el.btnTests.addEventListener('click', () => {
  const r = execute(true);
  el.rbOut.textContent = r.error ? `${r.output}\n${r.error}` : (r.output || '(אין פלט)');
  openResults();

  if (r.error) {
    el.rbTests.innerHTML =
      `<div class="tr pend"><span class="mark">■</span>
         <span class="label">הקוד לא רץ, ולכן אין מה לבדוק עדיין.
           <span class="why">תסתכל בטאב "פלט" — השגיאה שם.</span>
         </span></div>`;
    el.testsCount.textContent = '—';
    showTab('tests');
    if (isCollapsed()) markFresh(true);
    else openOnce();
    return;
  }

  const pass = r.tests.filter((t) => t.ok).length;
  el.testsCount.textContent = `${pass}/${r.tests.length}`;
  el.rbTests.innerHTML = r.tests.map((t) => `
    <div class="tr ${t.ok ? 'pass' : 'pend'}">
      <span class="mark">${t.ok ? '✓' : '■'}</span>
      <span class="label">${esc(t.label)}${t.ok ? '' : `<span class="why">${esc(t.why)}</span>`}</span>
    </div>`).join('');

  showTab('tests');
  if (isCollapsed()) markFresh(true);
  else openOnce();
});

// ══ הגשה ══════════════════════════════════════════════════════════════
//
// ⚠️ **ההגשה אינה מציגה ציון, כי אין ציון עדיין.** הטסטים הנסתרים
//    קובעים אותו, והם לא כאן ולא בשרת — הם רצים אצל המורה אחרי
//    השיעור, עם tools/run_week.py על ההגשות מהגיליון. ‏SPEC §7:
//    הטסטים קובעים, לא המודל. שרת שמריץ קוד של תלמידים הוא בעיה
//    בפני עצמה, ולא פותרים אותה בשני ימים.

el.btnSubmit.addEventListener('click', async () => {
  const r = execute(true);
  if (r.error) {
    alert('הקוד לא רץ, ולכן אי אפשר להגיש.\nתקן את השגיאה ונסה שוב.');
    document.querySelector('[data-rtab="out"]').click();
    return;
  }
  const pass = r.tests.filter((t) => t.ok).length;
  if (!confirm(`להגיש? ${pass} מתוך ${r.tests.length} בדיקות גלויות עוברות.\n` +
               'אפשר להגיש שוב עד סוף השיעור.')) return;

  el.btnSubmit.disabled = true;
  el.btnSubmit.textContent = 'מגיש…';
  try {
    const res = await api.submit(WEEK.week, el.code.value, pass, r.tests.length,
                                 extensionState === 'accepted');
    dirty = false;
    // ⚠️ **"קיבלתי. תודה." מגיע מהשרת ולא מכאן.** הוא נרשם גם ביומן
    //    השיחה, כדי שאלעד יראה אותו כשהוא ממשיך את השיחה.
    (res.eladSaid && res.eladSaid.length ? res.eladSaid : ['קיבלתי. תודה.'])
      .forEach((t) => say(t));
    // ⚠️ **רגע 2 מתוך 3 שבהם החלון נפתח מעצמו.** השרת שלח "אתה כאן?"
    //    כי הוא עומד להציע הרחבה. בעיגול סגור השאלה הזאת מתה בפינה.
    if (res.eladSaid && res.eladSaid.length > 1) openElad();
    showWallet(res.wallet);
    if (res.promotion) showPromotion(res.promotion);
    el.btnSubmit.textContent = 'הוגש ✓';
    setTimeout(() => { el.btnSubmit.textContent = 'הגשה'; el.btnSubmit.disabled = false; }, 4000);
  } catch (err) {
    el.btnSubmit.disabled = false;
    el.btnSubmit.textContent = 'הגשה';
    // ⚠️ **ההגשה כבר בתור** — api.submit מכניס אותה לשם לפני שהוא זורק.
    //    ההודעה הישנה ("קרא למורה") שלחה תלמיד לחכות למורה על משהו
    //    שייפתר לבד, ובינתיים הוא היה לוחץ הגשה שוב ושוב.
    alert('ההגשה לא נשלחה כרגע: ' + err.message +
          '\n\nהיא שמורה ותישלח מאליה כשהחיבור יחזור.\n' +
          'הקוד שלך שמור במחשב. אפשר להמשיך לעבוד.');
  }
});

// ══ מצב חיבור ═════════════════════════════════════════════════════════
// באנר, לא מודאל. התלמיד ממשיך לעבוד — הקוד נשמר מקומית בכל מקרה.

const banner = document.createElement('div');
banner.className = 'offline';
banner.hidden = true;
banner.textContent = 'אין חיבור לשרת. העבודה נשמרת במחשב הזה בלבד — קרא למורה.';
document.body.prepend(banner);
// ⚠️ **החיבור שחזר הוא הרגע לשלוח את התור.** בלי זה הגשה תקועה הייתה
//    מחכה לטעינה הבאה, כלומר בדרך כלל לשיעור הבא.
onHealthChange((h) => {
  banner.hidden = h.online;
  // שרת שהוחלף אינו "אין חיבור": שם הפעולה היא רענון, וכאן היא המתנה.
  banner.textContent = h.lastError === 'gone'
    ? 'כתובת השרת התחלפה. רענן את הדף — ‏Ctrl+F5. העבודה שלך שמורה.'
    : 'אין חיבור לשרת. העבודה נשמרת במחשב הזה בלבד — קרא למורה.';
  if (h.online) flushQueue().then(showPending);
});

// ══ מה ממתין לשליחה ═══════════════════════════════════════════════════
//
// מוצג ליד "נשמר אוטומטית". התלמיד צריך לדעת שיש משהו שטרם הגיע —
// בלי זה "הגשתי" ו"ההגשה הגיעה" הם אותו מסך בדיוק.
function showPending() {
  const n = pending();
  if (n) el.saved.textContent = `${n} ממתינים לשליחה`;
}

// בטעינה: מה שנתקע בשיעור הקודם נשלח עכשיו, לפני כל דבר אחר.
flushQueue().then((sent) => {
  if (sent) say(`נשלחו ${sent} דברים שנתקעו קודם. הכול אצלי.`);
  showPending();
});

// ══ מד הפריסה ═════════════════════════════════════════════════════════
// כלי פיתוח. קיים כדי לבדוק טענה אחת מ-layout.md §2: "20 שורות קוד".

function probe() {
  if (!DEBUG) return;
  const wrap = document.querySelector('.code-wrap');
  const lh = parseFloat(getComputedStyle(el.code).lineHeight);
  const pad = parseFloat(getComputedStyle(el.code).paddingTop)
            + parseFloat(getComputedStyle(el.code).paddingBottom);
  const lines = (wrap.clientHeight - pad) / lh;

  el.probe.hidden = false;
  el.probe.textContent = [
    `viewport   ${innerWidth}×${innerHeight}`,
    `elad ${document.querySelector('.elad').offsetWidth}  ` +
    `editor ${document.querySelector('.editor-col').offsetWidth}  ` +
    `task ${document.querySelector('.task').offsetWidth}`,
    `editor blk ${document.querySelector('.editor').offsetHeight}` +
    `  code ${wrap.clientHeight}  results ${el.results.offsetHeight}`,
    `line-height ${lh}  →  ${lines.toFixed(1)} lines visible`,
  ].join('\n');
}

addEventListener('resize', probe);
probe();
boot();
