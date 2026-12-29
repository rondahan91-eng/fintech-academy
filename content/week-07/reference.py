# פתרון ייחוס — שבוע 7
#
# לא נחשף לתלמידים.
#
#     py tools/check_extension.py 7
#
# ⚠️ **הקלט מגיע מ-stdin.** הבודק מזין את meta.yml → stdin, ובדפדפן
#    זה טאב "קלט". חמש שורות, לפי הסדר.

# --- חלק א': קליטת הבקשה ---

name = input()
income = int(input())
amount = int(input())
months = int(input())
# ⚠️ **נקלט ולא מומר, כי הוא לא משמש לכלום.** זה תרגול קלט בלבד,
#    ועד שהוא ישמש למשהו — כל המרה כאן היא קישוט.
has_account = input()

print("=== בקשת הלוואה ===")
print("שלום " + name + ", קיבלנו את הבקשה.")

# --- חלק ב': ההחזר המבוקש ---

monthly = amount / months

# --- חלק ג': הכלל של הבנק ---
# ⚠️ min במקום if. שליש מההכנסה, בשקלים שלמים.

max_monthly = income // 3
# ⚠️ **min במקום if.** הפריסה נמדדת לפי ההחזר שהבנק מאשר, ולא לפי
#    זה שהלקוחה ביקשה — וזה מה שהופך את החלק הזה למשימה.
approved_monthly = min(monthly, max_monthly)
real_months = amount // approved_monthly

print()
print("=== ההחלטה ===")
print("החזר מבוקש:", monthly)
print("החזר מאושר:", approved_monthly)
print("פריסה:", real_months, "תשלומים")
