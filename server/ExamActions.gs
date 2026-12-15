/**
 * FinTech Academy — הבחינות, בתוך מערכת הקורס
 *
 * ⛔ **אין כאן doGet ואין doPost.** הם יושבים ב-Code.gs, ושם בלבד.
 *    הקובץ הזה מוסיף פעולות ל-ACTIONS ותו לא. פרויקט Apps Script
 *    אחד, פריסה אחת, כתובת אחת — וזה מה שמאפשר לפתוח בחינה בדיוק
 *    כמו שפותחים שבוע.
 *
 * ⛔ **הבחינה נפתחת דרך השבוע הפעיל, לא דרך מתג משלה.** שבוע 98 הוא
 *    בחינת ההכנה, שבוע 99 הבחינה המסכמת. אין מתג שני שאפשר לשכוח
 *    דלוק, ומי שיש לו חריגה אישית ב-overrides נשאר בשבוע שלו —
 *    כלומר תלמיד שנשאר מאחור לא נגרר לבחינה.
 *
 * ⛔ **השאלות אינן באתר הסטטי.** ‏GitHub Pages ציבורי. הן יושבות
 *    ב-ExamQuestions.gs ונשלחות רק אחרי אסימון תקף וכשהשבוע הפעיל
 *    של אותו תלמיד הוא שבוע בחינה.
 *
 * ⚠️ **‏EXAM_KEYS לעולם אינו נשלח ללקוח.** הבדיקה של חלק א' נעשית כאן.
 *
 * ⚠️ **הפריסה הזאת דורשת הרשאת Drive חדשה** — הקובץ כותב עותק של כל
 *    בחינה לתיקייה. בפריסה הראשונה אחרי הוספת הקובץ גוגל תבקש אישור
 *    מחדש. **לאשר לפני יום הבחינה, לא ביום הבחינה.**
 */

// ═══ אילו שבועות הם בחינה ══════════════════════════════════════════════
//
// ⚠️ **המספרים האלה מופיעים גם ב-app/teacher.js ובניתוב של login.js.**
//    שינוי כאן בלי שינוי שם ישאיר את התלמיד במסך העבודה עם משימה
//    שאינה קיימת.

var EXAM_WEEKS = {
  98: 'exam-practice',
  99: 'exam-01',
};

/** מזהה הבחינה לשבוע נתון, או '' אם זה שבוע לימוד רגיל. */
function examForWeek(week) {
  return EXAM_WEEKS[Number(week)] || '';
}

/** מזהה הבחינה של תלמיד מסוים, לפי השבוע שלו. ‏'' = אין בחינה. */
function examForStudent(id) {
  return examForWeek(weekFor(id));
}

var EXAM_MAX_ANSWER = 4000;       // תקרה לתשובה פתוחה בודדת
var EXAM_MAX_PAYLOAD = 40000;     // תא בגיליון מוגבל ל-50,000 תווים

// ═══ השאלות ═══════════════════════════════════════════════════════════

/**
 * ⛔ **כאן נשמר הסוד.** השאלות יוצאות רק אחרי אסימון תקף, רק כששבוע
 *    הבחינה פתוח לאותו תלמיד, ורק אם הוא עוד לא הגיש.
 */
function doExamQuestions(req) {
  var id = readToken(req.token);
  var slug = examForStudent(id);
  if (!slug) return { error: 'הבחינה אינה פתוחה' };
  if (typeof EXAMS === 'undefined' || !EXAMS[slug]) {
    return { error: 'השאלות לא נטענו בשרת (חסר ExamQuestions.gs)' };
  }
  var attempt = examAttempt(id, slug);
  // ⚠️ **תלמיד שהגיש אינו מקבל שגיאה אלא את המצב שלו.** לפני הבדיקה —
  //    "הוגש, ממתין לבדיקה". אחריה — הציון והטעויות. זה המסך שבו
  //    הוא מקבל את המשוב, ולכן אותה כתובת משמשת גם אחרי הבחינה.
  if (attempt.submitted) {
    return { submitted: attempt.submitted, results: examResultsFor(id, slug) };
  }
  examTouch(id, slug, nameOf(id), req.machine, null);

  var exam = EXAMS[slug];
  return {
    exam: {
      id: exam.id, label: exam.label, title: exam.title,
      totalPoints: exam.totalPoints, questions: exam.questions,
    },
    answers: examDraft(id, slug),
  };
}

// ═══ טיוטה ════════════════════════════════════════════════════════════

/**
 * ⚠️ **זה מה שמציל מחשב שנופל באמצע בחינה.** במעבדה זה קורה: הפעלה
 *    מחדש, דפדפן שנסגר, תלמיד שסוגר לשונית. הטיוטה נדרסת בכל שמירה,
 *    והכניסה הבאה מחזירה אותה.
 */
