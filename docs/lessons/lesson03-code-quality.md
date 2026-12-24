# Lesson 3 — Code quality: ESLint, Prettier, CLAUDE.md (M1)

> Goal: tools that **automatically** keep code correct and consistent, so in an
> open-source project reviewers can focus on logic instead of style.

Branch: `chore/lint-format`

---

## Step 1 — A real-world snag: tool compatibility (TypeScript 7 → 6)

The first thing we tried to install was `typescript-eslint`, which lets ESLint
understand TypeScript. Checking its requirements first:

```bash
npm view typescript-eslint peerDependencies
# typescript: '>=4.8.4 <6.1.0'
```

**Peer dependencies** are what a package needs _you_ to have installed.
`typescript-eslint` needs TypeScript **below 6.1**, but we had **7.1**.

**Why?** TypeScript 7 is a brand-new compiler rewritten in **Go**, for speed.
Tools like typescript-eslint plug into the compiler's internals, and they haven't
been updated for the new one yet. That's normal: the ecosystem takes months to
catch up with a major release.

**The industry-standard fix:** use the **newest version your tools support**,
not simply the newest version that exists.

```bash
npm install --save-dev typescript@~6.0.3
```

**`~` (tilde) vs `^` (caret):**

| Symbol   | Allows                         | Example                                               |
| -------- | ------------------------------ | ----------------------------------------------------- |
| `^6.0.3` | Newer **minor + patch**: 6.x.x | could install 6.1, which **breaks** typescript-eslint |
| `~6.0.3` | Newer **patch only**: 6.0.x    | 6.0.4 ok, 6.1 never ✅                                |

The language and our code are unchanged; `npm run typecheck` still passes.
We'll move to TS 7 when typescript-eslint supports it.

> **Lesson:** before adding a tool, check its peer dependencies
> (`npm view <pkg> peerDependencies`). npm would otherwise refuse to install it,
> or install it with a warning.

---

## Step 2 — ESLint: catching bugs and bad patterns

### What is a linter?

A **linter** reads your code **without running it** and flags likely bugs
and bad patterns. Python equivalents: **ruff**, flake8, pylint.

| Tool             | Answers                                            |
| ---------------- | -------------------------------------------------- |
| `tsc` (Lesson 2) | "Are the **types** right?"                         |
| **ESLint**       | "Is this code **likely buggy or poorly written**?" |
| Prettier (next)  | "Is it **formatted** consistently?"                |

### Install

```bash
npm install --save-dev eslint @eslint/js typescript-eslint
```

| Package             | Role                                                    |
| ------------------- | ------------------------------------------------------- |
| `eslint`            | The linter itself                                       |
| `@eslint/js`        | ESLint's official **recommended rules** for JavaScript  |
| `typescript-eslint` | Lets ESLint **read TypeScript**, plus TS-specific rules |

### `eslint.config.mjs`

```js
import { defineConfig, globalIgnores } from 'eslint/config'
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['out/']),
  js.configs.recommended,
  tseslint.configs.recommended,
)
```

**Why `.mjs`?** The `m` means **ES module**: "this file uses `import`/`export`".
Without it, Node treats `.js` files in our project as the older `require`
style (Lesson 2, Step 4) and would complain about `import`.

| Line                                                          | Meaning                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `import { defineConfig, globalIgnores } from 'eslint/config'` | Helpers from ESLint: `defineConfig` gives autocomplete and checks, like Vite's |
| `import js from '@eslint/js'`                                 | The JS rule sets. `js` is a name **we** choose for the default export          |
| `import tseslint from 'typescript-eslint'`                    | The TypeScript rule sets                                                       |
| `globalIgnores(['out/'])`                                     | Don't lint **build output**. (`node_modules/` is skipped automatically)        |
| `js.configs.recommended`                                      | Turn on ESLint's recommended rules                                             |
| `tseslint.configs.recommended`                                | Add the TypeScript parser and recommended TS rules                             |

**How the config works:** it's a **list of config pieces applied in order**,
with later pieces adding to or overriding earlier ones. This format is called
**flat config**, the standard since ESLint 9. (Older projects use
`.eslintrc.json`, which is deprecated now.)

