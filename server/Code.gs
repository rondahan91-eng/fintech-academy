/**
 * FinTech Academy — שרת הכיתה
 * Google Apps Script, קשור לגיליון. אין תשתית נוספת ואין עלות.
 *
 * מה הוא עושה:  זהות · שמירה · הגשה · אלעד
 * מה הוא לא:    לא מריץ קוד של תלמידים. הקוד רץ בדפדפן שלהם.
 *
 * ⛔ **הטסטים הנסתרים לא נמצאים כאן ולא נמצאים בדפדפן.** הציון מחושב
 *    אחרי השיעור עם tools/run_week.py על ההגשות מהגיליון. שרת שמריץ
 *    קוד זר הוא בעיית אבטחה בפני עצמה, והיא לא נפתרת ביומיים.
 *
 * פריסה: ראה server/README.md
 */

// ═══ הגדרות ═══════════════════════════════════════════════════════════

// ⚠️ **‏Sonnet ולא Opus, וזו הכרעה של כיתה ולא של איכות.**
//    אלעד כותב שתיים-שלוש שורות של מנטור. ‏Opus חושב לפני כל תשובה
//    ומוסיף שניות שהתלמיד מחכה מולן, ו-Apps Script כבר גובה 3–7
//    שניות משלו. **החזרה ל-Opus היא שינוי של מילה אחת כאן.**
var MODEL = 'claude-sonnet-5';
// ⚠️ **לא להוריד את זה.** ניסיתי 1024 כדי לקצר תגובות והתקבל 400:
//    חשיבה אדפטיבית פעילה כברירת מחדל, ותקרה נמוכה לא משאירה מקום
//    גם לה וגם לתשובה. **אורך התשובה נקבע בפרומפט** — אלעד מונחה
//    לענות בשתיים-שלוש שורות — ולא בתקרה הזאת.
var MAX_TOKENS = 4096;
var EFFORT = 'low';          // תשובה קצרה של מנטור. ‏high כאן הוא בזבוז
var CHAT_HISTORY = 12;       // כמה תורות אחרונות נשלחות כהקשר
var TOKEN_TTL_HOURS = 14;    // יום לימודים אחד ועוד שוליים

var SHEETS = {
  roster: ['id', 'name', 'code', 'class', 'active'],
  progress: ['id', 'week', 'code', 'updated', 'onboarded'],
  submissions: ['ts', 'id', 'name', 'week', 'visiblePass', 'visibleTotal', 'code'],
  chat: ['ts', 'id', 'week', 'role', 'text'],
  // ⚠️ שש שאלות הבסיס. **הדלתא מול שבוע 30 היא הראיה היחידה שיש**
  //    שהחינוך הפיננסי עבד — ולכן זה הגיליון שאסור למחוק.
  baseline: ['ts', 'id', 'name', 'q', 'answer', 'matched', 'note'],
  onboard: ['ts', 'id', 'role', 'text'],
  // ⚠️ **שורה אחת לכל מחשב, המצב האחרון שלו.** זה הגיליון שהמורה
  //    מסתכל עליו: מיון לפי result, וכל מה שאינו ok הוא מחשב לטפל בו.
  //    נכתב מאליו בכל טעינה של מסך העבודה — אין מה להפעיל.
  machines: ['machine', 'result', 'lastSeen', 'student', 'code', 'detail',
             'browser', 'sec', 'okCount', 'failCount'],
  // כל הדיווחים, לפי סדר. למקרה שמחשב "מתקן את עצמו" ורוצים לראות מה היה.
  machinelog: ['ts', 'machine', 'id', 'student', 'result', 'code', 'detail',
               'browser', 'sec', 'ua'],
  // ציונים. **נכתב מבחוץ** — הדבקה של week-NN-grades.csv מ-grade_week.py.
  // הטסטים הנסתרים לא רצים בשרת, ולכן זו הדרך היחידה שציון מגיע לכאן.
  grades: ['id', 'name', 'week', 'status', 'hiddenPass', 'hiddenTotal',
           'payTests', 'payOnTime', 'payRubric', 'score', 'note'],
  // הצעת הרחבה לתלמיד שסיים: pending → offered → accepted.
  extensions: ['ts', 'id', 'week', 'status', 'bonus'],
  // חריגת שבוע לתלמיד בודד — למי שנעדר ונשאר מאחור, או למי שרץ קדימה.
  // שורה כאן גוברת על השבוע הפעיל של הכיתה. ריק = אין חריגה.
  overrides: ['id', 'week', 'note', 'updated'],
  // נגזרת בלבד — נבנה מחדש מהתפריט. מחיקתו לא מוחקת דבר.
  dashboard: ['id', 'שם', 'קליטה', 'בסיס', 'הגשות', 'בדיקות', 'שיחות',
              'פעילות אחרונה', 'מצב'],

  // ── הבחינות · ההיגיון ב-ExamActions.gs ──────────────────────────────
  // ⚠️ **המפתח בכל שלושתם הוא הזוג (id, exam)**, לא id לבדו. תלמיד
  //    ניגש גם לבחינת ההכנה וגם למסכמת; מפתח לפי id היה גורם להגשה
  //    השנייה לדרוס את הראשונה.
  // ⚠️ **answers הוא JSON בתא אחד.** לא לערוך ביד — הטיוטה היא מה
  //    שמחזיר תלמיד שהמחשב שלו נפל באמצע הבחינה.
  examAttempts: ['id', 'exam', 'name', 'started', 'lastSeen', 'answered',
                 'submitted', 'machine'],
  examDrafts: ['id', 'exam', 'updated', 'answers'],
  // ⚠️ **‏openPoints ו-grade נכתבים מהתפריט**, אחרי בדיקת חלק ב'.
  examResults: ['ts', 'id', 'name', 'exam', 'label', 'mcqPass', 'mcqTotal',
                'mcqPoints', 'openPoints', 'grade', 'perChapter', 'doc'],
  // ⚠️ **זה משטח הבדיקה של חלק ב'.** שורה לכל תשובה פתוחה — מיון לפי q
  //    נותן את כל הכיתה על אותה שאלה, וזו הדרך היחידה לבדוק באותה
  //    אמת מידה. הניקוד נכנס לעמודת points בלבד.
  examOpen: ['id', 'name', 'exam', 'q', 'chapter', 'maxPoints', 'points',
             'question', 'answer'],
  // ⚠️ **קידום הדרגה על ציון מעל 90.** שורה אחת לכל קידום, לכל החיים.
  //    ‏shown מסמן שהתלמיד כבר ראה את המסך הקופץ — בלעדיו הוא היה
  //    קופץ בכל כניסה, בכל מחשב.
  //    ⛔ **מחיקת שורה כאן לוקחת מתלמיד דרגה שכבר הוענקה לו.**
  examBoost: ['ts', 'id', 'exam', 'grade', 'xp', 'toRank', 'shown'],
};

// ═══ נקודת הכניסה ═════════════════════════════════════════════════════

// ⚠️ **חותמת הגרסה.** ‏Apps Script מגיש את הגרסה הפרוסה, לא את מה
//    שבעורך — והדבקה ושמירה לא משנות כלום עד Version: New. בלי
//    החותמת הזאת "האם זה נפרס?" היא שאלה שאי אפשר לענות עליה בלי
//    לנסות פעולה ולראות אם היא מתנהגת אחרת. **להעלות בכל שינוי.**
// ⚠️ **להעלות בכל שינוי בקובץ הזה, גם כשהשינוי אינו נוגע ל-doPost.**
//    ‏2026-10-04: קוד הגיבוי נוסף בלי העלאת המספר, ואז הקובץ בתיקייה
//    והקוד בעורך הראו **אותה גרסה והיו שונים ב-75 שורות** — בדיוק
//    השאלה שהחותמת אמורה לענות עליה.
var VERSION = '2026-12-15b';

function doGet(e) {
  // ⚠️ **בלי שמות וקודים.** האבחון אומר כמה שורות ואיזה כותרות, ולא
  //    מי בכיתה — הכתובת הזאת ציבורית.
  var head = [], rows = 0, ss = null;
  try {
    ss = SpreadsheetApp.getActive();
    var sh = sheet('roster');
    rows = Math.max(0, sh.getLastRow() - 1);
    head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
             .map(function (h) { return norm(h); });
  } catch (err) { head = ['<' + err.message + '>']; }

  var out = {
    ok: true, service: 'fintech-academy', version: VERSION,
    hasKey: !!prop('ANTHROPIC_API_KEY'),
    activeWeek: activeWeek(),
    // ⚠️ **אילו תדריכי שבוע באמת טעונים.** ‏VERSION יושב ב-Code.gs,
    //    ולכן הוא לא מעיד על Prompt.gs: אפשר לפרוס Code.gs חדש עם
    //    Prompt.gs ישן, ואלעד ימשיך לתת את תדריך שבוע 1 בשקט. קרה.
    // ⚠️ **האורך הוא טביעת האצבע של התוכן.** ‏VERSION לא זז כששינוי
    //    נעשה ב-manager.yml בלבד, ואז אי אפשר לדעת אם ההדבקה נקלטה.
    //    השוואת האורך מול הקובץ במחשב עונה על זה בשנייה.
    eladWeeks: (typeof ELAD_WEEK_BRIEF === 'undefined')
      ? 'ישן — Prompt.gs לא עודכן'
      : Object.keys(ELAD_WEEK_BRIEF).map(function (k) {
          return k + ':' + ELAD_WEEK_BRIEF[k].length;
        }).join(','),
    skipOnboarding: bypassOnboarding(),
    // ⚠️ **לאיזה גיליון הסקריפט קשור בפועל.** אם זה לא הגיליון
    //    שמסתכלים עליו, כל השאר חסר משמעות — קוראים כאן טבלה אחרת.
    sheetId: ss ? ss.getId() : null,
    sheetName: ss ? ss.getName() : null,
    rosterRows: rows, rosterHeaders: head,
    sheets: ss ? ss.getSheets().map(function (s) { return s.getName(); }) : [],
    time: new Date().toISOString(),
  };

  // ‏?probe=<קוד> — בודק את ההשוואה עצמה. מחזיר רק צורות, לא נתונים.
  var probe = e && e.parameter ? norm(e.parameter.probe) : '';
  if (probe) {
    var r = table('roster');
    var exact = 0, numeric = 0;
    for (var i = 0; i < r.length; i++) {
      var x = norm(r[i].code);
      if (x === probe) exact++;
      else if (/^\d+$/.test(x) && /^\d+$/.test(probe) &&
               Number(x) === Number(probe)) numeric++;
    }
    out.probe = {
      typed: probe, typedLen: probe.length,
      parsedRows: r.length,
      keys: r.length ? Object.keys(r[0]) : [],
      firstCodeLen: r.length ? norm(r[0].code).length : -1,
      firstCodeType: r.length ? typeof r[0].code : 'none',
      // כמה מהתאים הם באמת תאריכים — התקלה שהפילה את כל הכניסות
      dateCells: r.filter(function (x) { return cellDate(x.code) !== null; }).length,
      exact: exact, numeric: numeric,
    };
  }
  return json(out);
}

/**
 * ⚠️ הלקוח שולח Content-Type: text/plain **בכוונה.**
 * ‏application/json מפעיל preflight מסוג OPTIONS, ו-Apps Script לא עונה
 * עליו — הבקשה נכשלת ב-CORS לפני שהיא מגיעה לכאן. הגוף עדיין JSON.
 */
function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var handler = ACTIONS[req.action];
    if (!handler) return json({ error: 'פעולה לא מוכרת: ' + req.action });
    return json(handler(req));
  } catch (err) {
    return json({ error: String(err && err.message || err) });
  }
}

var ACTIONS = {
  login: doLogin,
  state: doState,
  save: doSave,
  submit: doSubmit,
  chat: doChat,
  onboard: doOnboard,
  machine: doMachine,
  extensionAccept: doExtensionAccept,
  promo: doPromo,
  // פאנל המורה. כל אחת מהן דורשת אסימון מורה — ראה readAdminToken.
  adminLogin: doAdminLogin,
  adminData: doAdminData,
  adminStudent: doAdminStudent,
  adminSetWeek: doAdminSetWeek,
  adminSetStudentWeek: doAdminSetStudentWeek,
  // הבחינות — ההיגיון ב-ExamActions.gs. **אין להן doGet/doPost משלהן.**
  examQuestions: doExamQuestions,
  examSave: doExamSave,
  examSubmit: doExamSubmit,
};

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ═══ זהות ═════════════════════════════════════════════════════════════
//
// ⚠️ **זו לא אבטחה, וחשוב שתדע את זה.** קוד בן שש ספרות מונע מתלמיד
//    להיכנס בטעות בשם חבר; הוא לא מונע ממי שרוצה. אין כאן ציונים ואין
//    מידע רגיש — יש קוד פייתון ושיחות עם מנטור. **אל תשים כאן שום דבר
//    שלא היית תולה על לוח הכיתה.**

