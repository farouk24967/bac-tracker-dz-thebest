import re

files_to_fix = [
    ("src/components/AITools.tsx", "Relancer l\')analyse", "Relancer l\\'analyse"),
    ("src/components/AITools.tsx", "Plan d\')étude Intelligent", "Plan d\\'étude Intelligent"),
    ("src/components/AITools.tsx", "afin d\')optimiser", "afin d\\'optimiser"),
    ("src/components/Dashboard.tsx", "Date d\')échéance", "Date d\\'échéance"),
    ("src/components/Resources.tsx", "Relancer l\')analyse", "Relancer l\\'analyse"),
    ("src/components/RewardModal.tsx", "points d\')expérience", "points d\\'expérience"),
    ("src/components/RewardModal.tsx", "Continuer l\')aventure", "Continuer l\\'aventure")
]

for filename, old_str, new_str in files_to_fix:
    with open(filename, 'r', encoding='utf-8') as f:
        content = f.read()
    content = content.replace(old_str, new_str)
    with open(filename, 'w', encoding='utf-8') as f:
        f.write(content)
