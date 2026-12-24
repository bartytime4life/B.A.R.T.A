"""Bring the suite's separate app repositories into apps/, keeping every commit.

    python tools/import_suite.py            import new apps and refresh existing ones
    python tools/import_suite.py --check    only report which apps are behind their own repository

Safe to run again. It only commits to the current branch of this checkout. It never pushes and never
changes the app repositories. A conflict stops the run and leaves this checkout as it was.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
SOURCE = 'Suite-source:'


def git(*args, check=True):
    result = subprocess.run(['git', '-C', str(ROOT), *args], capture_output=True, text=True, encoding='utf8')
    if check and result.returncode:
        raise SystemExit(f'git {args[0]} failed: {result.stderr.strip() or result.stdout.strip()}')
    return result.stdout.strip() if check else result


def imported(repo):
    """The app commit that apps/<repo> was last brought up to, or None."""
    log = git('log', '-1', '--format=%B', '--fixed-strings', f'--grep={SOURCE} {repo}@')
    for line in log.splitlines():
        if line.startswith(f'{SOURCE} {repo}@'):
            return line.rsplit('@', 1)[1]


def bring(repo, name, commit):
    folder = f'apps/{repo}'
    before = git('rev-parse', 'HEAD')
    present = git('cat-file', '-e', f'HEAD:{folder}', check=False).returncode == 0
    if present:
        merge = git('merge', '--no-commit', '--no-ff', f'-Xsubtree={folder}', commit, check=False)
        if merge.returncode:
            git('merge', '--abort', check=False)
            raise SystemExit(f'{name} was changed both here and in its own repository. Nothing was changed for it.\n'
                             f'{merge.stdout.strip()}')
    else:
        git('merge', '--no-commit', '--no-ff', '-s', 'ours', '--allow-unrelated-histories', commit)
        git('read-tree', f'--prefix={folder}/', '-u', commit)
    staged = git('diff', '--cached', '--name-only', before).splitlines()
    stray = [path for path in staged if not path.startswith(folder + '/')]
    if stray:
        git('reset', '--hard', before)
        raise SystemExit(f'{name} would change files outside {folder}: {stray[:5]}')
    git('commit', '--no-verify', '-m', f'{"Refresh" if present else "Import"} {name}\n\n{SOURCE} {repo}@{commit}')
    if not present and git('rev-parse', f'HEAD:{folder}') != git('rev-parse', commit + '^{tree}'):
        raise SystemExit(f'{folder} does not match {repo} at {commit}')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true')
    options = parser.parse_args()
    suite = json.loads((ROOT / 'suite.json').read_text(encoding='utf8'))
    if not options.check and git('status', '--porcelain'):
        raise SystemExit('Commit or set aside the changes in this checkout first.')
    behind = 0
    for app in suite['apps']:
        repo, name = app['repo'], app['name']
        url = f'https://github.com/{suite["owner"]}/{repo}.git'
        if options.check:
            commit = git('ls-remote', '--exit-code', url, 'refs/heads/main').split()[0]
        else:
            git('fetch', '--quiet', '--no-tags', url, 'refs/heads/main')
            commit = git('rev-parse', 'FETCH_HEAD')
        known = imported(repo)
        if known == commit:
            print(f'{name}: current at {commit[:10]}', flush=True)
            continue
        behind += 1
        if not options.check:
            bring(repo, name, commit)
        verb = 'needs' if options.check else 'now at'
        print(f'{name}: {verb} {commit[:10]}' + (f' (was {known[:10]})' if known else ' (new)'), flush=True)
    return int(options.check and behind > 0)


if __name__ == '__main__':
    sys.exit(main())