/**
 * ⚠️ **‏trim לבדו לא מספיק לעברית.** טקסט שמודבק לגיליון נושא לעיתים
 *    סימני כיווניות בלתי נראים — RLM ו-LRM וחבריהם. הם אינם רווחים,
 *    ‏trim לא נוגע בהם, והם גורמים לכל השוואה להיכשל **בלי שרואים
 *    שום דבר חריג בתא.** זה הפיל את כל 22 הכניסות.
 */
var BIDI_CODES = [0x200E, 0x200F, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E,
                  0x2066, 0x2067, 0x2068, 0x2069, 0xFEFF];

// ⚠️ **נבנית ממספרים ולא נכתבת כתווים.** התווים האלה בלתי נראים, והקובץ
//    הזה עובר העתק-הדבק לעורך של Apps Script — עורך או לוח גזירים
//    שיבלעו אותם היו הורגים את התיקון **בלי שאיש יראה שינוי בקוד.**
var BIDI = new RegExp('[' + BIDI_CODES.map(function (c) {
  return String.fromCharCode(c);
}).join('') + ']', 'g');

/**
 * ⛔ **תא שנראה כמו קוד אבל הוא תאריך.**
 *
 * הקודים הם תאריכי לידה בפורמט DDMMYY — 190211, 310511, 061210 —
 * ו-Sheets מפרש אותם אוטומטית כתאריכים. ‏getValues מחזיר אז אובייקט
 * Date, ו-String עליו נותן "Sat Feb 19 2011 00:00:00 GMT+0200…"
 * באורך 53 תווים. **בתא נראה 190211, ובקוד מגיע משהו אחר לגמרי.**
 *
 * זה הפיל את כל 22 הכניסות, ושום בדיקה של כותרות או של נרמול לא
 * יכלה לגלות את זה — ‏`?probe=` שהחזיר `firstCodeType: "object"` כן.
 *
 * ההמרה חזרה ל-DDMMYY משחזרת בדיוק את מה שהתלמיד רואה על הפתק.
 */
/**
 * ⚠️ **אזור הזמן נשלף פעם אחת להרצה.**
 *
 * ‏getSpreadsheetTimeZone היא קריאת API לשירות Sheets, לא קריאת
 * זיכרון. ‏cellDate נקראת על כל ערך, וכל 22 הקודים הם תאריכים —
 * כלומר **22 נסיעות הלוך-חזור בכל כניסה בודדת.** זה מה שהפך את
 * התגובה לאיטית מ-45 שניות אחרי שגרסה g עלתה.
 */
var TZ_CACHE = null;

function tz() {
  if (TZ_CACHE) return TZ_CACHE;
  try { TZ_CACHE = SpreadsheetApp.getActive().getSpreadsheetTimeZone(); }
  catch (e) { TZ_CACHE = Session.getScriptTimeZone(); }
  return TZ_CACHE;
}

function cellDate(v) {
  if (Object.prototype.toString.call(v) !== '[object Date]') return null;
  if (isNaN(v.getTime())) return null;
  return Utilities.formatDate(v, tz(), 'ddMMyy');
}

function norm(v) {
  var asDate = cellDate(v);
  if (asDate !== null) v = asDate;
  return String(v == null ? '' : v).replace(BIDI, '').trim();
}

/**
 * ⚠️ **קוד עם אפס מוביל.** ‏050411 בתא שעוצב כמספר נשמר כ-50411,
 *    והתלמיד מקליד את מה שמודפס לו על הפתק. משווים גם מספרית.
 */
function codeEq(a, b) {
  var x = norm(a), y = norm(b);
  if (x === y) return true;
  return /^\d+$/.test(x) && /^\d+$/.test(y) && Number(x) === Number(y);
}

/**
 * ⛔ **הקוד הוא המפתח. השם אינו משתתף בהתאמה.**
 *
 * הגרסה הקודמת דרשה ששניהם יתאימו, וכל 22 הכניסות נדחו — כולל שורות
 * שראיתי בעיניי בגיליון. הכותרות היו נקיות, 22 שורות נקראו, והנרמול
 * רץ. **לא מצאתי את הסיבה, וזה בדיוק למה הורדתי את התלות.**
 *
 * התאמת שמות בעברית שבירה מיסודה: רווח כפול, איות, כתיב מלא מול חסר,
 * וסימנים בלתי נראים שאיש לא רואה בתא. **הקוד ייחודי לכל תלמיד וממילא
 * הוא הסוד היחיד כאן** — דרישת השם לא הוסיפה אבטחה, רק דרך להיכשל.
 *
 * השם שהתלמיד הקליד מוחזר **מהרשימה ולא ממה שהוא כתב**, כך שמי שטעה
 * בכתיב רואה מיד בסרגל העליון בשם מי הוא נכנס.
 */
function doLogin(req) {
  var code = norm(req.code);
  if (!code) return { error: 'חסר קוד' };

  var rows = table('roster');
  var hits = [];
  for (var i = 0; i < rows.length; i++) {
    if (codeEq(rows[i].code, code)) hits.push(rows[i]);
  }

  if (!hits.length) return { error: 'קוד לא נכון' };

  // שני תלמידים עם אותו קוד — כאן השם כן מכריע, וזו הפעם היחידה
  var r = hits[0];
  if (hits.length > 1) {
    var name = norm(req.name);
    for (var j = 0; j < hits.length; j++) {
      if (norm(hits[j].name) === name) { r = hits[j]; break; }
    }
  }

  if (norm(r.active).toLowerCase() === 'no') return { error: 'החשבון אינו פעיל' };
  return {
    token: makeToken(r.id),
    student: { id: r.id, name: r.name, class: r.class },
    state: loadState(r.id),
  };
}

function makeToken(id) {
  var issued = Date.now();
  return [id, issued, sign(id + '.' + issued)].join('.');
}

function readToken(token) {
  var parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('אסימון לא תקין');
  var id = parts[0], issued = Number(parts[1]);
  if (sign(id + '.' + issued) !== parts[2]) throw new Error('אסימון לא תקין');
  if (Date.now() - issued > TOKEN_TTL_HOURS * 3600 * 1000) throw new Error('פג תוקף. התחבר שוב');
  return id;
}

function sign(text) {
  var secret = prop('SESSION_SECRET');
  if (!secret) {
    secret = Utilities.getUuid();
    PropertiesService.getScriptProperties().setProperty('SESSION_SECRET', secret);
  }
  var raw = Utilities.computeHmacSha256Signature(text, secret);
  return Utilities.base64EncodeWebSafe(raw).slice(0, 22);
}

// ═══ מצב התלמיד ═══════════════════════════════════════════════════════
// SPEC §11.1: מושב שנקטע חוזר מנקודת העצירה, כולל היסטוריית השיחה.

function doState(req) {
  return { state: loadState(readToken(req.token)) };
}

// ═══ השבוע הפעיל ══════════════════════════════════════════════════════
//
// ⚠️ **זה המתג היחיד שפותח שבוע לכיתה.** ‏content.js בדפדפן אורז את כל
//    השבועות שנכתבו; המספר הזה בוחר מי מהם מוצג. החלפה כאן מגיעה
//    לתלמידים בטעינה הבאה, בלי דחיפה לגיטהאב ובלי פריסה מחדש.

function activeWeek() {
  var n = Number(prop('ACTIVE_WEEK'));
  return n > 0 ? n : 1;
}

/** חריגה אישית גוברת על השבוע של הכיתה. 0 = אין חריגה. */
function weekOverrideFor(id) {
  var rows = table('overrides');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id)) {
      var n = Number(rows[i].week);
      if (n > 0) return n;
    }
  }
  return 0;
}

function weekFor(id) {
  return weekOverrideFor(id) || activeWeek();
}

function loadState(id) {
  var rows = table('progress');
  var mine = null;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id)) mine = rows[i];
  }
  var week = weekFor(id);
  // ⚠️ **קוד משבוע אחר לא נשלח.** ‏progress מחזיק שורה אחת לתלמיד, ולכן
  //    אחרי מעבר שבוע היא עדיין נושאת את העבודה הקודמת. להחזיר אותה
  //    היה פותח לתלמיד את המשימה החדשה עם הקוד של הישנה.
  var mineThisWeek = mine && Number(mine.week) === week;
  var ext = extensionRow(id, week);
  return {
    activeWeek: week,
    week: mine ? Number(mine.week) : week,
    // מצב ההרחבה והארנק — המסך מציג אותם בלי קריאה נוספת
    extension: ext ? String(ext.status) : '',
    wallet: walletFor(id),
    code: mineThisWeek ? String(mine.code) : '',
    updated: mine ? mine.updated : null,
    // ⚠️ **הדגל הזה הוא מה שמנתב.** ‏layout.md §16.2: הכניסה אינה
    //    תפריט אלא המשך — היא יודעת לאן, ואיש לא בוחר.
    //
    //    ⛔ **וזו גם חסימה קשה.** שיחת הקליטה חייבת להסתיים כדי
    //       שהתלמיד יגיע למשימה, והיא מסתיימת רק דרך המודל. אם
    //       המפתח חסר או שה-API נופל באמצע שיעור — **כל הכיתה
    //       תקועה במסך אחד ואי אפשר להתקדם.** מתג החירום למטה
    //       הוא מה שמונע ששיעור יאבד בגלל זה.
    onboarded: bypassOnboarding() ||
               !!(mine && String(mine.onboarded) === 'yes'),
    onboardTurns: onboardTurns(id),
    chat: loadChat(id, week),
    // ⚠️ **הדגל שמנתב לבחינה.** ‏'' = שבוע לימוד רגיל. מזהה בחינה =
    //    ‏login.js ו-app.js שולחים את התלמיד ל-exam/ במקום למסך העבודה.
    //    הניתוב נגזר מהשבוע, ולכן חריגה אישית ב-overrides משאירה את מי
    //    שנשאר מאחור בשבוע שלו — **הוא לא נגרר לבחינה.**
    exam: typeof examForWeek === 'function' ? examForWeek(week) : '',
    // ⚠️ **קידום שהתלמיד טרם ראה, מחכה לו בכניסה.** קידום על ציון
    //    בחינה אינו נולד מהגשה של התלמיד אלא מבדיקה של המורה, ולכן
    //    אין בקשה שאפשר לתלות עליו — הוא חייב להגיע עם מצב הכניסה.
    promotion: typeof examPendingPromotion === 'function'
      ? examPendingPromotion(id) : null,
  };
}

function onboardTurns(id) {
  var rows = table('onboard');
  var mine = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id)) {
      mine.push({ role: rows[i].role, text: String(rows[i].text) });
    }
  }
  return mine;
}

/**
 * ⛔ **שיחה של שבוע אחד לא נגררת לשבוע הבא.**
 *
 * עד 2026-10-06 הוחזרו כל התורות של התלמיד, והעמודה `week` בגיליון
 * נכתבה ולא שימשה לכלום. התוצאה נראתה בכיתה: אחרי פתיחת שבוע 2 אלעד
 * קיבל תדריך של שבוע 2 ומעליו עשרים תורות על תלוש המשכורת של שבוע 1,
 * והמשיך את השיחה הישנה — כולל מסירת המשימה הקודמת.
 *
 * ⚠️ ההיסטוריה עצמה **אינה נמחקת**. היא נשארת בגיליון ובכרטיס התלמיד
 *    שבפאנל; רק מה שנשלח למודל מצטמצם לשבוע הנוכחי.
 */
function loadChat(id, week) {
  var rows = table('chat');
  var mine = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) !== String(id)) continue;
    if (week && Number(rows[i].week) !== Number(week)) continue;
    mine.push({ role: rows[i].role, text: String(rows[i].text) });
  }
  return mine.slice(-CHAT_HISTORY * 2);
}

// ═══ שמירה ════════════════════════════════════════════════════════════
//
// ⚠️ הלקוח **לא** שולח לכאן על כל הקשה. הוא שומר מקומית ברצף ודוחף
//    לכאן כל 30 שניות. שלושים תלמידים × הקשה = גיליון שנחנק, ולא
//    בגלל שהוא איטי אלא בגלל מכסת ההרצות המקבילות של Apps Script.