function doExamSave(req) {
  var id = readToken(req.token);
  var slug = examForStudent(id);
  if (!slug) return { error: 'הבחינה אינה פתוחה' };
  if (examAttempt(id, slug).submitted) return { error: 'הבחינה כבר הוגשה' };

  var answers = examCleanAnswers(slug, req.answers);
  var blob = JSON.stringify(answers);
  if (blob.length > EXAM_MAX_PAYLOAD) {
    return { error: 'התשובות ארוכות מדי. קצר תשובה פתוחה אחת ונסה שוב.' };
  }

  examUpsert('examDrafts', [id, slug], [id, slug, new Date(), blob]);
  examTouch(id, slug, null, req.machine, Object.keys(answers).length);
  return { ok: true, at: new Date().toISOString() };
}

/**
 * ⚠️ **התשובות נקיות לפני שהן נוגעות בגיליון.** מה שמגיע מהדפדפן הוא
 *    קלט, גם כשהדפדפן שלנו — שאלה שאינה בבחינה, אינדקס מחוץ לתחום,
 *    או תשובה באורך מגה-בייט.
 */
function examCleanAnswers(slug, raw) {
  var out = {};
  if (!raw || typeof raw !== 'object') return out;
  var byN = {};
  EXAMS[slug].questions.forEach(function (q) { byN[String(q.n)] = q; });

  Object.keys(raw).forEach(function (k) {
    var q = byN[String(Number(k))];
    if (!q) return;
    var v = raw[k];
    if (q.options && q.options.length) {
      var i = Number(v);
      if (!isFinite(i) || i < 0 || i >= q.options.length) return;
      out[q.n] = i;
    } else {
      var s = String(v == null ? '' : v);
      if (!s.trim()) return;
      out[q.n] = s.slice(0, EXAM_MAX_ANSWER);
    }
  });
  return out;
}

// ═══ הגשה ═════════════════════════════════════════════════════════════

/**
 * ⚠️ **סדר הפעולות אינו שרירותי.** הקובץ בתיקייה נכתב **לפני** שהניסיון
 *    מסומן כמוגש: אם כתיבת הקובץ נכשלת, התלמיד מקבל שגיאה ויכול להגיש
 *    שוב. הסדר ההפוך היה משאיר בחינה "מוגשת" בלי שום עותק של התשובות.
 */
function doExamSubmit(req) {
  var id = readToken(req.token);
  var slug = examForStudent(id);
  if (!slug) return { error: 'הבחינה אינה פתוחה' };
  if (typeof EXAMS === 'undefined' || !EXAMS[slug]) {
    return { error: 'השאלות לא נטענו בשרת. אל תסגור את הדף — קרא למורה.' };
  }
  var attempt = examAttempt(id, slug);
  if (attempt.submitted) {
    return { error: 'הבחינה שלך כבר הוגשה ב' + attempt.submitted };
  }

  var answers = examCleanAnswers(slug, req.answers);
  var name = nameOf(id) || attempt.name;
  var score = examScore(slug, answers);
  var now = new Date();
  var exam = EXAMS[slug];

  // ⛔ **הטיוטה נדרסת בתשובות שהוגשו, וזו לא ייעול אלא תיקון.**
  //    ‏examResultsFor משחזר את מה שהתלמיד ענה מתוך examDrafts, אבל
  //    הטיוטה מחזיקה את השמירה האוטומטית **האחרונה** — לא את ההגשה.
  //    תלמיד ששינה תשובה ולחץ הגשה לפני שהשמירה הספיקה לעבור היה
  //    מקבל מסך משוב שלא תואם את הציון שלו: הציון לפי מה שהגיש,
  //    הסימונים לפי מה שנשמר קודם. **נמדד בהרצה מלאה של השרת.**
  //    מרגע ההגשה הטיוטה היא ההגשה.
  examUpsert('examDrafts', [id, slug], [id, slug, now, JSON.stringify(answers)]);

  // ⚠️ הקובץ ושורות חלק ב' קודם, ורק אחר כך הנעילה.
  var doc = examWriteRecord(id, name, slug, answers, score, now);
  examWriteOpen(id, name, slug, answers);

  examUpsert('examResults', [id, slug], [
    now, id, name, slug, exam.label, score.pass, score.total,
    score.points, '', '', score.perChapter, doc.url,
  ]);
  examTouch(id, slug, name, req.machine,
            Object.keys(answers).length, now);

  // ⚠️ **שורה גם ב-submissions, ובכוונה.** זה מה שגורם לפאנל המורה
  //    להראות את הבחינה בדיוק כמו שבוע רגיל — מי הגיש, מתי, וכמה.
  //    ‏week 98/99 אינו שבוע לימוד, ולכן tools/run_week.py לא ייגע בו.
  sheet('submissions').appendRow([
    now, id, name, Number(weekFor(id)), score.pass, score.total,
    'בחינה · ' + exam.label,
  ]);

  // ⛔ **אין ציון ואין משוב בהגשה, וזו הכרעה של המורה ב-2026-12-15.**
  //    חלק ב' נבדק ביד, ולכן בהגשה אין ציון — יש חצי ציון. מסך
  //    שמראה "30" בלי 40 הנקודות של חלק ב' נקרא כציון סופי, ותלמיד
  //    שענה מצוין על השאלות הפתוחות הולך הביתה בטוח שנכשל.
  //    ⚠️ **וגם: משוב מיידי מגלה את מפתח חלק א'** לתלמיד שסיים
  //    בדקה העשירית, בזמן שכל השאר עוד נבחנים באותו חדר.
  //    המשוב המלא נפתח אחרי שהמורה בודק — ראה examResultsFor.
  return {
    ok: true, at: now.toISOString(),
    answered: Object.keys(answers).length,
    questions: exam.questions.length,
  };
}

