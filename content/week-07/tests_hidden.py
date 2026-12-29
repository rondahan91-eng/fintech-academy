# בדיקות נסתרות — שבוע 7
# קובעות ניקוד. לא נחשפות לתלמיד אלא בקניית הפריט מהחנות.
#
# זמין: OUTPUT · LINES · VARS
#
# ⚠️ **הציר הוא הטיפוס.** ‏input() מחזיר מחרוזת, ותלמיד שלא המיר
#    מקבל "15000". על מחרוזות // ו-% זורקים שגיאה, אבל min **עובד**
#    ומשווה לפי סדר אלפביתי — כלומר התוכנית רצה ונותנת שטות.
#
# ⚠️ **נוסח שונה מהבדיקות הגלויות בכוונה.** שער הדליפה ב-
#    build_app_content.py מחפש שורות של הקובץ הזה בתוך החבילה
#    שנשלחת לדפדפן, ושורה זהה לשורה גלויה נספרת כדליפה.

TOL = 0.01

NEEDED = ["name", "income", "amount", "months", "has_account",
          "monthly", "max_monthly", "approved_monthly", "real_months"]


def _v(key):
    assert key in VARS, (
        f"לא מצאתי משתנה בשם {key}. השמות חייבים להיות מדויקים."
    )
    return VARS[key]


def _is_int(key):
    got = _v(key)
    assert isinstance(got, int) and not isinstance(got, bool), (
        f"{key} הוא {type(got).__name__}. נדרש מספר שלם."
    )
    return got


def test_every_variable_exists():
    absent = [k for k in NEEDED if k not in VARS]
    assert not absent, f"חסרים משתנים: {', '.join(absent)}"


# --- הקליטה וההמרות ---

def test_input_was_converted():
    trio = (_is_int("income"), _is_int("amount"), _is_int("months"))
    assert trio == (4200, 15000, 10), (
        f"הנתונים שנקלטו הם {trio} במקום (4200, 15000, 10)."
    )


def test_name_kept_as_text():
    got = _v("name")
    assert isinstance(got, str) and got.strip() == "דנה לוי", (
        f"name הוא {got!r}."
    )


def test_account_answer_read_verbatim():
    got = _v("has_account")
    assert isinstance(got, str) and got.strip() == "כן", (
        f"has_account הוא {got!r}. השורה החמישית נשמרת ללא שינוי."
    )


# --- החישוב ---

def test_requested_payment():
    assert abs(_v("monthly") - 1500.0) < TOL, (
        f"monthly יצא {_v('monthly')} במקום 1500.0."
    )


def test_cap_value_and_type():
    assert _is_int("max_monthly") == 1400, (
        f"max_monthly יצא {_v('max_monthly')} במקום 1400."
    )


def test_cap_actually_bound():
    # הלקוחה ביקשה יותר מהמותר, ולכן המאושר הוא התקרה ולא הבקשה.
    assert abs(_v("approved_monthly") - 1400) < TOL, (
        f"approved_monthly יצא {_v('approved_monthly')} במקום 1400."
    )
    assert _v("approved_monthly") <= _v("max_monthly") + TOL


def test_schedule_follows_the_cap():
    approved = _v("approved_monthly")
    assert abs(_v("real_months") - _v("amount") // approved) < TOL, (
        f"real_months יצא {_v('real_months')}. לפי החזר של {approved} "
        f"הפריסה היא {_v('amount') // approved}."
    )


# --- הפלט ---

def test_output_lines():
    wanted = ("שלום", "דנה לוי", "החזר מבוקש:", "החזר מאושר:", "פריסה:")
    absent = [w for w in wanted if w not in OUTPUT]
    assert not absent, f"חסר בפלט: {', '.join(absent)}"


def test_schedule_line_shows_the_count():
    """שורת הפריסה מציגה את מספר התשלומים בפועל"""
    row = [ln for ln in LINES if ln.strip().startswith("פריסה:")]
    assert row, "לא מצאתי שורה שמתחילה ב-'פריסה:'"
    assert str(int(_v("real_months"))) in row[0], (
        f"השורה היא '{row[0].strip()}' ואין בה את הערך של real_months."
    )
