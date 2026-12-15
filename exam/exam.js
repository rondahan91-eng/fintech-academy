// ══════════════════════════════════════════════════════════════════════
//  הבחינות · הלקוח
//
//  ⛔ **אין כאן שאלות ואין כאן תשובות נכונות.** הקובץ הזה מוגש
//     מ-GitHub Pages ציבורי. השאלות מגיעות מ-examQuestions אחרי
//     הזדהות וכשהבחינה פתוחה; המחוון נשאר בשרת ולא נשלח בשום שלב.
//
//  ⛔ **אין כאן כניסה ואין כאן כתובת שרת.** התלמיד כבר נכנס למערכת
//     הקורס, והבחינה היא שבוע כמו כל שבוע: אותו אסימון, אותה כתובת,
//     אותו api.js. **הייתה כאן כניסה נפרדת וכתובת שנייה, והן הוסרו** —
//     שתי כתובות הן שתי הזדמנויות לפרוס אחת ולשכוח את השנייה.
//
//  ⚠️ **העבודה של התלמיד לא נאבדת.** שלוש שכבות, בכוונה:
//     1. ‏localStorage בכל הקשה — שורדת רענון, קריסת דפדפן, הפסקת חשמל.
//     2. טיוטה בשרת כל כמה שניות — שורדת החלפת מחשב.
//     3. שמירה אחרונה ב-pagehide עם keepalive — שורדת סגירת לשונית.
//     במעבדה כל השלושה קרו בשיעור אחד או אחר.
// ══════════════════════════════════════════════════════════════════════

import { call, session, machineId, beacon } from '../app/api.js';

// §16.2 — הכניסה אינה תפריט, היא המשך. בלי אסימון אין בחינה.
if (!session.token) location.replace('../app/login.html');

// ══ מצב ═══════════════════════════════════════════════════════════════

const S = {
  token: session.token,
  student: session.student,
  exam: null,
  answers: {},          // n -> אינדקס אפשרות (חלק א') או טקסט (חלק ב')
  dirty: false,
  saving: false,
  failed: false,
  submitting: false,
};

const el = (id) => document.getElementById(id);
const LETTERS = ['א', 'ב', 'ג', 'ד'];

function show(name) {
  ['wait', 'exam', 'done'].forEach((v) => {
    el('view-' + v).hidden = v !== name;
  });
}

// ══ מראה מקומי ════════════════════════════════════════════════════════
//
// ⚠️ **זו השכבה שעובדת בלי רשת.** אם המחשב נפל לפני ששמירה אחת
//    הגיעה לשרת, זה כל מה שנשאר מהבחינה.

const localKey = () => 'exam:answers:' + (S.student ? S.student.id : 'anon');

function mirror() {
  try { localStorage.setItem(localKey(), JSON.stringify(S.answers)); }
  catch { /* אחסון חסום. השרת הוא הגיבוי */ }
}

function readMirror() {
  try { return JSON.parse(localStorage.getItem(localKey()) || '{}'); }
  catch { return {}; }
}

/**
 * ⚠️ **מיזוג ולא בחירה, וזה הכלל שלא יכול לאבד תשובה.** השרת הוא
 *    המקור; מקומי ממלא **רק** שאלות שבשרת ריקות. כל כלל אחר — "המקומי
 *    גובר", "העדכני גובר" — יכול לדרוס תשובה טובה בריקה.
 */
function merge(serverAnswers) {
  const out = { ...(serverAnswers || {}) };
  const local = readMirror();
  Object.keys(local).forEach((k) => {
    const have = out[k];
    const empty = have === undefined || have === null || have === '';
    if (empty && local[k] !== '' && local[k] !== undefined) out[k] = local[k];
  });
  return out;
}

// ══ פתיחה ═════════════════════════════════════════════════════════════

