import re

def fix_file(filename):
    with open(filename, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # We want to find cases where it's `t(lang, '...', '...')analyse')` and fix it.
    # Actually it's easier to just fix them specifically.
    
    content = content.replace("t(lang, 'إعادة التحليل', 'Relancer l\\'analyse')analyse')", "t(lang, 'إعادة التحليل', \"Relancer l'analyse\")")
    content = content.replace("t(lang, 'مخطط الدراسة الذكي', 'Plan d\\'étude')étude Intelligent')", "t(lang, 'مخطط الدراسة الذكي', \"Plan d'étude Intelligent\")")
    content = content.replace("t(lang, 'مخطط الدراسة الذكي', 'Plan d\\'étude Intelligent')étude Intelligent')", "t(lang, 'مخطط الدراسة الذكي', \"Plan d'étude Intelligent\")")
    
    content = content.replace("t(lang, 'أنشئ جدولًا مخصصًا للأسبوع القادم بذكاء لتحسين مراجعتك.', 'Génère intelligemment ton emploi du temps pour la semaine prochaine afin d\\'optimiser')optimiser tes révisions.')", "t(lang, 'أنشئ جدولًا مخصصًا للأسبوع القادم بذكاء لتحسين مراجعتك.', \"Génère intelligemment ton emploi du temps pour la semaine prochaine afin d'optimiser tes révisions.\")")
    content = content.replace("t(lang, 'أنشئ جدولًا مخصصًا للأسبوع القادم بذكاء لتحسين مراجعتك.', 'Génère intelligemment ton emploi du temps pour la semaine prochaine afin d\\'optimiser tes révisions.')optimiser tes révisions.')", "t(lang, 'أنشئ جدولًا مخصصًا للأسبوع القادم بذكاء لتحسين مراجعتك.', \"Génère intelligemment ton emploi du temps pour la semaine prochaine afin d'optimiser tes révisions.\")")
    
    content = content.replace("t(lang, 'تاريخ الاستحقاق', 'Date d\\'échéance')échéance')", "t(lang, 'تاريخ الاستحقاق', \"Date d'échéance\")")
    
    content = content.replace("t(lang, 'لقد ربحت نقاط خبرة إضافية لجهودك!', 'Tu as gagné des points d\\'expérience')expérience pour tes efforts !')", "t(lang, 'لقد ربحت نقاط خبرة إضافية لجهودك!', \"Tu as gagné des points d'expérience pour tes efforts !\")")
    content = content.replace("t(lang, 'لقد ربحت نقاط خبرة إضافية لجهودك!', 'Tu as gagné des points d\\'expérience pour tes efforts !')expérience pour tes efforts !')", "t(lang, 'لقد ربحت نقاط خبرة إضافية لجهودك!', \"Tu as gagné des points d'expérience pour tes efforts !\")")
    
    content = content.replace("t(lang, 'متابعة', 'Continuer l\\'aventure')aventure')", "t(lang, 'متابعة', \"Continuer l'aventure\")")
    
    with open(filename, 'w', encoding='utf-8') as f:
        f.write(content)

fix_file("src/components/AITools.tsx")
fix_file("src/components/Dashboard.tsx")
fix_file("src/components/Resources.tsx")
fix_file("src/components/RewardModal.tsx")
