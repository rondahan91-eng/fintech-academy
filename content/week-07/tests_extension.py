# בדיקות ההרחבה — שבוע 7
#
# ⚠️ **גלויות לתלמיד שקיבל את ההרחבה**, ורצות לצד הבדיקות השבועיות
#    על אותה תוכנית — ראה tools/check_extension.py.
#
# זמין: OUTPUT · LINES · VARS

CENT = 0.01

ADDED = ["interest_rate", "interest", "total_debt",
         "real_monthly", "months_with_interest"]


def _get(name):
    assert name in VARS, f"לא מצאתי משתנה בשם {name}."
    return VARS[name]


def test_extension_variables():
    """חמשת משתני ההרחבה קיימים"""
    missing = [n for n in ADDED if n not in VARS]
    assert not missing, f"חסרים משתנים: {', '.join(missing)}"


def test_rate_is_a_decimal():
    """שיעור הריבית נקלט כמספר עשרוני"""
    got = _get("interest_rate")
    assert isinstance(got, float), (
        f"interest_rate הוא {type(got).__name__} ולא מספר עשרוני. "
        "‏0.06 אינו מספר שלם, ו-int() היה מאבד אותו."
    )
    assert abs(got - 0.06) < 0.0001, (
        f"interest_rate יצא {got}. ⚠️ אם קיבלת כאן ערך של המשימה — "
        "הקריאה של ההרחבה חייבת לבוא אחרי חמש הקריאות שלה."
    )


def test_interest_amount():
    """הריבית היא השיעור על הסכום שנלקח"""
    expected = _get("amount") * _get("interest_rate")
    assert abs(_get("interest") - expected) < CENT, (
        f"interest יצא {_get('interest')}, והחישוב נותן {expected}. "
        "הריבית מחושבת על ההלוואה, לא על ההחזר החודשי."
    )


def test_total_debt():
    """החוב הכולל הוא הסכום ועוד הריבית"""
    expected = _get("amount") + _get("interest")
    assert abs(_get("total_debt") - expected) < CENT, (
        f"total_debt יצא {_get('total_debt')}. הלקוחה מחזירה את מה "
        f"שלקחה ועוד הריבית, כלומר {expected}."
    )


def test_real_monthly_spreads_the_whole_debt():
    """התשלום האמיתי פורס את החוב המלא על אותם תשלומים"""
    expected = _get("total_debt") / _get("real_months")
    assert abs(_get("real_monthly") - expected) < CENT, (
        f"real_monthly יצא {_get('real_monthly')}, והחוב המלא על "
        f"{_get('real_months')} תשלומים הוא {expected}."
    )


def test_schedule_grew():
    """הפריסה מחדש נמדדת לפי ההחזר שאושר"""
    # ⚠️ **זה הלב של ההרחבה.** ההחזר שאושר היה בדיוק התקרה, ולכן
    #    הריבית לבדה מוסיפה תשלום. תלמיד שפרס לפי real_monthly
    #    במקום לפי approved_monthly יקבל בחזרה את אותם עשרה.
    expected = _get("total_debt") // _get("approved_monthly")
    assert abs(_get("months_with_interest") - expected) < CENT, (
        f"months_with_interest יצא {_get('months_with_interest')}. "
        f"חוב של {_get('total_debt')} בתשלומים של "
        f"{_get('approved_monthly')} נפרס ל-{expected}."
    )
    assert _get("months_with_interest") > _get("real_months"), (
        "הפריסה לא גדלה. הריבית מוסיפה לחוב, והתשלום החודשי נשאר "
        "מה שאושר — אז מספר התשלומים חייב לעלות."
    )


def test_extension_printed():
    """שורת הפריסה מחדש מודפסת"""
    assert "פריסה עם ריבית:" in OUTPUT, "חסרה השורה 'פריסה עם ריבית:'"
    row = [ln for ln in LINES if ln.strip().startswith("פריסה עם ריבית:")]
    assert row and "תשלומים" in row[0], (
        "השורה קיימת אבל חסרה בה המילה 'תשלומים'."
    )


def test_original_request_untouched():
    """הבקשה המקורית נשארה כפי שהמשימה קבעה"""
    assert _get("income") == 4200 and _get("amount") == 15000, (
        "הנתונים של הבקשה המקורית השתנו. ההרחבה מוסיפה עליהם "
        "ואינה נוגעת בהם."
    )
