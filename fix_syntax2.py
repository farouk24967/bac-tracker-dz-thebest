import re

files_to_fix = [
    "src/components/AITools.tsx",
    "src/components/Dashboard.tsx",
    "src/components/Resources.tsx",
    "src/components/RewardModal.tsx"
]

for filename in files_to_fix:
    with open(filename, 'r', encoding='utf-8') as f:
        content = f.read()
    
    content = content.replace("l\\')analyse", "l\\'analyse")
    content = content.replace("d\\')étude", "d\\'étude")
    content = content.replace("d\\')optimiser", "d\\'optimiser")
    content = content.replace("d\\')échéance", "d\\'échéance")
    content = content.replace("d\\')expérience", "d\\'expérience")
    content = content.replace("l\\')aventure", "l\\'aventure")
    
    with open(filename, 'w', encoding='utf-8') as f:
        f.write(content)
