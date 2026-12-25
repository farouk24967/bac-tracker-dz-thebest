import re

def deduplicate_dict_string(dict_str):
    lines = dict_str.split('\n')
    seen = set()
    result = []
    for line in lines:
        match = re.match(r'^\s*"([^"]+)":', line)
        if match:
            key = match.group(1)
            if key in seen:
                continue
            seen.add(key)
        result.append(line)
    return '\n'.join(result)

with open('src/utils/i18n.ts', 'r', encoding='utf-8') as f:
    content = f.read()

en_start = content.find('export const enTranslations: Record<string, string> = {')
es_start = content.find('export const esTranslations: Record<string, string> = {')

en_dict = content[en_start:es_start]
es_dict = content[es_start:]

en_dict_dedup = deduplicate_dict_string(en_dict)
es_dict_dedup = deduplicate_dict_string(es_dict)

with open('src/utils/i18n.ts', 'w', encoding='utf-8') as f:
    f.write(content[:en_start] + en_dict_dedup + es_dict_dedup)
