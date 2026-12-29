// ══════════════════════════════════════════════════════════════════════
//  פאנל המורה
//
//  ⛔ **אסימון המורה ב-sessionStorage בלבד.** סגירת הלשונית מנתקת.
//     ב-localStorage הוא היה שורד במחשב הכיתה שמונה שעות, וכל מי שיושב
//     אחריו היה רואה תמלולי שיחות של תלמידים.
//
//  ⚠️ הדף משתמש ב-call מ-api.js ולא ב-api, כי אלה פעולות מורה.
//     ‏api.js כבר יודע לטפל בכתובת שהתחלפה ובשרת איטי.
// ══════════════════════════════════════════════════════════════════════

import { call } from './api.js';
import { WEEKS, DEFAULT_WEEK } from './content.js';

const TOKEN_KEY = 'fintech:admin';
const $ = (id) => document.getElementById(id);

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const token = {
  get() { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set(v) { try { v ? sessionStorage.setItem(TOKEN_KEY, v) : sessionStorage.removeItem(TOKEN_KEY); } catch { /* חסום */ } },
};

// ⛔ **הבחינות אינן ב-WEEKS, ולכן הן חייבות להופיע כאן במפורש.**
//    ‏WEEKS נארז מ-content.js ומכיל שבועות לימוד בלבד; שבועות 98 ו-99
//    חיים בשרת (ExamActions.gs · EXAM_WEEKS). בלי הרשימה הזאת הבחינה
//    פשוט לא מופיעה בבורר, והדרך היחידה לפתוח אותה היא מהגיליון.
//
// ⚠️ **המספרים כאן חייבים להתאים ל-EXAM_WEEKS בשרת.** שינוי בצד אחד
//    בלי השני ישלח את הכיתה לשבוע שאינו קיים.
const EXAM_WEEKS = {
  98: { title: 'בחינת הכנה · תרגול', note: 'תרגול. אינה מעלה דרגה.' },
  99: { title: 'בחינה מסכמת · פרקים 1–7', note: 'ציון מעל 90 מעלה דרגה.' },
};

const isExamWeek = (n) => Object.hasOwn(EXAM_WEEKS, Number(n));

let DATA = null;          // תשובת adminData האחרונה

// ⚠️ **השבוע שאני מסתכל עליו, ולא השבוע שהכיתה עובדת עליו.** בלי זה
//    כל רענון החזיר את הטבלה לשבוע הפעיל, ואי אפשר היה לבדוק מה הגישו
//    בשבוע שעבר. ‏0 = לכל תלמיד השבוע שלו, כולל חריגות אישיות.
let viewWeek = 0;

// ══ כניסה ═════════════════════════════════════════════════════════════

$('gate-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('gate-err').textContent = '';
  $('gate-go').disabled = true;
  $('gate-go').textContent = 'בודק…';
  try {
    const res = await call('adminLogin', { password: $('pass').value });
    token.set(res.token);
    $('pass').value = '';
    await enterPanel();
  } catch (err) {
    $('gate-err').textContent = err.message;
  } finally {
    $('gate-go').disabled = false;
    $('gate-go').textContent = 'כניסה';
  }
});

// ⚠️ **יציאה חוזרת לדלת, לא לשער של הפאנל.** ‏location.reload() השאיר
//    את המורה על teacher.html מול טופס הסיסמה, בלי שום קישור למסך
//    הכניסה — והדרך היחידה חזרה לכניסת תלמיד הייתה להקליד את הכתובת
//    מחדש. קרה בכיתה על מחשב שהמורה פתח ואז מסר לתלמיד.
//
// ⚠️ **‏switch=1 ולא login.html לבדו.** בלי הפרמטר, מחשב שיש עליו
//    אסימון תלמיד קופץ מ-login.html ישר למסך העבודה שלו (login.js §23),
//    והמורה שוב לא מגיע לטופס. הניתוק עולה לתלמיד כניסה חוזרת בלבד:
//    הטיוטה שלו ב-localStorage לפי מזהה ושבוע, ו-session.clear() לא נוגע בה.
$('btn-out').addEventListener('click', () => {
  token.set(null);
  location.replace('login.html?switch=1');
});

async function enterPanel() {
  $('gate').classList.add('hide');
  $('panel').classList.remove('hide');
  $('btn-out').classList.remove('hide');
  await loadData();
}

// ══ נתוני הכיתה ═══════════════════════════════════════════════════════