/**
 * מה שהתלמיד רואה אחרי שהמורה בדק. ‏null = עדיין לא נבדק.
 *
 * ⛔ **נפתח רק כש-grade מלא בגיליון examResults.** העמודה הזאת נכתבת
 *    ב"חשב ציונים סופיים", כלומר אחרי שחלק ב' נוקד. **עד אז התלמיד
 *    לא רואה כלום** — לא ציון חלקי ולא תשובות נכונות.
 */
function examResultsFor(id, slug) {
  var rows = table('examResults');
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (norm(r.id) !== norm(id) || norm(r.exam) !== slug) continue;
    if (r.grade === '' || r.grade === null || r.grade === undefined) return null;

    var answers = examDraft(id, slug);
    return {
      grade: Number(r.grade),
      mcqPoints: Number(r.mcqPoints || 0),
      openPoints: Number(r.openPoints || 0),
      mcqMax: mcqMax(slug),
      openMax: EXAMS[slug].totalPoints - mcqMax(slug),
      pass: Number(r.mcqPass || 0),
      total: Number(r.mcqTotal || 0),
      perChapter: String(r.perChapter || ''),
      review: examReview(slug, answers),
      open: examOpenFor(id, slug),
    };
  }
  return null;
}

/** ניקוד חלק ב' לכל שאלה, כפי שהמורה נתן אותו. */
function examOpenFor(id, slug) {
  var rows = table('examOpen'), out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (norm(r.id) !== norm(id) || norm(r.exam) !== slug) continue;
    out.push({
      n: Number(r.q), chapter: Number(r.chapter),
      maxPoints: Number(r.maxPoints || 0),
      points: r.points === '' ? null : Number(r.points),
      question: String(r.question || ''),
      answer: String(r.answer || ''),
    });
  }
  return out;
}

function mcqMax(slug) {
  var sum = 0;
  EXAMS[slug].questions.forEach(function (q) {
    if (q.options && q.options.length) sum += q.points;
  });
  return sum;
}

/**
 * מה התלמיד רואה אחרי ההגשה: כל שאלה אמריקאית, מה ענה ומה הנכונה.
 *
 * ⚠️ **גם הנכונות ולא רק הטעויות.** תלמיד שרואה רק את מה שפספס לא
 *    יודע אם ענה נכון או ניחש; הרשימה המלאה היא מה שהופכת את המסך
 *    הזה לדף חזרה.
 * ⚠️ **חלק ב' אינו כאן.** אין לו תשובה אחת נכונה, והוא ייבדק ביד.
 *    להציג לו "נכון/לא נכון" היה שקר.
 */
function examReview(slug, answers) {
  var key = EXAM_KEYS[slug] || {};
  var out = [];
  EXAMS[slug].questions.forEach(function (q) {
    if (!(q.options && q.options.length)) return;
    var right = key[String(q.n)];
    var mine = answers[q.n];
    out.push({
      n: q.n, chapter: q.chapter, chapterTitle: q.chapterTitle || '',
      text: q.text, code: q.code || null, options: q.options,
      points: q.points, mine: mine === undefined ? null : mine,
      correct: right === undefined ? null : right,
      ok: mine !== undefined && mine === right,
    });
  });
  return out;
}