function doSave(req) {
  var id = readToken(req.token);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    upsertProgress(id, Number(req.week) || 1, String(req.code || ''));
    return { ok: true, saved: new Date().toISOString() };
  } finally {
    lock.releaseLock();
  }
}

function upsertProgress(id, week, code) {
  var sh = sheet('progress');
  var last = sh.getLastRow();
  var ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [];
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sh.getRange(i + 2, 2, 1, 3).setValues([[week, code, new Date()]]);
      return;
    }
  }
  sh.appendRow([id, week, code, new Date()]);
}

// ═══ הארנק ════════════════════════════════════════════════════════════
//
// ⚠️ **הבדיקות הגלויות הן שמזכות, בהחלטת המורה (2026-10-13).** הן רצות
//    בדפדפן ולכן הזיכוי מיידי — התלמיד רואה תנועה ברגע ההגשה ולא
//    שבוע אחרי. הבדיקות הנסתרות נשארות לציון התעודה, והן יכולות
//    לדרוס כל שורה כאן דרך לשונית grades.
//
// ⚠️ **זה ברוטו.** הניכויים מוצגים ביום התלוש ולא כאן, וזו בדיוק
//    הנקודה שהקורס מלמד: מה שנצבר אינו מה שנכנס.

var PAY_FULL_TASK = 800;     // SPEC §3.2 — תגמול ביצועים מלא למשימה
var PAY_EXTENSION = 300;     // בונוס הרחבה

// ═══ XP ודרגות — SPEC §2 ══════════════════════════════════════════════
//
// ⚠️ **שני מטבעות נפרדים, ולא במקרה.** כסף נשרף בחנות; XP רק עולה.
//    תלמיד שקונה משהו לא מאבד דרגה, ולכן אין עונש על לקנות.
// ⚠️ **אין ירידה בדרגה, לעולם.** חוק האנטי-נעילה של SPEC §2.

var XP_FULL_TASK = 500;
var XP_PARTIAL_TASK = 250;   // חצי מהבדיקות ומעלה

// ⚠️ **הרחבה שווה בדיוק למשימה מלאה, וזה לא נתון שרירותי.** הכלל
//    שנקבע הוא "דרגה כל ארבעה שבועות עם הרחבות, כל שמונה בלי".
//    הוא מתקיים רק אם שבוע עם הרחבה שווה כפול משבוע בלי:
//    500+500 = 1000 מול 500. ב-400 היחס היה 1.8 והסולם היה מחליק.
var XP_EXTENSION = 500;

// ⚠️ **שמונה דרגות ולא חמש.** בקצב של הרחבה כל שבוע הסולם הישן
//    נגמר בשבוע 16 מתוך 30, ונשארו ארבעה-עשר שבועות בלי לאן לטפס.
//    ‏D6–D8 הן מסלול ההרחבות בלבד: בלי הרחבות מגיעים ל-D5 בשבוע 29,
//    וזה סיום מלא ומכובד של השנה.
var RANKS = [
  { id: 'D1', title: 'מפתח זוטר', xp: 0, base: 6000 },
  { id: 'D2', title: 'מפתח', xp: 2200, base: 8000 },
  { id: 'D3', title: 'מפתח בכיר', xp: 6200, base: 11000 },
  { id: 'D4', title: 'ראש צוות', xp: 10200, base: 15000 },
  { id: 'D5', title: 'ארכיטקט', xp: 14200, base: 20000 },
  { id: 'D6', title: 'ארכיטקט ראשי', xp: 18200, base: 26000 },
  { id: 'D7', title: 'סמנכ"ל טכנולוגיות', xp: 22200, base: 33000 },
  { id: 'D8', title: 'מנהל הטכנולוגיות הראשי', xp: 26200, base: 42000 },
];

// מתנת הדרגה. ⚠️ **מה שאין לו ערך כאן אינו מובטח לתלמיד** — אלעד
//    מקבל את המחרוזת הזאת ואומר אותה כלשונה. דרגה בלי מתנה מוגדרת
//    היא דרגה שאלעד לא יבטיח בה דבר.
var RANK_GIFT = {
  D2: 'עורך קוד צבעוני',
  // ⚠️ **רק משתנים שהתלמיד כתב** — לא מילים שמורות ולא פונקציות.
  //    ראה app/complete.js. הניסוח כאן הוא מה שאלעד מבטיח לתלמיד,
  //    ולכן הוא חייב לתאר בדיוק את מה שנפתח.
  D3: 'השלמת שמות משתנים בעורך',
};

// ⚠️ **‏10% על כל משימה, מצטבר לפי דרגה.** המכפיל נגזר מהדרגה שהתלמיד
//    החזיק **בשבוע ההגשה** ולא מזו שיש לו היום — אחרת כל קידום היה
//    מתמחר מחדש גם את כל העבר, והארנק היה משתנה למפרע.
function payMultiplier(rankIdx) {
  return Math.pow(1.1, Math.max(0, rankIdx));
}

function rankIndexOf(id) {
  for (var i = 0; i < RANKS.length; i++) if (RANKS[i].id === id) return i;
  return 0;
}

function taskPayAt(rankIdx) {
  return Math.round(PAY_FULL_TASK * payMultiplier(rankIdx) / 10) * 10;
}

function rankFor(xp) {
  var cur = RANKS[0], next = null;
  for (var i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].xp) cur = RANKS[i];
    else { next = RANKS[i]; break; }
  }
  return {
    id: cur.id, title: cur.title, base: cur.base,
    // ‏at = הסף שממנו הדרגה הנוכחית התחילה. המד נמתח ממנו ולא מאפס,
    // אחרת תלמיד שרק עלה דרגה היה רואה מד כמעט מלא.
    at: cur.xp,
    next: next ? next.id : '', nextAt: next ? next.xp : 0,
    toNext: next ? next.xp - xp : 0,
  };
}

/** שורה אחת לכל שבוע שהתלמיד הגיש בו, עם הסכום והסיבה. */
function walletFor(id) {
  var subs = table('submissions');
  var grades = gradesIndex();
  var best = {};

  for (var i = 0; i < subs.length; i++) {
    var s = subs[i];
    if (String(s.id) !== String(id)) continue;
    var w = Number(s.week);
    var pass = Number(s.visiblePass) || 0;
    var total = Number(s.visibleTotal) || 0;
    // ⚠️ **ההגשה הטובה ביותר, לא האחרונה.** תלמיד שהגיש שוב וקלקל
    //    לא ייענש; ההגשה שבה הכול עבר כבר קרתה והכסף שלו.
    if (!best[w] || pass / (total || 1) > best[w].pass / (best[w].total || 1)) {
      best[w] = { pass: pass, total: total, ts: String(s.ts) };
    }
  }

  var rows = [], total = 0, xp = 0;
  var weeks = Object.keys(best).map(Number).sort(function (a, b) { return a - b; });
  for (var j = 0; j < weeks.length; j++) {
    var wk = weeks[j], b = best[wk];
    var done = b.total > 0 && b.pass === b.total;
    var half = b.total > 0 && b.pass * 2 >= b.total;

    // ⚠️ **הדרגה שלפני השבוע הזה, לא הדרגה של היום.** השבועות נסרקים
    //    בסדר עולה וה-XP נצבר תוך כדי, ולכן המכפיל שמתמחר את השבוע
    //    הוא זה שהתלמיד החזיק כשהגיש אותו. בלי זה כל קידום היה מעלה
    //    למפרע גם את השכר על משימות שכבר שולמו.
    var idxAt = rankIndexOf(rankFor(xp).id);
    var amount = done ? taskPayAt(idxAt) : 0;
    var why = done ? 'כל הבדיקות עברו' : 'עברו ' + b.pass + ' מתוך ' + b.total;
    // ⚠️ **חצי מהבדיקות מזכה ב-XP אך לא בכסף.** התקדמות מקצועית קרתה;
    //    תגמול הביצועים לא. ההפרש הוא מה שמתמרץ להשלים ולהגיש שוב.
    xp += done ? XP_FULL_TASK : (half ? XP_PARTIAL_TASK : 0);

    // ציון מהמורה גובר על החישוב האוטומטי
    var g = grades[String(id) + ':' + wk];
    if (g && g.score) {
      amount = g.score + (g.rubric || 0);
      why = g.status || 'נבדק';
    }

    var ext = extensionRow(id, wk);
    var extDone = ext && String(ext.status) === 'done';
    var bonus = extDone
      ? (Number(ext.bonus) || Math.round(PAY_EXTENSION * payMultiplier(idxAt) / 10) * 10)
      : 0;
    if (extDone) xp += XP_EXTENSION;

    rows.push({ week: wk, amount: amount, bonus: bonus, why: why, done: done,
                rankAt: RANKS[idxAt].id });
    total += amount + bonus;
  }
  // ⚠️ **תוספת הבחינה נזקפת כאן ולא "מוזרקת" ל-XP.** ‏walletFor מחשב
  //    הכול מחדש בכל טעינה מתוך ההגשות; מספר שהיינו כותבים פעם אחת
  //    לאיזשהו תא היה נמחק בחישוב הבא. ראה examMaybePromote.
  if (typeof examBoostXp === 'function') xp += examBoostXp(id);

  // ⚠️ **ערכי ה-XP נשלחים ואינם משוכפלים בלקוח.** הם נזקפים כאן,
  //    ומסך העבודה מציג אותם לתלמיד — "כמה אני מרוויח על המשימה"
  //    הייתה שאלה שלא נענתה בשום מקום במסך.
  return { rows: rows, total: total, xp: xp, rank: rankFor(xp),
           taskPay: taskPayAt(rankIndexOf(rankFor(xp).id)),
           xpTask: XP_FULL_TASK, xpPartial: XP_PARTIAL_TASK,
           xpExtension: XP_EXTENSION };
}

/**
 * האם ההגשה האחרונה העלתה דרגה, ומה נלווה לה.
 *
 * ⚠️ **נקרא פעמיים סביב הכתיבה, לא מחושב מראש.** הקידום נגזר מהפרש
 *    בין שני מצבי ארנק אמיתיים, ולכן הוא נכון גם כשציון מהמורה או
 *    הרחבה שנסגרה נכנסו באותו רגע.
 */
function promotionBetween(beforeId, afterWallet, week, id) {
  var toId = afterWallet.rank.id;
  if (toId === beforeId) return null;

  var toIdx = rankIndexOf(toId);
  var subs = table('submissions');
  var tasks = {}, exts = 0;
  for (var i = 0; i < subs.length; i++) {
    if (String(subs[i].id) === String(id)) tasks[Number(subs[i].week)] = true;
  }
  for (var j = 0; j < afterWallet.rows.length; j++) {
    if (afterWallet.rows[j].bonus > 0) exts++;
  }

  return {
    from: beforeId,
    to: toId,
    title: RANKS[toIdx].title,
    base: RANKS[toIdx].base,
    taskPay: taskPayAt(toIdx),
    raise: 10,
    gift: RANK_GIFT[toId] || '',
    week: Number(week),
    tasksDone: Object.keys(tasks).length,
    extensionsDone: exts
  };
}

// ═══ הרחבה ════════════════════════════════════════════════════════════
//
// הזרימה: התלמיד מגיש ועובר → אלעד כותב "קיבלתי. תודה." ואז "אתה כאן?"
// (‏pending) → בפנייה הבאה שלו אלעד מציע את ההרחבה בתירוץ משלו
// (‏offered) → התלמיד לוחץ "קבל" (‏accepted) → ההרחבה נפתחת במסך.

function extensionRow(id, week) {
  var rows = table('extensions');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id) && Number(rows[i].week) === Number(week)) {
      return rows[i];
    }
  }
  return null;
}

function setExtension(id, week, status, bonus) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet('extensions');
    var last = sh.getLastRow();
    var vals = last > 1 ? sh.getRange(2, 1, last - 1, 3).getValues() : [];
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][1]) === String(id) && Number(vals[i][2]) === Number(week)) {
        sh.getRange(i + 2, 4, 1, 2).setValues([[status, bonus || '']]);
        return;
      }
    }
    sh.appendRow([new Date(), id, week, status, bonus || '']);
  } finally {
    lock.releaseLock();
  }
}