async function loadData() {
  $('list').innerHTML = '<p class="muted">טוען…</p>';
  try {
    DATA = await call('adminData', { token: token.get(), week: viewWeek });
  } catch (err) {
    // אסימון שפג — חזרה לשער, ולא מסך ריק בלי הסבר
    if (/אסימון|פג תוקף/.test(err.message)) {
      token.set(null);
      location.reload();
      return;
    }
    $('list').innerHTML = `<p class="err">${esc(err.message)}</p>`;
    return;
  }
  $('whoami').textContent = `${DATA.students.length} תלמידים`;
  fillWeekSelect(DATA.activeWeek);
  fillViewSelect();
  renderList();
}

/** בורר הצפייה. ⚠️ נבנה פעם אחת — בנייה מחדש הייתה מאפסת את הבחירה. */
function fillViewSelect() {
  const sel = $('view-select');
  if (sel.options.length) {
    sel.value = String(viewWeek);
    return;
  }
  const any = document.createElement('option');
  any.value = '0';
  any.textContent = 'השבוע של כל תלמיד';
  sel.append(any);
  Object.keys(WEEKS).map(Number).sort((a, b) => a - b).forEach((n) => {
    const o = document.createElement('option');
    o.value = String(n);
    o.textContent = `שבוע ${n} · ${WEEKS[n].title}`;
    sel.append(o);
  });
  // ⚠️ **גם הבחינות, אחרת אי אפשר לראות מי הגיש.** ‏doAdminData מסנן
  //    הגשות לפי מספר השבוע, והבחינה כותבת שורה ל-submissions עם 98/99.
  const group = document.createElement('optgroup');
  group.label = '— בחינות —';
  Object.keys(EXAM_WEEKS).map(Number).sort((a, b) => a - b).forEach((n) => {
    const o = document.createElement('option');
    o.value = String(n);
    o.textContent = EXAM_WEEKS[n].title;
    group.append(o);
  });
  sel.append(group);

  sel.value = String(viewWeek);
  sel.addEventListener('change', () => {
    viewWeek = Number(sel.value) || 0;
    loadData();
  });
}

function fillWeekSelect(active) {
  const sel = $('week-select');
  sel.innerHTML = '';
  Object.keys(WEEKS).map(Number).sort((a, b) => a - b).forEach((n) => {
    const o = document.createElement('option');
    o.value = String(n);
    o.textContent = `שבוע ${n} · ${WEEKS[n].title}`;
    if (n === Number(active)) o.selected = true;
    sel.append(o);
  });

  // ⚠️ **בקבוצה נפרדת בתחתית הרשימה.** בחינה אינה שבוע לימוד, ופתיחה
  //    שלה בטעות היא בחינה שכל הכיתה רואה. הפרדה ויזואלית היא מה
  //    שמונע גלילה מהירה שנוחתת על 99.
  const group = document.createElement('optgroup');
  group.label = '— בחינות —';
  Object.keys(EXAM_WEEKS).map(Number).sort((a, b) => a - b).forEach((n) => {
    const o = document.createElement('option');
    o.value = String(n);
    o.textContent = EXAM_WEEKS[n].title;
    if (n === Number(active)) o.selected = true;
    group.append(o);
  });
  sel.append(group);

  if (!WEEKS[active] && !isExamWeek(active)) {
    const o = document.createElement('option');
    o.value = String(active);
    o.textContent = `שבוע ${active} · לא ארוז באפליקציה`;
    o.selected = true;
    sel.prepend(o);
  }
  // ⚠️ **‏onchange ולא addEventListener.** ‏fillWeekSelect נקרא בכל
  //    רענון נתונים; הוספה הייתה צוברת מאזין חדש בכל פעם.
  sel.onchange = paintWeekNote;
  paintWeekNote();
}

/** מה ייפתח, במילים. נקרא גם בשינוי הבורר וגם בטעינה. */
function paintWeekNote() {
  const n = Number($('week-select').value);
  const btn = $('btn-week');
  const exam = EXAM_WEEKS[n];
  btn.textContent = exam ? 'פתח בחינה לכיתה' : 'פתח שבוע לכיתה';
  btn.classList.toggle('danger', !!exam);
  $('week-msg').textContent = exam ? `${exam.title} · ${exam.note}` : '';
}