el('wait-retry').addEventListener('click', async () => {
  const b = el('wait-retry');
  b.disabled = true;
  b.textContent = 'בודק…';
  el('wait-err').textContent = '';
  try {
    await openExam();
  } catch (err) {
    el('wait-err').textContent = err.message;
  } finally {
    b.disabled = false;
    b.textContent = 'בדוק שוב';
  }
});

/**
 * ⚠️ **"הוגשה" אינה שגיאה אלא מצב.** אותה כתובת משמשת שלוש פעמים:
 *    בזמן הבחינה, מיד אחריה ("הוגש, ממתין לבדיקה"), ואחרי שהמורה
 *    בדק — ואז היא מסך המשוב עם הציון והטעויות.
 */
async function openExam() {
  const r = await call('examQuestions', { token: S.token, machine: machineId() });

  if (r.submitted) {
    paintDone(r);
    show('done');
    window.scrollTo(0, 0);
    return;
  }
  S.exam = r.exam;
  S.answers = merge({ ...r.answers, ...S.answers });
  mirror();
  render();
  show('exam');
  window.scrollTo(0, 0);
  startAutosave();
}

/**
 * ⚠️ **ההמתנה היא השגיאה "הבחינה אינה פתוחה", ולא מסך נפרד.** המורה
 *    פותח את הבחינה כמו שבוע, ועד אז תלמיד שהגיע לכתובת הזאת ישירות
 *    רואה "עוד לא נפתחה" עם כפתור בדיקה — ולא דף ריק.
 */
async function boot() {
  el('wait-who').textContent = S.student ? S.student.name : '';
  try {
    await openExam();
  } catch (err) {
    el('wait-err').textContent =
      /אינה פתוחה/.test(err.message) ? '' : err.message;
    show('wait');
  }
}

// ══ הציור ═════════════════════════════════════════════════════════════

function render() {
  el('t-title').textContent = S.exam.title;
  el('t-name').textContent = S.student ? S.student.name : '';
  drawTrack();
  // ⚠️ **פותח בשאלה הראשונה שעוד אין עליה תשובה.** תלמיד שהמחשב שלו
  //    נפל אחרי שמונה שאלות חוזר למקום שבו היה, לא להתחלה.
  const first = S.exam.questions.findIndex((q) => S.answers[q.n] === undefined);
  goTo(first < 0 ? 0 : first, false);
}

function node(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.appendChild(document.createTextNode(text));
  return n;
}

function intro() {
  const mcq = S.exam.questions.filter((q) => q.options && q.options.length).length;
  const open = S.exam.questions.length - mcq;
  const box = node('div', 'intro');
  box.appendChild(node('h1', null, S.exam.title));
  const ul = node('ul');
  [
    `חלק א' — ${mcq} שאלות אמריקאיות, תשובה אחת נכונה לכל שאלה.`,
    `חלק ב' — ${open} שאלות פתוחות. כתוב תשובה מלאה; גם דרך חשיבה נכונה מזכה.`,
    'התשובות נשמרות מעצמן כל הזמן. אפשר לדלג ולחזור.',
    'בסוף — לחץ "הגשה". אחרי ההגשה אי אפשר לשנות.',
  ].forEach((t) => ul.appendChild(node('li', null, t)));
  box.appendChild(ul);
  return box;
}

function partHead(part) {
  const h = node('div', 'part-head',
    part === 'a' ? "חלק א' · שאלות אמריקאיות" : "חלק ב' · שאלות פתוחות");
  h.appendChild(node('small', null,
    part === 'a' ? '  ·  סמן את התשובה הנכונה'
                 : '  ·  כתוב את התשובה בשדה'));
  return h;
}

function chapterHead(q) {
  const d = node('div', 'chapter');
  d.appendChild(node('span', 'n', String(q.chapter)));
  d.appendChild(node('span', 't', q.chapterTitle || ''));
  return d;
}

