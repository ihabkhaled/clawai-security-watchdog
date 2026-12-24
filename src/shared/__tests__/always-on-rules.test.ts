import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

describe('Akinator is on for every agent, with no command', () => {
  it('every agent file points at the skill', () => {
    const texts = [
      readFileSync('AGENTS.md', 'utf8'),
      readFileSync('CLAUDE.md', 'utf8'),
      readFileSync('CODEX.md', 'utf8'),
      readFileSync('GEMINI.md', 'utf8'),
      readFileSync('.github/copilot-instructions.md', 'utf8'),
      readFileSync('.cursor/rules/akinator.mdc', 'utf8'),
      readFileSync('.claude/skills/akinator/SKILL.md', 'utf8'),
      readFileSync('.claude/hooks/akinator-reminder.mjs', 'utf8'),
    ];
    for (const text of texts) expect(text).toContain('skills/akinator/SKILL.md');
  });

  it('keeps the skill, the decision log and the lessons in the repository', () => {
    expect(existsSync('skills/akinator/SKILL.md')).toBe(true);
    expect(existsSync('docs/decisions/README.md')).toBe(true);
    expect(existsSync('memory/README.md')).toBe(true);
  });

  it('runs the reminder on every prompt in Claude Code', () => {
    const settings = readFileSync('.claude/settings.json', 'utf8');
    expect(settings).toContain('UserPromptSubmit');
    expect(settings).toContain('akinator-reminder.mjs');
  });
});