/** בדיקת חלק א' מול EXAM_KEYS. חלק ב' אינו נבדק כאן ולא ייבדק. */
function examScore(slug, answers) {
  var key = EXAM_KEYS[slug] || {};
  var byChapter = {}, pass = 0, total = 0, points = 0;
  EXAMS[slug].questions.forEach(function (q) {
    if (!(q.options && q.options.length)) return;
    total++;
    var c = byChapter[q.chapter] || (byChapter[q.chapter] = { p: 0, t: 0 });
    c.t++;
    if (key[String(q.n)] !== undefined && answers[q.n] === key[String(q.n)]) {
      pass++; points += q.points; c.p++;
    }
  });
  var per = Object.keys(byChapter).sort(function (a, b) { return a - b; })
    .map(function (ch) {
      return 'פרק ' + ch + ': ' + byChapter[ch].p + '/' + byChapter[ch].t;
    }).join(' · ');
  return { pass: pass, total: total, points: points, perChapter: per };
}

// ═══ התיקייה היעודית ══════════════════════════════════════════════════
//
// ⚠️ **התיקייה נוצרת פעם אחת, והמזהה נשמר.** ‏getFoldersByName היה
//    מחזיר תיקייה אחרת אם יש שתיים באותו שם, ו-createFolder בכל הגשה
//    היה יוצר תיקייה לכל תלמיד.

function examFolder(slug) {
  var label = (EXAMS[slug] && EXAMS[slug].label) || slug;
  var propKey = 'EXAM_FOLDER_' + slug.replace(/-/g, '_');
  var id = prop(propKey);
  if (id) {
    try { return DriveApp.getFolderById(id); }
    catch (e) { /* נמחקה או נזרקה לאשפה. נוצרת מחדש למטה */ }
  }
  var f = DriveApp.createFolder('FinTech · ' + label + ' · הגשות');
  PropertiesService.getScriptProperties().setProperty(propKey, f.getId());
  return f;
}

/**
 * העותק המלא של הבחינה, קובץ אחד לתלמיד בתיקייה.
 *
 * ⚠️ **‏HTML ולא Google Doc, וזו הכרעה של זמן.** בנייה עם DocumentApp
 *    היא עשרות קריאות API, והיא יכולה לקחת יותר מהזמן שהלקוח מחכה.
 *    **הגשה שנופלת בפסק זמן היא בחינה שהתלמיד חושב שאיבד.**
 *    ‏createFile היא קריאה אחת. הקובץ נפתח בדפדפן ונדפס.
 * ⚠️ **בדיקת חלק ב' אינה כאן אלא בגיליון examOpen** — שם אפשר למיין
 *    לפי שאלה ולבדוק את כל הכיתה באותה אמת מידה.
 */