function doExtensionAccept(req) {
  var id = readToken(req.token);
  var week = weekFor(id);
  var row = extensionRow(id, week);
  if (!row) return { error: 'אין הרחבה פתוחה' };
  setExtension(id, week, 'accepted', '');
  return { ok: true, week: week };
}

// ═══ הגשה ═════════════════════════════════════════════════════════════

function doSubmit(req) {
  var id = readToken(req.token);
  var name = nameOf(id);
  var week = weekFor(id);
  var pass = Number(req.pass) || 0;
  var total = Number(req.total) || 0;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // ⚠️ **הדרגה נקראת לפני הכתיבה.** הקידום הוא הפרש בין שני מצבי
    //    ארנק אמיתיים, ולכן צריך את הקודם לפני שההגשה נכנסת לגיליון.
    var rankBefore = walletFor(id).rank.id;

    sheet('submissions').appendRow([
      new Date(), id, name, week, pass, total, String(req.code || ''),
    ]);
    upsertProgress(id, week, String(req.code || ''));

    // ⚠️ **שתי ההודעות האלה נכתבות על ידי השרת ולא על ידי המודל.**
    //    "קיבלתי. תודה." חייב להגיע תמיד ומיד; שאלה פתוחה היא מה
    //    שמזמין את התלמיד לכתוב, ומשם אלעד מציע את ההרחבה בשיחה.
    var said = [];
    var ext = extensionRow(id, week);

    // ⚠️ **ההרחבה נסגרת מההגשה המשותפת.** כשהיא פתוחה, התלמיד מריץ את
    //    שתי חבילות הבדיקות יחד — ולכן pass === total אומר ששתיהן עברו.
    if (req.ext && total > 0 && pass === total && ext &&
        String(ext.status) === 'accepted') {
      setExtension(id, week, 'done', PAY_EXTENSION);
      ext = extensionRow(id, week);
    }

    if (total > 0 && pass === total && !ext) {
      said = ['קיבלתי. תודה.', (name || 'היי') + ', אתה כאן?'];
      logChat(id, week, 'elad', said[0]);
      logChat(id, week, 'elad', said[1]);
      setExtension(id, week, 'pending', '');
    }

    var wallet = walletFor(id);
    var promo = promotionBetween(rankBefore, wallet, week, id);
    return { ok: true, eladSaid: said, wallet: wallet, promotion: promo };
  } finally {
    lock.releaseLock();
  }
}

/**
 * הודעת הקידום של אלעד — נוצרת פעם אחת, כשהמסך נפתח.
 *
 * ⚠️ **לא נכתבת בשרת ולא נשמרת מראש.** הדרישה היא ששתי שיחות קידום
 *    לא יישמעו זהות, ולכן הטקסט מגיע מהמודל בכל פעם מחדש — בתוך
 *    הגבולות שהפרומפט מכתיב. הערכים (דרגה, 10%, מתנה) נשלחים אליו
 *    כנתונים, והוא מצטט אותם; הוא אינו ממציא אותם ואינו ממציא מספרים.
 */
function doPromo(req) {
  var id = readToken(req.token);
  var name = nameOf(id);
  var week = weekFor(id);
  var wallet = walletFor(id);
  var rank = wallet.rank;
  var idx = rankIndexOf(rank.id);

  var subs = table('submissions');
  var weeksSeen = {};
  for (var i = 0; i < subs.length; i++) {
    if (String(subs[i].id) === String(id)) weeksSeen[Number(subs[i].week)] = true;
  }
  var exts = 0;
  for (var j = 0; j < wallet.rows.length; j++) if (wallet.rows[j].bonus > 0) exts++;

  var facts =
    '# ═══ עכשיו: הודעת הקידום ═══\n\n' +
    'התלמיד זה עתה עלה דרגה. כתוב לו את הודעת הקידום, עכשיו, בהודעה אחת.\n\n' +
    '## הנתונים שבידך — ואין אחרים\n' +
    '- שם התלמיד: ' + (name || '') + '\n' +
    '- הדרגה החדשה: ' + rank.id + ' · ' + rank.title + '\n' +
    '- הדרגה הקודמת: ' + String(req.from || '') + '\n' +
    '- השבוע שבו הוא נמצא עכשיו: ' + week + '\n' +
    '- כמה שבועות הגיש עד כה: ' + Object.keys(weeksSeen).length + '\n' +
    '- כמה הרחבות השלים: ' + exts + '\n' +
    '- תוספת השכר: 10% על כל משימה מהיום\n' +
    '- המתנה: ' + (RANK_GIFT[rank.id] || '(אין מתנה לדרגה הזאת)') + '\n' +
    '- השכר על משימה מהיום: ' + taskPayAt(idx) + ' ש"ח\n\n' +
    '## מה חייב להופיע, מילה במילה\n' +
    'שם הדרגה ומספרה · 10% על כל משימה מהיום · שם המתנה.\n\n' +
    '## מה חופשי לך\n' +
    'הפתיחה, הנימוק (מתוך מה שהתלמיד הזה באמת הגיש), והסגירה.\n' +
    '**עד שלושה משפטים בחלק החופשי.**\n\n' +
    '## אסור\n' +
    '- כל מספר שאינו ברשימה למעלה. אם תכתוב "ארבעה שבועות" — זה חייב\n' +
    '  להיות המספר שקיבלת, לא מספר שנשמע טוב.\n' +
    '- השוואה לתלמיד אחר, ציון או דירוג.\n' +
    '- להבטיח דבר שאינו ברשימת הקבועים.\n' +
    '- לפתוח באותו משפט שפתחת בו קידום קודם.\n';

  // ⚠️ **מסמנים כאן שהמסך הוצג, ולא בלקוח.** זו הנקודה שבה התלמיד
  //    באמת ראה את הקידום — הוא לחץ על הכפתור והבקשה הגיעה. סימון
  //    ב-localStorage היה מקפיץ את המסך שוב בכל מחשב אחר.
  if (typeof examMarkPromotionShown === 'function') {
    try { examMarkPromotionShown(id); }
    catch (e) { /* הקידום תקף גם אם הסימון נכשל */ }
  }

  var key = prop('ANTHROPIC_API_KEY');
  // ⚠️ **נפילה של המודל לא מבטלת את הקידום.** הדרגה, ה-10% והמתנה
  //    כבר אמיתיים ומוצגים במסך; מה שחסר הוא רק הניסוח של אלעד.
  //    משפט גיבוי קצר עדיף על מסך קידום שנתקע על שגיאה.
  var fallback = (name ? name + ', ' : '') + 'קודמת ל' + rank.id + ' · ' +
    rank.title + '. השכר עולה ב-10% על כל משימה מהיום' +
    (RANK_GIFT[rank.id] ? ', ומחכה לך ' + RANK_GIFT[rank.id] : '') + '.';
  if (!key) return { ok: true, text: fallback, wallet: wallet };

  var history = loadChat(id, week).map(function (m) {
    return { role: m.role === 'elad' ? 'assistant' : 'user', content: m.text };
  });
  history.push({ role: 'user', content: '(הקידום נכנס לתוקף)' });

  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: EFFORT },
      system: [{ type: 'text', text: eladPrompt(week),
                 cache_control: { type: 'ephemeral' } },
               { type: 'text', text: facts }],
      messages: history,
    }),
    muteHttpExceptions: true,
  });

  var text = '';
  if (res.getResponseCode() === 200) {
    var data = JSON.parse(res.getContentText());
    for (var k = 0; k < data.content.length; k++) {
      if (data.content[k].type === 'text') text += data.content[k].text;
    }
    text = text.trim();
  } else {
    logChat(id, week, 'error', res.getContentText().slice(0, 500));
  }
  if (!text) text = fallback;

  logChat(id, week, 'elad', text);
  return { ok: true, text: text, wallet: wallet };
}

// ═══ פאנל המורה ═══════════════════════════════════════════════════════
//
// ⛔ **הכתובת הזאת ציבורית, והפאנל חושף תמלולי שיחות של תלמידים.**
//    סיסמת המורה היא ההגנה היחידה. היא יושבת בהגדרות הסקריפט ולא בקוד,
//    היא מוחלפת באסימון חתום לשמונה שעות, ויש חסימה אחרי ניסיונות
//    כושלים — כי כתובת ציבורית אפשר לנסות עליה סיסמאות בלי הגבלה.
//
// ⚠️ **אין כאן ציונים.** הטסטים הנסתרים לא רצים בשרת (‏SPEC §7), ולכן
//    הפאנל מראה הגשות ובדיקות גלויות. "הושלם או חלקי" מגיע מהרצת
//    tools/grade_week.py אצל המורה, ואם קיימת לשונית grades — משם.

var ADMIN_TTL_HOURS = 8;
var ADMIN_MAX_FAILS = 10;
var ADMIN_LOCK_MINUTES = 10;

function adminSign(issued) {
  return sign('admin.' + issued);
}

function adminLocked() {
  var raw = prop('ADMIN_FAILS');
  if (!raw) return false;
  try {
    var o = JSON.parse(raw);
    if (o.n < ADMIN_MAX_FAILS) return false;
    return (Date.now() - o.at) < ADMIN_LOCK_MINUTES * 60000;
  } catch (e) { return false; }
}

function adminNoteFail() {
  var o = { n: 0, at: Date.now() };
  try { o = JSON.parse(prop('ADMIN_FAILS') || '{"n":0}'); } catch (e) {}
  if (Date.now() - (o.at || 0) > ADMIN_LOCK_MINUTES * 60000) o.n = 0;
  o.n = (o.n || 0) + 1;
  o.at = Date.now();
  PropertiesService.getScriptProperties().setProperty('ADMIN_FAILS', JSON.stringify(o));
}

function doAdminLogin(req) {
  var pass = prop('TEACHER_PASSWORD');
  if (!pass) return { error: 'לא הוגדרה סיסמת מורה. בגיליון: FinTech ← קבע סיסמת מורה' };
  if (adminLocked()) return { error: 'יותר מדי ניסיונות כושלים. נסה שוב בעוד כמה דקות.' };
  if (String(req.password || '') !== String(pass)) {
    adminNoteFail();
    return { error: 'סיסמה שגויה' };
  }
  PropertiesService.getScriptProperties().deleteProperty('ADMIN_FAILS');
  var issued = Date.now();
  return { ok: true, token: 'admin.' + issued + '.' + adminSign(issued) };
}

function readAdminToken(token) {
  var p = String(token || '').split('.');
  if (p.length !== 3 || p[0] !== 'admin') throw new Error('אסימון מורה לא תקין');
  if (adminSign(Number(p[1])) !== p[2]) throw new Error('אסימון מורה לא תקין');
  if (Date.now() - Number(p[1]) > ADMIN_TTL_HOURS * 3600000) {
    throw new Error('פג תוקף. התחבר שוב');
  }
  return true;
}

/** ציונים מלשונית grades, אם המורה הזין אותם מ-tools/grade_week.py. */
function gradesIndex() {
  var ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName('grades')) return {};
  var out = {};
  var rows = table('grades');
  for (var i = 0; i < rows.length; i++) {
    // ⚠️ הציון הסופי = מה שחושב + איכות הקוד שהמורה מילא ביד. אם
    //    העמודה ריקה, מוצג מה שידוע ולא אפס — אפס היה נראה כמו ציון.
    var rubric = String(rows[i].payRubric || '').trim();
    out[String(rows[i].id) + ':' + String(rows[i].week)] = {
      status: String(rows[i].status || ''),
      note: String(rows[i].note || ''),
      hiddenPass: Number(rows[i].hiddenPass) || 0,
      hiddenTotal: Number(rows[i].hiddenTotal) || 0,
      score: Number(rows[i].score) || 0,
      rubric: rubric === '' ? null : Number(rubric) || 0,
    };
  }
  return out;
}

