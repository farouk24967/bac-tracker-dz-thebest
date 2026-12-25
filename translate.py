import re
import os

files = [
    "src/components/MemoryBadge.tsx",
    "src/components/StudyCalendar.tsx",
    "src/components/Settings.tsx",
    "src/components/Gamification.tsx",
    "src/components/Chatbot.tsx",
    "src/components/Sidebar.tsx",
    "src/components/Onboarding.tsx",
    "src/components/StudyGoals.tsx",
    "src/components/AITools.tsx",
    "src/components/Dashboard.tsx",
    "src/components/RewardModal.tsx",
    "src/components/SubjectRaceChart.tsx",
    "src/components/Resources.tsx",
    "src/components/AverageCalculator.tsx",
    "src/components/DailyMotivation.tsx",
    "src/components/Analytics.tsx",
    "src/components/NotificationCenter.tsx",
    "src/App.tsx",
    "src/services/geminiService.ts",
    "src/hooks/useReminders.ts",
]

# We want to replace exactly: lang === 'ar' ? "ar_string" : "fr_string"
# with t(lang, "ar_string", "fr_string")

pattern = r"lang === 'ar'\s*\?\s*([\'\"\`])(.*?)\1\s*:\s*([\'\"\`])(.*?)\3"

def replacer(match):
    quote1 = match.group(1)
    str1 = match.group(2)
    quote2 = match.group(3)
    str2 = match.group(4)
    return f"t(lang, {quote1}{str1}{quote1}, {quote2}{str2}{quote2})"

def process():
    total_replaced = 0
    all_fr_strings = set()
    for filepath in files:
        if not os.path.exists(filepath):
            continue
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
        
        def track_replacer(match):
            nonlocal all_fr_strings
            quote1 = match.group(1)
            str1 = match.group(2)
            quote2 = match.group(3)
            str2 = match.group(4)
            # Only add to dictionary if it doesn't contain a ternary
            if " === " not in str2 and "?" not in str2:
                all_fr_strings.add(str2)
                return f"t(lang, {quote1}{str1}{quote1}, {quote2}{str2}{quote2})"
            return match.group(0)

        new_content, count = re.subn(pattern, track_replacer, content)
        
        if count > 0:
            # check if file needs import
            import_statement = "import { t } from '../utils/i18n';\n"
            if "App.tsx" in filepath:
                import_statement = "import { t } from './utils/i18n';\n"
            elif "geminiService" in filepath or "useReminders" in filepath:
                import_statement = "import { t } from '../utils/i18n';\n"

            if "import { t }" not in new_content:
                # Find first import or first line
                if "import" in new_content:
                    new_content = new_content.replace("import ", import_statement + "import ", 1)
                else:
                    new_content = import_statement + new_content
            
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(new_content)
            total_replaced += count
            
    # write the dictionary template to a file
    with open("fr_strings.txt", "w", encoding='utf-8') as f:
        for s in all_fr_strings:
            f.write(s + "\n")
            
    print(f"Replaced {total_replaced} occurrences.")

process()