function examWriteRecord(id, name, slug, answers, score, when) {
  var exam = EXAMS[slug];
  var stamp = Utilities.formatDate(when, tz(), 'yyyy-MM-dd HH:mm');
  var h = [];
  h.push('<!DOCTYPE html><html lang="he" dir="rtl"><head>');
  h.push('<meta charset="utf-8">');
  h.push('<title>' + examEsc(name) + ' · ' + examEsc(exam.title) + '</title>');
  h.push('<style>' +
    'body{font-family:"Assistant","Segoe UI",Arial,sans-serif;max-width:46rem;' +
    'margin:2rem auto;padding:0 1rem;line-height:1.7;color:#1E2A38}' +
    'h1{font-size:1.5rem;margin:0 0 .25rem}' +
    '.meta{color:#5A6472;font-size:.9rem;margin-bottom:1.5rem}' +
    'h2{font-size:1.1rem;border-bottom:2px solid #E3E6EF;padding-bottom:.3rem;' +
    'margin-top:2rem}' +
    'table{border-collapse:collapse;width:100%;font-size:.92rem}' +
    'th,td{border:1px solid #E3E6EF;padding:.35rem .5rem;text-align:right}' +
    'th{background:#F8F9FD}' +
    '.ok{color:#16A34A;font-weight:700}.no{color:#E24C4C;font-weight:700}' +
    '.q{margin-top:1.25rem;font-weight:600}' +
    '.a{white-space:pre-wrap;background:#F8F9FD;border:1px solid #E3E6EF;' +
    'border-right:3px solid #3D6FE5;border-radius:8px;padding:.6rem .8rem;' +
    'margin-top:.35rem;unicode-bidi:plaintext}' +
    '.none{color:#9AA3B2;font-style:italic}' +
    'code{font-family:Consolas,"Courier New",monospace;unicode-bidi:plaintext}' +
    'pre{background:#1E2A38;color:#E8EDF7;padding:.7rem .9rem;border-radius:8px;' +
    'direction:ltr;text-align:left;overflow-x:auto;font-size:.85rem}' +
    '</style></head><body>');
  h.push('<h1>' + examEsc(name) + '</h1>');
  h.push('<div class="meta">מזהה ' + examEsc(id) + ' · הוגש ' + stamp +
         ' · ' + examEsc(exam.title) + '</div>');

  // ── חלק א' ──
  h.push('<h2>חלק א\' · ' + score.pass + ' מתוך ' + score.total +
         ' (' + score.points + ' נקודות) · ' + examEsc(score.perChapter) +
         '</h2>');
  h.push('<table><tr><th>#</th><th>תשובת התלמיד</th><th>הנכונה</th>' +
         '<th></th><th>השאלה</th></tr>');
  var key = EXAM_KEYS[slug] || {};
  exam.questions.forEach(function (q) {
    if (!(q.options && q.options.length)) return;
    var mine = answers[q.n];
    var right = mine !== undefined && mine === key[String(q.n)];
    h.push('<tr><td>' + q.n + '</td>' +
      '<td>' + (mine === undefined ? '<span class="none">לא ענה</span>'
                : examEsc(EXAM_LETTERS[mine]) + '. ' + examRich(q.options[mine])) +
      '</td>' +
      '<td>' + examEsc(EXAM_LETTERS[key[String(q.n)]]) + '</td>' +
      '<td class="' + (right ? 'ok">✓' : 'no">✗') + '</td>' +
      '<td>' + examRich(q.text) + '</td></tr>');
  });
  h.push('</table>');

  // ── חלק ב' ──
  h.push('<h2>חלק ב\' · תשובות פתוחות · לבדיקה</h2>');
  exam.questions.forEach(function (q) {
    if (q.options && q.options.length) return;
    h.push('<div class="q">' + q.n + '. ' + examRich(q.text) +
           ' <span class="meta">(' + q.points + ' נק\' · פרק ' + q.chapter +
           ')</span></div>');
    if (q.code) h.push('<pre>' + examEsc(q.code) + '</pre>');
    var a = answers[q.n];
    h.push(a ? '<div class="a">' + examEsc(a) + '</div>'
             : '<div class="a none">לא ענה</div>');
  });
  h.push('</body></html>');

  // ⚠️ **שם, תאריך ובחינה בשם הקובץ.** המורה ביקש פלט מסודר: תיקייה
  //    שממוינת לפי שם נותנת את כל הכיתה בסדר אלפביתי, והתאריך מבדיל
  //    בין הגשה ראשונה להגשה חוזרת של אותו תלמיד.
  var day = Utilities.formatDate(when, tz(), 'yyyy-MM-dd');
  var fileName = norm(name).replace(/[\\/:*?"<>|]/g, '-') +
                 ' · ' + id + ' · ' + exam.label + ' · ' + day + '.html';
  var file = examFolder(slug).createFile(fileName, h.join('\n'), MimeType.HTML);
  return { url: file.getUrl(), name: fileName };
}

var EXAM_LETTERS = ['א', 'ב', 'ג', 'ד'];

function examEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * שני הסימונים שמופיעים בשאלות: `קוד` ו-**הדגשה**.
 *
 * ⚠️ **בריחה לפני המרה**, אחרת טקסט עם &lt; היה נכנס כתג.
 * ⛔ **קוד קודם להדגשה, וזה לא סדר שרירותי.** בתוך
 *    `principal * annual_rate * years` יש כוכביות, והמרת הדגשה
 *    ראשונה הייתה בולעת אותן — זה בדיוק הבאג שנמצא ב-2026-12-15
 *    ב-make_handout.py, בשאלה ששואלת על הנוסחה הזאת.
 */
function examRich(s) {
  var parts = examEsc(s).split(/(`[^`]+`)/);
  for (var i = 0; i < parts.length; i++) {
    if (parts[i].charAt(0) === '`') {
      parts[i] = '<code>' + parts[i].slice(1, -1) + '</code>';
    } else {
      parts[i] = parts[i].replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    }
  }
  return parts.join('');
}

/** שורה לכל תשובה פתוחה — משטח הבדיקה של חלק ב'. */
function examWriteOpen(id, name, slug, answers) {
  var exam = EXAMS[slug];
  var rows = [];
  exam.questions.forEach(function (q) {
    if (q.options && q.options.length) return;
    rows.push([id, name, slug, q.n, q.chapter, q.points, '',
               q.text, answers[q.n] || '']);
  });
  if (!rows.length) return;

  // ⚠️ מחיקת שורות קודמות של אותו תלמיד באותה בחינה, כדי שאיפוס
  //    והגשה חוזרת לא ישאירו שתי גרסאות שנבדקות פעמיים.
  // ⚠️ **‏flush אחרי המחיקה.** ‏Apps Script מחזיק פעולות גיליון בתור,
  //    ו-getLastRow לפני השטיפה מחזיר את המצב שלפני המחיקה.
  examDeleteRows('examOpen', id, slug);
  SpreadsheetApp.flush();
  var sh = sheet('examOpen');
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length)
    .setValues(rows);
}

// ═══ ניסיונות וטיוטות ═════════════════════════════════════════════════

