import re
import os
import json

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

fr_strings = set()

# Regex to match: lang === 'ar' ? "something" : "something else"
# We'll use a simpler approach: finding occurrences of `lang === 'ar' ?`
for filepath in files:
    if not os.path.exists(filepath):
        continue
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # We will just print the lines to inspect
    lines = content.split('\n')
    for line in lines:
        if "lang === 'ar' ?" in line:
            print(f"{filepath}: {line.strip()}")

