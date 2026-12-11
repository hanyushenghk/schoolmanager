"""Validate local Tabbit list captures; never prints personal records."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read_capture(name):
    receipt = json.loads((ROOT / 'exports' / name).read_text())
    if receipt.get('status') != 'succeeded':
        raise ValueError(f'{name}: capture did not succeed')
    result = receipt['result']
    if 'value' in result:
        return result['value']
    raise ValueError(f'{name}: external artifact must be imported before verification')


def verify():
    results = {}
    data = read_capture('students-receipt.json')
    ids = set()
    for page in data['pages']:
        ids.update(re.findall(r'\bS\d+\b', '\n'.join(page['tables'])))
    results['students'] = {'expected': data['expected'], 'unique_ids': len(ids)}
    if len(ids) != data['expected']:
        raise ValueError('Student count mismatch')
    for entity in ('courses', 'classes', 'leads'):
        data = read_capture(f'{entity}-pages-receipt.json')
        rows = []
        for page in data['pages']:
            # Exclude fixed-column duplicate tables and summary rows.
            for table in page['tables']:
                rows.extend(row for row in table[1:]
                            if len(row) > 5 and row[1].strip() != '合计')
        keys = {tuple(row[1:3]) for row in rows}
        results[entity] = {'expected': data['expected'], 'rows': len(rows),
                           'distinct_display_keys': len(keys)}
        if len(rows) != data['expected']:
            raise ValueError(f'{entity}: row count mismatch')
    results['scope'] = 'Default-filter list snapshots only; details, disabled records and other modules remain incomplete.'
    return results


if __name__ == '__main__':
    print(json.dumps(verify(), ensure_ascii=False, indent=2))