/** טבלת הכיתה. שורה לתלמיד, ביחס לשבוע שהוא רואה בפועל. */
function doAdminData(req) {
  readAdminToken(req.token);
  var week = Number(req.week) || 0;        // 0 = השבוע של כל תלמיד
  var roster = table('roster');
  var prog = index(table('progress'), 'id');
  var subs = table('submissions');
  var chats = table('chat');
  var onb = table('onboard');
  var grades = gradesIndex();

  var students = [];
  for (var i = 0; i < roster.length; i++) {
    var r = roster[i];
    var id = String(r.id);
    if (!String(r.name || '').trim()) continue;

    var mine = weekFor(id);
    var shown = week || mine;
    var mySubs = [];
    for (var j = 0; j < subs.length; j++) {
      if (String(subs[j].id) === id && Number(subs[j].week) === shown) {
        mySubs.push(subs[j]);
      }
    }
    var last = mySubs.length ? mySubs[mySubs.length - 1] : null;
    var p = prog[id];
    var talk = 0;
    for (var k = 0; k < chats.length; k++) {
      if (String(chats[k].id) === id && chats[k].role === 'student') talk++;
    }
    var startedOnboarding = false;
    for (var m = 0; m < onb.length; m++) {
      if (String(onb[m].id) === id) { startedOnboarding = true; break; }
    }
    var g = grades[id + ':' + shown] || null;

    students.push({
      id: id,
      name: String(r.name),
      week: mine,
      override: weekOverrideFor(id),
      onboarded: !!(p && String(p.onboarded) === 'yes'),
      startedOnboarding: startedOnboarding,
      submissions: mySubs.length,
      lastSubmit: last ? String(last.ts) : '',
      visiblePass: last ? Number(last.visiblePass) : null,
      visibleTotal: last ? Number(last.visibleTotal) : null,
      talked: talk,
      lastSeen: p && p.updated ? String(p.updated) : '',
      grade: g ? g.status : '',
      gradeNote: g ? g.note : '',
      hiddenPass: g ? g.hiddenPass : null,
      hiddenTotal: g ? g.hiddenTotal : null,
      score: g ? g.score : null,
      rubric: g ? g.rubric : null,
    });
  }

  return { ok: true, activeWeek: activeWeek(), week: week, students: students };
}

/** כרטיס תלמיד: הגשות, שיחה עם אלעד, ושיחת הקליטה. */
function doAdminStudent(req) {
  readAdminToken(req.token);
  var id = String(req.id || '');
  var mySubs = [];
  var subs = table('submissions');
  for (var i = 0; i < subs.length; i++) {
    if (String(subs[i].id) !== id) continue;
    mySubs.push({
      ts: String(subs[i].ts), week: Number(subs[i].week),
      pass: Number(subs[i].visiblePass), total: Number(subs[i].visibleTotal),
      code: String(subs[i].code || ''),
    });
  }

  var talk = [], chats = table('chat');
  for (var j = 0; j < chats.length; j++) {
    if (String(chats[j].id) !== id) continue;
    talk.push({ ts: String(chats[j].ts), week: Number(chats[j].week),
                role: String(chats[j].role), text: String(chats[j].text) });
  }

  var intake = [], onb = table('onboard');
  for (var k = 0; k < onb.length; k++) {
    if (String(onb[k].id) !== id) continue;
    intake.push({ ts: String(onb[k].ts), role: String(onb[k].role),
                  text: String(onb[k].text) });
  }

  var base = [], baseline = table('baseline');
  for (var m = 0; m < baseline.length; m++) {
    if (String(baseline[m].id) !== id) continue;
    base.push({ q: String(baseline[m].q), answer: String(baseline[m].answer),
                matched: String(baseline[m].matched) });
  }

  return { ok: true, id: id, name: nameOf(id), week: weekFor(id),
           override: weekOverrideFor(id), submissions: mySubs,
           chat: talk, intake: intake, baseline: base };
}

/**
 * ⚠️ **שבועות הבחינה מותרים כאן, וזה מה שפותח בחינה.** ‏98 ו-99 אינם
 *    שבועות לימוד; הם מופו ב-ExamActions.gs ל-exam-practice ול-exam-01.
 *    בלי החריג הזה הטווח 1..30 היה חוסם, ולבחינה היה צריך מתג שני.
 */
function isWeekAllowed(n) {
  if (n >= 1 && n <= 30) return true;
  return typeof examForWeek === 'function' && !!examForWeek(n);
}

function doAdminSetWeek(req) {
  readAdminToken(req.token);
  var n = Number(req.week);
  if (!isWeekAllowed(n)) return { error: 'מספר שבוע לא תקין' };
  PropertiesService.getScriptProperties().setProperty('ACTIVE_WEEK', String(n));
  return { ok: true, activeWeek: n };
}

/** חריגה אישית. ‏week ריק או 0 מבטל אותה ומחזיר את התלמיד לכיתה. */
function doAdminSetStudentWeek(req) {
  readAdminToken(req.token);
  var id = String(req.id || '');
  if (!id) return { error: 'חסר מזהה תלמיד' };
  var n = Number(req.week) || 0;
  // ⚠️ חריגה אישית לשבוע בחינה פותחת בחינה **לתלמיד אחד** — למי שנעדר
  //    ביום הבחינה ומשלים אותה בנפרד.
  if (n && !isWeekAllowed(n)) return { error: 'מספר שבוע לא תקין' };

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet('overrides');
    var last = sh.getLastRow();
    var ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [];
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) {
        sh.getRange(i + 2, 2, 1, 3).setValues([[n || '', String(req.note || ''), new Date()]]);
        return { ok: true, id: id, week: n };
      }
    }
    if (n) sh.appendRow([id, n, String(req.note || ''), new Date()]);
    return { ok: true, id: id, week: n };
  } finally {
    lock.releaseLock();
  }
}

// ═══ מחשבי הכיתה ══════════════════════════════════════════════════════
//
// הלקוח מדווח כאן אחרי כל טעינה של פייתון: ok · fail · stuck.
// ⚠️ **אסימון לא חובה.** אסימון שפג תוקפו לא יבטל דיווח על מחשב
//    שבור — דווקא שם הוא הכי חשוב. בלי אסימון השורה נכתבת בלי שם.
// ⚠️ **כל שדה נחתך.** הכתובת ציבורית; לא נותנים לה למלא את הגיליון.

var MACHINE_RESULTS = { ok: 1, fail: 1, stuck: 1 };

function doMachine(req) {
  var id = '';
  try { id = readToken(req.token); } catch (e) {}
  var cut = function (v, n) { return String(v == null ? '' : v).slice(0, n); };
  var machine = cut(req.machine, 20);
  var result = cut(req.result, 10);
  if (!machine || !MACHINE_RESULTS[result]) return { error: 'דיווח לא תקין' };
  var student = id ? nameOf(id) : '';
  var code = cut(req.code, 40), detail = cut(req.detail, 400);
  var browser = cut(req.browser, 80), sec = Number(req.sec) || 0;
  var now = new Date();

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    sheet('machinelog').appendRow([now, machine, id, student, result, code,
                                   detail, browser, sec, cut(req.ua, 200)]);
    var sh = sheet('machines');
    var last = sh.getLastRow();
    var keys = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [];
    var row = -1;
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === machine) { row = i + 2; break; }
    }
    var okN = 0, failN = 0;
    if (row > 0) {
      var prev = sh.getRange(row, 9, 1, 2).getValues()[0];
      okN = Number(prev[0]) || 0;
      failN = Number(prev[1]) || 0;
    }
    if (result === 'ok') okN++; else failN++;
    // ‏stuck ואחריו ok באותה טעינה: ה-ok דורס, וזה נכון — המחשב עבד, לאט.
    var vals = [[machine, result, now, student, code, detail, browser, sec,
                 okN, failN]];
    if (row > 0) sh.getRange(row, 1, 1, vals[0].length).setValues(vals);
    else sh.appendRow(vals[0]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// ═══ אלעד ═════════════════════════════════════════════════════════════
//
// ⛔ **אלעד חייב לקבל את תדריך השבוע שהתלמיד באמת עובד עליו.**
//    ‏2026-10-06: אחרי פתיחת שבוע חדש הוא המשיך למסור את ההנחיות של
//    השבוע הקודם, כי Prompt.gs נבנה לשבוע אחד ו-doChat השתמש בו תמיד.
//    עכשיו Prompt.gs אורז תדריך לכל שבוע, וכאן נבחר הנכון.

function eladPrompt(week) {
  // ‏Prompt.gs ישן שנשאר בעורך — עדיף תדריך ישן מאשר קריסה באמצע שיעור.
  if (typeof ELAD_WEEK_BRIEF === 'undefined') {
    return typeof ELAD_SYSTEM_PROMPT === 'undefined' ? '' : ELAD_SYSTEM_PROMPT;
  }
  var brief = ELAD_WEEK_BRIEF[week] || ELAD_WEEK_BRIEF[String(week)];
  if (!brief) {
    // ⚠️ **לא ליפול לשבוע אחר.** תדריך של שבוע שגוי הוא בדיוק התקלה
    //    שתוקנה כאן. בלי תדריך אלעד עונה על מה שהוא יודע ומפנה למורה.
    brief = '\n\n# ═══ אין תדריך לשבוע ' + week + ' ═══\n\n' +
            'לשבוע הזה לא נכתב תדריך. **אל תמסור הנחיות משבוע אחר.** ' +
            'ענה רק על מה שהתלמיד שואל במפורש, ואם הוא מבקש את המשימה — ' +
            'הפנה אותו לדף המשימה שעל המסך ולמורה.';
  }
  return ELAD_BASE_PROMPT + brief;
}

// ⚠️ **הקוד נשלח כבלוק מערכת שני, ובכוונה בלי cache_control.** הפרומפט
//    של אלעד הוא כמה אלפי טוקנים והוא זהה לכל הכיתה, ולכן הוא יושב
//    במטמון. הקוד משתנה בכל הקלדה — אילו הוא היה מצורף לאותו בלוק,
//    **המטמון היה נשבר בכל הודעה של כל תלמיד**, ובמקום לשלם על
//    הפרומפט פעם אחת היינו משלמים עליו מחדש בכל פנייה. שני בלוקים
//    נפרדים שומרים את הקבוע במטמון ומשלמים רק על מה שבאמת זז.
var CODE_LIMIT = 10000;

function systemBlocks(stable, snapshot) {
  var blocks = [{ type: 'text', text: stable,
                  cache_control: { type: 'ephemeral' } }];
  if (snapshot) blocks.push({ type: 'text', text: snapshot });
  return blocks;
}

function codeSnapshot(code, line) {
  var src = String(code || '');
  if (!src.trim()) return '';
  var cut = src.length > CODE_LIMIT;
  if (cut) src = src.slice(0, CODE_LIMIT);

  var lines = src.split('\n');
  var asked = Number(line) || 0;
  var body = lines.map(function (ln, i) {
    var n = i + 1;
    // החץ מסמן את השורה שהתלמיד לחץ עליה. בלעדיו "השורה הזאת" הוא
    // ניחוש, ואלעד היה עונה על שורה אחרת בביטחון מלא.
    return (n === asked ? '>>> ' : '    ') + n + ' | ' + ln;
  }).join('\n');

  return '# ═══ הקוד שבעורך של התלמיד, כרגע ═══\n\n' +
    'זה צילום מצב חי של העורך ברגע שהוא שלח את ההודעה. **הוא לא הגיש ' +
    'אותו ולא ביקש ביקורת עליו** — הוא פשוט עובד.\n\n' +
    (asked ? 'התלמיד לחץ על **שורה ' + asked + '**, המסומנת ב->>> — ' +
             'השאלה שלו היא עליה.\n\n' : '') +
    '**מה שהקוד משנה:** הרמז שלך מדבר על מה שבאמת כתוב, לא על מה ' +
    'שהתלמיד חשב שכתב. מותר לך להפנות לשורה לפי מספרה ולשאול עליה.\n\n' +
    '**מה שהוא לא משנה — וזה העיקר:**\n' +
    '· **אסור להחזיר קוד מתוקן**, לא שורה, לא חצי שורה, לא "ככה זה ' +
    'צריך להיראות". גם כשהתיקון בן תו אחד ואתה רואה אותו.\n' +
    '· **אסור לכתוב שורה שהתלמיד עוד לא כתב.**\n' +
    '· סולם הרמזים לא משתנה: עולים שלב אחד בכל פנייה, גם כשהבאג מול ' +
    'העיניים. לראות את התקלה זה לא היתר לדלג לשלב 5.\n' +
    '· **אל תעיר על מה שלא נשאלת עליו.** הוא באמצע עבודה, והקוד חצי ' +
    'כתוב — שורה שעוד לא נגמרה אינה שגיאה.\n' +
    '· אל תאשר נכונות ואל תפסול. הבדיקות עושות את זה, גם כשראית הכול.\n\n' +
    (cut ? '‏(הקוד ארוך מהמותר ונחתך כאן. אם נראה שחסר — תשאל אותו ' +
           'מה יש בהמשך.)\n\n' : '') +
    '```python\n' + body + '\n```';
}

function doChat(req) {
  var id = readToken(req.token);
  // ⚠️ **השבוע נקבע בשרת ולא לפי מה שהלקוח שלח.** לשונית ישנה שנשארה
  //    פתוחה על שבוע קודם הייתה גוררת את אלעד לתדריך הלא נכון.
  var week = weekFor(id);
  var text = String(req.message || '').trim();
  if (!text) return { error: 'הודעה ריקה' };

  var key = prop('ANTHROPIC_API_KEY');
  if (!key) return { error: 'לא הוגדר מפתח API. ראה server/README.md' };

  var history = loadChat(id, week).map(function (m) {
    return { role: m.role === 'elad' ? 'assistant' : 'user', content: m.text };
  });
  history.push({ role: 'user', content: text });

  // ⚠️ **ההצעה נשלחת כהוראה חיה ולא כטקסט קבוע.** התירוץ והניסוח הם
  //    של אלעד, ומשתנים בכל פעם — זו כל הנקודה. השרת רק אומר מתי.
  var ext = extensionRow(id, week);
  var pendingOffer = ext && String(ext.status) === 'pending';
  var system = eladPrompt(week);
  if (pendingOffer) {
    system += '\n\n# ═══ עכשיו: הצע את ההרחבה ═══\n\n' +
      'התלמיד סיים את המשימה השבועית וענה לך. **בהודעה הזאת הצע לו את ' +
      'ההרחבה של השבוע** — פתח בתירוץ מתוך העבודה, בניסוח משלך, ואל ' +
      'תחזור על תירוץ שכבר השתמשת בו בשיחה הזאת. שתיים-שלוש שורות, ' +
      'ובסוף שאלה אם הוא רוצה לקחת את זה. **אל תפרט את המשימה עצמה** — ' +
      'היא תיפתח לו במסך ברגע שיסכים.';
  }

  var body = {
    model: MODEL,
    max_tokens: MAX_TOKENS,
    output_config: { effort: EFFORT },
    // ⚠️ cache_control על הבלוק היחיד של ה-system: הפרומפט של אלעד הוא
    //    כמה אלפי טוקנים והוא זהה לכל שלושים התלמידים. בלי זה משלמים
    //    עליו מחדש בכל הודעה.
    system: systemBlocks(system, codeSnapshot(req.code, req.line)),
    messages: history,
  };

  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });

  var code = res.getResponseCode();
  if (code !== 200) {
    logChat(id, week, 'error', res.getContentText().slice(0, 500));
    return { error: 'אלעד לא זמין כרגע — ' + apiError(code, res) };
  }

  var data = JSON.parse(res.getContentText());
  var reply = '';
  for (var i = 0; i < data.content.length; i++) {
    if (data.content[i].type === 'text') reply += data.content[i].text;
  }
  reply = reply.trim();

  logChat(id, week, 'student', text);
  logChat(id, week, 'elad', reply);
  // ההצעה יצאה. מכאן הכפתור "קבל את ההרחבה" מופיע אצל התלמיד.
  if (pendingOffer) setExtension(id, week, 'offered', '');
  return { reply: reply, usage: data.usage,
           extension: pendingOffer ? 'offered' : (ext ? String(ext.status) : '') };
}

