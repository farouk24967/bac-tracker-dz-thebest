import os
import glob

# Get all tsx and ts files in src/
files = glob.glob("src/**/*.tsx", recursive=True) + glob.glob("src/**/*.ts", recursive=True)

for filename in files:
    with open(filename, 'r', encoding='utf-8') as f:
        content = f.read()
    
    if "import { t }" in content or "import { t } from" in content:
        content = content.replace("import { t } from", "import { translate } from")
        
        # We need to replace t(lang, with translate(lang,
        # To be safe, we'll replace only `t(lang,`
        content = content.replace("t(lang,", "translate(lang,")
        
        with open(filename, 'w', encoding='utf-8') as f:
            f.write(content)
