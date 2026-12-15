# How Karmyq Learns

Code has a mechanism for staying true. It evolves through commits, it is checked by review, and
tests fail when it rots. Nobody has to remember to keep it honest — the machinery does that.

Operational knowledge has no such mechanism. The habits, the hard-won facts, the "don't do that,
here's why" — these accumulate in whoever happened to be present when the lesson was paid for.
They are learned repeatedly, by each person, at full cost. And an external contributor who forks
the repository can never receive them at all: they are not in the code, not in the history, and
not in any file the clone carries.

That asymmetry is the problem. A project that is open source in its licence but closed in its
know-how is only half open.

## The answer is a home, a review path, and a rot-check

`docs/gotchas/` is where this project's operational knowledge lives. Each entry is a pair of
files — a small JSON sidecar describing the fact, and a Markdown body explaining it, including
the evidence that made us believe it. Adding one is a pull request, reviewed like any other change.

Being written down is not enough, though. Documentation that nobody checks becomes confidently
wrong, which is worse than absent — absent knowledge sends you looking, while wrong knowledge
sends you somewhere specific and incorrect.

So every entry carries **exactly one** of two things:

- **A machine check.** A declarative assertion the build can evaluate — a file exists, a file
  matches a pattern, a JSON key holds a value. If the fact stops being true, the build fails and
  names the entry.
- **A review date.** For facts a machine cannot check — the behaviour of an external service, say —
  an explicit date by which a human must re-confirm it. Renewing requires stating how it was
  re-confirmed, not merely moving the date.

An entry that can be checked, is. An entry that cannot be checked, expires. Nothing sits in the
directory quietly decaying.

Checks also need to distinguish an answer from a missing answer. Our dependency audit once
mistook an unavailable advisory response for an empty set of findings. With exemptions present,
it advised removing them; without exemptions, it passed. The repaired boundary rejects unavailable
evidence before making either decision. Regression cases prove both failures stay closed, while
a valid clean response still passes. That is how a learned rule becomes a verifiable safeguard.

## What is deliberately not here

The checks are **declarative only** — four fixed kinds, no free-form commands. This is a public
repository that accepts pull requests from forks, and a check that could run an arbitrary string
would be arbitrary code execution wearing a documentation costume.

The validator also performs **no network I/O**. A gate that depends on an external service is a
gate that fails when that service does, which is exactly when you least want to be blocked.

And nothing summarises these entries. Discovery points you at the entry itself; it never
paraphrases. A summary layer drifts away from what it summarises, and looks authoritative while
doing it.

## Why this is not just notes

There are three places a fact can end up, and only one of them reaches everybody:

- A **gotcha** lives in the repository. Everyone who clones gets it.
- A **handoff** also lives in the repository, but on a *branch* — it carries the state of work in
  flight, so it is invisible to every other branch until it merges.
- An **agent's memory** lives outside the repository entirely, on one machine.

The distinction matters more than it first sounds. A durable fact recorded as a memory reaches one
agent on one machine; recorded in a handoff it reaches one branch and goes stale with it. Only the
gotcha is distribution.

It has a sharper consequence too. Because a handoff is branch-local, one branch cannot read what
another wrote there — so a handoff can *record* that work is happening, but it can never *reserve*
anything. Writing "I have taken this" in a file the other side is not reading is not coordination;
it only looks like it. Genuinely contended things are allocated by a person instead.

## Using it

Ask what applies to the code you are about to touch:

```bash
node scripts/gotcha-check.js --for <paths you are changing>
```

It answers for files that do not exist yet, which is the case directory-scoped knowledge exists
for — the moment before you create something is exactly when you want to know the rule.

The point is not the directory. The point is that a `git clone` becomes the only distribution
mechanism this knowledge needs.

## Connecting the records without guessing

The repository knowledge graph adds another way to inspect what we have written. It reads the registry,
source files, decision records, gotchas, bugs, migrations, public documents and curated story descriptions.
Each fact and connection points to its source file and line. The graph does not import service code, contact
a database or run the demonstration.

Use `npm run kg -- build` to write the local graph, or `npm run kg -- check` to inspect it without writing.
Both commands report how complete each source family is. A warning such as
`SERVICE_DEPENDENCY_UNKNOWN` means a named dependency is absent from the registry. It does not mean the
tool guessed a replacement. The check reports these findings and exits successfully. Some problems stop it. Two examples are malformed required
input and a decision record whose header has no status or an unrecognised one. The public status labels depend on that header.

Warnings are an invitation to inspect evidence, not a verdict about history. A decision record's status does
not prove deployment. A migration does not prove live database ownership. A notification template does not
prove a subscription, and a story description does not prove the story passed. Missing generated public
output and unresolved dynamic source remain visible rather than disappearing into a clean result.

The graph also answers one question before you change something: what else might this touch? Give
`npm run kg -- impact` a file or a graph name. It lists the services, events, decisions, pages and lessons that
written evidence connects to it. Each step of each route names its file and line. The answer also says where the
graph is incomplete, so an empty list is never taken as proof of no impact. Agents run it once when they start, and
the process reviewer runs it once for a whole branch.

Some concept pages now say which decisions and ideas they explain. A small file beside the page names them, with
an owner and a review date no more than six months ahead. When one of those sources changes, the pre-commit advice
says the page may be stale. When the review date passes, the advice says so too. Neither one blocks a commit.

Decision records can now name the code they live in. A small file beside a record lists its files and folders, any
functions it depends on, and the services or ideas it governs. When you change one of those files, the pre-commit
advice names the record and asks whether it still holds. The check warns when a named function is gone or no product
code uses it. It also points out records still marked Proposed or Accepted long after a commit named them, as leads
to check. The demo stories have the same kind of file, and `npm run kg -- demos` lists the ideas no story shows yet.

The graph still does not guess. Every one of those links is written by a person; the graph only checks it. A record
with no link file says nothing about code, so the graph never decides on its own which decision governs a service.
It reads no meaning into similar words or names. It also never runs a gotcha's machine check while collecting the
graph; those checks keep their own validation path. Later work can generate context sections and propose shared
metrics or blocking drift checks.

See [ADR-108](../adr/ADR-108-repository-knowledge-graph.md) for the map and
[ADR-109](../adr/ADR-109-knowledge-graph-impact-and-page-freshness.md) for impact and page reviews.
[ADR-110](../adr/ADR-110-adr-and-demo-links-to-code.md) covers links from decisions and demo stories to code, and the
[Testing Guide](../guides/testing-guide.md) lists commands and exit codes.
