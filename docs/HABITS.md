# Golem's habits

Working habits for Golem and its agents: how to plan, read code, change it, test it, check it, research, write and work as a team. They are skills that ship with the app.

**What they are not:** they do not train or change an AI model. The AI reads them as instructions, so the result still depends on the model. They are general good practice, written for Golem. Do not fill them with collected answers of another AI: its terms can forbid using those to build a model or a rival.

## Where they are

- `src/main/habits/skills/<name>/SKILL.txt`: one habit, in Claude's skill format. More `.txt` files next to it are notes the AI opens only when it needs them. They are `.txt` because the installer leaves `.md` files out.
- `src/main/habits/habits.cjs`: puts them into the encrypted store as the plugin "Golem's habits", and picks the one that fits a request.
- `src/main/knowledge/supermemory.cjs`: keeps a search-only copy of each habit in the owner's Supermemory.

Lines at the top of a file: `description` (starts with "Use", 200 characters at most), `words` (what a request says when the habit fits), `since` (the release it came with, shown as "New"), `area: code` (only offered when the request is about code), `rank: general` (stands behind a habit for one certain job).

## How they reach the AI

Every request carries the names of all habits, and the full text of the one that fits best. The others open with `use_skill`. So the usual case costs no extra AI request. Supermemory adds names it finds by meaning. The text always comes from this PC, so habits work without Supermemory, and nobody can change them there. Hermes answers with its own brain and gets none.

## With every release

A unit test fails when `VERSION` in `habits.cjs` is behind `package.json`. Before raising it:

1. What went wrong while making this release, and which rule would have prevented it? What did the owner correct?
2. Put that into the habit it belongs to. Make a new one only when none fits. Take out what is no longer true, above all in `how-golem-is-built`.
3. Keep each file under 4,000 characters, and nothing private in it: no names, keys or personal facts.
4. Raise `VERSION`. A new habit gets the new `since`.

At the first start after the update, Golem replaces its habits with the new ones and Supermemory gets the ones that changed. An owner who switched them off or removed them keeps it that way.

## Changes from the Workshop

The Publish job raises `VERSION` by itself for small changes that ChatGPT wrote, because they only touch looks and texts. The steps above are for every other release.