function examAttempt(id, slug) {
  var rows = table('examAttempts');
  for (var i = 0; i < rows.length; i++) {
    if (norm(rows[i].id) === norm(id) && norm(rows[i].exam) === slug) {
      return {
        name: norm(rows[i].name),
        submitted: rows[i].submitted
          ? Utilities.formatDate(new Date(rows[i].submitted), tz(), 'HH:mm')
          : '',
      };
    }
  }
  return { name: '', submitted: '' };
}

/** מעדכן את שורת הניסיון. ‏null בשדה = אל תיגע בו. */
function examTouch(id, slug, name, machine, answered, submitted) {
  var sh = sheet('examAttempts');
  var last = sh.getLastRow();
  var now = new Date();
  if (last > 1) {
    var vals = sh.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (norm(vals[i][0]) === norm(id) && norm(vals[i][1]) === slug) {
        var r = i + 2;
        sh.getRange(r, 5).setValue(now);                   // lastSeen
        if (name) sh.getRange(r, 3).setValue(name);
        if (answered !== null && answered !== undefined) {
          sh.getRange(r, 6).setValue(answered);
        }
        if (submitted) sh.getRange(r, 7).setValue(submitted);
        if (machine) sh.getRange(r, 8).setValue(String(machine).slice(0, 40));
        return;
      }
    }
  }
  sh.appendRow([id, slug, name || nameOf(id), now, now,
                answered || 0, submitted || '',
                machine ? String(machine).slice(0, 40) : '']);
}

function examDraft(id, slug) {
  var rows = table('examDrafts');
  for (var i = 0; i < rows.length; i++) {
    if (norm(rows[i].id) === norm(id) && norm(rows[i].exam) === slug) {
      try { return JSON.parse(rows[i].answers || '{}'); }
      catch (e) { return {}; }
    }
  }
  return {};
}

// ═══ גיליון ═══════════════════════════════════════════════════════════
//
// ⚠️ **המפתח הוא זוג (תלמיד, בחינה).** בלי זה הגשת בחינת ההכנה הייתה
//    דורסת את הבחינה המסכמת של אותו תלמיד.

function examUpsert(name, keyPair, values) {
  var sh = sheet(name);
  var head = SHEETS[name];
  var ci = head.indexOf('id') + 1, ce = head.indexOf('exam') + 1;
  var last = sh.getLastRow();
  if (last > 1) {
    var lo = Math.min(ci, ce), hi = Math.max(ci, ce);
    var vals = sh.getRange(2, lo, last - 1, hi - lo + 1).getValues();
    for (var i = 0; i < vals.length; i++) {
      var gotId = vals[i][ci - lo], gotExam = vals[i][ce - lo];
      if (norm(gotId) === norm(keyPair[0]) && norm(gotExam) === keyPair[1]) {
        sh.getRange(i + 2, 1, 1, values.length).setValues([values]);
        return;
      }
    }
  }
  sh.appendRow(values);
}

function examDeleteRows(name, id, slug) {
  var sh = sheet(name);
  var head = SHEETS[name];
  var ci = head.indexOf('id') + 1, ce = head.indexOf('exam') + 1;
  var last = sh.getLastRow();
  if (last < 2) return;
  var lo = Math.min(ci, ce), hi = Math.max(ci, ce);
  var vals = sh.getRange(2, lo, last - 1, hi - lo + 1).getValues();
  // מהסוף להתחלה: מחיקה משנה את מספרי השורות שמתחתיה.
  for (var i = vals.length - 1; i >= 0; i--) {
    if (norm(vals[i][ci - lo]) === norm(id) &&
        norm(vals[i][ce - lo]) === slug) {
      sh.deleteRow(i + 2);
    }
  }
}

// ═══ פקודות המורה · מהתפריט בגיליון ═══════════════════════════════════

/**
 * מסכם את עמודת points מגיליון examOpen לכל תלמיד, ומחשב ציון סופי.
 * ⚠️ **הציון הוא הסכום, בלי תקרה.** הבחינה היא 100 נקודות בדיוק —
 *    ‏60 בחלק א' ו-40 בחלק ב'.
 */