$('btn-week').addEventListener('click', async () => {
  const n = Number($('week-select').value);
  const open = DATA.students.filter((s) => !s.override).length;
  const exam = EXAM_WEEKS[n];

  // ⛔ **אישור אחר לבחינה, ובכוונה.** "לפתוח את שבוע 99?" לא אומר
  //    למורה שכל הכיתה עומדת להיכנס לבחינה ברענון הבא.
  const ask = exam
    ? `לפתוח את ${exam.title} ל-${open} תלמידים?\n\n` +
      'כל תלמיד שייכנס מעכשיו יגיע ישר לבחינה, ' +
      'ומי שהמסך שלו פתוח יעבור אליה ברענון הבא.\n\n' +
      'מי שיש לו שבוע אישי יישאר בשבוע שלו.\n' +
      'לסגירה — פתח כאן שוב שבוע לימוד.'
    : `לפתוח את שבוע ${n} ל-${open} תלמידים?\n\n` +
      'מי שהמסך שלו פתוח יעבור אליו ברענון הבא. ' +
      'העבודה על השבוע הקודם נשמרת.';
  if (!confirm(ask)) return;

  $('btn-week').disabled = true;
  try {
    await call('adminSetWeek', { token: token.get(), week: n });
    $('week-msg').textContent = exam
      ? `🔓 ${exam.title} פתוחה.`
      : `שבוע ${n} פתוח.`;
    await loadData();
  } catch (err) {
    $('week-msg').textContent = err.message;
  } finally {
    $('btn-week').disabled = false;
  }
});

$('btn-reload').addEventListener('click', loadData);
$('btn-export').addEventListener('click', exportTable);
$('btn-export-code').addEventListener('click', exportSubmissions);

/**
 * ייצוא ההגשות עצמן — קוד מלא לכל תלמיד, לקובץ אחד.
 * ⚠️ מושך כרטיס תלמיד אחד-אחד, כי הטבלה אינה נושאת קוד. בכיתה של 22
 *    זה כמה שניות, והכפתור ננעל בינתיים כדי שלא יילחץ פעמיים.
 */
