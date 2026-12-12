import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const appRoot = resolve(__dirname, '..');
const repoRoot = resolve(appRoot, '..');
const read = (path: string) => readFileSync(path, 'utf8');

describe('app.json', () => {
  const load = () => JSON.parse(read(resolve(appRoot, 'app.json'))).expo;

  it('is named Doraemon', () => {
    expect(load().name).toBe('Doraemon');
  });

  it('targets Android only', () => {
    expect(load().platforms).toEqual(['android']);
  });

  it('uses the personal Android package', () => {
    expect(load().android.package).toBe('app.doraemon.personal');
  });

  it('uses the doraemon scheme', () => {
    expect(load().scheme).toBe('doraemon');
  });
});

describe('agent instructions', () => {
  it('AGENTS.md points to the plans folder', () => {
    expect(read(resolve(repoRoot, 'AGENTS.md'))).toContain('docs/superpowers/plans/');
  });

  it('CLAUDE.md imports AGENTS.md', () => {
    expect(read(resolve(repoRoot, 'CLAUDE.md'))).toContain('@AGENTS.md');
  });
});