/**
 * ⚠️ **קוד מספרי לבדו אינו אבחון.** ‏400 מ-Anthropic נשא הודעה
 *    מדויקת על מה שגוי בבקשה, והיא נבלעה — מה שהפך תקלה של שורה
 *    אחת לסבב ניחושים. ההודעה עולה החוצה, קצוצה.
 */
function apiError(code, res) {
  var msg = '';
  try {
    var d = JSON.parse(res.getContentText());
    msg = (d.error && d.error.message) || '';
  } catch (e) { msg = res.getContentText().slice(0, 120); }
  return code + (msg ? ': ' + msg.slice(0, 160) : '');
}

function logChat(id, week, role, text) {
  sheet('chat').appendRow([new Date(), id, week, role, text]);
}

// ═══ שיחת הקליטה ══════════════════════════════════════════════════════
//
// רצה **פעם אחת בחיים**. ‏SPEC §11.1: מושב שנקטע חוזר מנקודת העצירה —
// ולכן כל תור נשמר, והשיחה נבנית מחדש מהגיליון בכל טעינה.
//
// ⚠️ המודל מחזיר JSON ולא טקסט. ‏`record` הוא מה שהופך את השיחה
//    למדידה: שש תשובות שנשמרות **כלשונן**, ונשאלות שוב בשבוע 30.

// ⚠️ **הרישום לא נסמך על המודל, וזו הכרעה אחרי כישלון.**
//    בבדיקה המודל שאל את השאלות בניסוח מדויק, כיבד never_judge —
//    **והחזיר record: null בכל פעם.** התשובות פשוט לא נרשמו.
//
//    השרת יודע איזו שאלה הוא שאל בתור הקודם, ולכן הוא יכול לזהות
//    דטרמיניסטית על מה התלמיד עונה עכשיו. **המודל אחראי לשפה;
//    הבוקקיפינג הוא של השרת.** אותו עיקרון כמו SPEC §7 עם הטסטים.
//
//    הטביעות הן קטעים ייחודיים מהניסוחים הקבועים ב-onboarding.yml.
//    הניסוח נעול שם ממילא — הוא נשאל שוב מילה במילה בשבוע 30.
// ‏`right` — האם התשובה הלכה לכיוון הנכון. **גם זה דטרמיניסטי.**
// בבדיקה המודל מילא matched באחת מארבע תשובות, וזו העמודה שמזינה
// את הדלתא מול שבוע 30. ‏`correct` כאן זהה ל-onboarding.yml.
//
// ⚠️ **זה לא ציון ולא נאמר לתלמיד** — never_judge. זה רק למורה.
var BASELINE_Q = [
  { id: 'q1_gross_net', probe: 'נכנס לו בפועל',
    right: function (a) {
      if (/פחות|אחרי|ניכוי|מס\b/.test(a)) return true;
      var n = numberIn(a);
      return n !== null && n < 6000;
    } },
  { id: 'q2_percent', probe: 'הנחה של 25',
    right: function (a) { return numberIn(a) === 150; } },
  { id: 'q3_compound', probe: 'ריבית של 10',
    right: function (a) { return numberIn(a) === 1210; } },
  { id: 'q4_loans', probe: 'הלוואה של 10',
    right: function (a) { return /יותר/.test(a); } },
  { id: 'q5_fees', probe: '0.2',
    right: function (a) { return /עצום/.test(a); } },
  { id: 'q6_risk', probe: 'בוודאות',
    right: function (a) { return /פיקדון|פקדון/.test(a); } },
];

/** המספר הראשון בתשובה, בלי פסיקים. "1,210 שקל" → 1210 */
function numberIn(text) {
  var m = String(text).replace(/,/g, '').match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function judge(qid, answer) {
  for (var i = 0; i < BASELINE_Q.length; i++) {
    if (BASELINE_Q[i].id === qid) {
      try { return BASELINE_Q[i].right(String(answer)); } catch (e) { return null; }
    }
  }
  return null;
}

function questionIn(text) {
  var t = String(text || '');
  for (var i = 0; i < BASELINE_Q.length; i++) {
    if (t.indexOf(BASELINE_Q[i].probe) !== -1) return BASELINE_Q[i].id;
  }
  return null;
}

function alreadyRecorded(id, q) {
  var rows = table('baseline');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id) && String(rows[i].q) === q) return true;
  }
  return false;
}

/**
 * השלב נגזר מהשיחה ולא מהצהרת המודל, מאותה סיבה.
 * ⚠️ **רק התור האחרון של אלעד נבדק.** סריקה אחורה על כל השיחה
 *    הייתה מחזירה baseline לנצח — שאלה שנשאלה פעם נשארת בתמלול —
 *    וההתקדמות לא הייתה מגיעה ל"המשימה" אף פעם.
 */
function lastEladTurn(turns) {
  for (var i = turns.length - 1; i >= 0; i--) {
    if (turns[i].role === 'elad') return turns[i];
  }
  return null;
}

function askedCount(turns) {
  var seen = {};
  for (var i = 0; i < turns.length; i++) {
    if (turns[i].role !== 'elad') continue;
    var q = questionIn(turns[i].text);
    if (q) seen[q] = true;
  }
  return Object.keys(seen).length;
}

function stageFrom(turns, done) {
  if (done) return 'handoff';
  var last = lastEladTurn(turns);
  if (last && questionIn(last.text)) return 'baseline';
  if (askedCount(turns) >= BASELINE_Q.length) return 'handoff';
  if (askedCount(turns) > 0) return 'baseline';
  return turns.length >= 3 ? 'role' : 'arrival';
}

/**
 * ⚠️ **הסיום לא נסמך על המודל.** בבדיקה הוא סגר את השיחה כמו שצריך
 *    — "תפתח את המשימה, נדבר תוך כדי" — והחזיר done: false. בלי
 *    הדגל הזה התלמיד **לא מגיע למשימה לעולם**, וזו אותה חסימה
 *    קשה שכבר עלתה כאן פעמיים.
 *
 *    הכלל: שש השאלות נשאלו, אין שאלה פתוחה בתור האחרון, ואלעד
 *    קיבל שני תורים אחרי האחרונה כדי למסור את המשימה.
 */
function doneFrom(turns, modelDone) {
  if (modelDone) return true;
  if (askedCount(turns) < BASELINE_Q.length) return false;

  var since = 0, hit = false;
  for (var i = turns.length - 1; i >= 0; i--) {
    if (turns[i].role !== 'elad') continue;
    if (questionIn(turns[i].text)) { hit = true; break; }
    since += 1;
  }
  return hit && since >= 2;
}

var STAGE_AVATAR = {
  arrival: 'neutral', role: 'explaining',
  baseline: 'thinking', handoff: 'presenting',
};

/**
 * השאלה הבאה בתור, לפי מה שכבר נשאל. **הניסוחים כאן חייבים להיות
 * זהים לאלה שב-onboarding.yml** — הם נשאלים שוב מילה במילה בשבוע 30.
 */
var BR = String.fromCharCode(10);

var STEMS = {
  q1_gross_net: 'חבר שלך מספר שהוא התחיל לעבוד ומרוויח 6,000 שקל בחודש. כמה כסף לדעתך נכנס לו בפועל לחשבון?',
  q2_percent: 'מוצר עולה 200 שקל ויש עליו הנחה של 25%. כמה תשלם?',
  q3_compound: 'שמת 1,000 שקל בבנק בריבית של 10% לשנה. כמה יהיה לך אחרי שנתיים?',
  q4_loans: 'לקחת הלוואה של 10,000 שקל ואתה מחזיר אותה על פני שלוש שנים. בסך הכול תחזיר יותר מ-10,000, פחות, או בדיוק 10,000?',
  q5_fees: 'שתי קרנות פנסיה משיגות בדיוק אותה תשואה. אחת גובה דמי ניהול של 0.2% והשנייה 2%. אחרי 30 שנה ההפרש בכסף יהיה: זניח, בינוני, או עצום?',
  q6_risk: 'יש לך כסף שתצטרך בעוד חודש. עדיף לשים אותו בהשקעה שיכולה לעלות 10% או לרדת 10%, או בפיקדון שנותן 2% בוודאות?',
};

function nextQuestion(turns, justSaid) {
  var asked = {};
  for (var i = 0; i < turns.length; i++) {
    if (turns[i].role !== 'elad') continue;
    var q = questionIn(turns[i].text);
    if (q) asked[q] = true;
  }
  if (questionIn(justSaid)) return null;          // כבר שאל, רק בלי סימן

  for (var k = 0; k < BASELINE_Q.length; k++) {
    var id = BASELINE_Q[k].id;
    if (!asked[id]) {
      // הראשונה מקבלת מסגור, כדי שלא תיפול על התלמיד מהאוויר
      return (k === 0)
        ? 'לפני שאתה נוגע במשימה הראשונה — יש לי שש שאלות קצרות על כסף. ' +
          'זה לא מבחן ואין לזה קשר לציון.' + BR + BR + STEMS[id]
        : STEMS[id];
    }
  }
  return 'אתה יודע מה ההבדל בין ברוטו לנטו?';      // handoff
}