async function exportSubmissions() {
  const btn = $('btn-export-code');
  btn.disabled = true;
  const original = btn.textContent;
  const rows = [['שם', 'שבוע', 'מועד ההגשה', 'בדיקות גלויות', 'מתוך', 'הקוד']];
  try {
    let done = 0;
    for (const s of DATA.students) {
      btn.textContent = `אוסף… ${++done}/${DATA.students.length}`;
      const d = await call('adminStudent', { token: token.get(), id: s.id });
      d.submissions.forEach((sub) => {
        rows.push([d.name, sub.week, sub.ts, sub.pass, sub.total, sub.code]);
      });
    }
    download(`הגשות-שבוע-${DATA.activeWeek}.csv`, toCsv(rows));
  } catch (err) {
    alert('הייצוא נעצר: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

// ══ טבלת הכיתה ════════════════════════════════════════════════════════
//
// ⚠️ **"לא הגיש" אינו "תקוע".** תלמיד יכול לעבוד בשקט חצי שיעור ולהגיש
//    בסוף. מה שבאמת מסמן קושי הוא הרבה שאלות לאלעד בלי הגשה, ולכן
//    עמודת השיחות יושבת ליד עמודת ההגשות ולא בסוף.

// ⚠️ **עמודה אחת = שאלה אחת.** הגרסה הקודמת שמה ארבעה מספרים זה לצד
//    זה — 2, ‏3/3, ‏7 — ואי אפשר היה לדעת מה כל אחד מהם. עכשיו כל תא
//    נושא את היחידה שלו במילים, ומספר בלי הקשר לא מופיע.

function stateCell(s) {
  if (!s.startedOnboarding) return '<span class="pill dim">לא נכנס</span>';
  if (!s.onboarded) return '<span class="pill warn">בשיחת קליטה</span>';
  if (s.grade) {
    const cls = s.grade === 'הושלם' ? 'ok'
              : (s.grade === 'לא הגיש' ? 'dim'
              : (s.grade === 'הקוד קרס' ? 'bad' : 'warn'));
    return `<span class="pill ${cls}">${esc(s.grade)}</span>`;
  }
  if (!s.submissions) return '<span class="pill dim">טרם הגיש</span>';
  return '<span class="pill warn">הוגש · טרם נבדק</span>';
}

/** הגשה: מתי, וכמה פעמים — במילים, לא כמספר ערום. */
function submitCell(s) {
  if (!s.submissions) return '<span class="muted">לא הגיש</span>';
  const when = String(s.lastSubmit || '').replace(/:\d\d$/, '');
  const again = s.submissions > 1 ? `<br><span class="muted">הגיש ${s.submissions} פעמים</span>` : '';
  return `${esc(when)}${again}`;
}

/** ציון: מה שחושב, ומה שעוד חסר כדי להשלים אותו. */
function scoreCell(s) {
  if (s.score === null || s.score === undefined) {
    return '<span class="muted">—</span>';
  }
  const rubric = s.rubric === null
    ? '<br><span class="muted">בלי איכות קוד</span>' : '';
  return `<b class="num">${s.score + (s.rubric || 0)}</b>
          <span class="muted">מתוך 800</span>${rubric}`;
}

function testsCell(s) {
  if (s.hiddenTotal) {
    return `עברו <b class="num">${s.hiddenPass}</b> מתוך
            <span class="num">${s.hiddenTotal}</span>
            <br><span class="muted">בדיקות נסתרות</span>`;
  }
  if (s.visibleTotal) {
    return `עברו <b class="num">${s.visiblePass}</b> מתוך
            <span class="num">${s.visibleTotal}</span>
            <br><span class="muted">גלויות בלבד</span>`;
  }
  return '<span class="muted">—</span>';
}

function renderList() {
  // ⚠️ **שני תלמידים בשם "רועי" הם שתי שורות זהות.** נצפה בפועל: אי
  //    אפשר היה לדעת איזו שורה של מי. כשהשם חוזר, מוצג לצידו המזהה
  //    מגיליון ה-roster — **לא קוד הכניסה**, שאינו מוצג כאן לעולם.
  const seen = {};
  DATA.students.forEach((s) => {
    const key = String(s.name || '').trim();
    seen[key] = (seen[key] || 0) + 1;
  });
  const twin = (s) => (seen[String(s.name || '').trim()] > 1
    ? ` <span class="pill dim" title="מזהה בגיליון">${esc(s.id)}</span>` : '');

  const rows = DATA.students.map((s) => `
    <tr class="row" data-id="${esc(s.id)}">
      <td><b>${esc(s.name)}</b>${twin(s)}${s.override ? ` <span class="pill dim">שבוע ${s.override}</span>` : ''}</td>
      <td>${submitCell(s)}</td>
      <td>${testsCell(s)}</td>
      <td>${scoreCell(s)}</td>
      <td>${s.talked ? `${s.talked} <span class="muted">שאלות</span>` : '<span class="muted">—</span>'}</td>
      <td>${stateCell(s)}</td>
    </tr>`).join('');

  $('list').innerHTML = `
    <table>
      <tr><th>תלמיד</th><th>הגשה אחרונה</th><th>בדיקות</th><th>ציון</th>
          <th>פנה לאלעד</th><th>מצב</th></tr>
      ${rows}
    </table>
    <p class="muted" style="margin-top:10px">
      ${viewWeek
        ? `הטבלה מציגה את <b>שבוע ${viewWeek}</b> לכל התלמידים.`
        : 'הטבלה מציגה לכל תלמיד את השבוע שהוא עובד עליו.'}
      הציון והבדיקות הנסתרות מגיעים מלשונית <b>grades</b> בגיליון, שאליה
      מדביקים את <span class="num">week-NN-grades.csv</span> שמייצר
      ‏tools/grade_week.py. בלעדיה מוצגות הבדיקות הגלויות בלבד, ואין ציון.
    </p>`;

  $('list').querySelectorAll('tr.row').forEach((tr) => {
    tr.addEventListener('click', () => openStudent(tr.dataset.id));
  });
}

// ══ ייצוא ═════════════════════════════════════════════════════════════
//
// ⚠️ **‏utf-8-sig.** אקסל בעברית פותח CSV בלי BOM כג'יבריש, והמורה
//    חושב שהקובץ נשבר. שלושת הבתים האלה הם ההבדל.

function toCsv(rows) {
  return rows.map((r) => r.map((c) => {
    const s = String(c ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\r\n');
}

function download(name, text) {
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function exportTable() {
  const head = ['מזהה', 'שם', 'שבוע', 'הגשות', 'הגשה אחרונה',
                'בדיקות נסתרות', 'מתוך', 'בדיקות גלויות', 'מתוך',
                'ציון ללא איכות קוד', 'איכות קוד', 'ציון כולל',
                'שאלות לאלעד', 'מצב', 'הערה'];
  const rows = DATA.students.map((s) => [
    s.id, s.name, viewWeek || s.override || DATA.activeWeek, s.submissions, s.lastSubmit,
    s.hiddenPass ?? '', s.hiddenTotal ?? '',
    s.visiblePass ?? '', s.visibleTotal ?? '',
    s.score ?? '', s.rubric ?? '',
    s.score === null || s.score === undefined ? '' : s.score + (s.rubric || 0),
    s.talked, s.grade || stateText(s), s.gradeNote || '',
  ]);
  download(`כיתה-שבוע-${viewWeek || DATA.activeWeek}.csv`, toCsv([head, ...rows]));
}

function stateText(s) {
  if (!s.startedOnboarding) return 'לא נכנס';
  if (!s.onboarded) return 'בשיחת קליטה';
  if (!s.submissions) return 'טרם הגיש';
  return 'הוגש · טרם נבדק';
}

// ══ כרטיס תלמיד ═══════════════════════════════════════════════════════

async function openStudent(id) {
  $('detail').innerHTML = '<div class="card"><p class="muted">טוען…</p></div>';
  $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
  let d;
  try {
    d = await call('adminStudent', { token: token.get(), id });
  } catch (err) {
    $('detail').innerHTML = `<div class="card"><p class="err">${esc(err.message)}</p></div>`;
    return;
  }

  const subs = d.submissions.slice().reverse().map((s) => `
    <h3>הגשה · שבוע ${s.week} · ${esc(s.ts)} · גלויות ${s.pass}/${s.total}</h3>
    <pre>${esc(s.code)}</pre>`).join('') ||
    '<h3>הגשות</h3><p class="muted">אין הגשות.</p>';

  const turns = (list) => list.map((t) => {
    const elad = t.role === 'elad';
    return `<div class="turn ${elad ? 'elad' : ''}">
      <span class="who">${elad ? 'אלעד' : esc(d.name)}</span>
      <span class="bubble">${esc(t.text)}</span></div>`;
  }).join('');

  const baseline = d.baseline.length ? `
    <h3>שש שאלות הבסיס</h3>
    <table>
      <tr><th>שאלה</th><th>התשובה שנתן</th><th>נכונה</th></tr>
      ${d.baseline.map((b) => `<tr><td class="num">${esc(b.q)}</td>
        <td>${esc(b.answer)}</td>
        <td>${b.matched === 'yes' ? '<span class="pill ok">כן</span>'
                                  : '<span class="pill dim">לא</span>'}</td></tr>`).join('')}
    </table>` : '';

  $('detail').innerHTML = `
    <div class="card">
      <h2>${esc(d.name)} <span class="pill dim" title="מזהה בגיליון">${esc(d.id)}</span></h2>
      <p class="muted">רואה כרגע שבוע ${d.week}${d.override ? ' (חריגה אישית)' : ''}
        · ${d.submissions.length} הגשות · ${d.chat.filter((t) => t.role === 'student').length} שאלות לאלעד</p>

      <h3>שבוע אישי</h3>
      <p class="muted">חריגה למי שנעדר ונשאר מאחור, או למי שרץ קדימה.
         ריק מחזיר אותו לשבוע של הכיתה.</p>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <input type="text" id="ov-week" style="width:120px"
               placeholder="מספר שבוע" value="${d.override || ''}">
        <button type="button" id="ov-save">שמור</button>
        <span class="muted" id="ov-msg"></span>
      </div>

      ${subs}

      <h3>השיחה עם אלעד</h3>
      ${d.chat.length ? turns(d.chat) : '<p class="muted">לא פנה לאלעד.</p>'}

      <h3>שיחת הקליטה</h3>
      ${d.intake.length ? turns(d.intake) : '<p class="muted">לא התחיל שיחת קליטה.</p>'}

      ${baseline}
    </div>`;

  $('ov-save').addEventListener('click', async () => {
    const raw = $('ov-week').value.trim();
    $('ov-save').disabled = true;
    try {
      await call('adminSetStudentWeek', { token: token.get(), id, week: Number(raw) || 0 });
      $('ov-msg').textContent = raw ? `שבוע ${raw} נקבע לתלמיד זה.` : 'החריגה בוטלה.';
      await loadData();
    } catch (err) {
      $('ov-msg').textContent = err.message;
    } finally {
      $('ov-save').disabled = false;
    }
  });
}

// ══ עלייה ═════════════════════════════════════════════════════════════

if (token.get()) {
  enterPanel();
} else {
  $('pass').focus();
}

// ‏DEFAULT_WEEK מיובא כדי שכשל בטעינת השבועות ייראה כאן ולא בשקט
if (!WEEKS[DEFAULT_WEEK]) {
  $('week-msg').textContent = 'אזהרה: לא נטענו שבועות מ-content.js';
}