**Why "recommended" rule sets?** ESLint has hundreds of rules. The
recommended sets are maintained by the ESLint and typescript-eslint teams and
catch real bugs with few false alarms. Most projects start with them and
customize later.

### The `lint` script

```json
"lint": "eslint ."
```

`.` = check every file in the project (except ignored ones). No output = no
problems.

### Which files does ESLint check?

Every **JavaScript and TypeScript** file, in any folder. Right now that's:

```
electron.vite.config.ts
eslint.config.mjs        ← JavaScript, its own config file
src/main/index.ts
```

(See for yourself: `npx eslint . --format json` lists every file it checked.)

| Files                           | Checked? | Why                                              |
| ------------------------------- | -------- | ------------------------------------------------ |
| `.js`, `.mjs`, `.cjs`           | ✅       | ESLint's default                                 |
| `.ts`, `.tsx`, `.mts`, `.cts`   | ✅       | Added by `tseslint.configs.recommended`          |
| `.html`, `.md`, `.json`, `.css` | ❌       | ESLint only reads JS/TS (Prettier formats these) |
| `node_modules/`, `.git/`        | ❌       | Always skipped                                   |
| `out/`                          | ❌       | Skipped by our `globalIgnores(['out/'])`         |

**ESLint does not read `.gitignore`** (Prettier does). That's why we list
`out/` ourselves; otherwise ESLint would report errors in generated code we
never wrote. React `.tsx` files (M2) will be picked up automatically.

### See it work

A deliberately bad file:

```ts
let unused = 1
var old = 2
if (old == '2') console.log(old)
```

```
1:5  error  'unused' is never reassigned. Use 'const' instead  prefer-const
1:5  error  'unused' is assigned a value but never used        @typescript-eslint/no-unused-vars
2:1  error  Unexpected var, use let or const instead           no-var

✖ 3 problems (3 errors, 0 warnings)
  2 errors and 0 warnings potentially fixable with the `--fix` option.
```

Each line shows `line:column`, a severity, a message, and the **rule name**.
Search the rule name online to read why it exists.

- `prefer-const` and `no-var` enforce what Lesson 2 taught (`const` > `let`,
  never `var`). Now a tool enforces it, not a reviewer.
- `no-unused-vars` usually signals a bug or leftover code.
- `--fix` makes ESLint fix what it safely can: `npx eslint . --fix`.

**What it didn't catch:** `old == '2'`. In JS, `==` converts types before
comparing (`2 == '2'` is `true`!), while `===` compares strictly (`false`).
Always use `===`. The recommended set doesn't include the rule for this
(`eqeqeq`); we'll consider adding it as our own customization.

---

## Step 3 — Prettier: automatic formatting

### What is a formatter?

A **formatter** rewrites your code's **layout** (spacing, quotes, line breaks)
into one consistent style. It never changes what the code does. Python
equivalent: **black** (or `ruff format`).

**Why it matters for open source:** without it, PRs fill with comments like
"use single quotes" or "indent this", and diffs fill with whitespace noise.
With it, **nobody argues about style**: the tool decides, every time.

**Why Prettier?** It's the most widely used formatter for JS/TS, HTML, CSS, JSON
and Markdown, which covers our whole project. It's deliberately
"**opinionated**": very few options, so there's almost nothing to debate.
(Alternative: **Biome**, much faster, does linting and formatting in one tool;
growing but less common.)

### Install

```bash
npm install --save-dev --save-exact prettier
```

**`--save-exact`** records `"3.10.3"` **with no `^`**. Prettier's own docs
recommend this: even a patch release can format code slightly differently, and
then every contributor's editor would reformat files differently. Exact
version = identical formatting for everyone.

### `.prettierrc.json`

```json
{
  "semi": false,
  "singleQuote": true,
  "printWidth": 100
}
```

Prettier's defaults are double quotes, semicolons, and 80 characters per line. We
override three things to match the style we've written so far:

| Option                | Effect                                | Default       |
| --------------------- | ------------------------------------- | ------------- |
| `"semi": false`       | No `;` at the end of statements       | semicolons on |
| `"singleQuote": true` | `'text'` instead of `"text"`          | double quotes |
| `"printWidth": 100`   | Wrap lines longer than 100 characters | 80            |