function doOnboard(req) {
  var id = readToken(req.token);
  var key = prop('ANTHROPIC_API_KEY');
  if (!key) return { error: 'לא הוגדר מפתח API. ראה server/README.md' };

  var turns = onboardTurns(id);
  var text = String(req.message || '').trim();

  // הודעה ריקה = פתיחת השיחה. אלעד מתחיל.
  var history = turns.map(function (t) {
    return { role: t.role === 'elad' ? 'assistant' : 'user', content: t.text };
  });
  if (text) history.push({ role: 'user', content: text });

  // ⛔ **חייב להיגמר בהודעת תלמיד.** היסטוריה שנגמרת בתור של אלעד
  //    היא prefill, והמודל דוחה אותה ב-400. זה קורה בכל פתיחה מחדש
  //    של שיחה שנקטעה — התלמיד סגר את הדפדפן אחרי שאלעד דיבר.
  if (!history.length || history[history.length - 1].role !== 'user') {
    history.push({ role: 'user', content: '(התלמיד נכנס)' });
  }

  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      // ‏low ולא medium. השיחה מובנית היטב בתדריך ואינה דורשת עומק —
      // ומול תלמיד שמחכה, כל שנייה כאן נמדדת.
      output_config: { effort: 'low' },
      system: [{ type: 'text', text: ONBOARD_SYSTEM_PROMPT,
                 cache_control: { type: 'ephemeral' } }],
      messages: history,
    }),
    muteHttpExceptions: true,
  });

  if (res.getResponseCode() !== 200) {
    return { error: 'אלעד לא זמין כרגע — ' + apiError(res.getResponseCode(), res) };
  }

  var raw = '';
  var content = JSON.parse(res.getContentText()).content;
  for (var i = 0; i < content.length; i++) {
    if (content[i].type === 'text') raw += content[i].text;
  }

  var out = parseOnboard(raw);

  // על איזו שאלה התלמיד ענה עכשיו — לפי מה שאלעד שאל בתור הקודם
  var prev = null;
  for (var j = turns.length - 1; j >= 0; j--) {
    if (turns[j].role === 'elad') { prev = turns[j]; break; }
  }
  var answered = (text && prev) ? questionIn(prev.text) : null;

  // ⛔ **לפני הכתיבה לגיליון, ולא אחריה.** השרשור רץ קודם אחרי
  //    הכתיבה, ואז מה שהתלמיד ראה היה שונה ממה שנשמר — ואם
  //    התוספת היא שאלת מדידה, הגיליון לא ידע שהיא נשאלה,
  //    ‏askedCount לא היה סופר אותה, ואלעד היה שואל שוב.
  //    ‏done מחושב ראשון, אחרת מוסיפים שאלה להודעה האחרונה.
  out.done = doneFrom(turns.concat([{ role: 'elad', text: out.say }]), out.done);


  // ⚠️ **רשת ביטחון למבוי סתום.** הכלל כתוב בפרומפט, והמודל שבר אותו
  //    פעמיים: הודעה נכונה לגמרי שמסתיימת בנקודה, ולתלמיד אין מה
  //    להקליד. **אם אין סימן שאלה ולא סיימנו — מוסיפים את השאלה
  //    הבאה בתור.** דטרמיניסטי, ולכן לא יישבר שוב.
  //    ⛔ **וגם הודעה ריקה.** קרה בפועל בסוף שש השאלות: אלעד החזיר
  //       say ריק, התלמיד ראה בועה ריקה, ורק אחרי ששאל "לאן ממשיכים"
  //       השיחה התקדמה. ריק הוא מבוי סתום חמור יותר מנקודה.
  if (!out.done && out.say.indexOf('?') === -1) {
    var next = nextQuestion(turns, out.say);
    if (next) out.say = out.say ? out.say + '\n\n' + next : next;
  }
  if (!out.say) out.say = 'בוא נמשיך. יש לך שאלה לפני שנתחיל?';
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (text) sheet('onboard').appendRow([new Date(), id, 'student', text]);
    sheet('onboard').appendRow([new Date(), id, 'elad', out.say]);

    if (answered && !alreadyRecorded(id, answered)) {
      // ‏q, התשובה **וההתאמה** — כולם מהשרת. מהמודל נלקח רק ה-note,
      // שהוא היחיד שבאמת דורש שיפוט: נימוק שהתלמיד נתן מיוזמתו.
      var rec = (out.record && out.record.q === answered) ? out.record : {};
      var ok = judge(answered, text);
      sheet('baseline').appendRow([
        new Date(), id, nameOf(id), answered, text,
        ok === true ? 'yes' : (ok === false ? 'no' : ''),
        String(rec.note || ''),
      ]);
    }
  } finally {
    lock.releaseLock();
  }

  // השלב, האווטאר והסיום נגזרים מהשיחה. הצהרת המודל היא רמז, לא מקור.
  turns.push({ role: 'elad', text: out.say });
  out.stage = stageFrom(turns, out.done);
  out.avatar = STAGE_AVATAR[out.stage] || out.avatar || 'neutral';

  if (out.done) markOnboarded(id);
  return out;
}

/** המודל אמור להחזיר JSON. אם לא — לא מפילים שיחה על עיצוב. */
function parseOnboard(raw) {
  var t = String(raw).trim().replace(/^```(?:json)?/, '').replace(/```$/, '').trim();
  try {
    var o = JSON.parse(t);
    return {
      say: String(o.say || '').trim(),
      stage: String(o.stage || 'arrival'),
      avatar: String(o.avatar || 'neutral'),
      record: o.record || null,
      done: o.done === true,
    };
  } catch (e) {
    return { say: t, stage: 'arrival', avatar: 'neutral', record: null, done: false };
  }
}

function markOnboarded(id) {
  var sh = sheet('progress');
  var last = sh.getLastRow();
  var ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [];
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sh.getRange(i + 2, 5).setValue('yes');
      return;
    }
  }
  sh.appendRow([id, 1, '', new Date(), 'yes']);
}

// ═══ גיליון ═══════════════════════════════════════════════════════════

function sheet(name) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(SHEETS[name]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function table(name) {
  var sh = sheet(name);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var body = sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues();
  // ⚠️ **גם הכותרות מנורמלות.** כותרת עם רווח נגרר נותנת o['name ']
  //    במקום o['name'], ואז r.name הוא undefined — וכל שורה נכשלת
  //    בהשוואה בלי שום סימן שמשהו לא בסדר.
  return body.map(function (row) {
    var o = {};
    head.forEach(function (h, i) { o[norm(h)] = row[i]; });
    return o;
  });
}

function nameOf(id) {
  var rows = table('roster');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id)) return rows[i].name;
  }
  return '';
}

function prop(k) {
  return PropertiesService.getScriptProperties().getProperty(k);
}

// ═══ מתג החירום ═══════════════════════════════════════════════════════
//
// ⚠️ **להדליק רק כששיחת הקליטה לא עובדת ויש כיתה בחדר.**
//    כשהוא דלוק כולם עוברים ישר למשימה — **ושש שאלות הבסיס לא
//    נשאלות.** זה מוחק את נקודת ההשוואה מול שבוע 30, וזו הראיה
//    היחידה שיש שהחינוך הפיננסי עבד. **שיעור עדיף על ראיה, אבל
//    לכבות מיד אחר כך.**

function bypassOnboarding() {
  return prop('SKIP_ONBOARDING') === 'yes';
}

function toggleBypass() {
  var ui = SpreadsheetApp.getUi();
  var on = bypassOnboarding();
  if (!on) {
    var ok = ui.alert(
      'לדלג על שיחת הקליטה?',
      'כל התלמידים יעברו ישר למשימה, ושש שאלות הבסיס לא יישאלו.\n\n' +
      'זה מוחק את ההשוואה מול שבוע 30.\n\n' +
      'להדליק רק אם השיחה לא עובדת ויש כיתה בחדר.',
      ui.ButtonSet.YES_NO);
    if (ok !== ui.Button.YES) return;
  }
  PropertiesService.getScriptProperties()
    .setProperty('SKIP_ONBOARDING', on ? 'no' : 'yes');
  ui.alert(on ? 'שיחת הקליטה חזרה לפעול.'
              : '⚠️ דילוג פעיל. לכבות מיד אחרי השיעור.');
}

// ═══ תפריט למורה ══════════════════════════════════════════════════════

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('FinTech')
    .addItem('רענן לוח מעקב', 'rebuildDashboard')
    .addSeparator()
    .addItem('הכן את הגיליונות', 'setupSheets')
    .addItem('צור קודים לתלמידים חדשים', 'generateCodes')
    .addItem('בדוק שהמפתח עובד', 'testKey')
    .addItem('תקן קודים שהפכו לתאריכים', 'fixCodeColumn')
    .addSeparator()
    .addItem('פתח שבוע לכיתה…', 'setActiveWeek')
    .addItem('קבע סיסמת מורה…', 'setTeacherPassword')
    .addSeparator()
    // הבחינות — ההיגיון ב-ExamActions.gs. הפתיחה עצמה היא "פתח שבוע":
    // ‏98 = בחינת הכנה, 99 = בחינה מסכמת.
    .addItem('מצב הבחינות', 'examStatus')
    .addItem('חשב ציונים סופיים', 'examComputeGrades')
    .addItem('פתח בחינה מחדש לתלמיד…', 'examReopenStudent')
    .addSeparator()
    .addItem('איזו גרסה שמורה כאן?', 'showVersion')
    .addSeparator()
    .addItem('גבה עכשיו', 'backupNow')
    .addItem('הפעל גיבוי יומי', 'installDailyBackup')
    .addSeparator()
    .addItem('⚠ דלג על שיחת הקליטה (חירום)', 'toggleBypass')
    .addToUi();
}

// ═══ פתיחת שבוע ═══════════════════════════════════════════════════════
//
// ⚠️ **זה משנה מה כל הכיתה רואה בטעינה הבאה.** אין כאן פריסה ואין
//    דחיפה — רק המספר. שבוע שלא נארז ב-content.js לא יוצג, והאפליקציה
//    תיפול חזרה לשבוע ברירת המחדל; לכן הרשימה שבהודעה היא מה שקובע.