function examComputeGrades() {
  var ui = SpreadsheetApp.getUi();
  var open = table('examOpen');
  var sums = {}, missing = {};
  open.forEach(function (r) {
    var k = norm(r.id) + '|' + norm(r.exam);
    if (!norm(r.id)) return;
    var v = r.points;
    if (v === '' || v === null || v === undefined) {
      missing[k] = (missing[k] || 0) + 1;
      return;
    }
    sums[k] = (sums[k] || 0) + Number(v);
  });

  var sh = sheet('examResults');
  var rows = table('examResults');
  var lines = [], promoted = [];
  rows.forEach(function (r, i) {
    var k = norm(r.id) + '|' + norm(r.exam);
    var openPts = sums[k] || 0;
    var grade = Number(r.mcqPoints || 0) + openPts;
    sh.getRange(i + 2, 9).setValue(openPts);     // openPoints
    sh.getRange(i + 2, 10).setValue(grade);      // grade

    var up = examMaybePromote(norm(r.id), norm(r.exam), grade, missing[k]);
    if (up) promoted.push(norm(r.name) + ' → ' + up);

    lines.push(norm(r.name) + ' · ' + norm(r.label) + ': ' +
               r.mcqPoints + ' + ' + openPts + ' = ' + grade +
               (missing[k] ? '  ⚠️ ' + missing[k] + ' בלי ניקוד' : '') +
               (up ? '  ⭐ ' + up : ''));
  });

  var msg = lines.join('\n') || 'אין הגשות';
  if (promoted.length) {
    msg += '\n\n⭐ עלו דרגה (מעל ' + EXAM_PROMOTE_AT + '):\n  ' +
           promoted.join('\n  ') +
           '\n\nהמסך הקופץ מחכה להם בכניסה הבאה למערכת.';
  }
  ui.alert('ציונים · ' + rows.length + ' הגשות', msg, ui.ButtonSet.OK);
}

// ═══ קידום דרגה על ציון גבוה ══════════════════════════════════════════
//
// ⛔ **רק הבחינה המסכמת מקדמת, ורק על הציון הסופי.** בחינת ההכנה היא
//    תרגול ואינה משנה דרגה — כך קבע המורה ב-2026-12-15. והציון הסופי
//    קיים רק אחרי שחלק ב' נוקד: קידום על חלק א' לבדו היה מעלה דרגה
//    לתלמיד שלא ענה על אף שאלה פתוחה.

var EXAM_PROMOTE_AT = 90;
var EXAM_PROMOTE_EXAM = 'exam-01';

/**
 * מעניק דרגה אחת. מחזיר את מזהה הדרגה החדשה, או '' אם אין קידום.
 *
 * ⚠️ **עובד דרך גיליון examBoost ולא דרך XP ישיר.** ‏walletFor מחשב
 *    את ה-XP מחדש בכל טעינה מתוך ההגשות; מספר שהיינו "מזריקים" היה
 *    נמחק בחישוב הבא. השורה כאן היא מקור קבוע שהחישוב קורא.
 * ⚠️ **אידמפוטנטי.** הרצה שנייה של "חשב ציונים" לא מקדמת פעמיים.
 * ⚠️ **בחינה עם שאלה פתוחה בלי ניקוד אינה מקדמת.** ציון שאינו גמור
 *    אינו ציון, וקידום שבוטל אחר כך הוא דרגה שנלקחת מתלמיד.
 */
function examMaybePromote(id, slug, grade, missingOpen) {
  if (slug !== EXAM_PROMOTE_EXAM) return '';
  if (missingOpen) return '';
  if (!(grade > EXAM_PROMOTE_AT)) return '';

  var rows = table('examBoost');
  for (var i = 0; i < rows.length; i++) {
    if (norm(rows[i].id) === id && norm(rows[i].exam) === slug) return '';
  }

  // הדרגה הנוכחית לפי ה-XP שיש לו היום, והיעד הוא הבאה אחריה.
  var w = walletFor(id);
  var cur = w.rank ? rankIndexOf(w.rank.id) : 0;
  if (cur >= RANKS.length - 1) return '';          // כבר בראש הסולם
  var to = RANKS[cur + 1];
  // ⚠️ **בדיוק הפער לדרגה הבאה**, לא סכום עגול: המד מתחיל מאפס
  //    בדרגה החדשה, בדיוק כמו בקידום רגיל.
  var give = Math.max(0, to.xp - (w.xp || 0));

  sheet('examBoost').appendRow([new Date(), id, slug, grade, give, to.id, '']);
  return to.id;
}

/** סך תוספות הבחינה של תלמיד. ‏walletFor מוסיף אותו ל-XP. */
function examBoostXp(id) {
  var rows = table('examBoost'), sum = 0;
  for (var i = 0; i < rows.length; i++) {
    if (norm(rows[i].id) === norm(id)) sum += Number(rows[i].xp) || 0;
  }
  return sum;
}

/**
 * קידום שהתלמיד עוד לא ראה, לצורך המסך הקופץ. ‏null = אין.
 *
 * ⚠️ **הסימון בשרת ולא ב-localStorage.** התלמידים מחליפים מחשבים,
 *    ובמעבדה פרופילים נמחקים — סימון מקומי היה מקפיץ את המסך שוב
 *    באמצע שיעור אחר.
 */
