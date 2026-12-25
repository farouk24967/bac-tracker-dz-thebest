import re

def replace_str(filename, old, new):
    with open(filename, 'r', encoding='utf-8') as f:
        content = f.read()
    content = content.replace(old, new)
    with open(filename, 'w', encoding='utf-8') as f:
        f.write(content)

replace_str("src/components/AITools.tsx", "{analysis ? (t(lang, 'إعادة التحليل', 'Relancer l\\'analyse') : t.analyze_notes}", "{analysis ? (t(lang, 'إعادة التحليل', 'Relancer l\\'analyse')) : t.analyze_notes}")
replace_str("src/components/Resources.tsx", "{analysis ? (t(lang, 'إعادة التحليل', 'Relancer l\\'analyse') : t.analyze_notes}", "{analysis ? (t(lang, 'إعادة التحليل', 'Relancer l\\'analyse')) : t.analyze_notes}")

replace_str("src/components/AITools.tsx", "{t(lang, 'مخطط الدراسة الذكي', 'Plan d\\'étude Intelligent'}", "{t(lang, 'مخطط الدراسة الذكي', 'Plan d\\'étude Intelligent')}")
replace_str("src/components/AITools.tsx", "{t(lang, 'أنشئ جدولًا مخصصًا للأسبوع القادم بذكاء لتحسين مراجعتك.', 'Génère intelligemment ton emploi du temps pour la semaine prochaine afin d\\'optimiser tes révisions.'}", "{t(lang, 'أنشئ جدولًا مخصصًا للأسبوع القادم بذكاء لتحسين مراجعتك.', 'Génère intelligemment ton emploi du temps pour la semaine prochaine afin d\\'optimiser tes révisions.')}")
replace_str("src/components/Dashboard.tsx", "{t(lang, 'تاريخ الاستحقاق', 'Date d\\'échéance'}", "{t(lang, 'تاريخ الاستحقاق', 'Date d\\'échéance')}")
replace_str("src/components/RewardModal.tsx", "{t(lang, 'لقد ربحت نقاط خبرة إضافية لجهودك!', 'Tu as gagné des points d\\'expérience pour tes efforts !'}", "{t(lang, 'لقد ربحت نقاط خبرة إضافية لجهودك!', 'Tu as gagné des points d\\'expérience pour tes efforts !')}")
replace_str("src/components/RewardModal.tsx", "{t(lang, 'متابعة', 'Continuer l\\'aventure'}", "{t(lang, 'متابعة', 'Continuer l\\'aventure')}")
