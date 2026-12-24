// Prints a short reminder into the model's context on every prompt. No network, no file access, always exits 0.
import process from 'node:process';

process.stdout.write(
  'AKINATOR RUNS ON EVERY CHANGE, NO COMMAND NEEDED: skills/akinator/SKILL.md. Decisions, lessons and rules are written down in ' +
    'the same commit, however small (AGENTS.md). Name the files, or write "knowledge delta: none, because <reason>". This ' +
    'repository is public: write nothing private.\n',
);