**Are semicolons optional in JS?** Yes. JS inserts them automatically, and
Prettier adds one in the rare cases where it's actually needed. Both styles are
widespread; what matters is that **one tool enforces one style**. Keeping the
config this small is the norm.

### Scripts

```json
"format": "prettier --write .",
"format:check": "prettier --check ."
```

| Script                 | Does                                                 | Used by                                       |
| ---------------------- | ---------------------------------------------------- | --------------------------------------------- |
| `npm run format`       | **Rewrites** files into the standard style           | You, before committing                        |
| `npm run format:check` | Only **reports** badly formatted files; fails if any | **CI** (M6): blocks PRs with unformatted code |

`format:check` follows a common naming pattern: `name:variant`.

Prettier automatically skips files listed in `.gitignore` (`node_modules/`,
`out/`) plus `package-lock.json`.

### What it changed in our project

`npm run format` touched 7 files, with **layout changes only**:

- `src/renderer/index.html`: restored the indentation inside `<head>` and `<body>`
  (your editor had flattened it).
- Markdown: lined up table columns, `*` → `-` for bullet lists,
  `*italic*` → `_italic_`.
- `README.md`: added the missing newline at the end of the file (a POSIX
  convention; git shows `\ No newline at end of file` otherwise).

`src/main/index.ts` and our config files were already in this style.

### ESLint and Prettier: who does what?

|                    | ESLint                         | Prettier                         |
| ------------------ | ------------------------------ | -------------------------------- |
| Job                | Find **bugs and bad patterns** | Fix **layout**                   |
| Example            | Unused variable, `var`         | Quotes, indentation, line length |
| Changes behaviour? | Can (`--fix`)                  | Never                            |

They don't overlap. Older guides add `eslint-config-prettier` to switch off
ESLint's formatting rules. We don't need it: ESLint deprecated its formatting
rules (v8.53), and the **recommended** sets we use contain none.

> **Editor tip:** install the **Prettier** and **ESLint** extensions in VS Code
> and enable "Format on Save". Then files are formatted every time you save,
> and lint problems are underlined live.

---

## Step 4 — `CLAUDE.md`: instructions for Claude Code

### What it is

`CLAUDE.md` is a Markdown file at the project root that **Claude Code reads at
the start of every session**. It's onboarding notes for an AI teammate:
what the project is, how to run things, and the rules to follow.

Other AI coding tools use the same idea with different names (`AGENTS.md`,
`.cursorrules`, `.github/copilot-instructions.md`). The content is the same kind of
thing a human contributor would want, so it overlaps with `CONTRIBUTING.md`.

### Our file

```markdown
# Notepad

Cross-platform desktop notepad: Electron + TypeScript, built with electron-vite. React is added in M2.
Milestones are in `docs/ROADMAP.md`.

## Commands

...

## Layout

...

## Rules

...
```

(See `CLAUDE.md` for the full text.)

| Section      | Why it's there                                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Intro        | One-line summary + where the plan lives                                                                                                       |
| **Commands** | The single most useful part: Claude can **run checks on its own work**                                                                        |
| **Layout**   | Where things go, so new code lands in the right process folder                                                                                |
| **Rules**    | Things Claude can't work out from the code: security boundaries, "ask before adding dependencies", why TypeScript is pinned, the git workflow |

### What makes a good `CLAUDE.md`

| Do                                                                       | Don't                                                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Be **specific**: "run `npm run lint`"                                    | Be vague: "write good code"                                  |
| Record **non-obvious** decisions (TS pinned to 6.0, _and why_)           | Repeat what's obvious from the code ("this uses TypeScript") |
| Keep it **short** (ours is ~30 lines). Every line competes for attention | Paste whole docs into it                                     |
| **Update it** when Claude makes a mistake you don't want repeated        | Let it go stale                                              |

The security rule is a good example of a rule worth writing down: removing
`sandbox` might "fix" a bug quickly, but it breaks the whole security model
(Lesson 1). Claude needs to know that this line must never be crossed.

### Shared vs personal

