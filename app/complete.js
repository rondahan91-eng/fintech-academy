// ══════════════════════════════════════════════════════════════════════
//  השלמת משתנים · שדרוג דרגה D3
//
//  ⛔ **רק שמות שהתלמיד עצמו כתב.** בלי מילים שמורות, בלי
//     ‏print/int/len, בלי שמות מהמודול שהמשימה נתנה. זו הייתה
//     ההוראה המפורשת, והיא גם הנכונה חינוכית: השלמה שמציעה
//     ‏`print` מלמדת את התלמיד לבחור מרשימה במקום לזכור מה הוא
//     צריך. השלמה ששואבת מהקוד שלו עצמו חוסכת הקלדה של שם שהוא
//     **כבר** בחר — וזה כל ההבדל.
//
//  ⚠️ **העורך הוא textarea ולא עורך אמיתי.** אין בו מידע על מיקום
//     הסמן במסך, ולכן המיקום נמדד דרך div תאום בעל אותו עיצוב —
//     ראה caretPoint. זו הטכניקה היחידה שעובדת כאן.
// ══════════════════════════════════════════════════════════════════════

// ⛔ **רשימת החסימה אינה "נחמד שיהיה".** בלעדיה כל `for` ו-`print`
//    שהתלמיד הקליד היו נקלטים כשמות משתנים — הם מופיעים בקוד שלו
//    ליד סימן שווה או אחרי for בדיוק כמו משתנה.
const PY_KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
  'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally',
  'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
  'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
]);

const PY_BUILTINS = new Set([
  'abs', 'all', 'any', 'bool', 'dict', 'divmod', 'enumerate', 'float',
  'format', 'input', 'int', 'len', 'list', 'max', 'min', 'pow', 'print',
  'range', 'round', 'set', 'sorted', 'str', 'sum', 'tuple', 'type', 'zip',
  'self',
]);

/**
 * השמות שהתלמיד הגדיר בקוד שלו.
 *
 * ארבע הצורות שמופיעות בקורס, ואין אחרות:
 *   ‏name = ...            השמה, כולל ‎+= ו-‎-=
 *   ‏a, b = ...            השמה מרובה
 *   ‏for name in ...       משתנה לולאה
 *   ‏def f(name, other)    פרמטרים
 *
 * ⚠️ **‏‎== אינו השמה.** ‏`if balance == 0` היה מכניס את balance
 *    פעמיים ואת 0 בכלל לא — לא נורא — אבל `if x == y` היה מכניס
 *    את x כאילו הוגדר, וההצעה הייתה מופיעה לפני שהוא קיים.
 */
export function scanNames(src) {
  const found = new Set();
  const add = (n) => {
    if (!n) return;
    if (PY_KEYWORDS.has(n) || PY_BUILTINS.has(n)) return;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(n)) return;
    found.add(n);
  };

  for (let line of String(src).split('\n')) {
    // ⚠️ הערה נחתכת ראשונה: `# total = 5` אינו הגדרה.
    //    מחרוזת עם # בתוכה היא מקרה נדיר שלא שווה מנתח מלא.
    const hash = line.indexOf('#');
    if (hash >= 0) line = line.slice(0, hash);

    let m = line.match(/^\s*for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\b/);
    if (m) { add(m[1]); continue; }

    m = line.match(/^\s*def\s+[A-Za-z_][A-Za-z0-9_]*\s*\(([^)]*)\)/);
    if (m) {
      m[1].split(',').forEach((p) => add(p.split('=')[0].split(':')[0].trim()));
      continue;
    }

    m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_,\s]*?)\s*(?:[+\-*/%]|\/\/)?=(?!=)/);
    if (m) m[1].split(',').forEach((p) => add(p.trim()));
  }
  return [...found];
}

/** המילה שלפני הסמן, אם היא מזהה. */
function prefixAt(value, caret) {
  const before = value.slice(0, caret);
  const m = before.match(/([A-Za-z_][A-Za-z0-9_]*)$/);
  if (!m) return null;
  // ⚠️ **לא אחרי נקודה.** ‏`dana.bal` היא גישה לאיבר, לא שם משתנה,
  //    ורשימת המשתנים אינה יודעת עליה דבר.
  if (before[before.length - m[1].length - 1] === '.') return null;
  return m[1];
}

/**
 * מיקום הסמן בפיקסלים, דרך div תאום.
 *
 * ⚠️ **העתקת העיצוב חייבת לכלול גם padding וגם border.** בלעדיהם
 *    התיבה נוחתת כמה עשרות פיקסלים מהמקום, וזה נראה כמו תקלה.
 */
