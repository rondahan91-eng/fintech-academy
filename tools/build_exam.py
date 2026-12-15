#!/usr/bin/env python3
"""
גוזר את הבחינות מ-content/exam-* אל קובץ שרת אחד.

    py tools/build_exam.py            # -> server/ExamQuestions.gs

⛔ **‏exam.md הוא מקור האמת היחיד.** השאלות אינן מוקלדות שוב בשום מקום;
   הקובץ הזה גוזר אותן, וכל תיקון בבחינה המודפסת מגיע אוטומטית לטופס.

⛔ **השאלות אינן יוצאות לאתר הסטטי, ובכוונה.** ‏GitHub Pages ציבורי —
   שאלות בקובץ סטטי הן שאלות שכל תלמיד קורא יום לפני. הן נכנסות
   ל-Apps Script, שהוא פרטי, ונשלחות ללקוח רק אחרי הזדהות וכשהבחינה
   נפתחה לכיתה.

⚠️ **מפתח התשובות נגזר מ-exam-answers.md ונשאר בשרת בלבד.** הוא משמש
   לבדיקה אוטומטית של חלק א'. הלקוח לעולם אינו מקבל אותו — לא בטעינה,
   לא אחרי הגשה. מי שיפתח את כלי הפיתוח בזמן הבחינה לא ימצא שם כלום.
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'server' / 'ExamQuestions.gs'

# ⚠️ **המזהה כאן הוא מה שהשרת מקבל מהלקוח.** שינוי שם תיקייה בלי שינוי
#    כאן שובר את הבחינה בשקט.
EXAMS = [
    ('exam-01', 'בחינה מסכמת'),
    ('exam-practice', 'בחינת הכנה'),
]

# ⚠️ **המבנה נקבע ב-2026-12-14 על ידי המורה**: 10 אמריקאיות ו-5 פתוחות.
#    הגרסה הקודמת הייתה 35 ו-14, והמורה קיצר אותה. השערים למטה הם מה
#    שמונע מבחינה חלקית להגיע לכיתה.
MCQ_COUNT = 10
OPEN_COUNT = 5
MCQ_POINTS = 6
OPEN_POINTS = 8
TOTAL_POINTS = MCQ_COUNT * MCQ_POINTS + OPEN_COUNT * OPEN_POINTS   # 100

LETTERS = ['א', 'ב', 'ג', 'ד']


def parse_exam(md: str):
    """מחזיר (כותרת, שאלות). השאלות בסדר שבו הן מופיעות בבחינה."""
    lines = md.split('\n')
    questions = []
    part, chapter, chapter_title = None, None, None
    i = 0

    while i < len(lines):
        line = lines[i].strip()

        # ⚠️ טבלת התשובות שבסוף הבחינה המודפסת אינה חלק מהשאלות.
        #    בלי העצירה הזאת השורות שלה נקראות כשאלות בלי אפשרויות.
        if line.startswith('# טבלת תשובות'):
            break

        m = re.match(r'^#\s+חלק\s+(\S+)', line)
        if m:
            part = 'a' if 'א' in m.group(1) else 'b'
            i += 1
            continue

        # ‏"## פרק 4 · מחשבון המשכורת" וגם "## פרקים 6–7 · ריבית וטופס"
        m = re.match(r'^##\s+פרק(?:ים)?\s+(\d+)\s*[–\-]?\s*(\d+)?\s*·\s*(.+)$', line)
        if m:
            chapter = int(m.group(1))
            chapter_title = m.group(3).strip()
            i += 1
            continue

        m = re.match(r'^\*\*(\d+)\.\*\*\s*(.*)$', line)
        if m:
            n, rest = int(m.group(1)), m.group(2).strip()

            points = MCQ_POINTS
            pm = re.match(r"^\*\(\s*(\d+)\s*נק'\s*\)\*\s*(.*)$", rest)
            if pm:
                points, rest = int(pm.group(1)), pm.group(2).strip()

            text_parts = [rest] if rest else []
            code, options = None, []
            i += 1

            while i < len(lines):
                nxt = lines[i].strip()
                if nxt.startswith('```'):
                    i += 1
                    body = []
                    while i < len(lines) and not lines[i].strip().startswith('```'):
                        body.append(lines[i])
                        i += 1
                    i += 1
                    code = '\n'.join(body)
                    continue
                om = re.match(r'^-\s+\*\*([אבגד])\.\*\*\s*(.*)$', nxt)
                if om:
                    options.append(om.group(2).strip())
                    i += 1
                    continue
                # שורה ריקה בתוך שאלה היא רק רווח; כותרת או שאלה הבאה עוצרות
                if not nxt:
                    i += 1
                    continue
                if re.match(r'^(#{1,3}\s|\*\*\d+\.\*\*|---$|>)', nxt):
                    break
                text_parts.append(nxt)
                i += 1

            questions.append({
                'n': n, 'part': part, 'chapter': chapter,
                'chapterTitle': chapter_title,
                'text': ' '.join(t for t in text_parts if t).strip(),
                'code': code, 'options': options, 'points': points,
            })
            continue

        i += 1

    title = next((l[2:].strip() for l in lines if l.startswith('# ')), 'בחינה')
    return title, questions


def parse_key(md: str):
    """טבלת מפתח התשובות שבמחוון: זוגות (שאלה, אות) בכל שורה."""
    key = {}
    for line in md.split('\n'):
        if not line.strip().startswith('|'):
            continue
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        for a, b in zip(cells[::2], cells[1::2]):
            if a.isdigit() and b in LETTERS:
                key[int(a)] = LETTERS.index(b)
    return key


def build_one(slug: str, label: str):
    """מחזיר (payload, key, problems) לבחינה אחת."""
    src = ROOT / 'content' / slug
    title, questions = parse_exam((src / 'exam.md').read_text(encoding='utf-8'))
    key = parse_key((src / 'exam-answers.md').read_text(encoding='utf-8'))

    mcq = [q for q in questions if q['part'] == 'a']
    open_q = [q for q in questions if q['part'] == 'b']

    # ── שערים ────────────────────────────────────────────────────────
    # ⚠️ בחינה שנבנתה חלקית ולא נבדקה כאן תתגלה רק כשתלמיד פותח אותה.
    problems = []
    if len(mcq) != MCQ_COUNT:
        problems.append(f'{len(mcq)} שאלות אמריקאיות במקום {MCQ_COUNT}')
    if len(open_q) != OPEN_COUNT:
        problems.append(f'{len(open_q)} שאלות פתוחות במקום {OPEN_COUNT}')
    for q in mcq:
        if len(q['options']) != 4:
            problems.append(f'שאלה {q["n"]}: {len(q["options"])} אפשרויות')
        if q['n'] not in key:
            problems.append(f'שאלה {q["n"]}: אין תשובה במחוון')
        if q['points'] != MCQ_POINTS:
            problems.append(f'שאלה {q["n"]}: {q["points"]} נקודות במקום {MCQ_POINTS}')
    for q in open_q:
        if q['options']:
            problems.append(f'שאלה {q["n"]}: שאלה פתוחה עם אפשרויות')
        if q['points'] != OPEN_POINTS:
            problems.append(f'שאלה {q["n"]}: {q["points"]} נקודות במקום {OPEN_POINTS}')
    for q in questions:
        if not q['text']:
            problems.append(f'שאלה {q["n"]}: אין טקסט')
        if q['chapter'] is None:
            problems.append(f'שאלה {q["n"]}: לא שויכה לפרק')
    extra = [n for n in key if n not in {q['n'] for q in mcq}]
    if extra:
        problems.append(f'מפתח לשאלות שאינן בבחינה: {extra}')

    total = sum(q['points'] for q in questions)
    if problems:
        return None, None, problems
    if total != TOTAL_POINTS:
        return None, None, [f'{total} נקודות במקום {TOTAL_POINTS}']

    # ⚠️ **כל שבעת הפרקים חייבים להיות מיוצגים.** בחינה קצרה שמדלגת על
    #    פרק שלם נראית תקינה לגמרי בכל שאר הבדיקות.
    covered = sorted({q['chapter'] for q in questions})
    missing = [c for c in range(1, 8) if c not in covered]
    if missing:
        return None, None, [f'פרקים בלי אף שאלה: {missing}']

    return ({'id': slug, 'label': label, 'title': title,
             'totalPoints': total, 'questions': questions}, key, [])


def main() -> int:
    sys.stdout.reconfigure(encoding='utf-8')

    exams, keys, failed = {}, {}, False
    for slug, label in EXAMS:
        payload, key, problems = build_one(slug, label)
        if problems:
            failed = True
            print(f'⛔ {slug} — הבנייה נעצרה:')
            for p in problems:
                print('   ·', p)
            continue
        exams[slug] = payload
        keys[slug] = key

    if failed:
        print('\nלא נכתב דבר. ‏ExamQuestions.gs נשאר כפי שהיה.')
        return 1

    gs = (
        '// ════════════════════════════════════════════════════════════\n'
        '//  שאלות הבחינות — **נוצר אוטומטית, אל תערוך כאן**\n'
        '//\n'
        '//  המקור: content/exam-01 · content/exam-practice\n'
        '//  לבנייה מחדש: py tools/build_exam.py, ואז הדבקה לפרויקט\n'
        '//  ‏Apps Script ופריסה מחדש.\n'
        '//\n'
        '//  ⛔ **‏EXAM_KEYS לעולם אינו נשלח ללקוח.** ‏examQuestions מחזיר\n'
        '//     את השאלות בלבד; הבדיקה של חלק א\' נעשית בשרת.\n'
        '// ════════════════════════════════════════════════════════════\n\n'
        'var EXAMS = ' + json.dumps(exams, ensure_ascii=False, indent=1) + ';\n\n'
        '// בחינה → שאלה → אינדקס האפשרות הנכונה (0=א, 1=ב, 2=ג, 3=ד)\n'
        'var EXAM_KEYS = ' + json.dumps(keys, ensure_ascii=False, indent=1) + ';\n'
    )
    OUT.write_text(gs, encoding='utf-8')

    print(f'נוצר: {OUT.relative_to(ROOT)}  ({len(gs):,} תווים)')
    for slug, payload in exams.items():
        mcq = sum(1 for q in payload['questions'] if q['options'])
        chapters = sorted({q['chapter'] for q in payload['questions']})
        print(f'  {payload["label"]:14} · {mcq} אמריקאיות · '
              f'{len(payload["questions"]) - mcq} פתוחות · '
              f'{payload["totalPoints"]} נקודות · פרקים {chapters}')
        letters = [LETTERS[keys[slug][n]] for n in sorted(keys[slug])]
        print(f'  {"":14}   מפתח: {" ".join(letters)}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
