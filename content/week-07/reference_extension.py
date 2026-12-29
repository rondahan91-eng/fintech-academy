# פתרון ייחוס להרחבה — שבוע 7
#
# ⚠️ **חייב לעבור את שתי קבוצות הבדיקות יחד.**
#
#     py tools/check_extension.py 7

# --- חלק א': קליטת הבקשה ---

name = input()
income = int(input())
amount = int(input())
months = int(input())
has_account = input()

print("=== בקשת הלוואה ===")
print("שלום " + name + ", קיבלנו את הבקשה.")

# --- חלק ב': ההחזר המבוקש ---

monthly = amount / months

# --- חלק ג': הכלל של הבנק ---

max_monthly = income // 3
approved_monthly = min(monthly, max_monthly)
real_months = amount // approved_monthly

print()
print("=== ההחלטה ===")
print("החזר מבוקש:", monthly)
print("החזר מאושר:", approved_monthly)
print("פריסה:", real_months, "תשלומים")

# ══ ההרחבה ══════════════════════════════════════════════════════════
# ⚠️ הקריאה הזאת חייבת לבוא אחרי החמש שלמעלה — input קורא את השורה
#    הבאה בתור.

interest_rate = float(input())

interest = amount * interest_rate
total_debt = amount + interest
real_monthly = total_debt / real_months

# ⚠️ **זה כל העניין של ההרחבה.** ההחזר שאושר היה בדיוק התקרה, ולכן
#    הריבית לבדה דוחפת את הפריסה מעשרה תשלומים לאחד-עשר.
months_with_interest = total_debt // approved_monthly

print()
print("=== אחרי הריבית ===")
print("פריסה עם ריבית:", months_with_interest, "תשלומים")
