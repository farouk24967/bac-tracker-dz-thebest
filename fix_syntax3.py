import re

files_to_fix = [
    ("src/components/AITools.tsx", "t(lang, 'إعادة التحليل', 'Relancer l')analyse')", "t(lang, 'إعادة التحليل', \"Relancer l'analyse\")"),
    ("src/components/AITools.tsx", "t(lang, 'مخطط الدراسة الذكي', 'Plan d')étude Intelligent')", "t(lang, 'مخطط الدراسة الذكي', \"Plan d'étude Intelligent\")"),
    ("src/components/AITools.tsx", "t(lang, 'أنشئ جدولًا مخصصًا للأسبوع القادم بذكاء لتحسين مراجعتك.', 'Génère intelligemment ton emploi du temps pour la semaine prochaine afin d')optimiser tes révisions.')", "t(lang, 'أنشئ جدولًا مخصصًا للأسبوع القادم بذكاء لتحسين مراجعتك.', \"Génère intelligemment ton emploi du temps pour la semaine prochaine afin d'optimiser tes révisions.\")"),
    ("src/components/Dashboard.tsx", "t(lang, 'تاريخ الاستحقاق', 'Date d')échéance')", "t(lang, 'تاريخ الاستحقاق', \"Date d'échéance\")"),
    ("src/components/Resources.tsx", "t(lang, 'إعادة التحليل', 'Relancer l')analyse')", "t(lang, 'إعادة التحليل', \"Relancer l'analyse\")"),
    ("src/components/RewardModal.tsx", "t(lang, 'لقد ربحت نقاط خبرة إضافية لجهودك!', 'Tu as gagné des points d')expérience pour tes efforts !')", "t(lang, 'لقد ربحت نقاط خبرة إضافية لجهودك!', \"Tu as gagné des points d'expérience pour tes efforts !\")"),
    ("src/components/RewardModal.tsx", "t(lang, 'متابعة', 'Continuer l')aventure')", "t(lang, 'متابعة', \"Continuer l'aventure\")")
]

for filename, old_str, new_str in files_to_fix:
    with open(filename, 'r', encoding='utf-8') as f:
        content = f.read()
    content = content.replace(old_str, new_str)
    with open(filename, 'w', encoding='utf-8') as f:
        f.write(content)