function caretPoint(ta) {
  const cs = getComputedStyle(ta);
  const mirror = document.createElement('div');
  const s = mirror.style;
  [
    'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth',
    'borderLeftWidth', 'textIndent', 'direction', 'unicodeBidi',
  ].forEach((k) => { s[k] = cs[k]; });
  s.position = 'absolute';
  s.visibility = 'hidden';
  s.whiteSpace = 'pre-wrap';
  s.wordWrap = 'break-word';
  s.overflowWrap = 'break-word';
  s.width = ta.clientWidth + 'px';
  s.top = '0';
  s.left = '-9999px';

  mirror.textContent = ta.value.slice(0, ta.selectionStart);
  const mark = document.createElement('span');
  mark.textContent = '​';
  mirror.appendChild(mark);
  document.body.appendChild(mirror);

  const box = ta.getBoundingClientRect();
  const x = box.left + mark.offsetLeft - ta.scrollLeft;
  const y = box.top + mark.offsetTop - ta.scrollTop;
  const lh = parseFloat(cs.lineHeight) || 18;
  mirror.remove();
  return { x, y, lineHeight: lh };
}

/**
 * מדליק השלמת משתנים על textarea. מחזיר פונקציית כיבוי.
 *
 * ⚠️ **אפשר לכבות, וזה לא עודף.** ‏applyUpgrades יכול לקבל מהשרת
 *    דרגה נמוכה יותר (איפוס, תלמיד אחר באותו מחשב), ושדרוג שאי
 *    אפשר לכבות נשאר דלוק למי שלא הגיע אליו.
 */
export function enableCompletion(ta) {
  if (!ta) return () => {};

  const pop = document.createElement('div');
  pop.className = 'ac';
  pop.setAttribute('role', 'listbox');
  pop.hidden = true;
  document.body.appendChild(pop);

  let items = [], pick = 0, open = false;

  function close() {
    if (!open) return;
    open = false; items = []; pick = 0;
    pop.hidden = true;
    pop.textContent = '';
  }

  function draw() {
    pop.textContent = '';
    items.forEach((name, i) => {
      const row = document.createElement('div');
      row.className = 'ac-row' + (i === pick ? ' on' : '');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(i === pick));
      row.textContent = name;
      // ⚠️ ‏mousedown ולא click: ‏click מגיע אחרי blur, והתיבה כבר
      //    נסגרה. ‏preventDefault שומר את המיקוד בעורך.
      row.addEventListener('mousedown', (e) => { e.preventDefault(); accept(i); });
      pop.appendChild(row);
    });
  }

  function accept(i) {
    const name = items[i === undefined ? pick : i];
    if (!name) return close();
    const caret = ta.selectionStart;
    const pre = prefixAt(ta.value, caret) || '';
    const start = caret - pre.length;
    ta.setRangeText(name, start, caret, 'end');
    close();
    // ‏input כדי ששאר המערכת — שמירה, מונה שורות, צבע — תדע שהשתנה.
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function refresh() {
    const caret = ta.selectionStart;
    if (caret !== ta.selectionEnd) return close();
    const pre = prefixAt(ta.value, caret);
    // ⚠️ **אות אחת אינה מספיקה.** אחרי תו אחד כמעט כל שם מתאים,
    //    והתיבה קופצת כל הזמן ומסתירה את הקוד.
    if (!pre || pre.length < 2) return close();

    const names = scanNames(ta.value)
      .filter((n) => n !== pre && n.toLowerCase().startsWith(pre.toLowerCase()))
      .sort((a, b) => a.length - b.length || a.localeCompare(b))
      .slice(0, 6);
    if (!names.length) return close();

    items = names; pick = 0; open = true;
    draw();
    pop.hidden = false;

    const p = caretPoint(ta);
    // ⚠️ **נפתחת כלפי מעלה כשאין מקום מתחת.** בשורה אחרונה של העורך
    //    התיבה הייתה יוצאת מהמסך, ואז ההשלמה פשוט "לא עובדת".
    const h = pop.offsetHeight;
    const below = p.y + p.lineHeight;
    pop.style.top = (below + h > window.innerHeight - 8
      ? Math.max(8, p.y - h) : below) + 'px';
    pop.style.left = Math.max(8,
      Math.min(p.x, window.innerWidth - pop.offsetWidth - 8)) + 'px';
  }

  function onKeyDown(e) {
    if (!open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      pick = (pick + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
      draw();
      return;
    }
    // ⛔ **‏Tab ו-Enter בלבד, ו-Enter רק כשהתיבה פתוחה.** חטיפת Enter
    //    במצב סגור הייתה מונעת מהתלמיד לרדת שורה — התקלה הכי מרגיזה
    //    שיש בעורך.
    if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); accept(); return; }
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  }

  const onInput = () => requestAnimationFrame(refresh);
  const onBlur = () => close();
  const onScroll = () => close();

  ta.addEventListener('keydown', onKeyDown);
  ta.addEventListener('input', onInput);
  ta.addEventListener('blur', onBlur);
  ta.addEventListener('scroll', onScroll);
  window.addEventListener('resize', onScroll);

  return () => {
    close();
    ta.removeEventListener('keydown', onKeyDown);
    ta.removeEventListener('input', onInput);
    ta.removeEventListener('blur', onBlur);
    ta.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    pop.remove();
  };
}
