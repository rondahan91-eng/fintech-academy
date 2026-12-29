# בדיקות גלויות — שבוע 7
#
# ⛔ **שורה לכל חלק של המשימה.** מד ההתקדמות שהתלמיד רואה הוא מספר
#    הבדיקות שעברו, ולכן כיסוי חלקי משדר "סיימת" למי שסיים שליש.
#
# ⚠️ **השבוע הציר הוא הטיפוס, לא הערך.** ‏input() מחזיר מחרוזת, ותלמיד
#    שלא המיר יקבל "15000" במקום 15000 — ועל מחרוזות גם // עובד אחרת
#    וגם min משווה לפי סדר אלפביתי. כל בדיקה על נתון קלוט שואלת גם
#    מאיזה טיפוס הוא.
#
# ⚠️ **הבדיקות רצות על הקלט הרשמי של המשימה**, גם אם התלמיד שינה את
#    תיבת הקלט. ראה execute() ב-app.js.
#
# זמין: OUTPUT · LINES · VARS

CENT = 0.01


def _get(name):
    assert name in VARS, (
        f"לא מצאתי משתנה בשם {name}. "
        "שמות המשתנים חייבים להיות בדיוק כפי שרשום במשימה."
    )
    return VARS[name]


def _whole(name):
    value = _get(name)
    assert isinstance(value, int) and not isinstance(value, bool), (
        f"{name} הוא {type(value).__name__} ולא מספר שלם. "
        "‏input() מחזיר מחרוזת תמיד — צריך להמיר ב-int()."
    )
    return value


def test_something_printed():
    """התוכנית מדפיסה משהו"""
    assert OUTPUT.strip(), "התוכנית לא הדפיסה כלום."


# ── חלק א': הקליטה ────────────────────────────────────────────────────

def test_name_is_text():
    """חלק א': השם נקלט כמחרוזת"""
    value = _get("name")
    assert isinstance(value, str), f"name הוא {type(value).__name__} ולא מחרוזת."
    assert value.strip() == "דנה לוי", (
        f"name הוא {value!r}. הוא אמור להיות השורה הראשונה של הקלט, כפי שהיא."
    )


def test_numbers_converted():
    """חלק א': שלושת המספרים הומרו למספרים שלמים"""
    assert _whole("income") == 4200, "income אינו ההכנסה שבקלט."
    assert _whole("amount") == 15000, "amount אינו הסכום שבקלט."
    assert _whole("months") == 10, "months אינו מספר התשלומים שבקלט."


def test_has_account_was_read():
    """חלק א': התשובה על החשבון נקלטה כפי שהיא"""
    value = _get("has_account")
    assert isinstance(value, str), (
        f"has_account הוא {type(value).__name__} ולא מחרוזת. "
        "השורה הזאת נקלטת כפי שהיא, בלי המרה."
    )
    assert value.strip() == "כן", (
        f"has_account הוא {value!r}. הוא אמור להיות השורה החמישית של הקלט. "
        "תבדוק שקראת חמש שורות, בסדר הנכון."
    )


def test_greeting_line():
    """חלק א': שורת הפתיחה מדביקה את השם"""
    assert "דנה לוי" in OUTPUT, (
        "השם לא מופיע בפלט. שורת הפתיחה מדביקה טקסט לשם שנקלט."
    )
    assert "שלום" in OUTPUT, "חסרה שורת הפתיחה."


# ── חלק ב' ────────────────────────────────────────────────────────────

def test_monthly_requested():
    """חלק ב': ההחזר המבוקש הוא הסכום חלקי מספר התשלומים"""
    expected = _get("amount") / _get("months")
    value = _get("monthly")
    assert abs(value - expected) < CENT, (
        f"monthly יצא {value}, והחישוב נותן {expected}."
    )


# ── חלק ג' ────────────────────────────────────────────────────────────

def test_max_monthly_is_a_third():
    """חלק ג': התקרה היא שליש מההכנסה, בשקלים שלמים"""
    value = _get("max_monthly")
    assert isinstance(value, int) and not isinstance(value, bool), (
        f"max_monthly הוא {type(value).__name__} ולא מספר שלם. "
        "שקלים שלמים — ראה שבוע 5."
    )
    assert value == _get("income") // 3, (
        f"max_monthly יצא {value}, ושליש מ-{_get('income')} בשקלים שלמים "
        f"הוא {_get('income') // 3}."
    )


def test_approved_is_the_smaller():
    """חלק ג': ההחזר המאושר הוא הקטן מבין השניים"""
    expected = min(_get("monthly"), _get("max_monthly"))
    value = _get("approved_monthly")
    assert abs(value - expected) < CENT, (
        f"approved_monthly יצא {value}. ההחזר שביקשה הוא {_get('monthly')}, "
        f"התקרה היא {_get('max_monthly')} — ורק אחד מהם יכול להיקבע."
    )
    assert value <= _get("max_monthly") + CENT, (
        "approved_monthly גדול מהתקרה. זה בדיוק מה שהכלל אוסר."
    )


def test_real_months_uses_the_approved_payment():
    """חלק ג': הפריסה נמדדת לפי ההחזר שאושר"""
    # ⚠️ **נגזר מהמשתנים של התלמיד ולא קבוע כ-10.** אנחנו מבקשים ממנו
    #    לשנות את הקלט ולהריץ שוב, ובדיקה שקובעת מספר הייתה מענישה
    #    אותו בדיוק על זה.
    approved = _get("approved_monthly")
    expected = _get("amount") // approved
    value = _get("real_months")
    assert abs(value - expected) < CENT, (
        f"real_months יצא {value}, והפריסה לפי החזר של {approved} "
        f"נותנת {expected}. הבנק קובע את גובה התשלום, לא הלקוחה."
    )


def test_decision_printed():
    """חלק ג': שלוש שורות ההחלטה מודפסות"""
    missing = [lbl for lbl in ["החזר מבוקש:", "החזר מאושר:", "פריסה:"]
               if lbl not in OUTPUT]
    assert not missing, f"חסרות שורות: {', '.join(missing)}"