/**
 * שני סימוני המרקדאון שבאמת מופיעים בשאלות: `קוד` ו-**הדגשה**.
 *
 * ⚠️ **ההדגשה אינה קוסמטיקה כאן.** "מה **בדיוק** יודפס", "איזה ביטוי
 *    מחשב אותו **נכון**", "למה **לא** נכון" — ההדגשה היא מה שמבדיל
 *    בין השאלה הנשאלת לבין שאלה דומה לה. תלמיד שרואה כוכביות קורא
 *    שאלה אחרת.
 *
 * ⚠️ **נבנה ב-DOM ולא ב-innerHTML.** הטקסט נגזר מ-exam.md ועובר דרך
 *    השרת, ואין שום סיבה להעביר אותו דרך מפענח HTML בדרך למסך.
 *
 * ⚠️ **קוד קודם להדגשה, ולא להיפך.** בתוך `6000 * 0.035` יש כוכביות,
 *    ופיצול להדגשה ראשון היה בולע אותן ומשאיר ביטוי חשבוני שגוי על
 *    המסך — בשאלה ששואלת בדיוק על הביטוי הזה.
 */
function richText(target, text) {
  String(text).split(/(`[^`]+`)/).forEach((p) => {
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
      target.appendChild(node('code', null, p.slice(1, -1)));
      return;
    }
    if (!p) return;
    p.split(/(\*\*[^*]+\*\*)/).forEach((seg) => {
      if (!seg) return;
      if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
        target.appendChild(node('strong', null, seg.slice(2, -2)));
      } else {
        target.appendChild(document.createTextNode(seg));
      }
    });
  });
}

/**
 * שאלה אחת, בגודל המסך.
 *
 * ⛔ **הדף עצמו אינו נגלל, וזו דרישה ולא העדפה.** השאלה, האפשרויות
 *    ושדה התשובה נכנסים יחד למסך. רק גוף השאלה מקבל גלילה פנימית,
 *    כרשת ביטחון למסך נמוך במיוחד — **בלעדיה שאלה ארוכה על מחשב
 *    נייד ישן הייתה נחתכת בלי שאיש יראה שחסר משהו.**
 */
function question(q) {
  const mcq = !!(q.options && q.options.length);
  // ⛔ **‏div עם role=group ולא fieldset/legend.** ‏legend מצויר על קו
  //    המסגרת ולא בתוכה, ובכרטיס גמיש הוא נחת **מחוץ לכרטיס** —
  //    נמדד. הקיבוץ לקורא מסך נשמר דרך role ו-aria-labelledby, ורדיו
  //    עם אותו name ממילא מקובץ.
  const box = node('div', 'q' + (mcq ? '' : ' open'));
  box.id = 'q' + q.n;
  if (mcq) {
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-labelledby', 'qh' + q.n);
  }

  const head = node('div', 'q-head');
  head.id = 'qh' + q.n;
  head.appendChild(node('span', 'q-n', q.n + '.'));
  const t = node('span', 'q-text');
  richText(t, q.text);
  head.appendChild(t);
  box.appendChild(head);

  const meta = node('div', 'q-meta');
  meta.appendChild(node('span', 'chip',
    'פרק ' + q.chapter + (q.chapterTitle ? ' · ' + q.chapterTitle : '')));
  meta.appendChild(node('span', 'chip pts',
    q.points + (q.points === 1 ? ' נקודה' : ' נק\'')));
  meta.appendChild(node('span', 'chip kind',
    mcq ? "חלק א' · סמן תשובה אחת" : "חלק ב' · כתוב את התשובה"));
  box.appendChild(meta);

  if (q.code) box.appendChild(node('pre', null, q.code));

  if (mcq) {
    const opts = node('div', 'opts');
    q.options.forEach((text, i) => {
      const lab = node('label', 'opt');
      const inp = document.createElement('input');
      inp.type = 'radio';
      inp.name = 'q' + q.n;
      inp.value = String(i);
      if (S.answers[q.n] === i) { inp.checked = true; lab.classList.add('on'); }
      inp.addEventListener('change', () => {
        S.answers[q.n] = i;
        // ⚠️ ‏:has נתמך בכל דפדפן מודרני, והמחלקה היא רשת הביטחון:
        //    סימון שלא נצבע נראה כמו לחיצה שלא נקלטה.
        opts.querySelectorAll('.opt').forEach((o) => o.classList.remove('on'));
        lab.classList.add('on');
        touched(q.n);
      });
      lab.appendChild(inp);
      lab.appendChild(node('span', 'letter', LETTERS[i]));
      const tx = node('span', 'txt');
      richText(tx, text);
      lab.appendChild(tx);
      opts.appendChild(lab);
    });
    box.appendChild(opts);
  } else {
    // ⚠️ **השדה תופס את כל מה שנשאר, ולא גדל לפי התוכן.** בגלילה
    //    אין צורך; מה שצריך הוא שהתלמיד יראה מראש כמה מקום יש לו.
    const ta = document.createElement('textarea');
    ta.className = 'answer';
    ta.id = 'a' + q.n;
    ta.maxLength = 4000;      // אותה תקרה שהשרת אוכף
    ta.placeholder = 'התשובה שלך…';
    ta.setAttribute('aria-label', 'תשובה לשאלה ' + q.n);
    ta.value = typeof S.answers[q.n] === 'string' ? S.answers[q.n] : '';
    const count = node('div', 'count', '');
    const sync = () => {
      count.textContent = ta.value.length
        ? ta.value.length + ' תווים' : 'אפשר לכתוב קוד — העימוד נשמר';
    };
    ta.addEventListener('input', () => {
      S.answers[q.n] = ta.value;
      if (!ta.value.trim()) delete S.answers[q.n];
      sync();
      touched(q.n);
    });
    sync();
    box.appendChild(ta);
    box.appendChild(count);
  }

  return box;
}

// ══ מעבר בין שאלות ════════════════════════════════════════════════════
//
// ⛔ **אפשר לעבור בלי לענות, לכל כיוון ולכל שאלה.** אין כאן חסימה
//    ואין "חייב לענות כדי להמשיך": תלמיד שנתקע בשאלה 3 וחוסם אותו
//    שם מאבד גם את 12 השאלות שהוא כן יודע.

function goTo(i, focus) {
  if (!S.exam) return;
  S.i = Math.max(0, Math.min(S.exam.questions.length - 1, i));
  const q = S.exam.questions[S.i];

  const stage = el('stage');
  stage.textContent = '';
  const card = question(q);
  stage.appendChild(card);

  el('nav-prev').disabled = S.i === 0;
  const last = S.i === S.exam.questions.length - 1;
  el('nav-next').hidden = last;
  el('nav-submit').hidden = !last;
  el('t-pos').textContent = (S.i + 1) + ' / ' + S.exam.questions.length;

  paintTrack();
  if (focus !== false) {
    const first = card.querySelector('textarea, input[type=radio]');
    if (first) first.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}

/**
 * ציר ההתקדמות. כל שאלה היא נקודה שאפשר ללחוץ עליה.
 *
 * ⚠️ **שלושה מצבים ולא שניים**: נענתה, השאלה הנוכחית, ריקה. בלי
 *    סימון "איפה אני" הציר אומר לתלמיד כמה נשאר ולא איפה הוא עומד.
 */
function drawTrack() {
  const track = el('track');
  track.textContent = '';
  S.exam.questions.forEach((q, i) => {
    const b = node('button', 'tick' + (q.part === 'b' ? ' part-b' : ''),
      String(q.n));
    b.type = 'button';
    b.dataset.i = String(i);
    b.title = 'שאלה ' + q.n + ' · פרק ' + q.chapter;
    b.setAttribute('aria-label', 'מעבר לשאלה ' + q.n);
    b.addEventListener('click', () => goTo(i));
    track.appendChild(b);
  });
  paintTrack();
}

function paintTrack() {
  const qs = S.exam.questions;
  el('track').querySelectorAll('.tick').forEach((b) => {
    const i = Number(b.dataset.i);
    b.classList.toggle('done', S.answers[qs[i].n] !== undefined);
    b.classList.toggle('here', i === S.i);
    if (i === S.i) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  });
  const done = qs.filter((q) => S.answers[q.n] !== undefined).length;
  el('t-progress').textContent = done + ' / ' + qs.length;
  el('bar-fill').style.width = (done / qs.length * 100).toFixed(1) + '%';
}

function touched(n) {
  paintTrack();
  mirror();
  S.dirty = true;
  paintSave();
  scheduleSave();
}

// ══ שמירה ═════════════════════════════════════════════════════════════

let saveTimer = null, tickTimer = null;

function startAutosave() {
  // ⚠️ **גם פעימה קבועה, לא רק דחיית הקשות.** תלמיד שחושב חמש דקות
  //    על שאלה ואז המחשב נופל לא היה מאבד כלום — אבל תלמיד שכתב
  //    ולא נגע יותר במקלדת תלוי כולו בטיימר ההשהיה, ואם הוא נכשל
  //    פעם אחת אין מי שינסה שוב.
  if (!tickTimer) tickTimer = setInterval(() => { if (S.dirty) saveNow(); }, 25000);

  // ⚠️ ‏pagehide ולא beforeunload: ‏beforeunload לא נורה באופן אמין
  //    בנייד וב-Safari, ו-pagehide נורה גם כשהלשונית נזרקת מהזיכרון.
  window.addEventListener('pagehide', flushOnExit);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushOnExit();
  });
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 1800);
}

async function saveNow() {
  if (!S.token || S.saving || S.submitting || !S.dirty) return;
  S.saving = true;
  const snapshot = JSON.stringify(S.answers);
  paintSave();
  try {
    await call('examSave', { token: S.token, answers: S.answers,
                             machine: machineId() }, { timeout: 30000 });
    // ⚠️ **נמחק הדגל רק אם לא הוקלד משהו חדש בזמן השליחה.** אחרת
    //    ההקשה שנעשתה באמצע הבקשה הייתה נחשבת שמורה ולא נשלחת.
    if (JSON.stringify(S.answers) === snapshot) S.dirty = false;
    S.failed = false;
  } catch {
    S.failed = true;
    // ⚠️ dirty נשאר דלוק: הפעימה הבאה תנסה שוב מעצמה.
  } finally {
    S.saving = false;
    paintSave();
  }
}

function paintSave() {
  const s = el('t-save');
  s.className = 'tb save' + (S.failed ? ' failed' : S.dirty ? ' dirty' : '');
  s.textContent = S.saving ? 'שומר…'
    : S.failed ? 'השמירה לא עברה'
    : S.dirty ? 'לא נשמר'
    : 'נשמר';
  banner();
}

function banner() {
  let b = el('offline-bar');
  if (!S.failed) { if (b) b.remove(); return; }
  if (b) return;
  b = node('div', 'offline');
  b.id = 'offline-bar';
  const strong = node('b', null, 'השמירה לא עוברת לשרת. ');
  b.appendChild(strong);
  b.appendChild(document.createTextNode(
    'התשובות שמורות במחשב הזה ואנחנו ממשיכים לנסות. ' +
    'אל תסגור את הדף — קרא למורה.'));
  document.body.appendChild(b);
}

/**
 * ⚠️ **‏keepalive, אחרת הבקשה מבוטלת עם הדף.** ‏fetch רגיל נקטע,
 *    ו-sendBeacon לא יכול לקבוע Content-Type שנמנע מ-preflight.
 */
function flushOnExit() {
  if (!S.token || !S.dirty || S.submitting) return;
  beacon('examSave', { answers: S.answers, machine: machineId() });
}

// ══ הגשה ══════════════════════════════════════════════════════════════

async function doSubmit() {
  if (S.submitting) return;
  const missing = S.exam.questions.filter((q) => S.answers[q.n] === undefined);
  // ⚠️ **רשימה קצוצה.** תלמיד שלוחץ הגשה אחרי חמש שאלות קיבל קיר של
  //    ארבעים ואחד מספרים — נמדד — ולא קרא ממנו דבר. שתים-עשרה
  //    ראשונות ומניין לשאר אומרים את אותו הדבר ונקראים.
  const nums = missing.map((q) => q.n);
  const listed = nums.slice(0, 12).join(', ') +
                 (nums.length > 12 ? ` ועוד ${nums.length - 12}` : '');
  const warn = missing.length
    ? `לא ענית על ${missing.length} שאלות: ${listed}.\n\n` +
      'להגיש בכל זאת? אחרי ההגשה אי אפשר לשנות.'
    : 'להגיש את הבחינה? אחרי ההגשה אי אפשר לשנות תשובות.';
  if (!window.confirm(warn)) return;

  S.submitting = true;
  const buttons = ['submit-top', 'submit-side', 'submit-foot']
    .map(el).filter(Boolean);
  buttons.forEach((b) => { b.disabled = true; b.textContent = 'מגיש…'; });

  try {
    const r = await call('examSubmit', { token: S.token, answers: S.answers,
                                         machine: machineId() },
                         { timeout: 60000 });
    S.dirty = false;
    clearInterval(tickTimer);
    clearTimeout(saveTimer);
    try { localStorage.removeItem(localKey()); } catch { /* לא קריטי */ }

    paintDone(r);
    show('done');
    window.scrollTo(0, 0);
  } catch (err) {
    // ⚠️ **הכפתורים חוזרים לפעול.** הגשה שנכשלה היא הגשה שצריך
    //    לנסות שוב, לא מסך קפוא.
    S.submitting = false;
    buttons.forEach((b) => { b.disabled = false; });
    el('submit-top').textContent = 'הגשה';
    if (el('submit-side')) el('submit-side').textContent = 'הגשה';
    if (el('submit-foot')) el('submit-foot').textContent = 'הגשת הבחינה';
    window.alert('ההגשה לא עברה:\n\n' + err.message +
                 '\n\nהתשובות שמורות. נסה שוב, ואם זה חוזר — קרא למורה.');
  }
}

el('submit-top').addEventListener('click', doSubmit);
el('nav-submit').addEventListener('click', doSubmit);
el('nav-prev').addEventListener('click', () => goTo(S.i - 1));
el('nav-next').addEventListener('click', () => goTo(S.i + 1));

// ══ מסך הסיום ═════════════════════════════════════════════════════════
//
// ⛔ **אין ציון בהגשה, וזו הכרעה של המורה.** חלק ב' נבדק ביד, ולכן
//    בהגשה אין ציון אלא חצי ציון. התלמיד רואה "הוגש"; הציון והטעויות
//    נפתחים באותו מסך אחרי שהמורה סיים לבדוק.

function paintDone(r) {
  const name = S.student ? S.student.name : '';
  const res = r.results || null;

  el('done-detail').textContent = res
    ? `${name} · הציון פורסם`
    : r.submitted
      ? `${name} · הוגש ב-${r.submitted}`
      : `${name} · ענית על ${r.answered} מתוך ${r.questions} שאלות`;

  const box = el('done-score');
  box.textContent = '';
  box.hidden = !res;

  const rev = el('done-review');
  rev.textContent = '';
  rev.hidden = !res;

  if (!res) {
    // ממתין לבדיקה. **אין כאן מספר** — גם לא "חלק א'".
    box.hidden = false;
    box.appendChild(node('div', 'score-note',
      'הבחינה נשמרה במלואה וממתינה לבדיקת המורה. ' +
      'הציון והטעויות יופיעו כאן אחרי הבדיקה.'));
    return;
  }

  const big = node('div', 'score-big');
  big.appendChild(node('b', null, String(res.grade)));
  big.appendChild(node('span', 'of', ' / 100'));
  box.appendChild(big);
  box.appendChild(node('div', 'score-sub',
    `חלק א': ${res.mcqPoints} מתוך ${res.mcqMax} · ` +
    `חלק ב': ${res.openPoints} מתוך ${res.openMax}`));
  if (res.perChapter) {
    box.appendChild(node('div', 'score-chapters', res.perChapter));
  }

  const wrong = res.review.filter((x) => !x.ok);
  rev.appendChild(node('h3', null, wrong.length
    ? `הטעויות שלך · ${wrong.length} שאלות`
    : "כל התשובות בחלק א' נכונות."));

  res.review.forEach((x) => {
    const card = node('div', 'rev' + (x.ok ? ' ok' : ' bad'));

    const head = node('div', 'rev-head');
    head.appendChild(node('span', 'rev-mark', x.ok ? '✓' : '✗'));
    head.appendChild(node('span', 'rev-n', x.n + '.'));
    const t = node('span', 'rev-q');
    richText(t, x.text);
    head.appendChild(t);
    card.appendChild(head);

    if (x.code) card.appendChild(node('pre', null, x.code));

    // ⚠️ **מה ענית, ואז מה הנכונה.** הסדר הזה הוא מה שמלמד: קודם
    //    התלמיד מזהה את המחשבה שלו, ורק אז רואה במה היא נבדלת.
    if (!x.ok) {
      const mine = node('div', 'rev-line mine');
      mine.appendChild(node('span', 'tag', 'ענית'));
      if (x.mine === null) {
        mine.appendChild(node('span', 'none', 'לא ענית'));
      } else {
        mine.appendChild(node('span', 'letter', LETTERS[x.mine]));
        const m = node('span', 'txt');
        richText(m, x.options[x.mine]);
        mine.appendChild(m);
      }
      card.appendChild(mine);
    }

    const right = node('div', 'rev-line right');
    right.appendChild(node('span', 'tag', 'הנכונה'));
    right.appendChild(node('span', 'letter', LETTERS[x.correct]));
    const c = node('span', 'txt');
    richText(c, x.options[x.correct]);
    right.appendChild(c);
    card.appendChild(right);

    card.appendChild(node('div', 'rev-ch',
      'פרק ' + x.chapter + (x.chapterTitle ? ' · ' + x.chapterTitle : '')));
    rev.appendChild(card);
  });

  // ══ חלק ב' · הניקוד שהמורה נתן ══════════════════════════════════
  // ⚠️ **"נכון/לא נכון" אינו קיים כאן, ובכוונה.** לשאלה פתוחה אין
  //    תשובה אחת; מה שיש הוא הניקוד שהמורה נתן מתוך המקסימום.
  if (!res.open || !res.open.length) return;
  rev.appendChild(node('h3', null, "חלק ב' · הניקוד שלך"));
  res.open.forEach((o) => {
    const card = node('div', 'rev');
    const head = node('div', 'rev-head');
    head.appendChild(node('span', 'rev-n', o.n + '.'));
    const t = node('span', 'rev-q');
    richText(t, o.question);
    head.appendChild(t);
    card.appendChild(head);
    const line = node('div', 'rev-line');
    line.appendChild(node('span', 'tag', 'ניקוד'));
    line.appendChild(node('b', null,
      (o.points === null ? '—' : o.points) + ' / ' + o.maxPoints));
    card.appendChild(line);
    card.appendChild(node('div', 'rev-ch', 'פרק ' + o.chapter));
    rev.appendChild(card);
  });
}

// ══ עלייה ═════════════════════════════════════════════════════════════

show('wait');
boot();