function setActiveWeek() {
  var ui = SpreadsheetApp.getUi();
  var now = activeWeek();
  var res = ui.prompt(
    'פתיחת שבוע לכיתה',
    'השבוע הפעיל כרגע: ' + now + '\n\n' +
    'הקלד מספר שבוע חדש.\n' +
    'התלמידים יראו אותו בטעינה הבאה של מסך העבודה.\n\n' +
    '⚠️ יש לוודא שהשבוע ארוז באפליקציה — אחרת הוא לא יוצג.\n\n' +
    'בחינות:\n' +
    '  98 — בחינת הכנה (תרגול, עם ציון מיד בסוף)\n' +
    '  99 — בחינה מסכמת (ללא ציון מיד בסוף)',
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;

  var n = Number(String(res.getResponseText()).trim());
  if (!isWeekAllowed(n)) {
    ui.alert('מספר לא תקין. שבוע לימוד בין 1 ל-30, או 98 / 99 לבחינה.');
    return;
  }
  PropertiesService.getScriptProperties().setProperty('ACTIVE_WEEK', String(n));

  // ⚠️ **פתיחת בחינה אינה פעולה שגרתית, והמסך אומר את זה.** המורה
  //    צריך לדעת שמרגע זה כל הכיתה בטעינה הבאה נכנסת לבחינה.
  var slug = typeof examForWeek === 'function' ? examForWeek(n) : '';
  if (slug) {
    ui.alert('🔓 ' + (EXAMS[slug] ? EXAMS[slug].label : slug) + ' פתוחה.\n\n' +
             'כל תלמיד שייכנס עכשיו יגיע ישר לבחינה.\n' +
             'מי שיש לו חריגה אישית בגיליון overrides יישאר בשבוע שלו.\n\n' +
             'לסגירה — פתח כאן שוב את שבוע הלימוד.');
    return;
  }
  ui.alert('שבוע ' + n + ' פתוח.\n\n' +
           'תלמיד שהמסך שלו פתוח כרגע יעבור אליו ברענון הבא.\n' +
           'העבודה על השבוע הקודם נשמרה ולא נמחקה.');
}

// ═══ סיסמת המורה ══════════════════════════════════════════════════════
//
// ⛔ **הסיסמה היא מה שמגן על תמלולי השיחות של התלמידים.** היא נשמרת
//    בהגדרות הסקריפט, לא בקוד ולא בגיליון, ולכן היא לא נוסעת לגיט ולא
//    נראית למי שפותח את הגיליון. **לא לבחור את אותה סיסמה של משהו אחר.**

function setTeacherPassword() {
  var ui = SpreadsheetApp.getUi();
  var has = !!prop('TEACHER_PASSWORD');
  var res = ui.prompt(
    'סיסמת כניסה לפאנל המורה',
    (has ? 'קיימת סיסמה. הקלדה כאן מחליפה אותה.\n\n'
         : 'אין עדיין סיסמה, והפאנל חסום.\n\n') +
    'בחר סיסמה באורך 8 תווים לפחות.\n' +
    'השאר ריק כדי לבטל את הפאנל לגמרי.',
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;

  var pass = String(res.getResponseText()).trim();
  var props = PropertiesService.getScriptProperties();
  if (!pass) {
    props.deleteProperty('TEACHER_PASSWORD');
    ui.alert('הסיסמה נמחקה. הפאנל חסום לכולם.');
    return;
  }
  if (pass.length < 8) { ui.alert('קצרה מדי. נדרשים 8 תווים לפחות.'); return; }
  props.setProperty('TEACHER_PASSWORD', pass);
  props.deleteProperty('ADMIN_FAILS');
  ui.alert('הסיסמה נקבעה.\n\nהפאנל: app/teacher.html באתר, עם הסיסמה הזאת.');
}

// ═══ איזו גרסה שמורה בעורך ════════════════════════════════════════════
//
// ⚠️ **"שמור בעורך" ו"פרוס לתלמידים" הם שני דברים שונים**, ועד היום
//    אפשר היה לראות רק את השני: הכתובת `/exec` מחזירה את מה שפרוס.
//    הפריט הזה אומר מה **שמור כאן**, והוא רץ מהקוד שבעורך — כלומר
//    עצם הופעתו בתפריט כבר מוכיחה שההדבקה נקלטה.

function showVersion() {
  SpreadsheetApp.getUi().alert(
    'הגרסה ששמורה בעורך: ' + VERSION + '\n\n' +
    'זו אינה בהכרח הגרסה שהתלמידים מקבלים. את זו רואים בכתובת ה-exec,\n' +
    'והיא משתנה רק אחרי Deploy → Manage deployments → New version.\n\n' +
    'פריטי התפריט כאן עובדים מהקוד השמור, בלי קשר לפריסה.');
}

// ═══ גיבוי ════════════════════════════════════════════════════════════
//
// ⚠️ **הסיכון האמיתי היחיד שנותר לנתוני התלמידים.** פריסה ודחיפה לא
//    נוגעות בגיליון; מיון שגוי, מחיקת שורות או Ctrl+Z שהגיע מאוחר מדי —
//    כן, והם בלתי הפיכים. עותק יומי הוא ההבדל בין תקלה לאובדן שנה.
//
// ⚠️ **העותק כולל את הסקריפט, ואינו פרוס.** הוא קובץ בדרייב ותו לא,
//    ולכן הוא לא יענה לאף תלמיד ולא יתחרה בשרת האמיתי.

var BACKUP_FOLDER = 'FinTech Academy — גיבויים';
var BACKUP_KEEP = 14;

function backupFolder() {
  var it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
}

/** מריץ הטריגר היומי. מחזיר את שם העותק כדי שהתפריט יוכל להציג אותו. */
function dailyBackup() {
  var ss = SpreadsheetApp.getActive();
  var folder = backupFolder();
  var stamp = Utilities.formatDate(new Date(), tz(), 'yyyy-MM-dd HH:mm');
  var name = ss.getName() + ' · ' + stamp;
  DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  pruneBackups(folder);
  return name;
}

/** ⚠️ **רק עותקים שנוצרו כאן.** קובץ אחר שהמורה שם בתיקייה לא ייגע. */
function pruneBackups(folder) {
  var ss = SpreadsheetApp.getActive();
  var mine = [];
  var files = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
  while (files.hasNext()) {
    var f = files.next();
    if (f.getName().indexOf(ss.getName() + ' · ') === 0) {
      mine.push({ file: f, at: f.getDateCreated().getTime() });
    }
  }
  mine.sort(function (a, b) { return b.at - a.at; });      // חדש ראשון
  for (var i = BACKUP_KEEP; i < mine.length; i++) mine[i].file.setTrashed(true);
}

function backupNow() {
  var ui = SpreadsheetApp.getUi();
  try {
    var name = dailyBackup();
    ui.alert('הגיבוי נוצר.\n\n' + name + '\n\nבתיקייה "' + BACKUP_FOLDER +
             '" בדרייב. נשמרים ' + BACKUP_KEEP + ' עותקים אחרונים.');
  } catch (e) {
    ui.alert('הגיבוי נכשל: ' + e.message);
  }
}

/** ⚠️ **מוחק טריגר קודם לפני שיוצר חדש** — אחרת מצטברים גיבויים כפולים. */
function installDailyBackup() {
  var ui = SpreadsheetApp.getUi();
  var all = ScriptApp.getProjectTriggers();
  var removed = 0;
  for (var i = 0; i < all.length; i++) {
    if (all[i].getHandlerFunction() === 'dailyBackup') {
      ScriptApp.deleteTrigger(all[i]);
      removed++;
    }
  }
  ScriptApp.newTrigger('dailyBackup').timeBased().atHour(2).everyDays(1).create();
  ui.alert('גיבוי יומי פעיל, כל לילה בסביבות 02:00.' +
           (removed ? '\n\n(הוסר טריגר קודם כדי שלא יגובה פעמיים.)' : '') +
           '\n\nהעותקים: תיקיית "' + BACKUP_FOLDER + '" בדרייב, ' +
           BACKUP_KEEP + ' אחרונים.');
}

// ═══ לוח המעקב ════════════════════════════════════════════════════════
//
// שורה לתלמיד, נבנית מחדש מהגיליונות האחרים. **אפשר למחוק אותו בכל
// רגע** — הוא נגזרת, לא מקור.
//
// ⚠️ העמודה שבאמת שווה משהו היא **"מצב"**. השאר הוא ספירה; היא
//    התשובה לשאלה היחידה שמעניינת אותך תוך כדי שיעור — מי תקוע.

var DASH = ['id', 'שם', 'קליטה', 'בסיס', 'הגשות', 'בדיקות', 'שיחות',
            'פעילות אחרונה', 'מצב'];

function rebuildDashboard() {
  var roster = table('roster');
  var prog = index(table('progress'), 'id');
  var subs = table('submissions');
  var chats = table('chat');
  var base = table('baseline');
  var onb = table('onboard');

  var rows = roster.filter(function (r) { return String(r.name).trim(); })
    .map(function (r) {
      var id = String(r.id);
      var p = prog[id];
      var mySubs = subs.filter(function (s) { return String(s.id) === id; });
      var last = mySubs[mySubs.length - 1];
      var myBase = base.filter(function (b) { return String(b.id) === id; });
      var matched = myBase.filter(function (b) {
        return String(b.matched) === 'yes';
      }).length;
      var talk = chats.filter(function (c) {
        return String(c.id) === id && c.role === 'student';
      }).length;

      var seen = p && p.updated ? new Date(p.updated) : null;
      var obDone = p && String(p.onboarded) === 'yes';
      var started = onb.some(function (o) { return String(o.id) === id; });

      return [
        id, r.name,
        obDone ? '✓' : (started ? 'באמצע' : '—'),
        myBase.length ? matched + '/' + myBase.length : '—',
        mySubs.length,
        last ? last.visiblePass + '/' + last.visibleTotal : '—',
        talk,
        seen || '',
        statusOf({ obDone: obDone, started: started, subs: mySubs.length,
                   last: last, talk: talk, seen: seen }),
      ];
    });

  var sh = sheet('dashboard');
  sh.clear();
  sh.appendRow(DASH);
  sh.setFrozenRows(1);
  if (rows.length) sh.getRange(2, 1, rows.length, DASH.length).setValues(rows);
  sh.getRange(2, 8, Math.max(rows.length, 1), 1).setNumberFormat('HH:mm');
  sh.autoResizeColumns(1, DASH.length);

  SpreadsheetApp.getUi().alert(rows.length + ' תלמידים. הלוח מעודכן.');
}

/**
 * ⚠️ **"תקוע" הוא לא "לא הגיש".** תלמיד שעובד בשקט ולא הגיש עדיין הוא
 *    תלמיד שעובד. מה שמסמן מצוקה הוא **הרבה שאלות בלי התקדמות**, או
 *    שקט ממושך אחרי שהתחיל.
 */
function statusOf(x) {
  if (!x.started) return 'לא נכנס';
  if (!x.obDone) return 'בשיחת קליטה';

  var quietMin = x.seen ? (Date.now() - x.seen.getTime()) / 60000 : 999;

  if (x.last && x.last.visiblePass === x.last.visibleTotal) return '✓ הגיש, הכול עובר';
  if (x.subs) return 'הגיש · ' + x.last.visiblePass + '/' + x.last.visibleTotal;
  if (x.talk >= 6) return '⚠ הרבה שאלות, לא הגיש';
  if (quietMin > 20) return '⚠ שקט ' + Math.round(quietMin) + ' דק׳';
  return 'עובד';
}

function index(rows, key) {
  var m = {};
  for (var i = 0; i < rows.length; i++) m[String(rows[i][key])] = rows[i];
  return m;
}

function setupSheets() {
  Object.keys(SHEETS).forEach(function (n) { sheet(n); });
  SpreadsheetApp.getUi().alert(
    'מוכן.\n\nעכשיו הדבק ב-roster את שמות התלמידים בעמודת name, ' +
    'ואז הרץ "צור קודים לתלמידים חדשים".');
}

/** ממלא id ו-code לכל שורה שיש בה שם ואין בה קוד. */
function generateCodes() {
  var sh = sheet('roster');
  var last = sh.getLastRow();
  if (last < 2) { SpreadsheetApp.getUi().alert('אין שמות ב-roster'); return; }

  var rng = sh.getRange(2, 1, last - 1, 5);
  var vals = rng.getValues();
  var made = 0;
  for (var i = 0; i < vals.length; i++) {
    var name = String(vals[i][1]).trim();
    if (!name) continue;
    if (!vals[i][0]) vals[i][0] = 'S' + Utilities.formatString('%03d', i + 1);
    if (!vals[i][2]) {
      vals[i][2] = String(Math.floor(100000 + Math.random() * 900000));
      made++;
    }
    if (!vals[i][4]) vals[i][4] = 'yes';
  }
  rng.setValues(vals);
  SpreadsheetApp.getUi().alert('נוצרו ' + made + ' קודים חדשים.');
}

/**
 * מחזיר את עמודת הקודים לטקסט, ומקבע את התצוגה כטקסט רגיל.
 *
 * ⚠️ **השרת כבר מסתדר עם תאריכים** — ‏norm ממיר אותם חזרה. הפונקציה
 *    הזאת מיותרת לתפקוד ונחוצה לשפיות: קוד שנראה בתא כמו `19/02/2011`
 *    הוא קוד שאי אפשר להקריא לתלמיד.
 */
function fixCodeColumn() {
  var sh = sheet('roster');
  var last = sh.getLastRow();
  if (last < 2) { SpreadsheetApp.getUi().alert('אין שורות ב-roster'); return; }

  var rng = sh.getRange(2, 3, last - 1, 1);      // עמודה C = code
  var vals = rng.getValues();
  var fixed = 0;
  for (var i = 0; i < vals.length; i++) {
    var d = cellDate(vals[i][0]);
    if (d !== null) { vals[i][0] = d; fixed++; }
    else vals[i][0] = norm(vals[i][0]);
  }
  rng.setNumberFormat('@');                      // טקסט רגיל, לא תאריך
  rng.setValues(vals);

  SpreadsheetApp.getUi().alert(
    fixed + ' קודים היו תאריכים והוחזרו לטקסט.\n\n' +
    'העמודה מקובעת עכשיו כטקסט — הדבקה חדשה לא תהפוך שוב.');
}

function testKey() {
  var key = prop('ANTHROPIC_API_KEY');
  if (!key) { SpreadsheetApp.getUi().alert('לא הוגדר ANTHROPIC_API_KEY'); return; }
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({
      model: MODEL, max_tokens: 32,
      messages: [{ role: 'user', content: 'ping' }],
    }),
    muteHttpExceptions: true,
  });
  SpreadsheetApp.getUi().alert(res.getResponseCode() === 200
    ? 'המפתח עובד. המודל: ' + MODEL
    : 'שגיאה ' + res.getResponseCode() + '\n\n' + res.getContentText().slice(0, 300));
}