| File                  | Committed?                | For                                              |
| --------------------- | ------------------------- | ------------------------------------------------ |
| `CLAUDE.md`           | ✅ yes                    | Project rules, shared with **every** contributor |
| `CLAUDE.local.md`     | ❌ in `.gitignore`        | **Your** personal preferences for this project   |
| `~/.claude/CLAUDE.md` | n/a (in your home folder) | Your preferences for **all** projects            |

We added `CLAUDE.local.md` to `.gitignore` now, so a personal file can
never be committed by accident. Your **teaching preferences** (lessons in
files, small steps) are personal, so they aren't in `CLAUDE.md`. Claude
Code stored them in its own **memory**, outside the repo.

### Check it

In Claude Code, run `/memory` to see which `CLAUDE.md` files are loaded.

---

## Step 5 — `README.md`: the project's front page

GitHub shows `README.md` on the repo's home page. For an open-source
project, it's the first (often the only) thing people read before deciding
whether to use or contribute.

### What a good README answers, in order

| Section           | Question it answers                                                     |
| ----------------- | ----------------------------------------------------------------------- |
| Title + one line  | **What is this?**                                                       |
| Status            | **Can I rely on it yet?** (We're early, so we say so honestly)          |
| Getting started   | **How do I run it?** (Copy-paste commands that work on a fresh machine) |
| Scripts           | **What can I do once it runs?**                                         |
| Project structure | **Where is everything?**                                                |
| Contributing      | **How do I help?**                                                      |
| License           | **Am I allowed to use it?**                                             |

Keep it **short**. Detailed docs go in `docs/`, linked from the README.
Bigger projects also split "Contributing" into its own `CONTRIBUTING.md`, which
GitHub links automatically when someone opens a PR.

**Getting started is the most important section.** Test it the way a
stranger would: fresh clone, `npm install`, `npm run dev`. If that fails, most
people leave.

### `engines` in `package.json`

```json
"engines": {
  "node": "^22.13.0 || >=24"
},
```

This **records** which Node.js versions the project supports. npm warns
anyone installing with a different version, and the README states the same
requirement for humans.

**How we picked it:** every tool lists its own requirement in its
`package.json` (`engines`), and **ours must satisfy all of them**:

| Tool                 | Requires Node                                  |
| -------------------- | ---------------------------------------------- |
| vite / electron-vite | `^20.19.0 \|\| >=22.12.0`                      |
| **eslint**           | `^20.19.0 \|\| ^22.13.0 \|\| >=24` ← strictest |
| typescript-eslint    | `^18.18.0 \|\| ^20.9.0 \|\| >=21.1.0`          |
| prettier             | `>=14`                                         |

We take the strictest (ESLint's), minus Node 20, which reached
**end-of-life** in April 2026 (no more security fixes). Node release types:

| Kind                        | Versions             | Use for                                     |
| --------------------------- | -------------------- | ------------------------------------------- |
| **LTS** (Long-Term Support) | Even numbers: 22, 24 | Production and projects. Supported ~3 years |
| Current                     | Odd numbers: 23, 25  | Trying new features. Short-lived            |

`||` means "or", so the field reads "22.13 or later within 22, **or** anything 24+".

> This is about the Node that runs our **tools** (npm, Vite, ESLint). The app
> itself runs on **Electron's** built-in Node 24 (Lesson 2, Step 7).

---

## Step 6 — `LICENSE`: what makes it legally open source

### Why a file is needed

By default, **code with no license is "all rights reserved"**: others may
_look_ at it on GitHub, but legally can't copy, change or reuse it. Public code
isn't automatically open source. A license is the **permission**.

`"license": "MIT"` in `package.json` is only a **label** that tools read. The
legal permission is the full text in a `LICENSE` file at the repo root.
GitHub detects it and shows **"MIT license"** in the repo sidebar.

### The MIT license in plain English

`LICENSE` contains the standard MIT text, word for word (never edit the
wording). It has three parts:

| Part                                   | Says                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| `Copyright (c) 2026 Ayush Kumar`       | Who owns the code. The **only** line you fill in                                      |
| "Permission is hereby granted…"        | Anyone may use, copy, change, merge, publish, distribute, sublicense and **sell** it… |
| "…subject to the following conditions" | …**as long as** they keep this copyright and license notice                           |
| "THE SOFTWARE IS PROVIDED AS IS…"      | **No warranty**: if it breaks or loses someone's notes, you're not liable             |

That warranty disclaimer protects **you**. It's why even hobby projects
should have a license.

### Choosing a license (summary)

| License        | In one line                                                      | Used by                        |
| -------------- | ---------------------------------------------------------------- | ------------------------------ |
| **MIT**        | Do anything, keep the notice                                     | React, Electron, VS Code, Vite |
| **Apache-2.0** | Like MIT + explicit patent protection                            | TypeScript, Kubernetes         |
| **GPL-3.0**    | Changes you distribute must **also** be open source ("copyleft") | Linux (GPL-2.0), WordPress     |

Short, permissive and well understood, MIT is the most popular choice on
GitHub, and it matches everything our project is built on. Help choosing:
[choosealicense.com](https://choosealicense.com) (made by GitHub).

> **Contributions:** with MIT, contributors' code is licensed under the same
> terms when they open a PR ("inbound = outbound"). Big companies sometimes
> add a CLA (Contributor License Agreement); small projects don't need one.

---

## Step 7 — Wrap-up

### The quality gate

Every change must now pass four checks:

```bash
npm run typecheck     # types are correct
npm run lint          # no likely bugs or bad patterns
npm run format:check  # consistent formatting
npm run build         # it actually builds
```

Right now **you** run them. In M6, GitHub Actions will run them on every
pull request automatically.

### Commit, push, PR

```bash
git add -A
git commit -m "chore: add eslint, prettier, CLAUDE.md, README and license"
git push -u origin chore/lint-format
```

`-u` links the local branch to GitHub's (the **upstream**), so later a plain
`git push` / `git pull` works. That's the step we were missing on `main` in
Lesson 2.

Then on GitHub: **Compare & pull request** → title
`chore: add code quality tooling and project docs` → **Squash and merge** (click
the ▾ next to the green button). **Don't delete the branch**: this project
keeps every branch. Locally:

```bash
git checkout main && git pull
```

> **Squash merge + kept branches:** after a squash merge, `main` has one _new_
> combined commit, not your branch's original commits. So git will say the
> branch is "not merged" even though it is. That's expected; the PR on GitHub is
> the record that it was merged. Always start new work from an up-to-date
> `main`, never from an old branch.

### What actually happened: "Can't automatically merge"

We hit exactly this. PR #2 was squash-merged, then one more commit
(`docs: keep branches after merging`) was added to `chore/lint-format` and a
new PR was opened. GitHub said **"Can't automatically merge"**.

**Why:** the branch still contained its **original** commits, while `main` had
the **squashed copy** of the same changes. Git saw two different histories
editing the same lines and couldn't tell which to keep, so it reported a
**merge conflict**.

```
main:              a9d763c ── 1f22bca (squash of #2)
                         \
chore/lint-format:        689c967 ── c2f8cb4 ── 5ca806c (new commit)
                          └─ already in main as 1f22bca, but git can't tell ─┘
```

**Fix:** a new branch from the latest `main`, carrying over only the new commit:

```bash
git checkout main && git pull
git checkout -b docs/keep-branches
git cherry-pick 5ca806c        # copy just that one commit onto this branch
git push -u origin docs/keep-branches
```

**`git cherry-pick <commit>`** copies one commit from anywhere onto your
current branch. Then close the conflicting PR on GitHub without merging
(**Close pull request**) and open a new one from the fresh branch.

**Rule of thumb: once a branch is squash-merged, it's finished.** Keep it as
history, but never add new commits to it. New work = new branch from `main`.

### What you learned in Lesson 3

- Peer dependencies, and pinning a version (`~`) when the ecosystem lags
- ESLint: flat config, recommended rule sets, which files it checks, `--fix`
- `==` vs `===`
- Prettier: exact versions, minimal config, `format` vs `format:check`
- ESLint vs Prettier responsibilities
- `CLAUDE.md` (shared) vs `CLAUDE.local.md` (personal)
- What a README should answer; `engines` and Node LTS versions
- Why a LICENSE file is legally required; MIT vs Apache vs GPL

---

**Next lesson:** Lesson 4 (M2) — React: our first components and the editor.