function examPendingPromotion(id) {
  var rows = table('examBoost');
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (norm(r.id) !== norm(id)) continue;
    if (String(r.shown || '').trim()) continue;
    var toIdx = rankIndexOf(String(r.toRank));
    var fromIdx = Math.max(0, toIdx - 1);
    return {
      from: RANKS[fromIdx].id,
      to: RANKS[toIdx].id,
      title: RANKS[toIdx].title,
      base: RANKS[toIdx].base,
      taskPay: taskPayAt(toIdx),
      raise: 10,
      gift: RANK_GIFT[RANKS[toIdx].id] || '',
      // ⚠️ הסיבה נאמרת במפורש: קידום שמופיע בלי הסבר נראה כתקלה.
      reason: 'ציון ' + Number(r.grade) + ' בבחינה המסכמת',
      week: Number(weekFor(id)),
    };
  }
  return null;
}

/** מסמן שהמסך הקופץ הוצג. נקרא מ-doPromo. */
function examMarkPromotionShown(id) {
  var sh = sheet('examBoost');
  var last = sh.getLastRow();
  if (last < 2) return;
  var head = SHEETS.examBoost;
  var ci = head.indexOf('id') + 1, cs = head.indexOf('shown') + 1;
  var vals = sh.getRange(2, 1, last - 1, head.length).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (norm(vals[i][ci - 1]) === norm(id) &&
        !String(vals[i][cs - 1] || '').trim()) {
      sh.getRange(i + 2, cs).setValue(new Date());
    }
  }
}

/** מצב הבחינה — מי נכנס, מי הגיש, ואיפה התיקייה. */
function examStatus() {
  var ui = SpreadsheetApp.getUi();
  var week = activeWeek();
  var slug = examForWeek(week);
  var lines = [];
  lines.push(slug
    ? '🔓 השבוע הפעיל הוא ' + EXAMS[slug].label + ' (שבוע ' + week + ')'
    : '🔒 השבוע הפעיל הוא ' + week + ' — אין בחינה פתוחה');
  if (typeof EXAMS === 'undefined') {
    lines.push('⚠️ חסר ExamQuestions.gs');
  } else {
    Object.keys(EXAMS).forEach(function (s) {
      var e = EXAMS[s];
      var mcq = e.questions.filter(function (q) { return q.options.length; });
      lines.push('   ' + e.label + ': ' + mcq.length + ' אמריקאיות · ' +
                 (e.questions.length - mcq.length) + ' פתוחות · ' +
                 e.totalPoints + ' נקודות');
    });
  }

  var att = table('examAttempts');
  lines.push('');
  att.forEach(function (a) {
    lines.push('  ' + (a.submitted ? '✓' : '·') + ' ' + norm(a.name) +
               ' · ' + norm(a.exam) + ' · ' + (a.answered || 0) + ' תשובות' +
               (a.submitted ? ' · הוגש' : ''));
  });
  if (!att.length) lines.push('  עוד לא נכנס אף תלמיד.');

  Object.keys(EXAM_WEEKS).forEach(function (w) {
    var s = EXAM_WEEKS[w];
    var fid = prop('EXAM_FOLDER_' + s.replace(/-/g, '_'));
    lines.push('');
    lines.push(EXAMS[s].label + ' · תיקייה: ' +
               (fid ? DriveApp.getFolderById(fid).getUrl() : 'תיווצר בהגשה הראשונה'));
  });

  ui.alert('מצב הבחינות', lines.join('\n'), ui.ButtonSet.OK);
}

/**
 * ⚠️ **פותח לתלמיד בודד בחינה שהוגשה.** להגשה בטעות או למחשב שנפל
 *    אחרי ההגשה. ההגשה הקודמת **אינה נמחקת** מהתיקייה.
 */
function examReopenStudent() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('איזה תלמיד?',
    'הקלד את המזהה (עמודת id). הבחינה שתיפתח היא השבוע הפעיל כרגע.',
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var id = norm(res.getResponseText());
  if (!id) return;
  var slug = examForWeek(activeWeek());
  if (!slug) { ui.alert('השבוע הפעיל אינו שבוע בחינה.'); return; }

  var sh = sheet('examAttempts');
  var last = sh.getLastRow();
  if (last > 1) {
    var vals = sh.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (norm(vals[i][0]) === id && norm(vals[i][1]) === slug) {
        sh.getRange(i + 2, 7).setValue('');     // submitted
        ui.alert('✓ ' + nameOf(id) + ' יכול להיכנס שוב.\n\n' +
                 'הטיוטה שלו נשמרה, והתשובות יחזרו למסך.');
        return;
      }
    }
  }
  ui.alert('לא נמצאה הגשה של ' + id + ' ל' + EXAMS[slug].label + '.');
}
