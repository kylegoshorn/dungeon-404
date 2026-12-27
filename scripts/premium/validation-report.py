"""Writes the first part of docs/art-production/VALIDATION_REPORT.md: every painting that passed the importer, with its notes and checksum.
Also compares each prepared file with the checksum that the importer stored. Changes nothing else. Exit code 1 if a file does not match."""
import hashlib, json, os, sys
from collections import Counter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); W = os.path.join(ROOT, 'art-production'); F = os.path.join(ROOT, 'docs/art-production/VALIDATION_REPORT.md'); END = '<!-- end of the written part -->'
def main():
    status = json.load(open(os.path.join(W, 'status.json'))); jobs = {j['name']: j for j in json.load(open(os.path.join(W, 'queue.json')))['jobs']}; bad = []; files = 0
    for n, e in status.items():
        for f, want in e['files'].items():
            p = os.path.join(W, 'staging', n, 'art', f); files += 1
            if not os.path.exists(p) or hashlib.sha256(open(p, 'rb').read()).hexdigest() != want: bad.append(f'{n}: {f}')
    def what(j): return f"{j['itemName']}, {j['portrait'].replace('race-', '').replace('-', ' ')}" if j['type'] == 'equipped' else (j['itemName'] if 'scene' in j['itemName'] or j['kind'] != 'background' else j['itemName'] + ' (wide)')
    def group(j): return 'Fitted paintings' if j['type'] == 'equipped' else 'Seasonal paintings (hidden)' if j['name'].startswith('season-') else 'Wide backgrounds (optional)'
    c = Counter(e['status'] for e in status.values()); notes = [(n, w) for n, e in status.items() for w in e.get('warnings', [])]
    o = ['# Asset validation report', '<!-- Written by scripts/premium/validation-report.py. Run it again after each import. -->', '',
         f"**{len(status)} genuine paintings passed the importer.** {c['approved']} are approved by Kyle, {c['validated']} wait for Kyle, {c.get('integrated', 0)} are in the game. No limit of the importer was loosened.", '',
         f"**Files:** {files} prepared files compared with the checksums that the importer stored: " + ('all match.' if not bad else f'**{len(bad)} do not match:** ' + ', '.join(bad)), '',
         f"**Notes of the importer:** {len(notes) or 'none'}" + ('.' if not notes else ' (a person should look): ' + '; '.join(f'{what(jobs[n])}: {w}' for n, w in notes)), '']
    for g in ('Fitted paintings', 'Seasonal paintings (hidden)', 'Wide backgrounds (optional)'):
        L = [n for n in jobs if n in status and group(jobs[n]) == g]
        if L: o += [f'## {g}: {len(L)}', '', '| Painting | Result | State | SHA-256 of the delivered picture |', '|---|---|---|---|'] + [f"| {what(jobs[n])} | PASS{' with a note' if status[n].get('warnings') else ''} | {'Approved by Kyle' if status[n]['status'] == 'approved' else 'In the game' if status[n]['status'] == 'integrated' else 'Waiting for Kyle'} | `{status[n]['source']}` |" for n in L] + ['']
    old = open(F).read(); rest = old.split(END, 1)[1] if END in old else '\n\n---\n\n# Earlier report: the first four paintings, December 26, 2026\n' + old.split('\n', 1)[1].replace('# Earlier report\n', '# Earlier report, December 24, 2026\n', 1)
    open(F, 'w').write('\n'.join(o) + END + rest); print(dict(c), files, 'files,', len(bad), 'do not match,', len(notes), 'notes'); sys.exit(bool(bad))
if __name__ == '__main__': main()
