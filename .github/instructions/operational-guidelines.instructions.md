---
name: "Operational guidelines"
description: "Repository-wide operating, editing and verification rules."
applyTo: '**'
---

# Operational guidelines

Think, comment, process and develop using english only. Answer to the user in the same language that the user wrote to you initially.

## Working rules

- Read the applicable repository instructions and inspect the relevant files before changing anything.
- Use the project's existing package manager, scripts, conventions and documentation structure.
- Prefer repository scripts over direct CLI commands. Prefer `package.json` npm scripts when available.
- Keep changes focused on the requested result. Leave unrelated code and documentation unchanged.
- Preserve uncommitted work. Changes outside the task remain intact.
- Use available editor operations for file changes. Use terminal commands for operations that require the shell.
- Run independent reads and searches together. Run commands that mutate shared state sequentially.
- Ask when a decision requires user input or an action is destructive, remote, irreversible or changes public architecture.
- Never expose passwords, tokens, private keys or other secrets in commands, logs, patches or documentation.
- Use direct affirmative prose and separate explicit prohibitions. Do not use contrastive writing.
- Do not commit, push, tag, publish or deploy unless the user asks explicitly.

## Command-line usage

- Run `pwd` before every CLI command and confirm the working directory.
- Use full paths when changing directories or invoking commands in another project folder.
- Use Git Bash or PowerShell on Windows. Use `cmd` only when required and format its arguments for the calling shell.
- Run a formatter script when available. For formatter-related lint failures, run the lint command with its autofix option.
- Use DuckDuckGo for searches through the VS Code integrated browser.

## Documentation and comments

- Follow the repository's documentation style.
- Use minimal Markdown, practical wording and small sections.
- Do not use emojis, generic templates or generated filler.
- Keep inline documentation and comments technical and short.
- Explain non-obvious reasons. Let names and structure explain behavior.
- Use compact flow notation such as `input => processing => output` when it improves clarity.
- Leave `Troubleshooting` and `Conflict handling and error reporting` sections as a human-owned TODO when a heading is required.

## Code organization

- Keep defensive code limited to the current requirements and verified failure cases.
- Keep files focused. Treat files over 400 lines as candidates for splitting.
- Put reusable helpers in a dedicated library or helper file.
- Keep a helper in its component when it is specific to that component.
- Put reusable CSS classes in `global.css`. If the file is longer than 400 lines, consider splitting into focused, well named and distinguished, self documented subfiles.
- Keep component-specific CSS with the component when it has no wider use.
- Fix hydration issues encountered during frontend work.
- Treat every change, including small changes, as modular and maintainable design.

## End-of-task quality

- Before finishing, inspect the diff and run the narrowest checks that prove the changed behavior.
- During long implementation sessions, inspect `package.json` for the `ai:quality` contract.
- Run `npm run ai:quality:changed` once after all changes when the repository defines it.
- Fix quality errors before reporting completion.
- Report warnings and wait for confirmation before changing code solely to address them.
- Do not run a build unless the user asks explicitly.
- Report failed commands, remaining warnings and checks that could not run. Mark every unrun check as pending.
- Keep the final summary brief.
- Do not create a README after each implementation.

When the repository has no `ai:quality` contract, emulate these modes.

- `all` runs the full repository typecheck, lint with autofix, then formatting.
- `changed` collects tracked files changed since `HEAD` and all untracked files. It exits successfully when the set is empty.
- Changed `.ts` or `.tsx` files trigger one whole-project typecheck.
- Lint with autofix receives changed `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs` and `.cjs` files only.
- Formatting receives supported changed code files plus `.json`, `.md`, `.mdx`, `.css`, `.scss`, `.yml`, `.yaml`, `.html` and `.svg` files.
- Batch file arguments when command-length limits require it.
- Reuse the active package-manager execution context.
- Fail fast and report the failing stage.
- Use the `strict-quality-tooling` skill when the underlying linter, typechecker, autofix or formatter is missing or weak.
- Use the `ai-quality` skill to generate a project-native contract when appropriate.
