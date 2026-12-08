# Sprint 149 ADR rewrite ledger

Per-ADR rewrite evidence for Sprint 149 PR A (twelve records) and PR B (the other 92). Each row is filled by the
implementer of the rewrite; the reviewer verdict comes from the fidelity review (procedure R10) afterwards.

`PRETRIM = d800110ce4f173b8eab0a150eed00ec63717fbe5` (PR A rows: ADR-054 … ADR-088)

`PRETRIM = f32086f356330aef0b47aa94174efcb13e92f227` (PR B rows: the PR A merge, v11.122.0; every pre-trim note and
audit in PR B uses this SHA)

Columns:

- **ADR**: the record's id.
- **words before → after**: `wc -w` of the whole file at PRETRIM, then after the rewrite.
- **plain words**: word count of the `## In plain words` section.
- **audit missing → disposition**: identifiers `node scripts/adr-trim-audit.js --before PRETRIM <file>` reports missing, and why each is safe or restored.
- **reviewer verdict**: result of the fidelity review (`R10: 2 Important + 5 Minor fixed in round 1` until it has run).
- **SHA**: the commit that rewrote the record.

| ADR | words before → after | plain words | audit missing → disposition | reviewer verdict | SHA |
|---|---|---|---|---|---|
| ADR-054 | 684 → 889 | 190 | none missing | R10: 2 Important + 5 Minor fixed in round 1 | 417a859b |
| ADR-063 | 624 → 836 | 192 | none missing | R10: 2 Important + 5 Minor fixed in round 1 | 417a859b |
| ADR-081 | 1853 → 2038 | 184 | none missing | R10: 2 Important + 5 Minor fixed in round 1 | 417a859b |
| ADR-083 | 823 → 1048 | 205 | none missing | R10: 2 Important + 5 Minor fixed in round 1 | 417a859b |
| ADR-082 | 1705 → 1946 | 221 | none missing | R10: 2 Important + 6 Minor fixed in round 1 | 62b6ad7c |
| ADR-105 | 1048 → 1298 | 236 | none missing | R10: 2 Important + 6 Minor fixed in round 1 | 62b6ad7c |
| ADR-065 | 363 → 595 | 212 | none missing | R10: 2 Important + 6 Minor fixed in round 1 | 62b6ad7c |
| ADR-075 | 625 → 883 | 238 | none missing | R10: 2 Important + 6 Minor fixed in round 1 | 62b6ad7c |
| ADR-076 | 962 → 1183 | 225 | none missing | R10: 1 Important + 5 Minor fixed in round 1 | 46b4ac02 |
| ADR-017 | 830 → 935 | 221 | none missing | R10: 1 Important + 5 Minor fixed in round 1 | 46b4ac02 |
| ADR-018 | 1052 → 1244 | 213 | none missing | R10: 1 Important + 5 Minor fixed in round 1 | 46b4ac02 |
| ADR-088 | 2172 → 2091 | 239 | none missing | R10: 1 Important + 5 Minor fixed in round 1 | 46b4ac02 |
| ADR-037 | 2545 → 2561 | 234 | none missing | R10: approved; 0 Important, 5 Minor (2 source errors to IDEAS, 3 deferred) | bcc22686 |
| ADR-040 | 834 → 1008 | 195 | none missing | R10: approved; 0 Important, 5 Minor (2 source errors to IDEAS, 3 deferred). Task 10: wording fixed (/simplify 5db53669), no decision changed | bcc22686, 5db53669 |
| ADR-043 | 695 → 926 | 216 | none missing | R10: approved; 0 Important, 5 Minor (2 source errors to IDEAS, 3 deferred) | bcc22686 |
| ADR-045 | 886 → 1119 | 233 | none missing | R10: approved; 0 Important, 5 Minor (2 source errors to IDEAS, 3 deferred) | bcc22686 |
| ADR-011 | 321 → 512 | 171 | none missing | R10: approved; 0 Important, 4 Minor deferred. Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | 5b6957f8, 5db53669, 49c1a71d |
| ADR-039 | 1450 → 1683 | 257 | none missing | R10: approved; 0 Important, 4 Minor deferred. Codex B1a: 1 Important + 2 Minor fixed (6276855d) | 5b6957f8 |
| ADR-046 | 436 → 714 | 258 | none missing | R10: approved; 0 Important, 4 Minor deferred. Codex B1a: 1 Important fixed (6276855d) | 5b6957f8 |
| ADR-047 | 320 → 525 | 185 | none missing | R10: approved; 0 Important, 4 Minor deferred. Task 10: wording fixed (/simplify 5db53669), no decision changed | 5b6957f8, 5db53669 |
| ADR-016 | 814 → 1074 | 240 | none missing | R10: 3 Important fixed in round 1 (6ff3a9a0); 2 Minor deferred. Codex B1a: 1 Minor fixed (6276855d). Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | 0cc326a2, 5db53669, 49c1a71d |
| ADR-020 | 859 → 1044 | 203 | none missing | R10: 3 Important fixed in round 1 (6ff3a9a0); 2 Minor deferred | 0cc326a2 |
| ADR-036 | 659 → 927 | 252 | none missing | R10: 3 Important fixed in round 1 (6ff3a9a0); 2 Minor deferred. Codex B1a: 1 Important fixed (6276855d). Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 0cc326a2, 49c1a71d |
| ADR-038 | 1369 → 1615 | 227 | none missing | R10: 3 Important fixed in round 1 (6ff3a9a0); 2 Minor deferred. Task 10: wording fixed (/simplify 5db53669), no decision changed | 0cc326a2, 5db53669 |
| ADR-044 | 738 → 967 | 217 | none missing | R10: 3 Important fixed in round 1 (6ff3a9a0); 2 Minor deferred | cebb9033 |
| ADR-035 | 770 → 1017 | 227 | none missing | R10: 2 Important fixed in round 1 (a131863e); 6 Minor deferred. Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 29d024f3, 49c1a71d |
| ADR-096 | 2091 → 2330 | 264 | none missing | R10: 2 Important fixed in round 1 (a131863e); 6 Minor deferred | 29d024f3 |
| ADR-055 | 1170 → 1417 | 260 | none missing | R10: 2 Important fixed in round 1 (a131863e); 6 Minor deferred. Codex B1b: 1 Important fixed (af8b4554). Task 10: wording fixed (/simplify 5db53669), no decision changed | c41cc110, 5db53669 |
| ADR-057 | 758 → 1071 | 293 | none missing | R10: 2 Important fixed in round 1 (a131863e); 6 Minor deferred. Codex B1b: 1 Minor fixed (af8b4554) | c41cc110 |
| ADR-058 | 353 → 591 | 218 | none missing | R10: 2 Important fixed in round 1 (a131863e); 6 Minor deferred. Codex B1b: 1 Important + 1 Minor fixed (af8b4554) | c41cc110 |
| ADR-056 | 604 → 898 | 295 | none missing | R10: 1 Important fixed in round 1 (792114dc); 5 Minor deferred. Codex B1b: 1 Important + 1 Minor fixed (af8b4554) | 1241d573 |
| ADR-069 | 778 → 1079 | 294 | none missing | R10: 1 Important fixed in round 1 (792114dc); 5 Minor deferred. Codex B1b: 1 Minor fixed (af8b4554). Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 1241d573, 49c1a71d |
| ADR-070 | 441 → 747 | 293 | none missing | R10: 1 Important fixed in round 1 (792114dc); 5 Minor deferred | 1241d573 |
| ADR-077 | 511 → 825 | 294 | none missing | R10: approved; 4 Minor raised to Important, fixed in round 1 (13008f2e); 5 Minor deferred. Codex B1b: 1 Important fixed (af8b4554). Codex B2: 1 Important fixed (16f1e774) | 9076ca71 |
| ADR-078 | 667 → 897 | 220 | none missing | R10: approved; 4 Minor raised to Important, fixed in round 1 (13008f2e); 5 Minor deferred. Task 10: wording fixed (/simplify 5db53669), no decision changed | 9076ca71, 5db53669 |
| ADR-084 | 1237 → 1537 | 288 | none missing | R10: approved; 4 Minor raised to Important, fixed in round 1 (13008f2e); 5 Minor deferred. Codex B1b: 1 Important fixed, plus ADR-085's path change named (af8b4554). Task 10: wording fixed (/simplify 5db53669), no decision changed | 9ec22d8c, 5db53669 |
| ADR-085 | 955 → 1201 | 240 | none missing | R10: approved; 4 Minor raised to Important, fixed in round 1 (13008f2e); 5 Minor deferred | 9ec22d8c |
| ADR-086 | 737 → 974 | 217 | none missing | R10: approved; 4 Minor raised to Important, fixed in round 1 (13008f2e); 5 Minor deferred | 9ec22d8c |
| ADR-003 | 823 → 1013 | 265 | none missing | R10: approved after round 1; 3 fixes (f7df092a). Codex B2: 1 deferred Minor raised to Important, fixed (16f1e774). Task 10: wording fixed (/code-review 49c1a71d), no decision changed | e8f89948, f7df092a, 16f1e774, 49c1a71d |
| ADR-010 | 377 → 671 | 274 | none missing | R10: approved after round 1; 4 fixes (f7df092a). Task 10: wording fixed (/code-review 49c1a71d), no decision changed | e8f89948, f7df092a, 49c1a71d |
| ADR-102 | 1334 → 1624 | 293 | none missing | R10: approved after round 1; 4 fixes (f7df092a) | 5de80ed6, f7df092a |
| ADR-103 | 1061 → 1338 | 279 | none missing | R10: approved after round 1; 4 fixes (f7df092a); punctuation by controller (8a893037). Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | 5de80ed6, f7df092a, 8a893037, 5db53669, 49c1a71d |
| ADR-004 | 1044 → 1279 | 274 | none missing | R10: approved after round 1 (a39a86e0). Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | 72d2cc98, a39a86e0, 5db53669, 49c1a71d |
| ADR-101 | 1511 → 1765 | 281 | none missing | R10: approved after round 1 (a39a86e0). Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 72d2cc98, a39a86e0, 49c1a71d |
| ADR-013 | 368 → 606 | 218 | none missing | R10: approved after round 1 (a39a86e0). Task 10: wording fixed (/simplify 5db53669), no decision changed | 72d2cc98, a39a86e0, 5db53669 |
| ADR-006 | 902 → 1063 | 266 | none missing | R10: approved after round 1 (a39a86e0). Task 10: wording fixed (/simplify 5db53669), no decision changed | 45b8eac9, a39a86e0, 5db53669 |
| ADR-074 | 545 → 847 | 282 | none missing | R10: approved after round 1 (a39a86e0). Task 10: wording fixed (/simplify 5db53669), no decision changed | 45b8eac9, a39a86e0, 5db53669 |
| ADR-007 | 1824 → 1726 | 296 | none missing | R10: approved after round 2 (f06d32ff, 02a6b2e6). Codex B2: 2 Important fixed, plus ADR-030 named (16f1e774) | 56f233ee, f06d32ff, 02a6b2e6, 16f1e774 |
| ADR-099 | 2117 → 2409 | 296 | none missing | R10: approved after round 2 (f06d32ff, 02a6b2e6) | 56f233ee, f06d32ff, 02a6b2e6 |
| ADR-100 | 1589 → 1856 | 294 | none missing | R10: approved after round 2 (f06d32ff, 02a6b2e6) | 56f233ee, f06d32ff, 02a6b2e6 |
| ADR-005 | 898 → 1214 | 295 | none missing | R10: approved after round 2 (f06d32ff, 02a6b2e6). Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | cd5b7195, f06d32ff, 02a6b2e6, 5db53669, 49c1a71d |
| ADR-008 | 184 → 427 | 223 | none missing | R10: approved after round 2 (f06d32ff, 02a6b2e6). Task 10: wording fixed (/code-review 49c1a71d), no decision changed | cd5b7195, f06d32ff, 02a6b2e6, 49c1a71d |
| ADR-019 | 929 → 1236 | 287 | none missing | R10 (5a, opus): approved after 4 fix rounds. Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 84624394, 0b8434b2, ea41576a, 55455e6d, 50d4d88d, d3d9c0ed, 49c1a71d |
| ADR-021 | 1482 → 1725 | 290 | none missing | R10 (5a, opus): approved after 4 fix rounds. Codex B3a: 1 Important fixed (8811dffb). Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | 84624394, 0b8434b2, ea41576a, 55455e6d, 50d4d88d, d3d9c0ed, 8811dffb, 5db53669, 49c1a71d |
| ADR-034 | 681 → 985 | 284 | none missing | R10 (5a, opus): approved after 4 fix rounds. Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 84624394, 0b8434b2, 55455e6d, 50d4d88d, 49c1a71d |
| ADR-050 | 196 → 496 | 280 | none missing | R10 (5a, opus): approved after 4 fix rounds. Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 1d3ad9b8, 0b8434b2, 55455e6d, 50d4d88d, 49c1a71d |
| ADR-062 | 1079 → 1365 | 276 | none missing | R10 (5a, opus): approved after 4 fix rounds | 1d3ad9b8, 0b8434b2, 55455e6d |
| ADR-106 | 1774 → 2038 | 277 | none missing | R10 (5a, opus): approved after 4 fix rounds | 1d3ad9b8, 0b8434b2, 55455e6d |
| ADR-022 | 2447 → 2766 | 293 | none missing | R10 (5b, opus): approved after 3 fix rounds; Minors deferred. Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | f1151b8a, 0382c65a, 22625b04, 5db53669, 49c1a71d |
| ADR-031 | 3943 → 4076 | 296 | none missing | R10 (5b, opus): approved after 3 fix rounds; Minors deferred. Codex B3a: 1 Important + 2 deferred Minors fixed (8811dffb, 8f69c015). Task 10: wording fixed (/code-review 49c1a71d), no decision changed | f1151b8a, 0382c65a, 22625b04, 637e15d7, 8811dffb, 8f69c015, 49c1a71d |
| ADR-048 | 547 → 860 | 293 | none missing | R10 (5b, opus): approved after 3 fix rounds; Minors deferred. Codex B3a: 1 deferred Minor fixed (8811dffb) | f1151b8a, 0382c65a, 22625b04, 637e15d7, 8811dffb |
| ADR-032 | 2753 → 2894 | 294 | none missing | R10 (5c, opus): approved after 2 fix rounds | 63553a30, 8c074f4e, 81a0368c |
| ADR-041 | 639 → 950 | 292 | none missing | R10 (5c, opus): approved after 2 fix rounds | 63553a30, 8c074f4e, 81a0368c |
| ADR-042 | 965 → 1279 | 297 | none missing | R10 (5c, opus): approved after 2 fix rounds | 63553a30, 8c074f4e, 81a0368c |
| ADR-053 | 682 → 993 | 291 | none missing | R10 (6a, opus): approved after 2 fix rounds. Codex B3b: 1 Minor fixed (9a295076) | 5ef17109, 1f222589, 6efaeb10, 9a295076 |
| ADR-066 | 1053 → 1354 | 296 | none missing | R10 (6a, opus): approved after 2 fix rounds. Codex B3b: 1 Minor fixed (9a295076) | 5ef17109, 1f222589, 6efaeb10, 9a295076 |
| ADR-067 | 535 → 821 | 266 | none missing | R10 (6a, opus): approved after 2 fix rounds | 5ef17109, 1f222589, 6efaeb10 |
| ADR-033 | 784 → 1051 | 247 | none missing | R10 (6a, opus): approved after 2 fix rounds (changed in round 1 only) | 5ef17109, 1f222589 |
| ADR-051 | 436 → 757 | 301 | none missing | R10 (6b, opus): approved after 1 fix round; re-review polish in 7068d191. Codex B3b: 1 Minor + 1 deferred Minor fixed (9a295076) | 92c371d0, 280fe185, 7068d191, 9a295076 |
| ADR-072 | 1116 → 1429 | 293 | none missing | R10 (6b, opus): approved after 1 fix round. Codex B3b: 1 Minor fixed (9a295076) | 92c371d0, 280fe185, 9a295076 |
| ADR-073 | 696 → 996 | 280 | none missing | R10 (6b, opus): approved after 1 fix round. Task 10: wording fixed (/simplify 5db53669), no decision changed | 92c371d0, 280fe185, 5db53669 |
| ADR-095 | 991 → 1288 | 277 | none missing | R10 (6b, opus): approved after 1 fix round; re-review N1 in 7068d191 | 92c371d0, 280fe185, 7068d191 |
| ADR-068 | 765 → 1074 | 291 | none missing | R10 (6c, opus): approved after 1 fix round. Codex B3b: 1 Minor + 1 deferred Minor fixed (9a295076) | b7582ef4, 78bf7769, 9a295076 |
| ADR-079 | 1196 → 1456 | 264 | none missing | R10 (6c, opus): approved after 1 fix round | b7582ef4, 78bf7769 |
| ADR-052 | 417 → 740 | 303 | none missing | R10 (6c, opus): approved after 1 fix round. Codex B3b: 4 deferred Minors fixed (9a295076) | b7582ef4, 78bf7769, 9a295076 |
| ADR-028 | 758 → 1044 | 266 | none missing | R10 (7a, opus): approved after 2 fix rounds. Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | 840ea732, 28e47bca, 6b0f7e91, 5db53669, 49c1a71d |
| ADR-029 | 1724 → 1983 | 293 | 6 missing (implementation › file changes › 1-6): the file-by-file change list, folded into one paragraph that keeps every behavior in it | R10 (7a, opus): approved after 2 fix rounds | 840ea732, 28e47bca, 6b0f7e91 |
| ADR-089 | 1222 → 1492 | 250 | none missing | R10 (7a, opus): approved after 1 fix round | 840ea732, 28e47bca |
| ADR-090 | 1364 → 1672 | 288 | none missing | R10 (7a, opus): approved after 2 fix rounds | 840ea732, 28e47bca, 6b0f7e91 |
| ADR-009 | 314 → 619 | 291 | none missing | R10 (7b, opus): approved after 1 fix round. Task 10: wording fixed (/code-review 49c1a71d), no decision changed | f165f938, 41b3134f, 49c1a71d |
| ADR-030 | 2016 → 2077 | 299 | 4 missing (frontend implementation › user workflows › 1-4): the step-by-step workflows narrative, cut; each workflow's behavior and access rule survives in Pages, the Copy Configuration Modal and Access Control (Frontend) | R10 (7b, opus): approved after 2 fix rounds. Codex B4a: 1 Important fixed (6312e318, four UI-behavior bullets restored). Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | f165f938, 41b3134f, e408441f, 6312e318, 5db53669, 49c1a71d |
| ADR-071 | 387 → 668 | 261 | none missing | R10 (7b, opus): approved after 3 fix rounds | f165f938, 41b3134f, e408441f, 955fbafc |
| ADR-080 | 208 → 488 | 260 | none missing | R10 (7b, opus): approved after 1 fix round | f165f938, 41b3134f |
| ADR-087 | 622 → 933 | 291 | none missing | R10 (7c, opus): approved, no fixes | 960e0a29 |
| ADR-091 | 1442 → 1757 | 296 | none missing | R10 (7c, opus): approved after 1 fix round. B4b 8e review fix (f4c092d9) approved on re-review (8e, opus) | 960e0a29, d6e69dd8, f4c092d9 |
| ADR-092 | 2431 → 2742 | 291 | none missing | R10 (7c, opus): approved after 1 fix round | 960e0a29, d6e69dd8 |
| ADR-093 | 707 → 1019 | 292 | none missing | R10 (7c, opus): approved after 1 fix round | 960e0a29, d6e69dd8 |
| ADR-094 | 1148 → 1459 | 291 | none missing | R10 (7d, opus): approved after 1 fix round | b90056e1, 605779f8 |
| ADR-097 | 1641 → 1958 | 297 | none missing | R10 (7d, opus): approved after 1 fix round | b90056e1, 605779f8 |
| ADR-104 | 1622 → 1936 | 294 | none missing | R10 (7d, opus): approved after 1 fix round | b90056e1, 605779f8 |
| ADR-001 | 598 → 902 | 284 | none missing | R10 (8a, opus): approved after 1 fix round | 73f60a4e, 559db83c |
| ADR-002 | 804 → 1120 | 296 | none missing | R10 (8a, opus): approved after 1 fix round; 1 observation deferred to the Codex review. Codex B4b: approved; observation left, as the reviewer ruled | 73f60a4e, 559db83c |
| ADR-012 | 318 → 631 | 293 | none missing | R10 (8a, opus): approved after 1 fix round | 73f60a4e, 559db83c |
| ADR-015 | 564 → 861 | 277 | none missing | R10 (8a, opus): approved after 1 fix round. Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | 9d548d66, 559db83c, 5db53669, 49c1a71d |
| ADR-049 | 227 → 534 | 287 | none missing | R10 (8a, opus): approved after 1 fix round. Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 9d548d66, 559db83c, 49c1a71d |
| ADR-014 | 451 → 766 | 295 | none missing | R10 (8b, opus): approved after 1 fix round. Task 10: wording fixed (/simplify 5db53669), no decision changed | 362f8e08, 846a4413, 5db53669 |
| ADR-024 | 2067 → 2380 | 295 | none missing | R10 (8b, opus): approved after 1 fix round; 1 optional Minor deferred to the Codex review. Codex B4b: that Minor fixed (f9da9c25). Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 362f8e08, 846a4413, f9da9c25, 49c1a71d |
| ADR-023 | 1754 → 2064 | 290 | none missing | R10 (8b, opus): approved after 1 fix round. Task 10: wording fixed (/simplify 5db53669, /code-review 49c1a71d), no decision changed | 362f8e08, 846a4413, 5db53669, 49c1a71d |
| ADR-027 | 982 → 1295 | 293 | none missing | R10 (8b, opus): approved after 1 fix round. Codex B4b: 1 Minor fixed (f9da9c25). Task 10: wording fixed (/simplify 5db53669), no decision changed | 362f8e08, 846a4413, f9da9c25, 5db53669 |
| ADR-064 | 673 → 981 | 288 | none missing | R10 (8c, opus): approved after 1 fix round. Task 10: wording fixed (/code-review 49c1a71d), no decision changed | 0b93c5bf, a7ab82de, 49c1a71d |
| ADR-098 | 2173 → 2465 | 292 | none missing | R10 (8c, opus): approved after 1 fix round. Task 10: wording fixed (/simplify 5db53669), no decision changed | 0b93c5bf, a7ab82de, 5db53669 |
| ADR-059 | 6982 → 7050 | 295 | none missing | R10 (8d, opus): approved after 1 fix round and a readability amendment; 1 optional Minor deferred to the Codex review. Codex B4b: that Minor and 1 new Minor fixed (f9da9c25) | 50f2a5b9, a6a9d7d2, a08085f3, f9da9c25 |
| ADR-060 | 2629 → 2923 | 294 | none missing | R10 (8e, opus): approved after 1 fix round | c490bea1, f4c092d9 |
| ADR-061 | 1046 → 1362 | 297 | none missing | R10 (8e, opus): approved after 1 fix round | c490bea1, f4c092d9 |

Notes:

- The word count grows because the plain section and the pre-trim note were added. The trim itself was light on
  these four: ADR-054 lost only separator lines, ADR-063 and ADR-083 lost nothing, and ADR-081 lost only part of the Sprint 110 reference-study
  paragraph (the references.md pointer was restored in round 1). Every decision,
  constraint, amendment blockquote, metadata line and rejected alternative is kept.
- Readability check (`npm run docs:readability`): no findings on all four.
- ADR-083 is `Accepted`; its plain words say "accepted" and "has not yet been marked as in place".
- ADR-063 and ADR-081 name the ADR that changed them (ADR-083; ADR-082 and ADR-083) and link each.
- Task 11a (ADR-082, 105, 065, 075): the only trim is ADR-105's SQL block, replaced by the column list plus a pointer
  to `infrastructure/postgres/migrations/20261112-auth-platform-admins.sql`. The other three are restructured only.
  Readability: one over-length sentence each in ADR-105 (26 words) and ADR-075 (35 words) fixed; none left. No licensing words, so the license gate does not apply.
- Status in plain words: ADR-082 own Status line says Implemented (docs/adr/README.md lists it as Accepted; the record's
  line was used). ADR-105 Implemented. ADR-065 Implemented. ADR-075 Accepted, so its plain words do not say in place.
- ADR-065 and ADR-075 name ADR-076 (Accepted), which adds backend intake to the email-only join step; ADR-082 names
  ADR-083 (preserves it) and its Sprint 129 amendment. No known-dead-link fixture entry touched these four.
- Task 11b (ADR-076, 017, 018, 088): trims replace SQL with migration pointers (ADR-076 to
  `20260612-founding-circle-submissions.sql`; ADR-017 to `026-cohort-layers.sql`, also dropping the duplicate JS
  algorithm and the JSON response sample; ADR-018 to `025-community-links.sql`, also folding the two JS parent/sibling
  snippets and the planned `split_proposals` SQL into prose). ADR-088 only condensed Context and Consequences text.
  Readability: three one-sentence findings fixed; whole-directory `npm run docs:readability -- docs/adr` now reports 0 warnings.
  No licensing words, so the license gate does not apply. No known-dead-link fixture entry touched.
- Status in plain words: ADR-076 Accepted (not said to be in place). ADR-017 Accepted (only the informational layer label
  is described as deployed, per its Phase 2). ADR-018 Accepted; Phase 1 and Phase 2 described as implemented per the
  record, with ADR-057 (Implemented) cited. ADR-088 Implemented, amends ADR-029; no later ADR changes it
  (ADR-089/090/094/104 only cite it).
- Carried edits (T11a-a): ADR-105 sentence now "The record does not say whether this has been done."; ADR-075 redundant
  "We do not claim the form exists." removed.
- PR B Task 2 (B1a), group 2a: ADR-037 (Implemented; supersedes only the trust-score part of ADR-035; amended by ADR-096, which is Accepted, so the plain words say "Accepted" and attribute the amendment to the record). Light trim: Context and Sociological Basis condensed, Phase 2 file list shortened but its five numbered steps kept, separator lines dropped. The formula, every weight and threshold, the config tables, the Sprint 126 amendment and all five Open Questions (with sub-questions) are intact, so ADR-038 Open Question #5 still resolves. Plain words also name ADR-082 (exact reputation numbers private). Readability: 2 findings fixed, none left. Left unchanged: the original says "two fundamental problems" but lists three.
- PR B Task 2 (B1a), group 2a: ADR-040 (Implemented). Context condensed; the file lists were replaced by the pointer infrastructure/postgres/migrations/021-community-trust-scores.sql plus the code names; endpoint and response kept; Visibility Decision (Resolved - Sprint 17) and both open questions kept. Plain words say its public-visibility section is changed by ADR-082 (exact numbers private; community totals only with at least five members) and name ADR-045 as a separate score. Readability: no findings. Status line and README index both say Implemented.
- PR B Task 2 (B1a), group 2a: ADR-043 (Implemented). No content cut, only restructured. Plain words say the three scores (karma, ADR-037 personal trust, ADR-042 provider trust) are independent, and that its "Visible to" lists are partly changed by ADR-082 (private numbers, leaderboard removed, public provider ratings an exception). ADR-046 only cites it; it does not change it. Readability: no findings.
- PR B Task 2 (B1a), group 2a: ADR-045 (Implemented). The ALTER TABLE block was KEPT, not replaced by a migration pointer: the record says "migration 025" and NUMERIC(5,4)/(6,4), but infrastructure/postgres/migrations/025-community-links.sql is an unrelated migration, and the matching columns are in 20260311-network-cohesion-metrics.sql with NUMERIC(4,3)/(4,2). Not fixed (see controller findings). Code file list shortened; formulas, weights, labels, endpoint and all three open questions kept. Plain words say it keeps ADR-040 unchanged and name ADR-082. Readability: 1 finding fixed.
- PR B Task 2 (B1a), group 2b: ADR-011 (Accepted). Restructure only, no content cut (SQL kept: it names init.sql, not a migration). Plain words say the record is Accepted (decided, not marked in place), and attribute to ADR-039 (Implemented) the statement that the 6-month karma decay was already built. Readability: no findings. Index: docs/adr/README.md also says Accepted, no mismatch.
- PR B Task 2 (B1a), group 2b: ADR-039 (Implemented). Light trim: the "Why this matters" context paragraph condensed. Decisions 1-3, open questions 1-3, all four Design Choices answers, Phase 1 and Phase 2 headings (now ####, text unchanged, cited by cleanup-service CONTEXT.md, reputationDecayJob.ts, reputationDecayJob.test.ts) preserved. Plain words link ADR-011, ADR-037, ADR-038, answer the dormant-user question only as the record answers it (24 months dormant lands in New to Building). Readability: no findings. Index: README says Implemented, matches.
- PR B Task 2 (B1a), group 2b: ADR-046 (Implemented). Restructure only; all content kept (decisions 1-3, signal table, Known Limitations, Implementation Notes). Plain words name ADR-037, ADR-040, ADR-043 as related only (the record does not say what it changed in them) and link ADR-047. Readability: no findings after one fix. Index: README says Implemented, matches.
- PR B Task 2 (B1a), group 2b: ADR-047 (Implemented). Restructure only; all content kept (design decisions 1-6, three parameters). Plain words link ADR-046 and say nothing says a later record changed it (only ADR-057 and ADR-046 mention it). Readability: no findings. Index: README says Implemented, matches.
- PR B Task 2 (B1a), group 2c: ADR-016 (Accepted, Phase 1 implemented in Sprint 14, Phase 2 planned). Restructure only, no content cut; the SQL block was KEPT because it is Phase 2 schema (prestige_categories, prestige_nominations, prestige_awards) that matches no migration (migration 024-prestige-badges.sql creates reputation.badges instead). Plain words say accepted with the qualifier, Phase 2 not live, and relay the Sprint 134 amendment (no screen shows a badge yet) as the record's statement; they link ADR-011 (related) and say no later record changes it. Phase 1 heading text kept (cited by badgeService.ts:2). Metadata `docs/philosophy/prestige-systems.md` does not exist in the repo (left as is). docs/adr/README.md says "Partially Implemented" (Phase 1); the record's Status line was used. Readability: no findings.
- PR B Task 2 (B1a), group 2c: ADR-020 (Accepted). Light trim: the Welcoming Messages sample-copy block in UX Examples removed; all principles, trust-scaffolding pairs, restorative steps, alternatives, phases and metrics kept. Plain words say accepted (decided, not marked in place), no later record changes it, ADR-021 and ADR-031 cite it. Readability: no findings.
- PR B Task 2 (B1a), group 2c: ADR-036 (Accepted). Light trim: the Implementation file list folded into two bullets (endpoint, no GET, fire-and-forget kept). Plain words say accepted, name ADR-037 (changed how the trust score is worked out; the record's 50-100 range predates it) and ADR-100 (cites it). They do not relate it to ADR-082, since neither record states a link. One 30-word sentence fixed; readability now clean.
- PR B Task 2 (B1a), group 2c: ADR-038 (Implemented). Restructure only, no content cut; the SELECT query and config JSON examples kept. Plain words say it answers ADR-037's Open Question #5, relates to ADR-035, lists four open questions, and that ADR-039 builds on it and lists an open question about the carry trigger. Readability: no findings. The ADR-038 Phase 2 roadmap says table `community.members` while the schema is `communities.members` (record's own pre-existing error, left unchanged).
- PR B Task 2 (B1a), group 2c: ADR-044 (Implemented). Light trim: the New files / Modified lists folded into two bullets (exports and the 3-step flow kept); the six questions, mappings, Q6 override, UX and revisit flow kept. Plain words say no later record changes it and name ADR-030, ADR-037, ADR-040 as related. Only a Status line as metadata (kept). Readability: no findings.
- PR B Task 2 (B1a), R10 summary. Each group had its own fidelity review (ruling: per group, as PR A did per commit
  group). Group 2a and 2b: approved with no Important findings. Group 2c: 1 Important (ADR-038 did not say whether a
  later record changed it) plus 2 Minor that the controller raised to Important as overstated status under ADR-107
  decision 2 (ADR-016 described planned Phase 2 nominations and badges in the present tense; ADR-038 said negative
  trust "does not carry" where the record says "No, for now"). All three were fixed in round 1 (`6ff3a9a0`); the
  re-review found them addressed. After that fix: ADR-016 plain 245 words, ADR-038 230.
- PR B Task 2 (B1a), Minor findings deferred to the non-author batch review (not applied):
  ADR-037 trim is light (2,545 → 2,561 words);
  ADR-045's plain words end on a weak negative claim ("It does not say how this score is shared…");
  ADR-039 says its three open questions are "still open" (attribute to the record), omits the 0.1 floor on old
  feedback weight, and, like ADR-046, does not say outright that no later record changes it;
  ADR-039 "the carry idea" and ADR-046 "(depth)"/"(breadth)" are loosely defined;
  ADR-036's implementation bullets shortened three paths to bare filenames;
  ADR-016's fix line "the record plans for thank-yous and simple badges" understates Phase 1, which the same
  section says was implemented in Sprint 14.
- PR B Task 2 (B1a), source errors in the records (left unchanged, logged in `docs/IDEAS.md`, 2026-12-04 entry): ADR-045
  migration name and column precision; ADR-037 "two" problems listing three; ADR-016 schema with no migration and a
  missing `docs/philosophy/` link; ADR-016's README index status; ADR-038 `community.members`.
- PR B Task 2 (B1a), verification: format gate + doc-links 89 passed, drift gate + trim-audit unit 71 passed (exit 0);
  trim audit "none missing" on all 13; readability no findings on all 13; `CONVERTED` holds 25 ids. No licensing
  words in any plain section. No known-dead-link fixture entry touched.
- PR B Task 2 (B1a), non-author review (Codex, read-only, at `72cb523a`): 3 Important, all verified and fixed in
  `6276855d` (plain sections only; builders text untouched). (1) ADR-036 called karma public as if current; ADR-082
  (`ADR-082:41-52`, the `self` class) makes exact reputation, karma included, self-only. The plain words now
  attribute public karma to the record and name ADR-082's change. The earlier note that neither record links the
  other was not a reason to skip a platform-wide rule. (2) ADR-046 called personal adjustment opt-in; ADR-047
  decision 6 (`ADR-047:46`) defaults member and community adjustment to on. The plain words keep the record's
  opt-in as history, state ADR-047's default and name it as the one later record that changes ADR-046 (only
  ADR-047 cites it). (3) ADR-039 presented its three inputs, karma included, as the current trust score; ADR-037
  (`ADR-037:140-146`) removes karma as a trust input and ADR-043 keeps them apart. The plain words now date the
  three-input model and say the karma step no longer touches trust, while the 12-month window and weighted
  ratings still apply (the record's Phase 2 builds them alongside ADR-037; `trustScoreStrategy.ts:7-19` and
  `feedbackDb.ts:28` confirm, cited here, not in the plain words). ADR-037 is dated a day before ADR-039, so it is
  not called "a later record".
- PR B Task 2 (B1a), deferred Minors after the non-author review. Fixed in `6276855d`: ADR-016 "plans for
  thank-yous and simple badges" (now Phase 1, with the display limit kept; the notification limit stays in the
  status paragraph); ADR-039 "still open" (now "The record lists"); ADR-039's 0.1 floor on old ratings (now "never
  below a tenth of their weight"); the ADR-039 and ADR-046 later-change statements (folded into findings 3 and 2).
  Not before merge, by the reviewer's disposition: ADR-039 "carry idea" and ADR-046 depth/breadth (defined in
  place); ADR-045's closing sentence (editorial); ADR-036's shortened paths (navigation only); ADR-037's light
  trim (D8 sets no reduction target). Plain words after the fix: ADR-036 252, ADR-039 257, ADR-046 258, ADR-016
  249. Three sit just over the 250 target because each now carries the later-change explanation; all are under the
  300 cap. Trim audit "none missing" and readability clean on all four; format gate + doc-links 89 passed.
- PR B Task 2 (B1a), source errors after the non-author review: none blocks the conversion; all stay logged in
  `docs/IDEAS.md`. The reviewer qualified two ADR-016 items (recorded there): the absent Phase 2 tables fit a
  planned phase, and the index's "Partially Implemented" broadly agrees with the qualified status. The missing
  `docs/philosophy/prestige-systems.md` link is a real error.
- PR B Task 3 (B1b), group 3a: ADR-035 trimmed nothing (the record is short); plain words describe Implemented, name ADR-037 as replacing only the trust-score formula (same date, 2026-02-25, so not called "later"), ADR-096 (Accepted) as having moved the allocation code (arithmetic unchanged, per the record), and ADR-082 (2026-06-24) for karma visibility (ADR-035 itself does not say karma is public). Readability clean. The Sprint 134 PR L2 and 2026-10-27 maintainer-decision text was kept.
- PR B Task 3 (B1b), group 3a: ADR-096 trimmed the demo-server log excerpt and the five-row measures table (folded into one sentence with the same numbers) and replaced the two CREATE UNIQUE INDEX statements with names, columns and the migration path `infrastructure/postgres/migrations/20260819-standing-projection-foundation.sql` (confirmed present, both indexes defined there). Plain words describe Accepted ("decided, not marked as in place"), attribute the Sprint 126 history to the record, and name ADR-037's amendment and ADR-095's "RESOLVED" note without calling anything live. No later record changes it. The first readability finding (30-word sentence) was fixed. Status matches the README index (Accepted).
- PR B Task 3 (B1b), group 3a: ADR-055 trimmed the Sprint 142 migration/test narrative (guard replay fixture, scratch-database cutoff test, RLS role-flag note) and one Sprint 143 replay sentence; every decision, lock-order rule, threshold and both amendment headings kept. Plain words state the current rules as amended (`max(3, ceil(E / 5))`, frozen electorate, 30-day expiry, withdraw/decline) and name both amendments and the record's own statement that no rotation, revocation or delegation was added; ADR-102 and ADR-082 are linked. The `**Amended**:` line is untouched. ADR-103 (Proposed) is not described as changing it. The Sprint 143 amendment names the dates 2026-11-13 and 2026-11-15 only in metadata. Cited "ADR-055:8,14-17,46" line numbers are from the brief and cannot be preserved by line after a restructure; the amendment text is intact. README index line matches (Implemented, both amendments).
- PR B Task 3 (B1b), group 3a: ADR-057 and ADR-058 trimmed nothing beyond restructuring (both are short, every line is a decision, number or limit). ADR-057 plain words (283 words, over the 250 target and under the 300 cap) keep the 120/130/140 alerts, 60%/60% thresholds and 0.40 carry, and name ADR-018 (consistent: vote-based split implemented) and ADR-055 (role votes moved to equal votes; it does not mention the split vote). ADR-058 plain words keep 60%/60% and the 0.70 carry; no later record cites or changes it (R2 search). Readability clean for both. Word counts rise for all five because the plain-words section is new and little was cut.
- PR B Task 3 (B1b), group 3b: ADR-056 trimmed one sentence that restated the decay table (twenty interactions and a decade); everything else kept (options, formula, consequences, table, implementation notes, migration path). Plain words describe Implemented, say it changed ADR-054's fading rule, name ADR-070 (later) as showing the fading and ADR-082 (later, 2026-06-24) as limiting members to a state instead of numbers, and separate bond fading from karma and trust-score fading (ADR-011, ADR-039). Plain words 284 words (over the 250 target, under the 300 cap). Readability: no findings.
- PR B Task 3 (B1b), group 3b: ADR-069 trimmed one restated consequence ("provably unaffected" bullet part); all decisions, windows (180/30/180 days), MAX rule, cascade, idempotency and the `### Supersedes requestTtlSweepJob` heading kept. Plain words describe Implemented and say no later record changes it (git grep of docs/adr found only ADR-092 and the README citing it); cited ADR-092 licensing not mentioned. Plain words 275 words. Readability: no findings.
- PR B Task 3 (B1b), group 3b: ADR-070 trimmed one restated consequence clause; tier table, formula and surfaces kept. Plain words describe Implemented, keep the 3 / 2 / 1.3 / 1 tier cut points, and say ADR-082 (later) replaced the exact weights other people could see with a state; ADR-079 and ADR-081 named as building on the tiers. Plain words 293 words (after R10 fix: nearly forgotten stated as a bond tier, not erased words). Readability: no findings. Note: the known-dead-link fixture entry for `ADR-070-trust-edge-decay.md` is in ADR-085, not touched. README index lines for the three ADRs match their Implemented status.
- PR B Task 3 (B1b), group 3c: ADR-077 trimmed nothing beyond restructuring (short; every item is a decision, constraint or alternative). Plain words state Implemented; say the later ADR-082 (2026-06-24) made exact reputation numbers owner-only so the score/karma are not shown for others, and that the accepted ADR-084 leaves the platform-wide path in place. Cited by ADR-078, ADR-084, ADR-085 (the Decision and Consequences headings kept). Readability: no findings.
- PR B Task 3 (B1b), group 3c: ADR-078 trimmed the file-by-file Implementation Notes list into one sentence naming the same files and the backfill script (path kept; not a migration); decisions, alternatives and consequences kept. Plain words describe Accepted (not in place), say no later record changes it, and point to ADR-084/ADR-082 for who can see connections. Readability: one 36-word sentence found and fixed, then no findings. docs/adr/README.md lines 136-137 agree with the Status lines (no mismatch).
- PR B Task 3 (B1b), group 3c: ADR-084 trimmed the Implementation Notes file list to the schema path, the renderer and the no-migration line; both amendments (Sprint 117, Sprint 129) kept whole with their headings and named in the plain words; the bond_depth floors (2 and 4) kept. Plain words describe Accepted (not in place) and attribute amendment claims to the amendments; they name ADR-082 (dated 2026-06-24, earlier; its later-added section cites ADR-084), ADR-077 and ADR-102 (live membership). Readability: no findings. Observation: the Sprint 129 amendment says the opaque 503 DEMO_UNAVAILABLE "this ADR specifies", but the body text above it does not mention it; left as is. README index line matches.
- PR B Task 3 (B1b), group 3c: ADR-085 trimmed one parenthetical about the demo cache; all four numbered decisions, the 30-day window and the alternatives kept. Dead link fixed per ruling R-5: Builds-on target ADR-070-trust-edge-decay.md changed to ADR-070-visible-decay-model.md (link text kept) and the matching entry removed from sprint-149-known-dead-doc-links.json. Plain words describe Implemented and name ADR-086 (builds on, no change), ADR-070 tiers. Readability: no findings.
- PR B Task 3 (B1b), group 3c: ADR-086 trimmed nothing beyond restructuring (the scale 1/2/3 headings and every alternative kept). Plain words describe Implemented, say no later record changes it, and name ADR-082, ADR-083 and ADR-085 as what it builds on. Readability: no findings.
- PR B Task 3 (B1b), R10 summary. Three topical groups, each with its own implementer and fidelity review, as in
  B1a. Group 3a: 2 Important fixed in round 1 (`a131863e`). ADR-055's plain words had the superseded
  role-holder vote as current; they now give the Sprint 142 member electorate and date the old rule. ADR-096's
  plain words stated Accepted rules in the present tense; they now attribute each one to the record. Group 3b: 1
  Important fixed in round 1 (`792114dc`). ADR-070's "nearly forgotten" tier clashed with ADR-069's
  "forgetting" (erasing words); the plain words now say the tier name describes a bond, not erased words.
  Group 3c: approved, but the controller raised 4 reviewer Minors to Important, because each was a claim the record
  does not support or widened visibility. All four were fixed in round 1 (`13008f2e`): ADR-077 now says a garbled
  community setting gets a clear error and no longer says "rank a chain"; ADR-084 now has "reachable open request";
  ADR-085 now says "if you came by invitation". Each re-review found every finding addressed with no new breakage.
- PR B Task 3 (B1b), Minor findings deferred to the non-author batch review (not applied):
  ADR-057 plain words are 283 words, and ADR-056 284, ADR-069 275 and ADR-070 293 (over the 250 target, under the
  300 cap; the limits are kept); ADR-055's builders cut "one atomic DO block under both appliers" (migration
  narrative, borderline); ADR-057/058 plain words do not mention ADR-102 (no conflicting claim); ADR-057 "blocked
  after one has run" (the record calls the unique constraint demo-scope acceptable); ADR-055 "Access is checked
  against your current membership, as ADR-102 requires" (present tense; ADR-055 is Implemented and ADR-102 is
  cited); ADR-096 mixes "would" and "is to be"; ADR-056 "a community's cutoff" is undefined in that section, and
  "built from the times they helped each other" is narrower than "weighted interactions"; ADR-069's plain words omit
  the standalone 180-day message backstop; ADR-077 "accepted but not yet marked in place, leaves the platform-wide
  path in place" (two senses of "in place"); ADR-078 "shows between those two neighbors" could read as public (the
  next sentence defers to ADR-084/082); ADR-085 cut a demo-cache mitigation parenthetical (D8 allows it).
- PR B Task 3 (B1b), source errors in the records (left unchanged, logged in `docs/IDEAS.md`): ADR-084's Sprint 129
  amendment speaks of "the opaque `503 DEMO_UNAVAILABLE` this ADR specifies", but at `f32086f3` the record names the
  503 only inside that amendment (lines 132, 141, 148); its body never specifies it.
- PR B Task 3 (B1b), dead links: ruling R-5 let ADR-085's trim correct its Builds-on target
  (`ADR-070-trust-edge-decay.md` → `ADR-070-visible-decay-model.md`, link text kept) and drop the matching entry
  from `sprint-149-known-dead-doc-links.json` (40 → 39 entries).
- PR B Task 3 (B1b), verification (controller, after the last fix): trim audit "none missing" on all 13; readability
  no findings on all 13; every row's word counts re-measured and matching; `CONVERTED` holds 38 ids; format gate +
  doc-links 102 passed; drift gate + trim-audit unit + license gate 98 passed (exit 0). No licensing words in any
  plain section.
- PR B Task 3 (B1b), non-author (Codex) review at `cbccc746`: the B1a fixes (`6276855d`) are resolved with no new
  overstatement. Five Important findings and four before-merge Minors, each verified against the records with
  `review-response` and fixed inline by the controller in `af8b4554` (as for B1a; a few plain-words paragraphs):
  (1) ADR-055's builders had cut two amendment guarantees; restored verbatim: the Sprint 142 migration "uses one
  atomic DO block under both appliers" (`ADR-055:46`) and the Sprint 143 "Replay preserves constraints, trigger
  behavior and row values, and a second migration makes no changes" (`ADR-055:69`). The test-evidence sentences
  stay trimmed. (2) ADR-058 "Nobody is absorbed against their will" overstated: the record guarantees each
  community's consent (`ADR-058:57`) and execution adds all active members (`ADR-058:36`); now "Neither community
  merges unless its own vote passes", and every active member moves, including members who voted no. (3) ADR-077
  missed ADR-085 (`ADR-085:90-93`: paths walk live trust edges with both endpoints active members, not all-time
  completed matches; topology stays platform-wide). The plain words now date the completed-exchange basis, name
  ADR-085, say a past exchange alone no longer guarantees a path, and drop the double "in place". (4) ADR-084
  (Accepted) said "The view shows" and "you see this"; now "In the record's design, the view would show" and "under
  this design, you would see". Controller addition, the same defect as (3): ADR-084's "still hold" line names
  ADR-085's path change (ADR-085 is dated 2026-07-08, after ADR-084's 2026-06-30); its unused "bond" definition was
  dropped for room. (5) ADR-056 narrowed a bond to help; it now builds from help, endorsements, thanks and shared
  events (ADR-054's weights, `ADR-054:60-63`, in ADR-054's plain-words terms), and the cutoff is defined as the
  strength below which a cleanup job deletes a bond (`ADR-056:52,66`). Minors: ADR-057 and ADR-058 name ADR-102
  (admin and member checks use current membership; `community-service` `routes/splits.ts` and `routes/fusions.ts`
  call `isLiveAdmin`/`getLiveRole`); the vote rules are unchanged. ADR-057 now credits the equal-vote change to
  ADR-055's Sprint 142 amendment (ADR-055 itself is dated two days before ADR-057) and says no other later record
  changes it. ADR-069 states the 180-day message backstop and its platform-wide window (`ADR-069:58,86-88`).
  Verification: trim audit none missing ×7; readability no findings ×7 (one 27-word ADR-077 sentence split first);
  plain words ADR-056 295, ADR-069 294, ADR-057 293 (each tightened to stay under the 300 cap); format gate +
  doc-links 102 passed; drift gate + trim-audit unit + license gate 98 passed.
- PR B Task 3 (B1b), Minors not fixed before merge, by the non-author reviewer's disposition: plain sections over
  the 250 target (all under 300); ADR-057's second-proposal limit (reports the record); ADR-055's present-tense
  membership check (ADR-102 is Implemented); ADR-096's mixed modal wording (attributed to the Accepted record);
  ADR-078's "shows between those two neighbors" (conditional, then qualified); ADR-085's demo-cache parenthetical
  (a dated demo observation). ADR-077's double "in place" was folded into finding 3. ADR-084's logged 503 source
  error does not block the conversion; its `docs/IDEAS.md` entry stays.
- PR B Task 4 (B2), group 4a: ADR-003 lost "Files Affected", "Database Schema Pattern" and "Query Pattern" (a file list and two illustrations of SQL; the always-filter and index rules survive in Consequences, and round 1 restored a one-line pointer to `infrastructure/postgres/init.sql` for where the table definitions live). Everything else is kept, including the four alternatives with reasons, the `communityMemberships` JWT sample (the record's text at the time, not corrected) and the Future Considerations. Plain words describe Accepted wording ("the record decided"), name ADR-022 (Accepted, 2025-12-30; its "Evolution of ADR-003" section, `ADR-022:206-216`, "Evolved, not replaced" at `:524`), ADR-031 (records the backend as built) and ADR-102 (live membership; it does not cite ADR-003). ADR-093 and ADR-066 do not mention ADR-003 or RLS (grep), so no change is claimed from them. Readability: no findings.
- PR B Task 4 (B2), group 4a: ADR-010 trimmed nothing (it is short); the `**Amended by**` lines are untouched and the Authorization Pattern and "no database lookup" consequence stay in the builders text. Plain words date the model (rule 4), cite ADR-102 for the live re-check, the hint-only claim and the 15-community truncation, and ADR-105 for the separate platform admin role. ADR-064 does not cite ADR-010 and changes nothing it says (read; it moves identity from body to token and keeps a 1 hour TTL). ADR-019 cites it only as Related. Readability: no findings.
- PR B Task 4 (B2), group 4a: ADR-102 lost only the sentence naming the integration test that drives all 31 routes (test evidence); every guarantee (awaited helper, same 403 for bad and foreign ids, fail-closed on outage, the static gate's three failure classes) is kept. Plain words describe Implemented for the main decision and the Sprint 147 amendment as accepted, not in place, crediting the amendment; ADR-105 is named as the later record that replaced the inherited "admin of any community" scope. The plain section is 286 words (over the 250 target, under the 300 cap) because it carries the scope and the amendment for groups 4b and 4c to read. The heading text and `**Status**: Accepted` line of the amendment are unchanged. Readability: no findings.
- PR B Task 4 (B2), group 4a: ADR-103 lost the five test-file paths in Consequences (two integration, three regression) (test evidence); the deploy-time artifact check, all numbered decisions (`#### 1.`, `#### 2.`, `#### 3.`, cited as `§1`-`§3` from `docs/BUGS.md:2733,2753`), the SQL shape and all five Alternatives Considered entries (the brief says four; the file lists five: 403 on mismatch, remove from clients, renumber parameters, merge on client, gate the workflows) are kept. Plain words use proposal wording throughout. STATUS MISMATCH, not fixed: the record's Status is Proposed, while `docs/BUGS.md:2733` and `:2753` say the fixes shipped in #334 (v11.113.0); the controller owns the `docs/IDEAS.md` entry. The plain words do not say it shipped. They say the record did not change ADR-055 (its Sprint 142 amendment later settled quorum). Readability: no findings.
- PR B Task 4 (B2), group 4a, round 1 (f7df092a): fixed 12 R10 findings in the plain words only (plus the one init.sql pointer in ADR-003's builders text). ADR-003 now says what ADR-102 changed (the app's membership check) and left alone (the separation inside the database). ADR-010 says ADR-105 leaves the token's list unchanged, dates the "no database lookup" claim, and attributes the Authorization Pattern statement to the record's own Amended-by note. ADR-103 names the Sprint 142 amendment of ADR-055 for the quorum, uses "nominations for community roles and the votes that confirm them", defines its terms and uses the record's "passing your ID". ADR-102 covers the platform-wide tools and what ADR-105 changed, says no other later record changes it (ADR-106 cites it as Related only), and defines the amendment's check (codes already admitted nobody after Sprint 145; the sent count was the remaining problem). ADR-102's plain section was trimmed elsewhere to 293 words (outage sentence and deploy date removed; the outage guarantee stays in builders).
- PR B Task 4 (B2), group 4a, index mismatches (not fixed): `docs/adr/README.md:52` gives ADR-003's title as "Multi-Tenant RLS Database Design" against ADR-003:1 "Multi-Tenant Row-Level Security (RLS) Database Design"; `docs/adr/README.md:48` lists ADR-102 as Implemented with the Sprint 147 amendment in the line, without saying the amendment is Accepted (ADR-102 amendment Status line).
- PR B Task 4 (B2), group 4b: ADR-004 lost the Files Affected list and the Docker Compose snippet (replaced by "one directory per service under `services/`, one for each service listed above" and a pointer to `infrastructure/docker/docker-compose.yml`; no registry pointer) and had its alternatives' pros and cons folded onto one line each; all four rejected alternatives with reasons, the Event Types list, the nine-service list and port table (the record's own, as written) stay. Plain words describe an Accepted record in attributed wording and name two later Implemented records that changed it without citing it: ADR-071 (2026-06-07, feed service removed) and ADR-101 (2026-10-15, one queue per consuming service). ADR-023, 024, 028, 032, 054 and 062 cite it as a foundation or pattern; none changes it (ADR-054 only reuses the subscriber pattern). Readability: no findings.
- PR B Task 4 (B2), group 4b: ADR-101 lost the test-narrative sentence in the Sprint 134 amendment (BUG-060 and PR Q integration tests) and the deploy-window wording was condensed; the three decisions, the gate rules, the Migration guarantees (none lost, no redrive), all three rejected alternatives, the Sprint 134 amendment heading and its drain-check, reputation and after-deploy constraints stay. Plain words state the rule as amended and credit the amendment (not the original decision) for removing legacy handlers and for the notification service being the only routed consumer; they say only what ADR-101 says about ADR-099 and ADR-100, and link ADR-004 for the shared queue. Readability: one 26-word sentence fixed.
- PR B Task 4 (B2), group 4b: ADR-013 trimmed nothing of substance (it is short); the structure tree, import pattern, Turborepo config and all three rejected alternatives stay. Plain words say "No later record changes it" after reading ADR-023 and ADR-028 (ADR-028, 2026-01-30, covers Docker builds of the shared package and does not mention Turborepo or the one-repository decision). Readability: no findings.
- PR B Task 4 (B2), group 4b: ADR-006 lost the two code examples under Example Usage (replaced by the pointer to `services/community-service/src/routes/communities.ts` already in References), the Files Affected bullet list (folded into one pointer line that gives the routes path as scope only, `services/*/src/routes/*.ts`, with the community-service example, and does not say the routes were updated) and the pros/cons bullets (folded onto one line each); the Migration Status was condensed to one sentence dated "when written". The Sprint 94 / ADR-074 update blockquote, response formats, helpers, wrapping convention, all four alternatives and the Testing Requirements stay. Plain words and ADR-074's say how the two relate: ADR-006 still sets the success shape, ADR-074 replaced the error shape for shared helpers and middleware; each links the other. Readability: no findings.
- PR B Task 4 (B2), group 4b: ADR-074 trimmed nothing (it is short); the Migration Boundary, the string-code rule and all three rejected alternatives stay. Plain words keep the scope limit (shared helpers and middleware only; direct routes not swept). R2 search found no later record that swept the direct routes or changed the boundary; ADR-076 and ADR-082 use the contract, ADR-095, ADR-098 and ADR-103 list it as related. Readability: one unexplained acronym (API) fixed.
- PR B Task 4 (B2), group 4b, index mismatches: none found for ADR-004, 101, 013, 006, 074 (Status lines agree with `docs/adr/README.md`; README line 55 bolds "Accepted" for ADR-074, cosmetic). Dead link seen, not fixed (ADR-098 is in a later batch, not B2): `docs/adr/ADR-098-trusted-proxy-and-rate-limit-keys.md:7` links `ADR-074-api-response-contract.md`, which does not exist; the correct file is ADR-074-canonical-error-response-contract.md and the known-dead-links fixture lists it (fixture line 96).
- PR B Task 4 (B2), group 4b, round 1 (a39a86e0): fixed 14 R10 items. Plain words: ADR-004 now dates ADR-099 (2026-10-01) and ADR-100 (2026-10-12) as having moved completed-exchange and endorsement events onto their own queues before ADR-101, says "none of their decision texts cites it", and attributes the contributor sentence; ADR-006 attributes the unwrapping and contributor claims, calls meta "tracking information" (ADR-074 keeps "details" for its own field), defines envelope, GraphQL, JSend and middleware, and says "rejected four options"; ADR-074 attributes the Sprint 94 change, replaces the unsupported "clearer error messages" with the record's page-crash reason and the Sprint 93 guard, says "Mobile error-read tolerance is put off" and that the web app reads both shapes during a compatibility window, and defines middleware and routes that write their own replies; ADR-101 says "any publish in service code", defines the separate queue and the table-routed service, and drops a repeated sentence (plain 273 words: over the 250 target, under the 300 cap, because the amendment credit and ADR-099/100 sentences stay); ADR-013 dates ADR-023 (2026-01-09) and says ADR-028 makes the shared code a compiled package for Docker builds and leaves the one-repository and Turborepo choices in place; ADR-013 and ADR-074 contributor/web sentences attributed. ADR-004's plain words are 272 words and ADR-074's 291 (cap 300). Builders text changed only at items 2, 3 and 13: ADR-006 Files Affected line, ADR-004 Files Affected line (no registry pointer) and ADR-101 gate rule paragraph (restored "The BUG-060 integration test keeps only its mechanism half." from the pre-trim amendment).
- PR B Task 4 (B2), group 4c: ADR-007 lost the Implementation Summary build narrative (What Was Built, Results Achieved, Production Usage with its enum SQL, Lessons Learned; replaced by one paragraph saying the record reports full implementation in v9.0.0, plus a pointer to `infrastructure/postgres/migrations/009_polymorphic_requests.sql`, which exists), the Files Affected and Payload Schemas bullet lists (folded into pointer lines that keep the record's paths) and the three test-file bullets under References. R2 search: no other doc cites an ADR-007 heading (only ADR-030:449 as Related, ADR-033:119 as "type-specific workflows extend this", and archive/plan mentions), so the cut headings are safe; Validation Against Original Design and Future Enhancements, the Decision schema, payload examples, validation, all four rejected alternatives and the consequences stay. Plain words describe Implemented (v9.0.0), name ADR-067 (Implemented, 2026-06-04, uncited: keeps `request_type` as the coarse filter and adds a derived `payload_type` that drives how details render) and say ADR-030 (Accepted) and ADR-033 (Proposed) change nothing. No rule 2 or 13 claim to check (the record has no visibility or admin gate). Readability: no findings after two long sentences were split.
- PR B Task 4 (B2), group 4c: ADR-099 lost only the sentence about the real-app route test that protects the inventory router ordering and the closing sentence naming the PostgreSQL integration coverage of the PR A backfills (test evidence). Every guarantee, both amendment headings (`### PR C implementation amendment`, `### Completion delivery amendment (maintainer-approved, 2026-10-05)`), the rollout and rollback constraints and all five rejected alternatives stay. The stale pre-deploy wording ("This ADR remains Accepted until PR C deploys", in Delivery Notes and the rollout paragraph) is kept as written; the record's Status is Implemented. Plain words credit the PR C amendment for the directed-notification queue and the Completion delivery amendment (2026-10-05) for the per-service completion queues (rule 14), apply rule 13 with ADR-102 (live membership; changes nothing here), and name three later records: ADR-100 (2026-10-12, Implemented, uncited: dropped `auth.user_skills`, which ADR-099 kept for rollback, and retired `GET /requests/matched/for-user`), ADR-101 (2026-10-15; its plain words say it leaves these queues as they are) and ADR-101's Sprint 134 amendment (removed the legacy shared-queue handlers ADR-099 kept for older queued jobs). The plain section is 295 words (over the 250 target, under the cap) because it carries three decisions and two amendments. Readability: one unexplained acronym (PR) and two long sentences fixed.
- PR B Task 4 (B2), group 4c: ADR-100 lost the sentences naming the real-Postgres stale-reconcile test and the viewer-partners integration test (test evidence; the serialization guarantee and the exposure rule stay). Both parts, the Sprint 134 amendment heading (`### Amendment — Sprint 134 PR B: vouching from a completed exchange (2026-10-28)`), the ADR-036 "Ratings stay private" line and every visibility level and limit (50-member search cap, 20 partners, 0/1/2 endorsement count) are kept. Plain words credit the amendment for the vouch-and-rate request page, match ADR-036's term "rating" and call it accepted, apply rule 13 with ADR-102 and rule 2 with ADR-082 (read: no mention of skills, endorsements or vouches; it hides exact karma and trust scores), and say ADR-101 records that vouch events moved to their own queue before it and leaves that queue as it is. ADR-099 is not named: ADR-100 does not cite it. Readability: no findings.
- PR B Task 4 (B2), group 4c: ADR-005 lost only the Files Affected bullets (folded into one pointer line that keeps the record's paths and the "moved here" scope) and the one-line TypeScript example under Dashboard Sections (replaced by its comment). The user-feedback blockquote (`>` line), all four rejected alternatives and every consequence stay. Plain words use "would" and "the record" wording throughout (Accepted), say the record replaced ADR-008, say nothing about what the dashboard shows today, and name ADR-079 (Implemented, 2026-06-17: Dashboard Home redesigned, standalone `/requests` feed route redirects there), ADR-081 (Implemented: belonging graph as a compact dashboard card, not in ADR-005's list) and ADR-082 (exact reputation numbers only to their owner, community totals from five members), none of which cites ADR-005. Readability: one long sentence split.
- PR B Task 4 (B2), group 4c: ADR-008 trimmed nothing (184 words; Status line `Superseded by ADR-005 (Minimalist Dashboard)` kept exactly). Plain words say it was replaced by ADR-005 (same date, 2025-12-29) for the reasons in Why Superseded, that ADR-005 is itself only accepted, and name ADR-079 and ADR-082 as later Implemented records that do not cite it. Readability: no findings.
- PR B Task 4 (B2), group 4c, index mismatch (not fixed): `docs/adr/README.md:56` lists ADR-007 as Accepted; the record's own Status is `✅ Implemented (v9.0.0 - 2026-02-05)`, which the plain words describe. README lines 50, 51, 63 and 64 agree with the Status lines of ADR-100, ADR-099, ADR-005 and ADR-008 (README says only "Superseded" for ADR-008, not "by ADR-005").
- PR B Task 4 (B2), group 4c, round 1 (f06d32ff): fixed 9 R10 items. ADR-005: attributed the dashboard as "the main entry point after login" (the record's words), defined karma and trust score, credited ADR-008 for the replacement claim, named ADR-066 (Implemented, 2026-06-03: one feed on Dashboard Home of requests you can fill and decisions you owe, decisions on top), recounted "Four later records" (ADR-066, 079, 081, 082) and dropped the sidebar-numbers sentence and the "cannot say today" sentence for room. ADR-008: dropped the present-tense "first page" claim, defined trust score, attributed the replacement to the record, folded the lone "later records" sentence into "Two later records are marked Implemented". ADR-007: removed inline code, defined schema, migration, the name-and-value table and the document-style database. ADR-007 builders (item 9 only): the Implementation Summary pointer now carries the `request_type_enum` default `generic` against the Decision schema's `VARCHAR(50)`, multi-community posting through a junction table, the generic-type default, and says the cut also covers the API-endpoint and frontend lists. ADR-099: added the active-admin management, "owner of one listed item", the joined-responder carve-out, the three completion-queue services and defined the matched-requests route and shared-queue handlers. ADR-100: vouch tied to endorsement and ADR-054's four bond builders; the Sprint 134 amendment is now conditional ("decided ... would"), with the 20-partner cap and the requester/helper limit. All plain sections are 224-297 by `wc -w` and the format gate (which counts differently) passes; no backtick remains in any plain section. Readability: no findings.
- PR B Task 4 (B2), group 4c, round 2 (02a6b2e6): ADR-005 and ADR-008 now define a trust score from ADR-037's plain words ("a person's score inside one community", ADR-037 "written later, describes it"), the same wording in both; ADR-099's third decision says "The ask stays off browse pages"; ADR-007 uses "migration" only as "data migration" and says "no change to the database's structure" for the contributor sentence; ADR-100 restores "in either direction" for vouching. Plain counts (wc -w): 007=290, 099=296, 100=294, 005=296, 008=223; the gate (which counts links differently) passes. No builders change.
- PR B Task 4 (B2), R10 summary. Three topical groups (4a access and identity; 4b services, events and API
  contracts; 4c requests, skills and the dashboard), each with its own implementer and fidelity review, as in B1a and
  B1b. The fidelity reviews ran on a stronger model than in B1b (B1b's let 5 Important through to the non-author
  review). The writing rules from the B1a and B1b non-author reviews were in every dispatch and in the reviewer's
  lens. Group 4a: 5 Important (ADR-003 named ADR-102 without saying what it changed; ADR-010 implied ADR-105 changed
  it; ADR-103 credited ADR-055 rather than its Sprint 142 amendment and used "moderator", a word the record does not
  use; ADR-102 left builder jargon undefined and did not say what ADR-105 changed), plus 7 Minors raised to Important;
  all fixed in round 1 (`f7df092a`). Group 4b: 6 Important (ADR-004 missed ADR-099's and ADR-100's earlier queue moves;
  two new claims in builders text, one contradicting ADR-006's own migration status, one pointing at today's
  `services/registry.json`; Accepted changes stated as done in ADR-006 and ADR-074; an unsupported member benefit in
  ADR-074; "details" for two things across ADR-006 and ADR-074), plus 8 Minors raised; all fixed in round 1
  (`a39a86e0`). Group 4c: 3 Important (ADR-005 missed ADR-066's Dashboard Home feed; ADR-100's Sprint 134 amendment
  stated as in place; code in ADR-007's plain words), plus 6 Minors raised; fixed in round 1 (`f06d32ff`); round 2
  (`02a6b2e6`) replaced a trust-score definition the records do not give with ADR-037's. Every re-review found every
  finding addressed with no new Important breakage. A comma splice in ADR-103 (4a re-review Minor) was fixed by the
  controller in `8a893037`, with the B2 source errors logged in `docs/IDEAS.md`. Controller re-verified at
  `8a893037`: ledger counts match `wc -w` ×14, audit none missing ×14, readability clean ×14, no code in any plain
  section, `CONVERTED` = 52, format gate + doc-links 116 passed, drift + trim-audit + license gate 98 passed,
  `bash scripts/pre-commit-check.sh` exit 0 (second run; the first passed `npm test` and failed only on `build.json`
  churn, restored).
- PR B Task 4 (B2), Minor findings deferred to the non-author batch review (not applied): ADR-003 calls Alternative 3
  "no isolation at all" (its heading is "No Isolation (Single Tenant)"; the description says single community only);
  ADR-103's "Why it matters" covers only the first of its three rules; ADR-101's plain words say "Reputation stopped
  being one" after the long phrase "the only service the table routes events to" (accurate, awkward); ADR-100's plain
  words merge the directory and search sentences, so "directory" now only modifies "search" (limits and audience
  intact); plain sections run long (12 of 14 over the 250 target, all at or under 296); the 4c fix reports give
  summary results rather than raw output (the controller re-ran every check).
- PR B Task 4 (B2), non-author (Codex) review at `bb76ec33`, which also covered the B1b fixes: no Critical. The five
  Important and four before-merge Minor B1b findings are resolved in `af8b4554`. Four Important findings, each
  verified against the records with `review-response` and fixed inline by the controller in `16f1e774`:
  (1) ADR-077: the `af8b4554` sentence "It stops showing up once it fades away and is cleaned up, or either of you
  leaves that community" overstated. ADR-085 walks the union of live edges across communities (`ADR-085:90-93`), so
  another community's bond or another chain can still link the pair. Now: it "stops counting" in those cases, and
  "Another community's connection, or another chain of people, can still link you." Two score-paragraph sentences
  were merged for room (the format gate counted 302 before). (2) ADR-007 missed ADR-032 (Accepted, 2026-02-15, does
  not cite ADR-007): form schemas in the database, built-in types keep code validation, custom types keep JSON Schema
  rules in the database (`ADR-032:66-71`; its Problem Statement, `:14-20`, lists ADR-007's code path as the status
  quo). The plain words name it in conditional wording. Controller addition, the same defect: ADR-030 (Accepted,
  2026-02-02) has community-defined request types, "no platform-wide categories" (`ADR-030:65,459`), so it changes
  ADR-007 rather than only citing it. The plain words now say "Three later records change it" (ADR-030, 032, 067),
  and only ADR-033 "cites this record without changing it". The disproved "We found no other later record" sentence
  is gone. Dropped for room: the ADR-032/067 dates (both later), the unused "(API)" acronym, and the "What it means"
  paragraph's last sentence, which repeated "without changing the database". (3) ADR-007's builders Implementation
  Summary pointer restores the record's Phase 2 curated feed (`/requests/curated`, a 0 to 100% match score from
  type-specific matchers), user preferences (request type subscriptions and interest filtering, persisted in
  `auth.user_request_preferences`) and the frontend's match reason tooltips and badges (70%+ green, 50-69% blue,
  below 50% yellow), from `f32086f3` lines 306-308 and 359-361. The build log, test counts, results, production SQL,
  the other endpoint and frontend items and the lessons learned stay cut. (4) ADR-003's deferred Minor, raised:
  Alternative 3 is "a single-community system" (`ADR-003:133-145`: "Single community only, no multi-tenancy").
  After the fix: audit none missing ×3, readability clean ×3, no backtick in a plain section, plain counts (`wc -w`)
  003=259, 007=296, 077=294; format gate + doc-links 116 passed; drift + trim-audit + license gate 98 passed.
  Reviewer's triage: the other B2 deferred Minors (ADR-103's narrow "why", ADR-101's pronoun, ADR-100's merged
  directory and search wording, lengths under the cap, summarized check reports) do not block merge. The *Batch B2*
  IDEAS entries stay logged follow-ups outside the trim's scope. The JWT-field entry was confirmed against
  `services/auth-service/src/routes/auth.ts:67-71` and comes first, once a source correction is authorized. ADR-099's
  stale sentences were confirmed. ADR-103 is amended once the deploy is confirmed (the reviewer did not check it).
  In the index, ADR-007's status needs correcting and ADR-102's amendment status needs clarifying. ADR-003's short
  title is minor.
- PR B Task 5 (B3a), group 5a, ADR-019: trimmed only the References list (generic research topics). The SQL schema, API
  sketch and UI notes stay: no migration holds the referral tables (searched `infrastructure/postgres/migrations` for
  `referral_flags`, `invitation_codes`, `communities.referrals`: none), so there is no pointer to replace them with. The
  plain words describe the Status exactly (Phase 1, invitation tracking and trust path integration, implemented); Phase 2
  and Phase 3 are stated only as what the implementation notes list, with no "planned" or "live" claim. Later records
  named: ADR-085 (provenance, not trust; `ADR-085:66-72`; it does not cite ADR-019) and ADR-082 (karma visible only to its
  owner). Subject search done (`vouch`, `referral`, `invitation_codes`): ADR-100's vouching is about skills, so it is not
  named. Mismatch: `docs/adr/README.md:86` lists ADR-019 as "Proposed" while its Status line says Implemented (Phase 1);
  not fixed. Possible tension, not fixed: the record's privacy list says a voucher stays private, while ADR-085 shows an
  invited member who invited them (`ADR-085:49-51`); neither cites the other. Readability: one 27-word sentence, split.
- PR B Task 5 (B3a), group 5a, ADR-021: trimmed the two "Files Affected" lists and the Pros/Cons lists under each
  rejected alternative (Description and Why Rejected stay, so every alternative keeps its reason), and two code pointers in
  References. The Phase 1 and Phase 2 SQL stays (no migration holds it: searched for `default_trust_path_filter`,
  `interaction_outcomes`, `trust_comfort`). Plain words use conditional wording throughout (Accepted). Named: ADR-022
  (Lever 2 feed preferences, 1-6 degrees, default 3: `ADR-022:105-120`; calls ADR-021 valuable at scale: `:266`, `:527`),
  ADR-031 (Phase 4 backend complete with a degrees preference: `ADR-031:396-404`), ADR-077 and ADR-085 (how paths are
  built; neither cites ADR-021). The plain words never call a record "later" because of R-20: the `**Date**` line
  (2025-01-01) is a likely source error, logged and not fixed. Subject search: `trust path`, `filter`, `degree`,
  `social_distances`. Readability: no findings.
- PR B Task 5 (B3a), group 5a, ADR-034: no trim beyond demoting headings (small record; every section kept, including
  Implementation and the three rejected alternatives). Plain words describe Implemented and name ADR-085 decision 4
  (`ADR-085:88-96`: layer 1 now walks live trust edges between active members instead of completed matches; platform-wide
  topology and the shared-community and invitation-chain fallbacks kept, reworded), ADR-077 (platform-wide topology, kept),
  ADR-082 (numeric path strength stays internal: `ADR-082:99-100`) and ADR-100 (clears a pair's cached paths when an
  endorsement changes their edge: `ADR-100:80-85`). The Related line cites ADR-019, ADR-020 and ADR-021, none changed.
  Readability: one 27-word sentence, split.
- PR B Task 5 (B3a), group 5a, ADR-050: no trim beyond demoting headings (196-word record). The plain words say the
  Sprint 49 deferral is the record's and give no outcome. ADR-068 (Implemented, 2026-06-06) keeps a group-only Activities
  tab (`ADR-068:30,38`) and leaves the decision alone. Subject search (`community_type`, `activities`, `mutual_aid`,
  `group communit`) found no other record. Readability: no findings.
- PR B Task 5 (B3a), group 5a, ADR-062: the decision 3 SQL block is replaced by a pointer to
  `infrastructure/postgres/migrations/20260530-community-dedup.sql` (confirmed it creates
  `idx_communities_identity_active` at line 258; decision 1 and the partial-index sentence keep the expression and the
  `status = 'active'` condition). The Sprint 145 deploy line lost its squash SHA, CI run link, job count and health list
  (kept: v11.118.0, 2026-11-24, PR #342, "needed no migration"). The six decisions, the amendment outcomes and errors, and
  the Related line (ADR-001 link unchanged, ruling R-15) are kept. Plain words credit the amendment for the join rules,
  attribute its deploy to the record, name ADR-106 (database trigger owns the count; Sprint 147 amendment, Accepted, still
  lists the duplicate-create join) and ADR-102 (live membership; does not mention these joins: searched `join`, `062`,
  `106` in it). Subject search: `current_members`, `max_members`, `COMMUNITY_FULL`, `join-if-exists`, `idempotent`.
  Readability: no findings.
- PR B Task 5 (B3a), group 5a, ADR-106: trimmed one test-evidence sentence in decision 3 ("A real-database test proves that
  write is ignored"; the flag-restore guarantee stays) and the web-client wrapper and race-ordering sentences at the end
  of the Sprint 147 amendment (the fixture-enrolment statement and the "historical record" sentence stay). Kept verbatim:
  every "decision 10" string, "(D7)", "Decision 5's list", the amendment heading and its Status line, the metadata block
  and deployment evidence, the lock order, the 10 s lock timeout and "a busy table fails the migration". No item 10 added
  (R-16); the plain words say "a consent exception that it calls decision 10". The amendment is described as Accepted and
  not marked in place. Mismatch: Sprint 147 shipped (v11.120.0, archive `.claude/handoff/archive/2026-12-02-sprint-147-admission-consent-SHIPPED-v11.120.0.md`)
  while the amendment Status still reads Accepted (same as ADR-102's Sprint 147 amendment); not fixed. ADR-102 is dated earlier
  and is described as unchanged. Readability: no findings.
- PR B Task 5 (B3a), group 5a, fix round 1 (commit 0b8434b2), ADR-019: plain words now say ADR-085 changed how an
  invitation counts (provenance, not trust; `ADR-085:66-72`) and kept the invitation chain in connection paths
  (`ADR-085:93-94`); ADR-082 named (round 1 did NOT yet say what it leaves alone; corrected in round 2); ADR-102's Accepted Sprint 147 amendment (`ADR-102:130-150`,
  `:148`) named conditionally (any current active member could create a code; no mention of the three-month or
  five-exchange rule); "trust path" defined; veto thresholds (3 vouchers, majority vote) kept; all three Phase 3 items
  listed; References section restored.
- PR B Task 5 (B3a), group 5a, fix round 1, ADR-021: plain words rewritten: ADR-022 and ADR-031 apply a degree limit only
  to requests from beyond the member's communities (`ADR-022:110`; `ADR-031:404`, author cap); ADR-030 (`ADR-030:78`,
  default 3, 1 to 5) and ADR-047 (`ADR-047:41,46,53`, drift after three cycles, evolution on by default) named without
  claiming the same setting; ADR-077 and ADR-085 effect on what a degree counts stated; ADR-102 named for the admin
  default; "fixed limit" reworded. Restored the reasons that appeared nowhere else: Alt 2 "No flexibility for small vs.
  large communities" and "Blocks naturally open helpers"; Alt 3 "Requires massive data set to train" and "Removes user
  agency"; Alt 4 "Urban density creates same overwhelm problem". CORRECTED in round 2: this round-1 claim that the
  Pros and other Cons each repeat a "Why Rejected" line was false (e.g. Alt 1 "No risk of missing urgent requests", Alt 4
  "Aligns with mutual aid traditions"). The original trim (84624394) had cut every Pros list and all four Cons lists (13 Cons items; round 1 restored 5 of them) (ea41576a changed only plain-words lines); round 2 restored every Pros and Cons
  list verbatim under "Pros:" and "Cons:" labels, with "Why Rejected" holding only the record's own reasons.
- PR B Task 5 (B3a), group 5a, fix round 1, ADR-034: ADR-054 added (`ADR-054:92`, bond weights replace karma sums),
  ADR-077 stated as scoping path strength and karma to one community (`ADR-077:43-57`) with topology still platform-wide;
  bond defined with ADR-054's four kinds (help, endorsement, thanks, shared events). Plain words 290.
- PR B Task 5 (B3a), group 5a, fix round 1, ADR-050: "Until now" became "When the record was written"; audience "members
  of a group community" (`ADR-068:38`); karma and trust score defined (karma from ADR-054's wording; trust score from
  ADR-037's plain words).
- PR B Task 5 (B3a), group 5a, fix round 1, ADR-062: "spaces at either end"; repair sentence now says the duplicate
  communities were deleted after moving members and requests and that some links among them were dropped
  (`ADR-062:60-61,79`); "a full community refuses a join" credited to ADR-106 decision 5 (`ADR-106:104-112`), with
  ADR-106 also taking over decision 2's count bump; ADR-102 stated as leaving the join rules unchanged.
- PR B Task 5 (B3a), group 5a, fix round 1, ADR-106: trigger wording "when members join, leave or change status"
  (decision 1, role-only updates do not fire it); duplicate-create join described in words; "We found no later record
  that changes this one" added after a subject search (`member count`, `current_members`, `direct-add`,
  `recount_current`, `member_count_sync`: only ADR-057 reads the count, and it is earlier; ADR-107 is silent). Logged
  mismatch extended: `docs/adr/README.md:67` says "decision 10 staff direct-add retired" while the amendment Status is
  Accepted; not fixed.
- PR B Task 5 (B3a), group 5a, fix round 2 (commit 55455e6d), ADR-019: restored "the record's reason: open platforms attract
  bad actors" with a clear antecedent; restored "the record says" on the private-voucher rule (Phase 1 notes
  `ADR-019:154-157` do not cover the privacy rules `:105-115`); defined prestige (ADR-016) and dropped "provenance"
  for ADR-085's words ("records who introduced you"); one term, "trust paths"; ADR-082 now says the karma drop would show
  only to the voucher and the record's rules are left alone (the record's visible list names no karma); Phase 3 listed as
  "three later features" and the waves sentence cut to fit the cap. Plain words 289.
- PR B Task 5 (B3a), group 5a, fix round 2, ADR-021: ADR-077/085 effect now conditional ("would set what a degree counts");
  requests from your communities always show, a limit applies only beyond them; evolution and cycles defined with
  "consecutive" restored (`ADR-047:41-43,53`); narrowing "by one"; "the record says" restored in Why; the list of rejected
  designs dropped from the plain words (all four stay in the builders part); the record's Pros and Cons restored under their
  own labels. Plain words 288.
- PR B Task 5 (B3a), group 5a, fix round 2, ADR-034: karma and "records who introduced you" defined; ADR-077 stated as
  scoping strength and the karma of people along the path to the given community, whole platform otherwise
  (`ADR-077:43-52`); the rejected-designs list dropped from the plain words. Plain words 288.
- PR B Task 5 (B3a), group 5a, fix round 2, ADR-050: trust score carries ADR-037's four inputs (finished exchanges, ratings,
  repeat help, range of people and communities). Plain words 276.
- PR B Task 5 (B3a), group 5a, fix round 2, ADR-062: "decision 2" introduced as the join-if-exists rule. Plain words 276.
- PR B Task 5 (B3a), group 5a, fix round 2, ADR-106: "a public community that already exists" (`ADR-106:190`). Plain words 277.
- PR B Task 5 (B3a), group 5a, fix round 3 (commit 50d4d88d), ADR-021: evolution defined as three community trust settings
  that adjust by themselves, following members' own changes (`ADR-047:9,49-53`); "community admin" and "called immediate"
  restored (`ADR-021:56,59`); the ADR-022/031 degree-limit sentence rejoined to its attribution with a semicolon; to stay
  at the cap the example "a person you know is one degree away" was cut from the plain words. Plain words 286.
- PR B Task 5 (B3a), group 5a, fix round 3, ADR-019: blank line restored between paragraphs; founding group of 5 to 7 people
  restored ("The record describes waves from a founding group of 5 to 7 people"); to fit the cap the definition "A referral
  chain is the line of who invited whom" was cut (the term no longer appears in the plain words). Plain words 289.
- PR B Task 5 (B3a), group 5a, fix round 3, ADR-034: blank line restored between paragraphs. Plain words 288.
- PR B Task 5 (B3a), group 5a, fix round 3, ADR-050: restored "activities belong to a community" as the reason for
  rejecting a separate service. Two cuts the findings did not ask for are now recorded: the sentence "Mutual aid
  communities stay exactly as they were" (the idea survives in "In a mutual aid community nothing changes") and the
  trimmed wording of the service reason (now restored). Plain words 284.
- PR B Task 5 (B3a), group 5a, fix round 4: ADR-019 defines the invitation chain ("chains of who invited whom") and says growth comes in waves; ADR-021 names ADR-030's setting; ledger Cons count corrected.
- PR B Task 5 (B3a), group 5b: ADR-022 (Accepted). Cut only the Phase 2 "Files Affected" list (five paths), replaced by one "Scope" sentence with the same content. Phase 1 SQL kept: it does not match `infrastructure/postgres/migrations/014_multi_tier_visibility.sql` (migration uses an enum, a separate `auth.user_feed_preferences` table, no `origin_community_id`/`invited_at`), so it was not replaced by a pointer. Plain words (Accepted, conditional wording) name ADR-003 (`ADR-022:206-216`, relaxed vs kept), ADR-031 (`ADR-031:396-400`, backend marked built), ADR-030/ADR-047 (`ADR-030:78`, `ADR-047:53`, path-length limit), ADR-071 (`ADR-071:28`, feed service removed), ADR-099 (`ADR-099` plain words: directed ask off the feed), ADR-102 (live membership). ADR-053, ADR-066 and ADR-082 are not named: ADR-053:30-38 only orders community requests, ADR-066 does not touch visibility, and ADR-022 shows no reputation numbers. "Circle" used for the three reach levels (ADR-053's "tier" = priority band, ADR-070's = decay tier). Evolution of ADR-003 and all four alternatives kept. Readability: no findings. Plain words 269.
- PR B Task 5 (B3a), group 5b: ADR-031 (Accepted; the record marks phases 2-4 implemented, 3-4 backend only). Cut the Phase 1-4 "Files"/"Files Changed" tables (replaced by "Change" sentences keeping every behavior and both migration paths) and three "Tests" count lines; kept both default-weight sets verbatim (`ADR-031:94-97,108,511-516` skill 0.40/trust 0.30/relevance 0.20/urgency 0.10 vs `:328` Phase 2 line 0.40/0.25/0.20/0.15), all seven decisions, phase headings, formula, template weights, karma cap and four alternatives. Header ADR-082 blockquote kept above plain words (R-22). Plain words name ADR-082 (amendment, `ADR-082:9-17`), ADR-048 (`ADR-048:17,23`), ADR-035 (`ADR-035` plain words, fixed pool replaces per-community award), ADR-053 (`ADR-053:30-38`), ADR-046 (`ADR-046:65`, no-path requesters), ADR-066 (`ADR-066:51-56`), ADR-071 (`ADR-031:471`, `ADR-071:28`), ADR-102, ADR-105 (does not mention feed weights). ADR-077/ADR-085 path building was not named here at first (word cap); fix round 1 names ADR-085 and ADR-034 (see the fix round 1 notes). Readability: no findings. Plain words 282.
- PR B Task 5 (B3a), group 5b: ADR-048 (Implemented, amended by ADR-082). No trim (547 words; nothing cuttable). Header Supersedes line and ADR-082 blockquote unchanged. Plain words name ADR-031 (extended, not replaced), ADR-082 (`ADR-082` amendment: requester trust removed, six weights normalized, composite not returned, logging unchanged), ADR-066 (`ADR-066:82-88`: prior-interaction signal reads decayed bond weight; only the source changed, ADR-066 is silent on the 100/50/0 values), ADR-053 (`ADR-053:40-49`, silent on the seven signals), ADR-102 and ADR-105 (no mention of feed weights; grep confirmed). Readability: no findings. Plain words 270.
- PR B Task 5 (B3a), group 5b mismatches (never fixed): ADR-031's two default weight sets disagree (above); `ADR-066:121` links the dead `ADR-031-feed-scoring.md` (in ADR-066, left); ADR-022's Phase 1 SQL differs from migration 014; ADR-018 (dated 2025-12-29) was first dismissed on its Date line as earlier than ADR-022, but its `**Updated**: 2026-03-04` (`ADR-018:5`) postdates both ADR-022 and ADR-031 and marks Phase 1 built with a sister-community feed path (`ADR-018:137,162`); fix round 1 names it in ADR-022 and ADR-031. README statuses match all three Status lines.
- PR B Task 5 (B3a), group 5b, fix round 1, ADR-022: plain words rewritten with conditional wording ("would") for levers, members and admins (`ADR-022:127,129` trust network on by default up to 3 steps, platform opt-in; `:261,:473-476` community admins encourage/discourage platform participation and set a default scope); "trust paths" and "path length" replaced by one defined term (path = chain of people, steps); the later-record statements are now a simple list: ADR-003, ADR-031, ADR-018 (updated 2026-03-04, `ADR-018:5,137,162`), ADR-030 (`ADR-030:78`), ADR-047 with its scope (one step, three consecutive cycles, on by default; `ADR-047:41,53`), ADR-034 (`ADR-034:36-66`), ADR-085 (`ADR-085:88-96`), ADR-071, ADR-099, ADR-102. Cut to fit: the complex-asks example, the moving-help example, the 150-member wording kept short. Plain words 292. Readability: no findings.
- PR B Task 5 (B3a), group 5b, fix round 1, ADR-031: karma and trust numbers on feed items attributed to the record with the badges deferred (`ADR-031:357,382,424`); weights set by "community admins" (one role word); list adds ADR-018 (`ADR-018:162`, reduced score `trust_carry_factor`), ADR-085, ADR-034, ADR-035 with pool 15 by default and ADR-096 (up to three still share it, `ADR-096:251`), ADR-046 (`ADR-046:65`, no-path score 10 or 20 at `ADR-031:366,557`), ADR-053 (`ADR-053:30-38,47,53`, priority band and admin boost), ADR-102 and ADR-105 (who sets weights unchanged), ADR-066, ADR-071, ADR-022; composite score, band, matched-by-admin ("proposed for") and path defined. The "two default sets" pointer in the plain words was cut for the cap (both sets stay verbatim in builders). Builders: the `---` separator restored after the pre-trim note, before `### Context`. Plain words 292. Readability: no findings.
- PR B Task 5 (B3a), group 5b, fix round 1, ADR-048: prior interaction defined as an exchange or community connection with the requester; ADR-066 (`ADR-066:82-88`) changed its source to the current, decaying strength of the bond (a long-unused bond counts near zero instead of the fixed 100/50/0); bond defined as ADR-034/ADR-054 do; community admins "let" override all seven weights, with ADR-082's change to the requester-trust weight (`ADR-048:10-11`); ADR-053 effect stated (`ADR-053:30-38,43-46,47,53`); ADR-066's urgency scale added; ADR-085 added; ADR-102 and ADR-105 leave who sets weights unchanged; weights in one unit (percent); trust distance, community fit, composite score defined. The "raises an error" guarantee stays in builders only. Plain words 296. Readability: no findings.
- PR B Task 5 (B3a), group 5b, fix round 2, ADR-022: ADR-085 line now says only exchange paths use current connections between active members, and shared-community and invitation paths stay (`ADR-085:92-94`; "faded bonds no longer link you" removed, item 1); ADR-034 line gives the ordered fallback with the shared community at 1 or 2 steps (`ADR-034:35,48`, item 4); ADR-003 line attributed and says its database separation would be relaxed, not writes, sensitive data or community management (`ADR-022:232-252`, item 6); platform-wide requests "only if they opt in" (item 7); "three consecutive adjustment rounds" (item 8); "separate feed program" / "program handling requests" (item 9). Plain words 294. Deferred (no edit): the moving-help example.
- PR B Task 5 (B3a), group 5b, fix round 2, ADR-031: ADR-053 line in conditional wording with the admin boost (`ADR-053:30-38,47`, item 2); ADR-034 line first, then ADR-085 limited to exchange paths (item 3, 4); ADR-018 "marks built community links" (item 5); "four signals" named and weights defined as how much each counts (item 10); "three of four build steps done, two in the backend only" (`ADR-031:349,370,403`, item 11); "the program handling requests now serves the feed" (item 9); the ADR-022 line cut because ADR-022 (2025-12-30) is earlier than ADR-031 (2026-02-12) and the build-order claim is no later record's (item 12). Plain words 294. Deferred (no edit): "badges" undefined (`ADR-031:17`); the 10-or-20 scale has no "of 100" (`ADR-031:29`); `ADR-031:26` "seven signals" against six after ADR-082 (untouched line).
- PR B Task 5 (B3a), group 5b, fix round 2, ADR-048: recency folded into the list of new signals; "ADR-031 stays Accepted" dropped (ADR-031 is earlier and linked in line 17; item 15); "not a fixed score" (item 14); ADR-053 line gains "after admin-matched or offered-on requests" (item 13); ADR-085 line limited to exchange paths (item 3). Plain words 295.
- PR B Task 5 (B3a), group 5b, fix round 3, ADR-031: decision 7 is back in the plain words as a closing sentence on ADR-022's three reach circles (`ADR-031:318-327,397-401`). Round 2's stated reason for cutting the ADR-022 line was wrong: ADR-031:320 itself says it does not change ADR-022's design but defines the implementation sequence. Line 17 now opens "One feed would rank requests by four signals" and lists them in their own sentence (readability); karma's definition moved to its first use; "with badges deferred" cut (the build-steps line already says two are built in the backend only), which also settles the deferred "badges" Minor. The ADR-071 line reads "removed the separate feed program" (ADR-031's ranked feed always lived in the request program; its Alternative 1 rejected moving it). ADR-034 depths now "to 4 steps" / "to 3" (`ADR-034:40,55`). Blank line before `## For builders` restored. Plain words 293 (format gate count 297). Deferred, no edit: "an admin boost" (ADR-031:28) against "a community admin boost" (ADR-048:27), no room under the cap.
- PR B Task 5 (B3a), group 5b, fix round 3, ADR-048: "with the requester" became "with them" in the prior-interaction definition (the controller expected 25 words; the readability check counts 26, a warn-only finding, deferred; corrected at batch end). Plain words 294 (format gate count 295).

- PR B Task 5 (B3a), group 5c: ADR-032 (Accepted; the record's Conclusion says Phases 1 and 2 deployed, `ADR-032:647`, and `docs/adr/README.md:92` says Implemented: mismatch logged, never fixed; plain words follow the Status line and attribute the deploy report). Cut the SQL (replaced by a pointer to migration 015 plus a table summary), the Phase 1 file list and test-count detail, Phase 2 component and dependency lists (folded to one sentence), Phase 3 component list, rollout and success-criteria prose (numbered steps kept), future-enhancement sub-bullets. Kept all four alternatives with pros and cons, the validation strategy, caching numbers, A/B code, phase headings and statuses, security, privacy and performance targets, the `communityMemberships` text as written, and both dead links unchanged (R-15). Plain words name ADR-105 (platform-admin-only schema catalog, `ADR-105:34,91-92,113`), ADR-102 (live check; left open to any community admin, `ADR-105:39-41`), ADR-033 (Proposed; would add workflow steps, `ADR-033:114-120`). Not named, with reasons: ADR-067 (no schema or form text, grep checked), ADR-007 (earlier, describes this record), ADR-030 (earlier, 2026-02-02, community-defined taxonomy; no `Updated` line). ADR-096 `:6` and ADR-030 `:446` mislabel ADR-032 (Findings). Builders text is longer than the original total only because of the plain section and note; builders alone shrank.
- PR B Task 5 (B3a), group 5c: ADR-041 (Accepted, narrowed by ADR-095, header note unchanged above the plain words). Light trim only: no cuts (nothing restated, the table of tools, licenses and service area kept). The separator line after the note was removed. Plain words attribute the narrowing to the Sprint 125 note and say ADR-095 is itself Accepted; name ADR-092 (`ADR-092:70-77,78`), ADR-073 (would, `ADR-073:41-44`) and ADR-082 (`ADR-082:53-54`); ADR-072 left out (dibs only).
- PR B Task 5 (B3a), group 5c: ADR-042 (Implemented; Sprint 139 amendment has no status line of its own, so the plain words describe it by its date and decision). Cut the Sprint 28 implementation-note bullets that repeat the triggers. Kept weights, formula, 24 hour window, cold start, review constraints, every amendment guarantee. Plain words credit the amendment for the denominator and nightly refresh, name ADR-043, ADR-082 (not withdrawn), ADR-095 (would require sign-in for the directory and, per `ADR-095:31`, this score's route). `docs/adr/README.md:102` lists ADR-042 as Accepted while its Status is Implemented: index mismatch, never fixed.
- PR B Task 5 (B3a), group 5c readability: clean x3. Gate counts 285, 277, 289.
- PR B Task 5 (B3a), group 5c, fix round 1, ADR-032 (commit 8c074f4e): Phase 4 is "validation and A/B testing" (M4); "Schema Manager" defined as the page where kinds are edited (M3); Success Criteria gains "The record marks all five met" (M5); the stray `#---` line is replaced by the restored "Implementation Files" subsection (verbatim, demoted to `####`, naming migration 015) followed by the `---` separator (I6). The first-round cut of that subsection was not recorded in the group 5c note above: it is now restored, so that note's mention of cuts does not include it. Plain words 294 (gate count 294). The readability check warns on one sentence of 28 words (line 21, the ADR-105 bullet), which the supplied replacement text produced; left as supplied.
- PR B Task 5 (B3a), group 5c, fix round 1, ADR-041 (commit 8c074f4e): the Sprint 125 note's claims are attributed and "standing" and "reach" are no longer used; ADR-095, itself only Accepted, "would" make a community's listing switch, minimum personal trust score and allowed kinds decide its own provider list, with an unknown score counting as 0 (`ADR-095:49-50,60-76`) (I4); the undated "directory would stay open to browse" is cut because ADR-073 (2026-06-10) predates ADR-095 (2026-08-17) (I5); ADR-082's exception reads "opted-in public provider ratings" (`ADR-082:53`) (I3). Plain words 290 by `wc -w`, gate count 291. Readability warns on one sentence of 26 words (line 25), produced by the supplied text; left as supplied.
- PR B Task 5 (B3a), group 5c, fix round 1, ADR-042 (commit 8c074f4e): the Sprint 139 amendment is written as having no status of its own and as having "decided" what would change (I1, rules 20 and 11); a provider's cancelled match "would" lower the completion rate under the amendment; "built from three parts", "So completion counts for 30 percent", the original-denominator sentence and "freshness bound" are cut from the plain words; new line for ADR-105 (platform admin only for the recalculate-all job, `ADR-105:15,37,60,75`) and ADR-102 (open to any community's admin, `ADR-102:19,78`) (I2); ADR-082 line reads "opted-in public provider ratings" (I3); the ADR-095 line cites its review note, `ADR-095:35-39`, not its table (M1); the Simulation bullet "Simulation submits provider reviews after the requester marks a match done (`complete-match-workflow.ts`)" is restored verbatim after the triggers' "Both paths share" line (M6). The other three cut Sprint 28 bullets repeat the triggers and the single-source line. Plain words 294 (gate count 294). Readability warns on one sentence of 30 words (line 16, the amendment sentence), produced by the supplied text; left as supplied. The earlier group 5c note "readability: clean x3" holds for commit 63553a30 only; at 8c074f4e it is three warn-only findings (above).
- PR B Task 5 (B3a), group 5c, fix round 2, ADR-032 (commit 81a0368c): the 28-word ADR-105 sentence is split in two, keeping its words (N1). Plain words 294 (gate count 294). Readability: no findings.
- PR B Task 5 (B3a), group 5c, fix round 2, ADR-041 (commit 81a0368c): the 26-word ADR-095 sentence is split in two, keeping its words (N1). Plain words 292 by `wc -w`, gate count 293. Readability: no findings.
- PR B Task 5 (B3a), group 5c, fix round 2, ADR-042 (commit 81a0368c): the 30-word amendment sentence is split in two (N1); "So completion weighs 30 percent." restored as its own sentence (N3); "recalculate all scores on demand", because the nightly refresh also recomputes every score and ADR-105 gates only the manual route (`ADR-105:75`) (N2). This note corrects the round-1 note for ADR-042 (N4): no Sprint 28 bullet is cut. The simulation bullet is back, verbatim and without a trailing period, as the last bullet under "Implementation notes (Sprint 28)" and removed from the triggers paragraph where round 1 had put it; the single-source bullet was kept as written; the two function bullets were folded into one line (`ADR-042:121-122`; pointer corrected at batch end). Plain words 297 (gate count 297). Readability: no findings.
- PR B Task 5 (B3a), batch end (controller, at 83c76eed): trim audit none missing for all 12; readability clean for 11, with ADR-048:17 warn-only at 26 words (deferred); format-gate plain-word counts 278 to 297; CONVERTED has 64 entries; landing format gate and doc-links (128) and root drift, trim-audit and license gates exit 0. The R10 verdict cells above are final. Deferred Minors are listed in the handoff (*Rulings and lessons*, B3a).
- PR B Task 5 (B3a), non-author (Codex) review at `1eb71528`, which also covered the B2 fixes: no Critical. The four
  Important B2 findings are resolved in `16f1e774` with no new regression; the *Batch B3a* IDEAS entries and the
  updated ADR-032 entry match their evidence; no new broken links. Verdicts: Pass for 019, 034, 050, 062, 106, 022,
  032, 041 and 042; 048 Pass with a readability Minor; 021 and 031 changes required. Two Important findings, each
  verified against the records with `review-response` and fixed inline by the controller in `8811dffb`:
  (1) ADR-021: "ADR-077 and ADR-085 decided paths are built platform-wide from current connections between active
  members" was wider than ADR-085, which walks live edges for exchange paths only and keeps the shared-community and
  invitation-chain fallbacks (`ADR-085:90-94`). Now: ADR-077 decided paths are platform-wide; ADR-085 builds exchange
  paths from current connections between active members, and shared-community and invitation paths stay (ADR-022's
  wording, `ADR-022:25`). (2) ADR-031 said ADR-082 hid the composite score, not that requester trust left the ranking.
  The record's own amendment notice says ADR-082 removed it (`ADR-031:9-13`), and the code pins its weight and score
  to 0 (`services/request-service/src/routes/requests.ts:127,151,736`). ADR-031's own four signals never included
  it (`ADR-031:116-121`), so ADR-048's bullet now comes first ("seven signals at first") and ADR-082's says "the
  requester's trust score no longer ranks requests, leaving six". Deferred Minors, as the reviewer ruled. Fixed now:
  ADR-031's "trust network" is replaced by its definition, "people linked beyond them", because no other sentence in
  the section uses the term; ADR-031's no-path score reads "10 or 20 out of 100"; ADR-048:17 "The new ones are"
  became "New ones are" (readability now clean). Left: ADR-022's moving-help example, ADR-031's "admin boost"
  wording, ADR-031 decision 6's skill-demand bonus. To stay under the cap, ADR-031 also cut the "members would see
  requests ranked by those signals" clause (repeats the opening sentence), "Why it matters" became "Why", "in the
  backend only" became "backend-only", and the weights definition became "weight each signal (how much it counts)".
  `8811dffb` also cut "the record says" from the why; rule 29 forbids that in an Accepted record, so `8f69c015`
  restored it. Same-defect search over every plain section: ADR-022, ADR-031's ADR-085 line, ADR-034 and ADR-048
  already limit live edges to exchange paths. ADR-077:15 and ADR-084:20 say "paths" where the record's subject is the
  chain of past help (`ADR-084:12,52`), so they stay. No other plain section names ADR-048's seven signals. After the
  fix: trim audit none missing ×3, readability clean ×3, gate counts 295, 300 (the cap) and 294 (`wc -w` 292, 296,
  293), format gate + doc-links 128 passed, drift + trim-audit + license gate 98 passed.
- PR B Task 6 (B3b), group 6a: ADR-053 (Accepted; conditional wording throughout). Nothing cut from the builders part
  (all six principles, the four-group priority order, the +0.3 boost, 48 hours, "Community Pick", 1–2 hops, empty-state
  rules and consequences kept); only the `---` rules stay as before. Plain words call the four ranked groups "priority
  bands" (the term ADR-031 and ADR-048 use). Later records named, each with what it changed or left alone:
  ADR-066 (`ADR-066:44-49`, orders Dashboard Home by action; renamed critical to urgent, `ADR-066:52`; does not cite
  this record), ADR-068 (`ADR-068:34,40-42`, community Home shows the feed), ADR-079 (`ADR-079:99-101,128-129`, retired
  the standalone request feed page it says breaks these principles), ADR-099 (`ADR-099:82-83,187`, directed requests
  out of browse surfaces and boosts), ADR-102 and ADR-105 (`ADR-105:84-86`, boost stays a community-admin action scoped
  to the request's own communities), ADR-085 (`ADR-085:90-94`, exchange paths only; other paths stay), ADR-082
  (`ADR-082:100`, feed ranking still uses connection strength internally; exact numbers owner-only). ADR-048 and
  ADR-031 are earlier, so not named as later. The context's "community Browse feed" and "dashboard Active tab" are
  dated to 2026-05-25 without saying whether the Active tab still exists. Readability clean. Gate 287 (`wc -w` 285).
  Subject searches: `grep -il "community pick\|admin boost\|48 hours"`, `grep -il urgency`,
  `grep -il "infinite scroll\|engagement\|social proof\|trending"` over `docs/adr`; `git grep -n "ADR-053"`.
- PR B Task 6 (B3b), group 6a: ADR-066 (Implemented). Cut only the sentence that a clean rebuild purged a stale guard
  string from `dist/` (build narrative); kept the union, priorities, urgency scale and mappings, status lifecycle, match
  score, verify-lock (request reopens), all four constraints with the decay formula and both struck-through Sprint 86
  items. Dead link fixed (ruling R-5): `ADR-031-feed-scoring.md` became `ADR-031-unified-trust-scored-feed.md`, link text
  and "(where present)" unchanged; fixture entry removed (39 to 38). Later records named: ADR-067 (closes the seam,
  `ADR-067:10`), ADR-068 (`ADR-068:34`), ADR-071 (removed the feed service; this record already said request-service),
  ADR-072 (`ADR-072:95-101,108-109`, decisions list gains counterparty and community; rating after full completion),
  ADR-079 (`ADR-079:99-101`), ADR-099 (`ADR-099:82-83`), ADR-082 (`ADR-082:100`), ADR-069 (`ADR-069:30`, cites the
  forgetting promise; adds erasing words, feed untouched), ADR-085 (decay rule unchanged; it supplements the decay
  tiers, `ADR-085:83`), ADR-053 (earlier-dated, Accepted; does not cite this record). ADR-056 (2026-05-26) is earlier
  and set the half-life rule the record reads, so it is not named. Readability clean. Gate 288 (`wc -w` 287). Subject
  searches: `grep -il "feed_weight_prior_interaction\|trust_edges_live"`, `grep -il urgency`,
  `grep -il "payload_type\|payload subtype"` over `docs/adr`; `git grep -n "ADR-066"`.
- PR B Task 6 (B3b), group 6a: ADR-067 (Implemented; no migration). Nothing cut. Kept both jobs, the mixed-vocabulary
  category explanation, the exact alias map, "everything else returns undefined", the single-place rule, both views and
  both deferred items. Plain words name fields in words, no code. Later records: ADR-068 (`ADR-068:86` cites it,
  changes nothing), ADR-072 (`ADR-072:86-93`, a separate task-similarity key from the same category; leaves this alone).
  ADR-030 and ADR-032 are earlier, not later. ADR-066 (one day earlier) is named as the record that raised the seam.
  Readability clean. Gate 249 (`wc -w` 248). Subject searches: `grep -il "payload_type\|payload subtype\|categoryToPayloadType"`
  over `docs/adr`; `git grep -n "ADR-067"`.
- PR B Task 6 (B3b), group 6a: ADR-033 (Proposed; proposal wording throughout). Nothing cut: four phases, the Phase 3
  table, every Phase 4 field and action type, three alternatives (A and B deferred, C rejected), four open questions,
  consequences, and the proposed SQL and types are all kept. Status mismatch (logged, never fixed, precedent R-18):
  `infrastructure/postgres/migrations/016-match-fulfillment.sql:2` says "ADR-033 Phase 1" and adds the Phase 2 scheduled
  time column plus a travel-time column; ADR-101 (`ADR-101:45`) records the cleanup service writing match reminder
  events. The plain words follow the Status and say only what ADR-101 records. Later records: ADR-066 (`ADR-066:57`)
  and ADR-072 (`ADR-072:95-101`) describe what follows a match and do not cite or change the proposal; ADR-101 does
  not mention it; ADR-105 (platform admin edits the shared request-type list; the proposal does not say which admin
  defines workflows). ADR-032 is named only through "extending ADR-032" and ADR-007 is not named (ADR-032's own plain words say it
  "would add workflow steps"). ADR-030 is not named (`ADR-030:447` mislabel already in `docs/IDEAS.md`). Readability
  clean. Gate 242 (`wc -w` 245). Subject searches: `grep -il "scheduled_at\|match_reminder\|day-of\|fulfillment"`,
  `grep -il "workflow step\|WorkflowStep\|loan_period"` over `docs/adr`; `git grep -n "ADR-033"`.
- PR B Task 6 (B3b), group 6a, fix round 1, ADR-053 (commit 1f222589): ADR-066's bullet no longer puts activity and story cards on Dashboard Home (they are in the community view, `ADR-066:59`). Principle 1 stays on the browse feed and keeps "by default" for infinite scroll. The ranking factors are named and trust distance defined; "the strength of connections" follows `ADR-082:100`. Present tense, "drift" and "community admin action" corrected; the dating of the Browse feed and Active tab moved to the first paragraph; a missing blank line added. Gate 292.
- PR B Task 6 (B3b), group 6a, fix round 1, ADR-066 (commit 1f222589): the ADR-053 bullet deleted (earlier-dated, not a later record). "Modelling seam", bond (with ADR-048's four inputs), match reasons and the forgetting promise are defined or reworded. ADR-082's bullet now says requester trust left the ranking and is no longer a weight communities set. Later records grouped under "all Implemented"; "one list" became "one list format"; "replies you owe" became "decisions you owe". Readability: one 28-word sentence (line 24) left, warn-only. Gate 294.
- PR B Task 6 (B3b), group 6a, fix round 1, ADR-067 (commit 1f222589): ADR-072's similarity key now drawn from the request's own details (kind of service or item), else the category (`ADR-072:89-92`). "No database change was needed" became "The record avoids any database change". Readability: one 37-word sentence (line 21) left, warn-only. Gate 264.
- PR B Task 6 (B3b), group 6a, fix round 1, ADR-033 (commit 1f222589): Status sentence reworded; "two-phase completion" defined; ADR-101 line now says it does not mention or change the proposal. Gate 244.
- PR B Task 6 (B3b), group 6a, fix round 1, ledger: the ADR-033 note now says ADR-032 is named only through "extending ADR-032" and ADR-007 is not named. ADR-102 in ADR-033 deferred (M11).
- PR B Task 6 (B3b), group 6a, fix round 2, ADR-053 (commit 6efaeb10): the trust-distance definition is in conditional wording (it would favor nearer people but hide no request); "The browse feed" became "The Browse feed". Gate 292, readability clean.
- PR B Task 6 (B3b), group 6a, fix round 2, ADR-066 (commit 6efaeb10): the ADR-067 bullet no longer says cards show every request's details (only listed categories do); the 28-word sentence at line 24 split. Gate 295, readability clean.
- PR B Task 6 (B3b), group 6a, fix round 2, ADR-067 (commit 6efaeb10): the 37-word sentence at line 21 split. Gate 267, readability clean.
- PR B Task 6 (B3b), group 6a, fix round 2, ledger: the fix round 1 ADR-053 note's pointer `ADR-066:36` corrected to `ADR-066:59`.
- PR B Task 6 (B3b), group 6b: ADR-051 (commit 92c371d0) kept whole (nothing cut; Context, three decisions, Rationale and Consequences intact). Plain words describe Implemented; name ADR-072 (builds on the scoring, `ADR-072:131`, `:78-84`; addendum says pool admission unchanged `:124`, does not mention the tiers), ADR-099 (dibs cannot act on directed asks, `ADR-099:187`), ADR-082 (does not mention dibs) and ADR-096 (Accepted; stored default 0, `ADR-095:80-85`; does not mention dibs). The 50 fallback is attributed to the record. ADR-054's plan to deprecate the connections table (`ADR-054:87`) was checked: no later record deprecates it, so nothing is said. Gate 289, readability clean.
- PR B Task 6 (B3b), group 6b: ADR-072 (commit 92c371d0) got only the demotion; no text cut (the record is a contract and its addendum). `### 2.` keeps its number and text (CONTEXT.md:3397 cites ADR-072 section 2). Plain words describe Implemented, name ADR-073 (Accepted, `ADR-073:86`, changes no rule), ADR-099 (`ADR-099:187-189`), ADR-082 (no mention of dibs; context is a count, not a score) and ADR-066 (earlier, as the decisions list). The "(community)" wording of the addendum's exchange edge is in the builders part untouched. Gate 282, readability clean. [Corrected at batch end: fix round 1 (`280fe185`) removed the relationship-context clause, which concerned ADR-084's contract (`ADR-099:188-189`), not dibs; ADR-099 is now cited for dibs only (`ADR-099:187-188`). The ADR-082 line now says the history is your past exchanges with that person, not a score, and no longer calls it a count. The ADR-066 sentence was dropped and ADR-085 added.]
- PR B Task 6 (B3b), group 6b: ADR-073 (commit 92c371d0) got only the demotion (Context, F1-F3, Consequences, both alternatives, Related kept). Plain words describe Accepted in conditional wording, attribute "this sprint ships the provider home"; name ADR-095 (`ADR-095:46-54` would require sign-in, `:59-72` separate list), ADR-072, ADR-102 (live join unchanged) and ADR-092 (`ADR-092:86-88`, records the public directory, changes nothing). Gate 278, readability clean.
- PR B Task 6 (B3b), group 6b: ADR-095 (commit 92c371d0) lost only the SQL block, replaced by a words-and-defaults line plus the migration path `infrastructure/postgres/migrations/022-provider-profiles.sql` (exists). Everything else kept (five-route table, review note, three decisions, resolved Sprint 126 note, consequences). Plain words describe Accepted in conditional wording, use ADR-041's three setting names, say "the record's review note adds two reputation routes" (Decision 1 says three routes while the table lists five; not resolved), name ADR-096 and ADR-102. Status mismatch (logged, not fixed): the Sprint 125 handoff archive says shipped in v11.45.0 and ADR-041's header note states the changes as done, while ADR-095 is Accepted. Gate 284, readability clean.
- PR B Task 6 (B3b), group 6b, fix round 1, ADR-051 (commit 280fe185): the hardcoded 50 and the real-score fix are limited to neighbour candidates; the 15 versus 10 sentence deleted (builders part keeps the weights); ADR-072 line states the similar-task weighting without numbers; ADR-085 line added (does not name dibs); ADR-096 line says this record's 50 stands. Gate 294, readability clean.
- PR B Task 6 (B3b), group 6b, fix round 1, ADR-072 (commit 280fe185): "The record says it was designed for service providers"; the status-less Sprint 93 addendum in conditional wording; "similar completed task"; ADR-099 clause about relationship context removed; ADR-073 date dropped; ADR-085 line added; history described as past exchanges with that person; closing ADR-066 sentence removed. Gate 291, readability clean.
- PR B Task 6 (B3b), group 6b, fix round 1, ADR-073 (commit 280fe185): the ADR-072 bullet deleted (earlier-dated, not a later record); ADR-092 line says ADR-082's exception for public provider ratings allowed the public directory; F1 in conditional wording naming the token's community list; the full redesign is the maintainer's notes' wish. Gate 274, readability clean.
- PR B Task 6 (B3b), group 6b, fix round 1, ADR-095 (commit 280fe185): first bullet says it narrows ADR-041's "publicly visible" directory without replacing that record (link moved there); the list is of current members; conditional wording; reputation routes "would also need sign-in" per the review note; "What it means for you" shortened; ADR-096 line's zero-rows sentence cut (stays in the builders part's resolved note). Gate 277, readability clean.
- PR B Task 6 (B3b), group 6c: ADR-068 (commit b7582ef4) lost one clause of Context narrative (Sprint 88 summary, no decision); all five decisions with numbers and bold labels, the tab table, the BrowseTab split, the full alias map, the pulse decision, every consequence and Related kept. Plain words describe Implemented. Later records named, each with its line: ADR-102 (`ADR-102:52`: access decisions read live membership, not the claim; it does not name the pulse, so the plain words say only that; `ADR-068:79-80` gates the pulse on the claim), ADR-099 (`ADR-099:191-192`, pulse counts and named helpers exclude directed asks), ADR-082 (`ADR-082:206-208`, People tab per-member score pill gone), ADR-081 (`ADR-081:110-111`, community graph tab moved to the shared view), ADR-083 (Accepted, conditional), ADR-078 (Accepted, `ADR-078:10-16`), ADR-079 (`ADR-079:99,130-131`, reference implementation and "light Community polish"; tabs stay). Not named: ADR-106 (`ADR-106:36` hero shows "N neighbours - room for M more"; it does not mention the 150 line, so nothing said), ADR-105 (`ADR-105:98,113` removes the two Schema Manager links but does not say where they sit; ADR-068 never lists them under Stewardship, so the lead is unsupported), ADR-085 (any screen claiming a connection must use the network picture's connections; ADR-068's pulse counts exchanges and How we're connected is the network picture, so nothing to say), ADR-050 (earlier-dated, cites this record), ADR-018 (earlier). Subject searches: `git grep -n "ADR-068" docs/adr`; `grep -il "pulse\|Stewardship\|How we're connected\|four-tab\|community Home\|TrustGraphTab" docs/adr/ADR-*.md`; `grep -n -i "capacity\|150\|Dunbar" ADR-106 ADR-062 ADR-050 ADR-018`. Gate 286 (`wc -w` 285). Readability clean. Status matches `docs/adr/README.md:128`.
- PR B Task 6 (B3b), group 6c: ADR-079 (commit b7582ef4) lost two restatements (the "facelift is finishing the system" sentence tail, the "held in reserve" clause in a positive consequence). Everything else kept: decision and A-plus choice, the three directions with their rationale, audit numbers, principles P1-P8, every token, the whole Sprint 121 section, implementation notes, consequences, Related. Plain words describe Implemented and credit Sprint 121 with the storage change (colors stored, not the look). Later records: ADR-107 (Accepted, `ADR-107:42-46,56-58`, contrast 4.5:1 for in-app text and blocking contrast gates, conditional wording, does not name this record), ADR-081 (Implemented, `ADR-081:224`, network explorer must adopt the warm look; changes nothing here). Left out: ADR-075 (`ADR-075:42,105` says the live Tailwind and Fraunces system is the visual source for the relaunch but never names ADR-079, so the controller's lead is unsupported), ADR-070, ADR-068, ADR-053, ADR-020 (all earlier). Subject searches: `git grep -n "ADR-079" docs/adr`; `grep -l -i "design system\|--measure\|Tailwind\|kq-card\|Fraunces\|warm shell\|contrast\|karmyq-shell\|ThemeContext\|ThemeProvider\|EmptyState\|caught up" docs/adr/ADR-*.md`. Gate 251 (`wc -w` 251). Readability: one 28-word sentence split, then clean. Status matches `docs/adr/README.md:138`.
- PR B Task 6 (B3b), group 6c: ADR-052 (commit b7582ef4) trimmed nothing (every change is a hardening rule; categories A01-A09 as written, eight routes, CORS defaults, refresh endpoint, replay rule, migration path all kept). Plain words describe Implemented, spell out acronyms, say "the record says" for the one-time sign-out. Later records: ADR-064 (`ADR-064:69-75`, 1-hour lifetime kept, shorter declined), ADR-082 (`ADR-082:87-91`, another member's numbers not sent, leaderboard retired), ADR-076 (Accepted, `ADR-076:61-62`, adds karmyq.org to the auth service allowlist, conditional), ADR-060 and ADR-061 (Implemented, `ADR-060:200`, `ADR-061:113`, Related only; they change none of these rules). Left out: ADR-102 (its four service modules do not include the cleanup service, so no claim about the cleanup admin check), ADR-105 (no cleanup mention), ADR-098 (Proposed; trusted proxies and rate-limit keys, changes nothing here), ADR-059. Subject searches: `git grep -n "ADR-052" docs/adr`; `grep -n -i "refresh token\|refresh_tokens\|helmet\|localStorage\|batchHardDelete\|OWASP" docs/adr/ADR-*.md`; `grep -n -i cleanup ADR-102 ADR-105 ADR-064 ADR-098 ADR-059 ADR-060 ADR-061`. Gate 287 (`wc -w` 293, list markers). Readability clean. Status matches `docs/adr/README.md:112`. Migration `infrastructure/postgres/migrations/20260510-refresh-tokens.sql` exists (kept as the record's own path).
- PR B Task 6 (B3b), group 6c, fix round 1, ADR-068 (commit 78bf7769): ADR-082's bullet now credits its Sprint 130 note, not its decision, for removing the People tab's per-member score (`ADR-082:197-208`) and says the decision stops sending another member's numbers; ADR-079's bullet says "It does not mention the tabs" (`ADR-079:115` says only "a light Community polish"); "deliberately" restored in Context (`f32086f3` ADR-068:12). This corrects the original 6c note: Context's first sentence was reworded (not just one clause cut) and "deliberately" had been lost. Gate 295, readability clean, audit none missing.
- PR B Task 6 (B3b), group 6c, fix round 1, ADR-079 (commit 78bf7769): "request feed and request pages" (the "Request feed + detail" cluster, `ADR-079:38`); Direction B "was designed as switched-off hooks" and the record deferred them because nothing used them (`ADR-079:57,89,139`); status stated as the record's ("The record parks", "The record defers", "The record says Sprint 121 changed..."). Gate 264, readability clean, audit none missing.
- PR B Task 6 (B3b), group 6c, fix round 1, ADR-052 (commit 78bf7769): "table name", "A separate refresh token" (no lifetime stated), "Failed sign-in and sign-up logs", "the sign-in service's approved sites"; ADR-082 line adds the community trust total rule (current members only, at least five members, `ADR-082:89`); the ADR-060/061 line became an ADR-102 line (cleanup admin check reads the membership table, `ADR-052:45`; ADR-102's module list omits cleanup-service, `ADR-102:67`). ADR-060/061 dropped (related only, change no rule). Room made by cutting the concurrent-401 sentence (kept in builders, `ADR-052:63`) and by three rewordings: "every weakness a security review found", "The fixes fall into six groups:" and "at the layer where" to "where" (the last three added at batch end, from the re-review's Minor 2). Gate 293, readability clean, audit none missing.
- PR B Task 6 (B3b), group 6b, re-review phrases (commit 7068d191, controller, exact pairs): ADR-095 "This record's
  review note says two reputation routes would also need sign-in" (the re-review's N1: "Per its review note" read as
  ADR-041's note); ADR-051 "so the missing-score 50 stands" (its optional polish). Gate 278 and 294, readability
  clean, audit none missing. Not re-reviewed by R10; the Codex review checks them.
- PR B Task 6 (B3b), R10 summary. Three topical groups (ruling R-26): 6a the feed and request vocabulary (053, 066,
  067, 033); 6b dibs and providers (051, 072, 073, 095); 6c community page, design system and security (068, 079,
  052). Sonnet implementers; opus R10 reviews and opus scoped re-reviews. Every fix was a controller-written exact
  pair, gate-counted before the implementer applied it and checked byte for byte afterwards (ruling R-27). 6a: 8
  Important, 11 Minors raised, two rounds. 6b: 9 Important, 7 Minors raised plus the maintainer's ADR-041 point, one
  round, then two phrases. 6c: 6 Important, 4 Minors raised, one round. All three reviewers found the builders trims
  faithful; every finding was in the plain words. Two Important findings came from the controller's own brief leads
  (6b I4, ADR-099's relationship context; 6c I1, ADR-079's Direction B "built"), and four more leads were
  unsupported, which the implementers caught and left out (6b: ADR-072 replacing the subtitle; 6c: ADR-105's Schema
  Manager links, ADR-075 naming ADR-079, ADR-102 naming the pulse or the cleanup service). ADR-066's dead link to
  ADR-031 is fixed (fixture 39 to 38). Deferred Minors are listed in the handoff (*Rulings and lessons*, B3b).
- PR B Task 6 (B3b), batch end (controller, at 7068d191): trim audit none missing for all 11; readability clean for
  all 11; format-gate plain-word counts 244 to 295 (`wc -w` 247 to 299); `CONVERTED` has 75 entries; dead-link
  fixture 38; landing format gate and doc-links (139) and root drift, trim-audit and license gates (98) exit 0. The
  R10 verdict cells above are final.
- PR B Task 6 (B3b), non-author (Codex) review at `30d3613e`, which also covered the B3a fixes. It found no Critical
  or Important issue. It approved `8811dffb`, `8f69c015` and the two `7068d191` phrases (ADR-095's review-note
  attribution, ADR-051's "missing-score 50"). It found the *Batch B3b* IDEAS claims supported, ADR-072's section 2
  kept and ADR-066's corrected link resolving. Verdicts: Approved for 033, 067, 073, 079 and 095; faithful with Minors
  for 051, 052, 053, 066, 068 and 072. The controller verified every finding with `review-response` and made the
  fixes inline in `9a295076`.
  - **New Minor.** Five plain sections said ADR-099 excludes "asks sent to one person": ADR-051:21, ADR-053:21,
    ADR-066:23, ADR-068:19 and ADR-072:22. ADR-099 targets a user or a community (`ADR-099:74`) and keeps every
    directed request off browse surfaces (`ADR-099:82`); its own plain words say "a person or a community"
    (`ADR-099:9`). All five now say "private asks to borrow listed items". Same-defect search
    (`git grep -n "ADR-099" docs/adr`): ADR-022:27 already says "a borrow ask aimed at one item's owner", and no
    other plain section names the exclusion.
  - **Deferred Minors fixed now**, as the reviewer ruled:
    - 6b M1: ADR-051's ADR-072 line now says ADR-072 separates neighbour and provider wording and checks
      (`ADR-072:61-65`).
    - 6c M5: ADR-068's Home ends with "the community feed" (`ADR-068:54`, `ADR-066:127-131`).
    - 6c M6: ADR-052 says "All 10 services then in place" (`ADR-052:56`; `ADR-071:9` records 11 by Sprint 91).
    - 6c M7: ADR-052's "why" now says the fixes protect accounts and personal data. Its opening keeps the
      prior-audit fact: "Karmyq's first security review" (`ADR-052:35`).
    - ADR-052 now says "The record calls this acceptable for a demo platform" (`ADR-052:64`) and "The cleanup
      service's" (`ADR-052:44`).
  - **Deferred Minors left:**
    - 6a M11: ADR-033's Phase 4 names no gate, so naming ADR-102 would invent one.
    - 6b M3: ADR-051:11 already separates a direct exchange connection from shared membership, and the record's own
      gloss is ambiguous.
    - 6c M9: both "What it means for you" passages address app users, with no contributor or operator action.
    - ADR-068's Sprint 130 note: `ADR-082:199,208` record the finished client removals.
  - **Room under the cap.** To fit ADR-051 under the cap, its ADR-072 line drops "also". Its ADR-085 line now reads
    "any screen saying two people are connected must use the network picture's current connections": the same
    claim in 3 fewer words.
  - **After the fix:**
    - trim audit: none missing ×6;
    - readability: clean ×6;
    - gate counts 299, 297, 293, 296, 292 and 292 for 051, 052, 053, 066, 068 and 072 (`wc -w` 301, 303, 291,
      296, 291 and 293; the cap applies to the gate count);
    - format gate + doc-links: 139 passed; drift + trim-audit + license gate: 98 passed;
    - concept JSON regenerated (`concepts.json` changes only ADR-052's description).
- PR B Task 7 (B4a), group 7a: ADR-028 (Accepted; plain words use Accepted wording throughout). No trim: only
  headings demoted. The four decisions, Problems Encountered, every consequence, the checklist, Lessons Learned and
  the Dockerfile samples are verbatim (ruling R-29: `node:18-alpine` stays). Plain words name ADR-090 (made Node 24 the
  base image of every Dockerfile; a blocking test fails a new service that copies the Node 18 samples; the record's
  samples left as written, `ADR-090:43-59,148-151`) and ADR-089 (added a source-pointing `typesVersions` map for type
  resolution; Node still resolves the runtime through `exports`, `ADR-089:54-70`). ADR-089 does not cite ADR-028.
  ADR-061 (`.npmrc` `ignore-scripts=true`, `ADR-061:17-21`) not named: its text does not say it changes the
  `npm install` steps. No later record touches decision 4 (geocoding as a JavaScript-only service): ADR-080, ADR-098
  and ADR-052 mention geocoding for other subjects. Fix round 1 (28e47bca) defined terms in the plain words and
  tightened claims. Fix round 2 (6b0f7e91) defined TypeScript. Gate 260, wc 262; readability clean.
- PR B Task 7 (B4a), group 7a: ADR-029 (Implemented; contributor-facing plain words). Trim: the file-by-file File
  Changes list and Added Scripts note folded into one paragraph (no behavior dropped); the `---` rules removed; every
  Core Tenants item (heading spelled "Core Tenants"), the rationale, consequences, three alternatives, Related
  Decisions, References (including the dead `CLAUDE.md` GitHub link, R-30; fixture stays at 38), Notes and the three
  Implementation History entries kept. Plain words name ADR-088 (amends, does not supersede; tiers, promotion and
  push rules stand, `ADR-088:101-103`), the record's own 2026-11-09 history entry, and ADR-061 (hooks no longer
  install automatically; `ADR-061:21-24`; the hook's behavior unchanged; ADR-029 says nothing about installation).
  ADR-091:72 (root `tests/tdd/` never promoted) changes nothing: ADR-029 never says the root tier is promoted, so not
  named. ADR-104 and ADR-107 list it as related only. Status mismatch: Status line says Implemented,
  `docs/adr/README.md:79` says Accepted (not fixed). Fix round 1 (28e47bca) stated ADR-088's change at full
  width (two open gaps) and restored the emergency exception. Fix round 2 (6b0f7e91) widened "edited tests" to
  "changed tests" (rule 38; ADR-088 says "edited or deleted"). Gate 290, wc 293; readability clean.
- PR B Task 7 (B4a), group 7a: ADR-089 (Implemented; contributor-facing plain words). Trim: headings only
  (the two Implementation bullets were reworded in the first commit, dropping the gate's roster check; restored
  verbatim in fix round 1, 28e47bca);
  context, mis-diagnosis lesson, decision, source-not-dist section, rejected-alternatives table and all consequences
  kept. Plain words name ADR-091 (cites ADR-089 only as prose written before CI had run, `ADR-091:76`; changes nothing
  in the decision; ADR-089's own text says its first version pointed at `dist` and CI rejected it,
  `ADR-089:75-78`). Subject search (`typesVersions`, `ts-jest`, `moduleResolution`, `node10`, `exports map`) found
  only ADR-059:65, which is earlier (2026-05-30) and records the pin ADR-089 removed. Gate 250, wc 250; readability
  clean.
- PR B Task 7 (B4a), group 7a: ADR-090 (Implemented; written for anyone, says who is affected). Trim: headings
  only (the three example package names in Context were dropped in the first commit and restored in fix round 1,
  28e47bca); everything else kept (four decisions, both "Why" sections,
  consequences, gate limitations, four alternatives, "Not decided here"). Plain words name ADR-059 (mentions Node 24
  at `ADR-059:64,436,600`, floor unchanged), ADR-097 (lists it as related only, `ADR-097:7`) and ADR-028 (samples left
  as written). Subject search (`runtime floor`, `engines`, `engine-strict`, `EBADENGINE`, `NODE_VERSION`, `Node 2x`)
  found nothing else. Fix round 1 narrowed the gate description and the Node 18/20 image claim. Fix round 2 (6b0f7e91) described the lockfile at the record's width. Gate 288, wc 288; readability clean.
- PR B Task 7 (B4a), group 7b: ADR-009 (Accepted; plain words use Accepted wording throughout). Trim: the two
  `ALTER TABLE` lines under Database Flags became a pointer to
  `infrastructure/postgres/migrations/001_ephemeral_data_and_decay.sql` (lines 47-49 add both columns to
  `requests.help_requests`), keeping the column names, types and default. The mark-and-delete SQL (the record's own
  cleanup logic), the schedule, the six default TTLs, every consequence, all three alternatives and References are
  verbatim. Plain words name ADR-069 (Implemented, same subject, does not cite ADR-009): it says request text and
  messages were kept forever before it, erases a completed request's words and its messages after 180 days by
  default, lets each community set its windows, backs messages up with a platform-wide 180 days, deletes expired
  never-matched requests after 30 days and keeps the match and karma (`ADR-069:10-20`); it never mentions offers,
  notifications or sessions. The motto "Data fades like memory" is not quoted (ADR-069 defines fading as bond decay).
  Not named, each changing nothing ADR-009 states: ADR-070 (bonds), ADR-052 (cleanup delete allowlist), ADR-064
  (sign-in token lifetime), ADR-056 (bond sweep), ADR-071 (keeps cleanup separate), ADR-098 (Proposed; cleanup rate
  limiter), ADR-101 (cleanup events), ADR-103 (Proposed; offer listing). Status mismatch (not fixed): Status Accepted
  and `docs/adr/README.md:68` agree, but `docs/archive/testing/PHASE_2_RESULTS.md:15,164` says the TTL settings were
  implemented. Fix round 1 (41b3134f): the ADR-069 backstop is the platform-wide window, 180 days by default
  (`ADR-069:16`). Deferred: naming ADR-069's retirement of the older 30-day cleanup job (R10 Minor 4; it would put
  the plain words over the cap). Gate 288, wc 291; readability clean.
- PR B Task 7 (B4a), group 7b: ADR-030 (Accepted; plain words use Accepted wording and attribute nothing as built).
  Trim, cuts only (rule 39): the Frontend Implementation intro sentence, the `CommunityConfig` type (it mirrors the
  schema; the `RequestType` shape stays), page file paths, five display-only bullets (help text, edit mode, template
  preview, community cards, expandable details) [corrected after the Codex B4a review: four of these describe
  user-facing behavior, which rule 26 keeps, and were restored verbatim in `6312e318`; only the edit-mode bullet
  stays cut, since the editor's description keeps both modes, `ADR-030:226`], the User Workflows narrative (audit ids 1-4; each workflow's
  behavior and access rule survives in Pages, the Copy Configuration Modal and Access Control) and Files
  Modified/Created; the "39 unit tests" line under Validation Service; the `---` rules between sections. One shortened item: the API
  Integration code sample became one line naming the five calls with every parameter and default
  (`include_request_types` default `true`, `min_members` default 5). Kept verbatim: Context, Current Limitations,
  Requirements, all six numbered decisions with the full schema SQL and templates table, the Implementation section
  (all but the test count), client-side validation, Access Control,
  Future Frontend Work, every consequence, all four alternatives, the Related list with its "Future" labels, the
  Notes and the closing metadata. Plain words name ADR-037 (uses the two trust weights, drops sum-to-1,
  `ADR-037:150,162`; its "Default: 0.5" at `ADR-037:154,160` disagrees with the later `ADR-043:51` "60% depth, 40%
  breadth", so the plain words state no default change), ADR-047 (helper split and hop limit adjust from members' changes, on by default, three
  consecutive cycles, `ADR-047:41,46,52-53`), ADR-035 (fixed pool 15, community split kept, `ADR-035:48,52`), ADR-096
  (pool setting read and ignored, `ADR-096:222-223`), ADR-055 (read-only config until trust matures,
  `ADR-055:110-111`), ADR-105 (shared request-type list, community admins choose which to enable, community-owned
  types later, `ADR-105:91-92,113-114`) and ADR-102 (gates keep their scope, `ADR-102:75`). Not named: ADR-031 and
  ADR-048 (add feed-weight settings and use the request-kind setting; change none of ADR-030's numbers), ADR-038,
  ADR-040, ADR-043, ADR-095 (add or reuse settings), ADR-044 (questionnaire over the same settings; founders still
  edit), ADR-056 (bond half-life in its own table; does not mention ADR-030's setting). Status mismatch (not fixed):
  Status Accepted and `docs/adr/README.md:90` agree, but the record's own Frontend Implementation describes built
  pages and `ADR-031:52` lists Phase 1 as "Full CRUD + templates + public browsing". Fix round 1 (41b3134f): the
  ADR-055 line now states the change to ADR-030's founder-only rule: settings stay read-only, though founders hold
  full rights, until a community's trust matures; then members in roles earned through trust change them and
  founders keep no special right (`ADR-055:100,110-111,117`). The ADR-105 line says the list "still" serves all
  communities and community-owned kinds are "a separate, later feature" (`ADR-105:91-92`); the ADR-096 clause says
  it changes nothing and names the pool-size setting (`ADR-096:223`). ADR-047's three-cycle detail was dropped from
  the plain words to stay inside the cap (ADR-047's own plain words keep it; ruling R-33), and five wordings were
  shortened without changing a claim. Fix round 2 (e408441f): the ADR-047 detail was restored inline (the step
  limit adjusts only "after three consecutive agreeing rounds", `ADR-047:42,53`; addendum rule 29 never cuts such
  a qualifier), paid for by two one-word trims ("picks from it", "founders lose special rights"). Gate 295, wc 299;
  readability clean.
- PR B Task 7 (B4a), group 7b: ADR-071 (Implemented). No trim: headings demoted only; context, both endpoint lists,
  decision (router order, middleware shape, auth forwarding), every consequence, both alternatives and all three
  follow-ups verbatim. Plain words name ADR-080 (settled the geocoding follow-up, as the record's own follow-up line
  says, `ADR-071:62-63`) and say no later record changes the move: `featured_stories` appears only in ADR-071, and
  ADR-101 and ADR-102 have no feed-service wording. ADR-004, ADR-022, ADR-031 and ADR-066 describe the move but are
  dated earlier, so they are not named. Fix round 1 (41b3134f): the feed service "only showed data, with no lasting
  writes" (`ADR-071:25`), not "only read data"; the featured stories are ones "the record left unread"
  (`ADR-071:61`), not present tense; "backend services" became the plainer "server programs". Fix round 2
  (e408441f): "with no lasting writes" still overstated, since the record keeps live `PUT /feed/preferences` and
  `POST /feed/dismiss/:itemId` routes and active tables (`ADR-071:31-32,60`); the plain words now use the record's
  own label from `ADR-071:25`, "a pure read-and-view layer, with no background work of its own". Fix round 3
  (955fbafc): "layer" → "program" (rule 40); "calls" → "says" since the noun is no longer the record's word.
  Gate 262, wc 261; readability clean.
- PR B Task 7 (B4a), group 7b: ADR-080 (Implemented). No trim: headings demoted only; context, decision, every
  consequence and both alternatives verbatim. Plain words name ADR-098 (Proposed: would make the service's own
  incoming-request limiters key on the real caller, `ADR-098:92,112-118`; it never mentions outbound throttling or
  Nominatim) and say no later record changes it; ADR-081 (no direct relation, `ADR-081:225`) is not named.
  Fix round 1 (41b3134f): ADR-071 listed the service "as a candidate for removal" (`ADR-080:25`); "provider" is
  defined at first use ("another provider of address lookups"); "backend services" became "server programs".
  Gate 261, wc 260; readability clean.
- PR B Task 7 (B4a), group 7c: ADR-087 (Implemented). No trim: headings demoted only; context, all six decision
  bullets, every consequence and all five alternatives with their reasons verbatim. Plain words are for contributors
  who change the database structure or development rows, and cover every decision bullet (generated snapshot never
  edited by hand, migrations only, the seed file appended, the applied-migrations backfill, the PostgreSQL 15
  workflow validating a second fresh database, the drift guard and the kept collision checks). They name ADR-093
  (kept the federation tables partly because the snapshot is generated, `ADR-093:98`; changes nothing) and ADR-099
  (its skill vocabulary is also in `seed-data.sql`, with a parity test and a fresh-install check, `ADR-099:51-52,110`;
  leaves the process unchanged), and say no later record changes the process. Considered, not named (cap): ADR-106
  (cites "init.sql is generated" in its Related line only, `ADR-106:10-11`). Status agrees with
  `docs/adr/README.md:146`. Gate 289, wc 291; readability clean.
- PR B Task 7 (B4a), group 7c: ADR-091 (Implemented). No trim: headings demoted only. The `---` rule between the
  metadata and the old Context heading was dropped (formatting; the other separators stay). Context, both data
  tables, the reframing finding, the pattern, the decision's opening, rules 1-4 with their headings, corollaries and
  *Enforced by* lines, the regression-tier note (`ADR-091:93`), the supporting practices, the three numbered
  alternatives, every consequence including **Open**, and Related are verbatim. Plain words are for contributors
  (people or coding agents who write or review plans, specs, handoffs and records), list the four rules by number
  (rule 1 keeps "if it cannot be measured") and attribute the open question. They name ADR-104 (Implemented: the
  process-reviewer runs once per PR, before it opens, for judgment only, `ADR-104:59-63`; it sets no rule on
  non-author review or review rounds, and none of its moved CLAUDE.md sections, `ADR-104:72-77`, is Discipline 5 or
  Session Workflow) and say no other later record changes the rules (ADR-092, ADR-094, ADR-096, ADR-098 and ADR-101
  apply rule 2 without changing it). Status agrees with `docs/adr/README.md:150`. Gate 290, wc 294; readability
  clean. Fix round 1 (d6e69dd8): "six package upgrades" / "In one upgrade" became "six package-upgrade changes" /
  "In one change", since the record counts six pull requests, some covering several packages plus the Node floor
  (`ADR-091:34`). Gate 290, wc 294; readability clean. B4b group 8e review fix (f4c092d9): the 8e R10 review found
  "one gate … could never block one" wider than the record, which says the gate never gated a pull request
  (`ADR-091:58`), and the gate, ADR-060 says, worked on pushes to master (`ADR-060:142`) (rule 16; controller ruling: fixed
  in this round). It is now "could never block a pull request, a proposed change." The term is defined there at first
  use, so the ADR-104 line's repeat gloss went ("once per pull request, before it opens."). The controller's two pairs
  (`task-8e-fix1-edits.json`), applied verbatim; check-applied against 2d93020e: identical. Gate 292, wc 296, equal to
  the dry run; readability clean.
- PR B Task 7 (B4a), group 7c: ADR-092 (Implemented). No trim: headings demoted only; F1 and its notes, 2.1/2.2/2.3
  with every claim row, F2/F3, the provenance section (identity table untouched; attestation and conclusion kept),
  Observables, the Decision table (D7-D11, D13; no D12), "Why AGPL and not MIT", the durable-output section, every
  consequence, all five alternatives, the Implementation Notes, the seven UNVERIFIED claims with their searches, the
  runtime note and References are verbatim. Plain words (ruling R-28) name the license, the copyright line's place,
  the gate (sixteen statements and twenty package files, `ADR-092:184`), the manifesto promise and F1, why a
  permissive license fails that promise, what the explainer says you may do and owe (attributed to
  `docs/concepts/open-source-and-agpl.md`), F2 (ADR-041 made open registration deliberate, `ADR-092:92`), F3
  (`:96`), the 2.3 public directory with ADR-082's exception (`:103`) and D13 with "until checked" (`:152,255`).
  Later records: ADR-093 (same day; a sibling) and ADR-095 (Accepted: would require sign-in for the directory and
  give each community its own list of member providers filtered by the three settings; registering stays open,
  `ADR-095:14-15,62,83`). No later record changes the license: ADR-097 cites it in its context only
  (`ADR-097:20-21`) and ADR-094 does not mention licensing. D11 (sole authorship) is kept in the builders part and
  left out of the plain words for the cap. License gate after the ADR commit: 27 passed, exit 0. Status agrees with
  `docs/adr/README.md:151`. Gate 288, wc 289; readability clean. Fix round 1 (d6e69dd8): D13 is attributed ("The
  record lists seven unchecked claims, not to be cited either way until checked", rule 5; `ADR-092:152,255`);
  "twenty package files" became "twenty files describing the code's parts" (defined for any reader, rules 12 and
  40); the audit paragraph moved up to follow "Why it matters", so the audit story is not split; offsets "We decided
  to license Karmyq under", "and with no license file, no rights had been granted" and "a public provider directory
  without sign-in". Gate 290, wc 291; readability clean; license gate after the commit: 27 passed, exit 0.
- PR B Task 7 (B4a), group 7c: ADR-093 (Implemented). No trim: headings demoted only; context (the migration, the
  twelve tables, the keypair and flag pointers), the verified negative with its command and stated scope, the
  two-file table, why it matters, the decision's three points, every consequence, all three alternatives, the
  Implementation Notes and References are verbatim. Plain words state the search's date and scope (TypeScript code
  in the services, shared packages, web app source and mobile app), date the schema count ("When the record was
  written, the database had twelve live schemas", `ADR-093:27,120`) and name ADR-099 (Implemented, 2026-10-01: a
  new `inventory` schema, `ADR-099:61`; no federation wording) as the later record that put the count out of date;
  ADR-092 (same day) is named as the sibling. No later record changes the federation decision: `federation` appears
  elsewhere only in ADR-022, ADR-024 (Sprint 117 amendment, 2026-07-02) and ADR-038, all earlier. No licensing words
  in the plain section. Status agrees with `docs/adr/README.md:152`. Gate 287, wc 289; readability clean.
  Fix round 1 (d6e69dd8): "a pair of keys" became "a pair of security keys", and "no service uses any of it"
  became "no service puts any of it to work", since the record says "implements" (`ADR-093:36`) and the demo-reset
  list does touch the tables. Gate 290, wc 292; readability clean.
- PR B Task 7 (B4a), group 7d: ADR-094 (Implemented). No trim: headings demoted only; the context, the shared core's
  five checks and what it deliberately does not know, the note on spec-supplied date fields and entry noun, the
  audit rules (critical never exemptible; the five failing entry kinds), the Expo rules with the Jest pair and its
  reason, the fail-closed complete-output gate with the headerless exit-0 clean rule, every consequence, all five
  alternatives and the Implementation Notes are verbatim. Plain words are for anyone: they define exemption and
  registry, give both clocks, the fail-closed rule with its clean-result exception, and say members see no change
  and people who add or update packages are affected. Later records: ADR-059's Sprint 125 amendment (2026-08-17,
  Accepted: cap 7 → 30 days behind a weekly monitor, `ADR-059:218-222`) and Sprint 133 amendment (2026-10-10,
  Accepted, decided 2026-10-08: back to 7, monitor retired, `ADR-059:345-356`), each credited as a change to
  ADR-059 with "decided" wording; ADR-059's own text says seven days applies again (`ADR-059:213`). ADR-059's other
  amendments (Sprint 128 evidence handling, Sprint 132 node-forge and braces exemptions and the unwatched-package
  rule, Sprint 133-147 renewals and fixes, Sprint 134's severity-ranking validator rule) change no rule ADR-094
  states and are not named. ADR-097 (reuses the core, `ADR-097:136`) was cut for the cap. Status agrees with
  `docs/adr/README.md:153`. Gate 290, wc 291; readability clean. Fix round 1 (605779f8): "a written, time-limited
  permission" became "a written, expiring permission", since Expo entries expire on a version change and may stay
  registered indefinitely (`ADR-094:122-125`); "moved the seven-day limit" became "revisited the seven-day limit",
  neutral wording for two Accepted amendments (rules 11 and 20). Gate 290, wc 291; readability clean.
- PR B Task 7 (B4a), group 7d: ADR-097 (Implemented). No trim: headings demoted only; §3 and §4 keep their numbers
  and headings (cited at `scripts/gotcha-registry.js:110` and
  `tests/regression/sprint-127-gotcha-registry-gate.test.ts:109`); all seven numbered decisions with their reasons,
  the context (including its one licensing mention, unchanged), every consequence and the Implementation section are
  verbatim. Plain words are for contributors who learn a lasting fact about working on Karmyq, define a gotcha entry
  (a short note about a trap in the work, with its evidence) and list the seven rules by number, with the fork reason
  for rule 3 and the publishing reason for rule 7. No later record changes it: ADR-098 (Proposed), ADR-104 and
  ADR-107 cite it only in their Related lines (`ADR-098:7`, `ADR-104:9`, `ADR-107:9`); ADR-104's pre-commit script
  is a different mechanism from this record's credential hook, and ADR-104 keeps the installed git hooks as they are
  (`ADR-104:47-48`). No licensing words in the plain section; license gate after the ADR commit: 27 passed, exit 0.
  Status agrees with `docs/adr/README.md:156`. Gate 289, wc 296; readability clean. Fix round 1 (605779f8): rule 6
  now says the files are ones "every copy of the project must contain", not "in the project's history", since every
  anchor must appear in `git ls-files` (`ADR-097:155-158`) and a deleted file is in the history but fails the check;
  "a test proves it" became "a test enforces it" (the record says "Asserted by the gate", `:133`); "ask which
  entries apply" became "look up which entries apply" (one term with rule 6); "And" dropped to pay for the scope
  fix. Gate 290, wc 297; readability clean; license gate after the commit: 27 passed, exit 0.
- PR B Task 7 (B4a), group 7d: ADR-104 (Implemented). No trim: headings demoted only; the long Status line, the
  context's three costs and the no-weakening rule, decision 1's script behavior, run timing, reuse rule and all four
  "closes three holes" bullets, decision 2, decision 3's moved-section table (every section, home and edit), the
  maintainer's 2026-11-11 acceptance and the reminder hook's empty-input behavior, decision 4 with the agent-override
  facts and their check date, every consequence (including "No token saving is measured or claimed", UNVERIFIED),
  all five alternatives and the Verification list are verbatim. Plain words are for contributors, people and coding
  agents; they list the four decisions by number, using ADR-091's wording for decision 2, and attribute the
  unmeasured saving and the unchecked pointers to the record. No later record changes it: ADR-105, ADR-106 and
  ADR-107 are the only later records, and none names the check script, the review agent, the search agent or model
  routing. Status agrees with `docs/adr/README.md:80`. Gate 290, wc 294; readability clean. Fix round 1 (605779f8):
  the audience is people and coding agents "who make and review changes" (`ADR-104:34`); decision 1's last
  sentence starts "It also fails when", so it does not read as the only failure condition (`:54-58`); decision 3's
  limit now covers "the moved text or its pointers" (`:101-102`); "the judgment reviewer" became "the review agent"
  and "the main model" became "the session's model" (one term each); "never bypass it" moved to the landing-docs
  failure it belongs to (`:150-151`); "Four decisions:" was cut to pay for these (the numbered list still shows
  four). Gate 290, wc 294; readability clean.
- PR B Task 7 (B4a), non-author (Codex) review at `53f7aa31`, which also covered the B3b fixes. It found no Critical
  issue and no new Minor, and one Important issue. It approved `9a295076` (every requested B3b fix present, no new
  regression). It found the *Batch B4a* IDEAS claims matching their sources and the cited decision markers intact.
  ADR-092's provenance table, which holds email addresses, is unchanged from PRETRIM, so this batch discloses
  nothing new. Verdicts: Approved for 009, 028, 029 (the file-list fold keeps behavior), 071, 080, 087, 089, 090,
  091, 092, 093, 094, 097 and 104; changes requested for 030. The controller verified the finding with
  `review-response` and fixed it inline in `6312e318`.
  - **Important, ADR-030.** The 7b builders trim cut four bullets that describe distinct UI behavior:
    - "Help text for complex fields" (`f32086f3` line 216, under `CommunityConfigEditor`);
    - "Template preview with key settings highlighted" (line 254, Template Browser);
    - "Community cards showing config previews" and "Expandable config details" (lines 280-281, Thriving
      Communities Browser).

    No kept line states any of them: `grep -n -i -E "help text|preview|expandable|highlight"` on the file at
    `53f7aa31` returned nothing. ADR-107 decision 4 and addendum rule 26 keep behavior. The 7b note had called them
    "display-only", and the 7b R10 review accepted that label. All four are restored verbatim under their original
    component and pages (`ADR-030:234,251,276-277`). Each line matches its `f32086f3` original byte for byte
    (`grep -cxF`, 1 and 1).
  - **Kept cut, as the reviewer ruled:** "Edit mode with CommunityConfigEditor" (Admin Configuration Panel). The
    editor's description keeps "read-only and edit modes" (`ADR-030:226`).
  - **Same-defect search.** `display-only`, `cosmetic` and `UI-only` appear in no other ledger note as a reason for
    a cut. Codex's review covered all 15 B4a records.
  - **Deferred Minor left, as the reviewer ruled:** ADR-009 does not name ADR-069's retirement of the older 30-day
    cleanup job. Its summary already explains ADR-069's replacement behavior and that matches and karma are kept.
  - **After the fix:**
    - builders text only, so the plain section is unchanged at gate 295 (wc 299), dry-run with `gate-count.js`;
    - trim audit: the same 4 user-workflow ids missing, R10-approved;
    - readability: clean;
    - format gate + doc-links: 154 passed; drift + trim-audit + license gate: 98 passed;
    - concept JSON regenerated (`adr-030-community-configuration-system.json` only; `build.json` restored).
- PR B Task 8 (B4b), group 8a: ADR-001 (Accepted; plain words use Accepted wording throughout; written for
  members who type a place into a request). No trim: headings demoted only. The context (the earlier `@` trigger and
  its four problems), the decision's three patterns and four implementation bullets, every consequence, all three
  alternatives with Pros, Cons and reasons, Files Affected, the detected regex patterns, the position-tracking note
  and References are verbatim. Plain words name ADR-080 (Implemented: kept the geocoding service, in ADR-080's own
  definition; it is about the lookup and leaves the parsing alone, `ADR-080:32-35`). ADR-002 has the same date, so it
  is not a later record. Checked, not named: ADR-032 (Accepted; its Phase 3, marked TODO, plans a mobile
  `LocationField` with geocoding, `ADR-032:313-320`; a plan for mobile forms that leaves typed-text parsing alone),
  ADR-005 and ADR-007 (same date), ADR-033 (Proposed; ride "Plan Route" link, not place entry), ADR-067 (payload
  labels, not typing). Subject search (`requestParser`, `natural language`, `LocationPicker`, `@ trigger`,
  `@ symbol`, `autocomplete`, `location`, `venue`, `address`) found no record that changes how a member types a
  place. Status agrees with `docs/adr/README.md:61`. Gate 281, wc 280; readability clean. Fix round 1 (559db83c):
  the fourth problem now keeps the record's description, "is more common in tools for programmers" (rule 43), not a
  judgment; "The record also names costs, including these two." so two of four costs do not read as the whole list.
  Gate 285, wc 284; readability clean.
- PR B Task 8 (B4b), group 8a: ADR-002 (Accepted; plain words use Accepted wording throughout; written for members
  who type a place into a request). No trim: headings demoted only. The five requirements, the Nominatim
  constraints, all four tiers with timings, roles, files and the seed size, the cache flow diagram, every
  consequence (including "90%+ cache hit rate", "Currently no expiration (simple but may need TTL)" and the ~50MB
  note), all four alternatives with Pros, Cons and reasons, Files Affected, the seed data, the hit-rate metrics, the
  five-line `geocoding_cache` SQL and References are verbatim. **Title/decision mismatch (not fixed):** the title
  says "3-Tier"; the decision says "a 4-tier caching architecture" (`ADR-002:53`) and lists four
  tiers. The plain words describe the four tiers, attributed, and say the title says three. Plain words name ADR-080
  (Implemented: kept the geocoding service with three jobs, shared cache, centralized outbound throttling and
  Nominatim application identification; the frontend stays local-cache-first and uses the backend cache before any
  direct fallback, `ADR-080:32-35`). They say ADR-002 names only the cache and that ADR-080 keeps the order of
  checks. ADR-080 says the service "continues to own" those jobs (`ADR-080:33`), so the plain words say "kept", not
  "added". Checked, not named: ADR-071 (had listed the service for removal; removed nothing here), ADR-098
  (Proposed; incoming-request limiter keys, not this record's subject), ADR-004 (same date), ADR-027, ADR-028,
  ADR-052 and ADR-088 (images, builds, helmet, tests). Subject search (`IndexedDB`, `localStorage`,
  `geocoding_cache`, `geocodingCache`, `cache hit`, `3009`, `TTL`, `expir`, `seed`, `geocod`, `nominatim`) found no
  record that sets an expiry or changes the seed data or the tiers. Status agrees with `docs/adr/README.md:62`.
  Gate 290, wc 293; readability clean. Fix round 1 (559db83c): "90% or more" for the record's "90%+" (rule 6);
  "The geocoding service would keep it" (Accepted wording in the design list, rule 11); "three tiers, or layers"
  ties the title's word to the section's term (rules 15, 30). Gate 293, wc 296; readability clean.
- PR B Task 8 (B4b), group 8a: ADR-012 (Accepted; plain words use Accepted wording throughout; written for members
  who chat or get notifications). No trim: headings demoted only. Both code samples (including the SSE route that
  takes the user ID from the address), every consequence, all three alternatives with their reasons and the
  References are verbatim. Plain words describe WebSocket as a two-way live connection and Server-Sent Events as a
  one-way stream of updates from the server, and name ADR-064 (Implemented: the notification stream once trusted a
  `userId` path/query value; Sprint 81 closed that by verifying the token and rejecting any request whose token
  identity does not match, `ADR-064:33-37`; it changes how the stream decides who is listening and leaves the
  WebSocket/SSE split alone). They note that the record's own sample still shows the user ID in the address.
  Checked, not named: ADR-099 (dedupes stored notifications and stream emissions, `ADR-099:172,224`: a use, not a
  change), ADR-101 (per-consumer event queues; server-side routing, not the client transport), ADR-069 (forgets
  message text, not the transport), ADR-090 (messaging's `redis` bump), ADR-031 (a rejected WebSocket alternative),
  ADR-033 (Proposed; cites ADR-012 as related, `ADR-033:144`), ADR-004 and ADR-008 (same date). Subject search
  (`socket.io`, `websocket`, `SSE`, `EventSource`, `server-sent`, `event-stream`, `long poll`, `real-time`,
  `messaging service`, `notification service`, `chat`, `conversation`) found no record that moves chat or
  notifications off WebSocket or SSE or moves either service. Status agrees with `docs/adr/README.md:70`. Gate 289,
  wc 288; readability clean. Fix round 1 (559db83c): "token identity" (undefined, and what it must match unsaid)
  became "whose token names a different user from the one asked for" (rule 40; `ADR-064:33-37`). Gate 294, wc 293;
  readability clean.
- PR B Task 8 (B4b), group 8a: ADR-015 (Implemented; written for the people who run Karmyq's servers). No trim:
  headings demoted only. The architecture diagram stays: the component list carries every port and the Promtail and
  Prometheus arrows, but Grafana's reads from Loki and Prometheus appear only in the diagram. The context, the four
  components with roles, ports and query languages, both instrumentation samples, the access URLs, every
  consequence, all three alternatives with their reasons, the References and the Sprint 139 amendment (every
  clause) are verbatim. Plain words attribute the amendment ("An amendment dated 2026-11-09 records … It decided …",
  rule 20) and name ADR-049 (Implemented, 2026-04-06: adds the error label, a request ID on every reply, a
  five-panel error dashboard and the web app's reference number; changes none of the four tools, `ADR-049:38-50`).
  The plain words state no service count, so ADR-071 (feed-service no longer monitored, `ADR-071:63`) is not named.
  Checked, not named: ADR-060 and ADR-061 (the shared logger's CR/LF sanitizing is a deferred backlog item,
  `ADR-061:105`), ADR-024 (the simulation's own logs and metrics), ADR-004 (same date). Subject search (`grafana`,
  `loki`, `prometheus`, `promtail`, `LOG_LEVEL`, `observab`, `/metrics`, `prom-client`, `logger`, `log level`,
  `debug`) found no record that replaces or drops a component or changes the logger's levels. Status agrees with
  `docs/adr/README.md:74`. Gate 290, wc 295; readability clean. Fix round 1 (559db83c): the ADR-049 line said the
  web app shows a reference number "on system errors", wider than ADR-049, which shows it only when a system error
  reaches a web app page (`ADR-049:49-50`); it now says "shown when a system error reaches a web app page"
  (Important). "each logged error" became "each logged error reply", matching ADR-049's "every 4xx/5xx response".
  Gate 294, wc 299; readability clean.
- PR B Task 8 (B4b), group 8a: ADR-049 (Implemented; written for the people who run Karmyq's servers and for members
  who see an error). No trim: headings demoted only; context, all four numbered decisions and every consequence
  verbatim. Plain words list the four decisions by number (the two labels and the 4xx/5xx tie from the context, the
  request ID on every reply, the five panels, the request ID shown as a reference number when a system error reaches a web page), credit ADR-015 as the record
  it builds on (earlier, not a later change), and name ADR-074 (Accepted, 2026-06-11: decides the error body, which
  may carry the request ID, `ADR-074:63`; lists ADR-049 as related, `:117`; changes none of the four decisions). Its
  wording matches ADR-074's plain words ("request ID"). Checked, not named: ADR-006 (same date as ADR-015, earlier;
  `requestId` in response meta), ADR-032 (error-rate metrics for its own schema service), ADR-015's 2026-11-09
  amendment (later, but about successful-query logs; a failing query still rejects with its original error).
  Subject search (`error_type`, `X-Request-Id`, `requestId`, `request logging`, `ErrorBoundary`, `refId`,
  `dashboard`, `4xx`, `5xx`, `status code`) found no record that changes the label, the header, the dashboard or
  the error boundary. Status agrees with `docs/adr/README.md:109`. Gate 285, wc 287; readability clean. Fix round 1
  (559db83c): "We found no other later record" became "We found no later record", since the line before says ADR-074
  leaves the record alone (rule 17, Important). "each logged error" and "every error" became "each logged error
  reply" and "every error reply", the record's "every 4xx/5xx response" (`ADR-049:54`); "the reply's status number"
  became "its status number". Gate 285, wc 287; readability clean.
- PR B Task 8 (B4b), group 8b: ADR-014 (Accepted; plain words for contributors, opening as ADR-088 does, ruling
  R-37). No trim: headings demoted only; the context, the three levels with location, tool, scope, coverage list,
  benefits and timings, every command, the "Testing Before Commits" rule with both scripts and quick mode, every
  consequence, all three alternatives and the References are verbatim. Plain words use Accepted wording ("The record
  chose", "By its account", "the record requires") and name ADR-029 (Implemented, 2026-01-31: three tiers plus
  integration tests, each in its own folder, `ADR-029:11,48`, where this record kept unit tests beside the code,
  `ADR-014:94`; the push hook blocks on unit or regression failures and on integration failures only with a database,
  `ADR-029:15,85,90`; it never mentions end-to-end tests, Playwright or Maestro, confirmed by search) and ADR-104
  (Implemented, 2026-11-11: one routine check script, run once before the final commit of a task or pull request,
  `ADR-104:17,60`, in ADR-104's plain-words terms; it never names `test-all` or this record, so the plain words say it
  does not mention this record's scripts or rule and claim no change to `ADR-014:118`). Checked, not named: ADR-088
  (lists this record as related, `ADR-088:8,216`; amends ADR-029's cache, promotion and coverage mechanisms and changes nothing this record
  states), ADR-061 (`:31`, the end-to-end workflow's install made deterministic; levels unchanged), ADR-090 (`:47`,
  the end-to-end workflow's Node pin), ADR-105 (`:117`, an end-to-end spec not run in automatic checks). Subject
  search (`e2e`, `playwright`, `maestro`, `end-to-end`, `test-all`, `test-local`, `test:watch`, `before commit`,
  `full suite`, `integration test`, `tests/integration`) found nothing else. Status agrees with
  `docs/adr/README.md:73`. Gate 290, wc 295; readability clean. Fix round 1 (846a4413): the closing line "We found no
  other later record on these subjects" was disproved (ADR-088 lists this record as related; ADR-061 and ADR-090 cover
  the end-to-end workflow) and is now "We found no later record besides ADR-029 that changes it" (rules 17, 28,
  Important). "Each has its own folder, not beside the code" was wider than ADR-029 (`ADR-029:48`, every service and
  app; ADR-089 keeps a shared-package test beside the code, `ADR-089:79-81`) and now begins "In every service and
  app" (Important); "that is, save a change" became "(save a change)" for room. "through its web interface" became
  "send web requests to each service" (Minor). Gate 293, wc 298; readability clean.
- PR B Task 8 (B4b), group 8b: ADR-024 (Implemented, amended Sprint 117; written for demo visitors and the people
  who run the servers). The header blockquote stays above the plain words (ruling R-22). No trim: headings demoted,
  and the two `---` rules around the in-body Status section's "Last Updated" lines dropped (formatting only; every
  line of that section stays). The context and vision numbers, the five decision points, all three architecture
  options with Pros and Cons, the four phases, the five profiles with every weight, per-session average and time
  range, the example workflow (its 40%, 30% and 20% chances and its delays occur nowhere else), the rate-limiting
  numbers, the extensibility, monitoring and configuration sections, every consequence and mitigation, all three
  alternatives, the related decisions, the in-body Status section and the Sprint 117 amendment (every clause and all
  three rejected alternatives) are verbatim. Plain words date the original model ("When the record was written, in
  January 2026", "would keep browsing …"), credit the amendment (2026-07-02: refresh replaced by a guarded full reset
  to a 36-person, six-community baseline, ambient activity on top; dry-run by default; the five apply conditions;
  every table cleared except a short list; fails closed on drift, `ADR-024:495-506`), and attribute that the record
  does not mark its four planned phases built (rule 35). **Status mismatch, logged and not fixed:** the in-body
  Status section still says "Proposed - Awaiting completion of …", last updated 2026-01-02 (`ADR-024:476,483`),
  against the Implemented Status line and `docs/adr/README.md:76`; the plain words say "Its older status section
  still says Proposed". (README's parenthetical, "Sprint 117: hybrid deterministic baseline + guarded reset", words
  the amendment differently from the Status line; same status.) Named: ADR-062 (Implemented, 2026-05-30: the
  community-creation cap that never fired replaced by a 50-community bound, decision 6, `ADR-062:30,70-72`; an
  explicit exclusion of the end-to-end and integration fixture accounts from the actor pool, decision 5, `:66-68`,
  worded "explicitly" because the positive filter already excluded them), ADR-099 (Implemented, 2026-10-01: "Curated
  demo resets preserve the vocabulary", `ADR-099:53`; the skill vocabulary is not among the amendment's
  migration/schema/UI-catalog rows or `federation.local_instance`, `ADR-024:506`, so the lead's question is settled as
  a widening and the plain words say the short list omits it), ADR-103 (Proposed, 2026-11-10: "would" switch off
  simulated nominations and the votes that confirm them with a weight of zero, `ADR-103:85`, in its plain words'
  terms, `:18`) and, from fix round 1, ADR-055 (Implemented; its later Sprint 142 amendment, marked deployed
  2026-11-15, `ADR-055:8`, records that simulated nomination and ratification "remains disabled", `:28,51`).
  Checked, not named (uses or facts, no change to what ADR-024 states): ADR-105 (the reset clears every
  platform-admin grant, `ADR-105:101-105`; the first grant must not be a simulation persona, `:55`), ADR-093
  (`:89`, reset policy names the twelve federation tables), ADR-106 (`:75`, the reset is one transaction), ADR-098
  (Proposed; the demo runs with rate limiting off, `:222-225`; the plain words make no rate-limit claim), ADR-042
  (`:123`, the simulation submits provider reviews; an added workflow), ADR-084 (Accepted, 2026-06-30, `:87,129`:
  demo rehearsal uses the baseline), ADR-092 (`:269`, runtime checks it left unverified), ADR-095 (`:67`), ADR-099
  (`:137`, the deletion script), ADR-060 (`:53`), ADR-067 (`:48`). Subject search (`simulat`, `synthetic user`,
  `sim user`, `actor pool`, `curated`, `reset`) found nothing else. Gate 284, wc 287; readability clean. Fix round 1
  (846a4413): ADR-055's later Sprint 142 amendment, which records that simulated nominations and votes remain
  disabled, was missed; a new list line now names it ("marked deployed, records that both remain disabled";
  Important). The undefined "with a weight of zero" was dropped from the ADR-103 line (rules 12, 40; Important).
  "fixed starting point" became "repeatable starting point" (the dates move with the reset, `ADR-024:496-498`), and
  the ADR-099 line now says "the list of recognized skills, which this record's short list does not name" instead of
  "its list … omits" (Minors). Gate 294, wc 297; readability clean.
- PR B Task 8 (B4b), group 8b: ADR-023 (Accepted; written for the people who deploy and run Karmyq's servers;
  members see no change). No trim: headings demoted only; the four current-situation items with their names, paths,
  the deleted credentials file and compose variations, the problems, the requirements, all six numbered decisions
  (naming and rationale, `/opt/karmyq/{env}` and rationale, the three-tier configuration and its directory tree, the
  deployment script verbatim, the validation checklist, the documentation requirements), every consequence, all four
  alternatives with Pros, Cons and reasons, the migration path's four phases, Files Affected, the rollback and
  testing strategies, the References and the "Connection to Development Process" section are verbatim. The dead
  links to `../DEVELOPMENT_PROCESS.md` and `../DEVELOPMENT_ROADMAP.md` stay exactly as they are (R-30; fixture
  unchanged). Plain words use "would" for each of the six decisions and name ADR-028 (Accepted, 2026-01-30: lists
  this record as related, `ADR-028:227`, and decides the Docker build order, changing none of the six decisions);
  the closing line is "We found no later record that changes them" (rule 17). Checked, not named (descriptions of the
  demo host in records about other decisions, per the brief; none decides a name, folder or script for ADR-023's
  standard): ADR-105 (`:54`, demo data operations as DB user `karmyq_prod`), ADR-098 (Proposed, `:223`,
  `~/karmyq/.env.demo`), ADR-106 (`:85`, `deploy.sh` applies migrations before restarting), ADR-032 (`:300`),
  ADR-052 (`:72`), ADR-076 (`:64`); ADR-061 (supply-chain and secrets scanning, not configuration storage); ADR-013
  (earlier). Subject search (`deploy.sh`, `validate-env`, `setup-secrets`, `/opt/karmyq`, `karmyq_user`,
  `karmyq_prod`, `karmyq_dev`, `karmyq_staging`, `docs/environments`, `RUNBOOK`, `ecosystem.config`, `.env.demo`,
  `git clean`, `symlink`, `vault`, `swarm`) found nothing else. Consistent with ADR-013's plain words ("lists it as
  related and does not change it"). Status agrees with `docs/adr/README.md:75`. Gate 289, wc 294; readability clean.
  Fix round 1 (846a4413): "members see no change from this record" contradicted the record's brief outage for the
  database rename and folder move (`ADR-023:237,338`) and was present tense for an Accepted record; the line now
  states the outage first, attributed, and says "members would see no other change", and the costs sentence keeps
  "a cost: updating every script and document that uses old paths" (rules 11, 16; Important). "on its server" was
  dropped from decision 2, since the record allows several environments on one machine (`ADR-023:99`; Minor). Gate
  287, wc 292; readability clean.
- PR B Task 8 (B4b), group 8b: ADR-027 (Accepted; written for contributors who build images; members see no
  change). No trim: headings demoted only; the size table (every service, the total and the 66% reduction), the four
  root causes with sizes, the optimization sample and savings, the decision, the four reasons with their numbers, the
  four triggers with every sub-condition, every consequence, the future plan's three phases with the template, all
  three alternatives, the References, the metrics with targets and the Notes are verbatim; both Dockerfile samples
  keep `node:18-alpine` (R-29). The dead link to `../operations/SELF_HOSTED_REGISTRY.md` stays exactly as it is
  (R-30; fixture unchanged). ADR-026, which the record cites for the registry, has no file and no index entry
  (`git ls-files docs/adr | grep 026` finds nothing): the plain words describe "our own image store, a self-hosted
  registry" and never name or link it. The plain words state no service count, so ADR-071 is not named; the trigger
  "professional polish" is given without its sub-examples, so no licensing word appears. Named: ADR-028 (Accepted,
  2026-01-30: would build each TypeScript service in a build stage and a production stage that installs production
  packages only and copies compiled code, `ADR-028:104-150`; its stated reason is start-up crashes, `:9`; it never
  mentions this record or image sizes) and ADR-090 (Implemented, 2026-08-05: Node 24 for every image, `:13`, in its
  plain-words terms; ADR-027's Node 18 samples left as written, `:162-165`; no size work). Subject search (`image
  size`, `optimi`, `multi-stage`, `docker image`, `registry`, `ghcr`, `omit=dev`, `--only=production`, `build tools`)
  found nothing else. Status agrees with `docs/adr/README.md:77`. Gate 286, wc 288; readability clean. Fix round 1
  (846a4413): the ADR-028 line now says what ADR-028 would change, "It would make the kind of build this record put
  off, without mentioning this record or sizes" (rule 17; Minor). Gate 294, wc 296; readability clean.
- PR B Task 8 (B4b), group 8c: ADR-064 (Implemented; written for anyone: members whose match actions and notification
  stream are protected). No trim: headings demoted only; the principle, both prior instances with the guard table and
  its risks (a forged completion awards karma, `ADR-064:47`), the decision and every Sprint 83 specific (token
  identity, unchanged guard comparison, leftover body ID ignored, travel time from the body, the web app stops
  sending the ID, the regression test's two-sided contract), the log hardening, the token-lifetime decision with its
  reason, every consequence and both follow-ups are verbatim. Plain words describe Implemented; "rotation" is glossed
  from ADR-052's own definition (`ADR-052:15,60-61`: a one-use refresh token gets a new one), matching ADR-052's
  plain words on this record ("keeps the 1-hour lifetime with rotation", `ADR-052:24`); the Sprint 81 stream sentence
  matches ADR-012's plain words (`ADR-012:18`). The follow-ups are attributed ("It lists two follow-ups … It does not
  say whether either was done", rule 46; `ADR-064:110-114`). Named: ADR-103 (Proposed, 2026-11-10: would apply this
  rule to the list of your own communities, `ADR-103:37,53-57`, in its plain words' terms; changes nothing ADR-064
  decided). Checked, not named: ADR-102 (Implemented, 2026-10-22: lists ADR-064 as Related, `ADR-102:8`; it changes
  where a community role comes from, not who the caller is; ADR-064's guards compare the token's user with the
  match's participants and read no role, so rule 13 does not apply; its rejected "shorter token lifetime" alternative,
  `ADR-102:116-118`, leaves ADR-064's lifetime decision alone); ADR-066 (`:93`, uses the reject route, changes no
  identity source); ADR-099 to ADR-101 (change how `match_completed` is delivered or handled, not who may complete); ADR-052 and ADR-012
  (earlier). Closing line "We found no later record that changes it" (rule 17). Subject search (`DELETE /matches`,
  `body.user_id`, `client-supplied`, `IDOR`, `access_token`, `EventSource`, `log_format`, `TTL`, `token lifetime`,
  `1 hour`, `req.user.userId`, `verified JWT`, `match_completed`, `/matches/:id`, `user_id`, `Sprint 81`,
  `rotation`, `SSE`, `notification stream`) found nothing else; no later record migrates the cancel route or reports
  the audit. Status agrees with `docs/adr/README.md:124`. Gate 284, wc 283; readability: two long sentences in the
  draft (30 and 33 words) split or shortened, then clean. Fix round 1 (a7ab82de): "so it never decides who is
  acting" became "so under the rule it never decides who is acting", since the record's own cancel follow-up is an
  exception (`ADR-064:110-113`); "one cost" became "a known cost", since the trade-offs list has two bullets and the
  record calls the leaked-token window "a known, accepted exposure window" (`ADR-064:104-106`) (both Minor). Gate
  288, wc 287; readability clean.
- PR B Task 8 (B4b), group 8c: ADR-098 (Proposed; written for anyone: members who sign in or use the site from a
  shared network, and the people who run Karmyq's servers). One cut: the Context sentence "The repository file
  looked incomplete only because the relevant lines live in an included file that is not tracked here", which
  restates the sentences before it (`ADR-098:63-69`: every `location` includes `/etc/nginx/proxy_params`, a host file
  outside this repository). Otherwise headings demoted only; §1, §2, §3 and §4 keep their numbers and headings (§3 is
  cited by `docs/gotchas/git-pathspec-double-star-needs-glob-magic.md:26`); the key-generator code, the `/56` and
  `'unknown'` behavior, the rejected `req.socket.remoteAddress` term, the eight services by name, the cleanup-service
  regression and the geocoding near-miss, the `1`-not-`true` and `1`-not-`'loopback'` reasons, the forwarded-header
  probe table, the topology warning, all of §3, all seven injections, the seventeen-variant matrix, the behavioral
  test's four properties and every consequence are verbatim. Ruling R-35: the Related link target
  `ADR-074-api-response-contract.md` became `ADR-074-canonical-error-response-contract.md` (link text `ADR-074`
  kept), and that one entry left `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`
  (38 → 37); the doc-links test passes. Plain words are conditional or attributed throughout (rule 11); "proxy"
  and "service" are defined at first use; the topology is attributed ("the record says eight of our services … sit
  behind our proxy"). **Status mismatch, not fixed:** the record says Proposed (agreeing with `docs/adr/README.md:157`),
  but `docs/BUGS.md:1214` records BUG-049 as fixed in Sprint 131 and deployed in v11.64.0; following R-18, the plain
  words follow the Status and attribute the deploy to the bug list. Checked, not named: ADR-059's Sprint 134
  amendment (2026-10-28, its own Status Accepted, `ADR-059:496-519`), which notes both rate-limit keys go through
  `ipKeyGenerator` while assessing the `ip-address` advisory: a description of the code that leaves ADR-098 alone;
  ADR-076 (`:43,56,60,115`, uses the app-wide limiter, earlier); ADR-074 and ADR-080 (earlier, 2026-06-11 and
  2026-06-22; their plain words on this record agree: Related only, and "would change how the service's own limits
  on incoming requests tell callers apart"). Closing line "We found no later record that changes it" (rule 17).
  Subject search (`trust proxy`, `rate limit`, `rate-limit`, `ratelimit`, `RATE_LIMIT`, `X-Forwarded-For`,
  `forwarded`, `proxy_params`, `BUG-049`, `keyGenerator`, `ipKeyGenerator`, `req.ip`, `per-IP`, `brute`,
  `limiter`, `nginx`, `CDN`, `Cloudflare`, `load balancer`) found nothing else among ADR-099 to ADR-107. Gate 289,
  wc 289; readability clean. Fix round 1 (a7ab82de): "the record makes limits safe to switch on but does not switch
  them on" stated a present effect for a Proposed record and contradicted the section's own "we do not say it is in
  place"; it is now "the record's change would make limits safe to switch on but would not switch them on" (rule 11,
  `ADR-098:239`; Important). "The cleanup service, which no proxy reaches, would trust none" named only one service
  where the decision is "in no other service" and "the rule is the topology" (`ADR-098:73-74,112`); it is now
  "Services no proxy reaches, such as the cleanup service, would trust none" (rules 16, 38; Minor). The undefined
  "the address line" became "If that file stopped passing on addresses" (rule 40, the record's "loses the header",
  `:175-176`; Minor). Gate 293, wc 293; readability clean.
- PR B Task 8 (B4b), group 8d: ADR-059 (Implemented; written for anyone: members see no change but are the people
  the gate protects; code or package changes cannot ship past the gate). 6982 → 7048 words: the cut (about 270
  words) is smaller than the plain section and pre-trim note added, because ruling R-36's keep-list (Context,
  Options Considered, Decision §1 to §3, Version, Implementation Notes 1 to 6, the 2026-07-21 refresh, every
  Consequence, Alternatives Rejected, and every amendment with its heading, Status line, decision, rules, reasons,
  decision tables and test guarantees, both Sprint 146 notes included) covers almost all of the text. Cut, whole
  sentences only (rule 39), all D8 evidence: Implementation Note 2's "Verified: node-cron schedules fire and the full
  suite passes under 11.1.1" (proof); the 2026-07-21 refresh's "returns zero vulnerabilities" sentence (proof count);
  in the Sprint 128 amendment, the two-sentence Expo/Metro/`src/Assets.js` trace (its conclusion stays in "The
  SDK-aligned update also removes the need for the two image-size exemptions" and "After confirming no remaining
  dependency edges, PR B removes …") and the September 8 zero-findings audit (proof); the release-time refresh's
  `ec4e4af1` snapshot audit count (proof; the bullets keep every package, advisory and version); the 2026-10-14
  renewal's `npm ls --all --omit=dev` trace (its conclusion "Reach is unchanged." stays); the 2026-10-17 renewal's
  upstream-dependent versions sentence (its conclusion "Expo has not moved off either package." stays); the Sprint
  147 Proof block's first three bullets (byte-identical strict `npm ci`, `npm ls` problem lists, audit before/after
  counts; the `sprint-131-d9-security-overrides` bullet and its four held properties stay, rule 8); and the
  residual commit's two Proof sentences (strict `npm ci`, `npm ls`, audit clean; "The d9 test fails on three cases
  first …" stays). No table cut. Kept although evidence-like, because a kept sentence points to it or it holds a
  conclusion stated nowhere else: the Sprint 123 escape-route table (remediation routes found impossible); "npm audit
  reported 1 critical and 7 high" ("The other four highs" needs it); the `npm update` equality and `deepmerge` `dev`
  flag sentences (the residual's "the same `deepmerge` `dev` flag" points back); the `zod` consumer run (the Sprint
  146 note's "the consumer check above" points back); the braces and `ip-address` reach paragraphs and the `next`
  reachability sentence. No UI or operator-facing behavior was cut (rule 42). Headings demoted only; every amendment
  heading and Status line verbatim; Implementation Notes keep items 1 to 6 (item 4 is "ADR-059 note 4" at
  `apps/frontend/CONTEXT.md:128`; item 5's `ts-jest` 29.4.6 pin unchanged). Outside citations still resolve
  ("renewal cadence", "cap restored to 7 days", "braces exemption", "Security PR X", the Sprint 128 amendment, both
  Sprint 146 notes). Metadata unchanged; only the `---` between the metadata and the first heading was dropped (as
  ADR-091); the section rules stay. Plain words define outside packages, a security advisory with its four ratings,
  the gate and an exemption (ADR-094's term, rule 15); state the gate and both deadlines (one week for high or
  critical, in a package or found by scanning our code; two weeks otherwise; `ADR-059:55-70`); attribute the
  2026-08-10 amendment (no Status line, rule 20: exact package and high advisory, never critical, a named owner, at
  most seven days, expired, malformed or no-longer-matching entries fail, `:201-214`); credit the 2026-08-17 and
  2026-10-10 amendments as Accepted decisions (rules 11, 14) and quote the record that seven applies again
  (`:212,230`); and give the why in the record's words ("let dependency debt silently reaccumulate", `:38`). Named,
  each said to change details, not gate rules: ADR-094 (shared checker for what every exemption file shares; audit
  rules left with the audit script, `ADR-094:50-61,71-75`), ADR-089 (removed the root `ts-jest` 29.4.6 pin,
  `ADR-089:125,147`; its measurements contradict note 5's cause, `:33-44,46-67`) and ADR-090 (every image to Node 24,
  `ADR-090:13,44-45`, past the Node 20 web app images the 2026-07-21 refresh records, `ADR-059:98-99`). Closing line
  "We found no other later record that changes it" (rule 17: all three named records change something). Checked, not
  named: ADR-060 and ADR-061 (additions beside the gate; ADR-060 restates the same SLA, `ADR-060:107-110`), ADR-091
  (`:141`) and ADR-097 (`:67,80,142`), uses that change nothing; ADR-088 and ADR-029 (pre-push and tiers, no audit
  rule). Not in the plain words (cap): the 2026-09-08 amendment and the 2026-10-01 to 2026-12-01 amendments. Gate 290,
  wc 293; readability clean. Status Implemented agrees with `docs/adr/README.md:119`. Fix round 1 (a6a9d7d2): the
  controller's six pairs, applied verbatim (`task-8d-fix1-edits.json`; check-applied against 8dca9b59: identical).
  "Blocking releases stops that." was unattributed and wider than the gate, which passes moderates; it is now "The
  record says blocking releases stops that." (rule 43, `ADR-059:38,112`; Minor). The ADR-090 line did not say which
  detail of this record it changed; it now ends "the runtime for our server code, including web app images this
  record put on Node 20" (rule 17, `ADR-059:98-99`; Minor). "entries" was never introduced; it is now "exemptions"
  (rule 40; Minor). Word offsets: "Karmyq installs outside packages, code written by others."; "Accepted amendments
  set thirty days"; "Changes cannot ship past it." (the gate's definition already says it must pass before any change
  is merged or deployed). Gate 294, wc 297, equal to the dry run. Readability: one warn-only finding, the ADR-090
  line at 26 words (`ADR-059:22`), left as the controller's exact text. Amendment (a08085f3, `task-8d-fix1b-edits.json`):
  "including web app images this record put on Node 20." became "replacing the web app's Node 20 from this record."
  (keeps "we build", drops the undefined "images"; 25 words), so gate 293, wc 296, readability clean.
- PR B Task 8 (B4b), group 8e: ADR-060 (Implemented; written for anyone: members see no change; anyone who changes
  Karmyq's code or the outside packages it installs is blocked by an open critical or high alert). 2629 → 2916 words.
  Cut: the `---` between the metadata and the first heading (as ADR-059), and §2's dismissal command block
  (`gh api -X PATCH …/alerts/{n}` with its three `dismissed_reason` values, a how-to; the three reasons stay in the
  table's Disposition column, `ADR-060:62-73`). The sentence before that block is kept word for word; only its closing
  colon became a period (`:75`). Nothing else cut (rule 39): Context with both starting problems and the suite
  upgrade (386 open critical/high against a 15-alert baseline, plus 14 medium, and why, `:29-38`); §1's setting, API
  call and asynchronous rescan, its fenced block verbatim (`# verify` and `# => …` stay at `:51,53`, inside the fence,
  not demoted); §2's table with every class and justification, and "Fixed ≠ dismissed"; §3's YAML whole, with the
  three design decisions (fail-open on missing analysis only, severity filtered in `jq`, scope critical + high with
  mediums tracked, matching ADR-059); §4's three bullets; §5; §6 whole (the PR #194 two-query table, the
  head-refs-only rule, the fix to both queries, push events unchanged, fail-open revisited with both halves); §6b with
  its timing table and the default-setup blockquote; §6c whole (ignored `sha`, the demonstration, the long-lived
  branch consequence and fix, API errors exit 1, fork PRs, test coverage, "Locked by test"); all three alternatives;
  every consequence (350 fixed-host request-forgery false positives and their mitigation; the fail-open window;
  "unfalsifiable" and ~46 sprints); Related. No UI or operator-facing behavior cut (rule 42): every pass, warn and
  fail path of the gate stays. Headings demoted only; cited sections resolve as `#### 6.`, `#### 6b.`, `#### 6c.`
  (`:129,146,166`; cited at `ADR-091:139` and the Sprint 122 archive handoff `:35,1059,1090`). Plain words define
  code scanning and an alert (brief's terms), the deeper settings (more kinds of problems, more sources of untrusted
  input, `:38,198`), the gate (ADR-059's term), a pull request and outside packages. They state: real problems fixed,
  other alerts dismissed with a written reason ("other", not "false alarms", because §2 also dismisses as won't fix
  and used in tests, `:58-73`; rule 16); the gate fails on any open critical or high alert (`:117`); every alert's
  deadline, one week if high or critical, two weeks otherwise, as in ADR-059 (`:121-122`, `ADR-059:66-70`); the
  record's quote "with nothing blocking a merge" (`:29`); no skipping from your machine, an exception is a dismissal
  of that one alert (`:127`). The corrections have no Status line, so the paragraph is attributed (rule 20): "the
  first dated 2026-08-05" (only §6's heading carries the date, `:129`); never blocked a pull request (`:131`); looked
  where none are published (`:131,140`); "Under the corrections" it looks in the right place (`:142`), waits for every
  kind of scan (§6b, `:158-160`) of the change's exact version (§6c, `:172`) and fails on lookup errors (`:176`);
  the fail-open pass with a warning and the record's "timing gap" reason (`:115,144`). Named: ADR-091 (Implemented,
  2026-08-05) "drew a rule from this gate's failure", in its own plain words' terms ("a check is trusted only after a
  saved test shows it failing on a planted mistake", `ADR-091:16`; source `:58,64,86,130`); it changes nothing here.
  Closing "we found no later record that changes it" precedes the ADR-091 line, which says it changes nothing (rule
  17). Checked, not named: ADR-097 (`:149`, its fail-closed rule mirrors this record's refusal; a use) and ADR-059
  (earlier, Sprint 75; its 2026-08-10 amendment cites this gate's pull-request defect, `ADR-059:226-227`; its
  exemptions cover the dependency audit only; its Sprint 125 amendment keeps the SLA, `:267`). Subject search
  (`CodeQL`, `code scanning`, `code-scanning`, `dismiss`, `SARIF`, `fail-open`, `fail open`, `security-extended`,
  `Security tab`, `direct push`, `direct-push`, `branch protection`, `required check`, `required status`,
  `security-events`, `build-images`, `log-injection`, `log injection`, `request-forgery`, `Socket`, `unfalsifiable`,
  `seeded`) found only unrelated uses elsewhere (ADR-021 and ADR-071 feed "dismiss", ADR-096's own "fail-open",
  WebSocket and seed-data hits). Gate 288, wc 287; readability clean. Status Implemented agrees with
  `docs/adr/README.md:120`. Fix round 1 (f4c092d9): the controller's three pairs (`task-8e-fix1-edits.json`), applied
  verbatim; check-applied against 2d93020e: identical. "the outside packages it installs" gained the gloss "(code
  written by others)", as ADR-059 and ADR-061 say (rule 40; Minor). "It had looked for results where none are
  published." became "On pull requests, it had looked …", since push events were always right (`ADR-060:142`; rule
  16; Minor). "not a security finding" became the record's own label "not a security signal" (`ADR-060:144`; rule 43;
  Minor). Gate 295, wc 294, equal to the dry run; readability clean.
- PR B Task 8 (B4b), group 8e: ADR-061 (Implemented; written for anyone: members see no change; contributors install
  the git hooks themselves; whoever reviews package updates reviews each one). 1046 → 1359 words. Cut: only the `---`
  between the metadata and the first heading (as ADR-059). Nothing else cut: every numbered decision §1 to §7 with its
  behavior and reason (the git-hook trade-off, `hooks:install`, the doc list and the clean-build check, `:38-46`; the
  last workflow moved to `npm ci`, `:50`; both advisory checks and their non-blocking status, `:54,58-60`; Dependabot's
  groups, weekly schedule and "deliberately NO auto-merge" with its reason, `:64`; the 2026-09-30 amendment in full,
  `:66-74`; the pinned actions list and reason, `:78-84`; both sub-toggles and the status note, `:88-93`), every
  alternative, every consequence, the Backlog exactly as numbered (starts at item 4; cited as "items 4–5" in
  `docs/superpowers/specs/2026-05-31-sprint-79-trust-graph-viz-polish-design.md:30`), Related. No UI or
  operator-facing behavior cut (rule 42). Headings demoted only; §5 resolves as `#### 5.` (`:62`; cited at
  `docs/GITHUB_ACTIONS_SETUP.md:171`). Plain words define outside packages (ADR-059's term), an install script
  (brief's term), the saved package list (lockfile), the package store's signatures and a wider list of known flaws
  (§3, §4), Dependabot (a tool that proposes updates), ready-made steps from other publishers (third-party actions)
  and secret scanning, and gates (ADR-059's term). They state the six decisions (§3 and §4 share one line) without a
  count the record does not make ("these safeguards"); the record says both added checks "only report until switched
  to block" (rule 46, `:54,58,116`); "the record calls automatic merging itself a way in" (rule 43, `:64`); the
  sub-toggles "did not stick when tried, the record says" (they were tried via the API; the record leaves the
  settings page or an org move as the follow-up, `:88-93,117`); why, attributed: the gates in ADR-059 and ADR-060 miss
  a harmful or hijacked package running code on a developer's machine or in our checks, and the record names worms
  spreading through install scripts and installs that skip the saved list (`:30`). Hooks wording matches ADR-029's
  plain words (`ADR-029:20`) and ADR-104's "git hooks, scripts git runs for you". The 2026-09-30 amendment has no
  Status line, so it is attributed (rule 20): Dependabot "now proposes only security fixes", and "It says" upgrades
  without an advisory happen on purpose when a feature needs them (`:66-72`). ADR-059 and ADR-060 are earlier or
  same-day siblings (both 2026-05-30), named for context, not as later records. Closing "We found no later record that
  changes it" (rule 17: nothing named after it). Checked, not named: ADR-090 (`:114`, relies on `ignore-scripts=true`
  as a mitigation; `:27,39`, a Dependabot version-update PR before the amendment) and ADR-097 (`:96`, cites the risk
  class this record closes), uses that change nothing; ADR-059's 2026-10-01 amendment (`:299`, Dependabot security
  updates open a PR, consistent with the amendment); ADR-092 (`:121,124`, Dependabot commit counts); ADR-104 (`:48`,
  installed hooks unchanged); ADR-029 (earlier, 2026-01-31). Subject search (`ignore-scripts`, `npm ci`,
  `audit signatures`, `OSV`, `Dependabot`, `pinned`, `secret scanning`, `secret-scanning`, `hooks:install`,
  `lifecycle script`, `install script`, `postinstall`, `push protection`, `auto-merge`, `provenance`, `commit SHA`,
  `SHA-pin`, `hookspath`, `install-hooks`, `git hooks`, `pre-push hook`, `deterministic`, `secret`) found nothing
  else that changes it. Gate 288, wc 294; readability clean. Status Implemented agrees with `docs/adr/README.md:121`.
  Fix round 1 (f4c092d9): the controller's one pair (`task-8e-fix1-edits.json`), applied verbatim; check-applied
  against 2d93020e: identical. "Ready-made steps from other publishers in our checks are pinned" was wider than §6,
  which pins third-party actions and leaves GitHub-owned `actions/*` on tags (`ADR-061:78`; rule 16; Important). It is
  now "Ready-made steps from publishers other than GitHub, which runs our checks, are pinned to an exact, unmovable
  version." ("GitHub" is new to the section, so it says what GitHub does; rule 40). Gate 291, wc 297, equal to the dry
  run; readability clean.
- PR B Task 8 (B4b), non-author (Codex) review at `1b2b7037`, which also covered the ADR-091 fix `f4c092d9`. It found
  no Critical or Important issue and four Minors, all ruled fix-now, none changing a decision. Verdicts: Approved for
  001, 002, 012, 014, 015, 023, 049, 060, 061, 064, 091 (including `f4c092d9`) and 098; faithful with Minors for 024,
  027 and 059. The trim audit found nothing missing and readability was clean on all 15. The paired plain sections
  agree. The required section numbers and amendment citations survive. The *Batch B4b* IDEAS claims match their
  sources, and the dead-link fixture holds 37 entries. The controller verified each finding with `review-response`
  and fixed all four inline in `f9da9c25`.
  - **M1, ADR-024:22.** "an explicit demo marker" did not say what the marker confirms; the record requires "an
    explicit demo fingerprint" (`ADR-024:504-505`). Codex's exact replacement measured gate 295 but made a 28-word
    sentence, over the 25-word limit. `readability-check.js:92` ends a sentence only at `.`, `?` or `!`, and the
    old sentence was exactly 25 words. Codex's gloss is kept verbatim ("an explicit marker confirming the target is
    the demo"), and two list items are tightened: "paused data-changing jobs" and "one all-or-nothing transaction",
    the record's own "one PostgreSQL transaction" (`ADR-024:505`). All five safeguards and their qualifiers
    ("explicit", "completed, verified") stay.
  - **M2, ADR-059:17.** "members see no change" is now "members see no difference", so "change" keeps one sense
    before "Changes cannot ship past it." This disposes of the Minor deferred from 8d.
  - **M3, ADR-027:10.** "An image is the packaged form a service runs from." is now "An image packages a service, a
    program on our servers.": the definition no longer rests on an undefined term (R-37, for anyone).
  - **M4, ADR-059:22.** "the runtime for our server code" is now "which runs our server code", the plain sense
    `ADR-090:13` gives.
  - **Same-defect search (M3).** "service" also appears undefined in the plain words of ADR-015, 023, 049 and 064,
    all written for anyone and all approved by Codex. Those uses are incidental ("error rate by service"; "a service
    would stop with a clear error"), and no definition rests on them. ADR-015 sits at gate 294 with no room for a
    gloss. Left unfixed, so the PR's final review can rule on them.
  - **Rulings left, as the reviewer ruled:** ADR-002:25's deferred observation (`ADR-080:34-35` keeps browser cache,
    then backend cache, then direct fallback, so nothing contradicts it); ADR-059's measurement sentence "Reach was
    re-measured …" (`ADR-059:432`) could move behind the pre-trim link, nonblocking; ADR-097 unnamed in ADR-060, and
    ADR-090 and ADR-097 unnamed in ADR-061, are justified (they use or describe those decisions without changing
    them).
  - **After the fix:**
    - gate counts: ADR-024 292 (wc 295), ADR-027 294 (wc 296), ADR-059 292 (wc 295), all at most 295, each equal to
      its `gate-count.js` dry run;
    - trim audit: none missing ×3; readability: clean ×3;
    - format gate + doc-links: 168 passed; drift + trim-audit + license gate: 98 passed;
    - concept JSON regenerated (`concepts.json` and the three records' files; `build.json` restored).
- PR B Task 9: every ADR is gated and ADR-107 is Implemented (`e4dd521e` the gate, `e6b748cd` ADR-107, the README,
  the concepts index copy and the regenerated JSON). Run inline by the controller, without subagents.
  - **Format gate** (`e4dd521e`). The in-scope rule is every `docs/adr/ADR-NNN-slug.md`. `CONVERTED` (104 ids), the
    case that checked its ids and the reverse-scope case are gone. A new case compares the in-scope set with an
    independent, looser live listing of `docs/adr` (any `adr-*.md` name, any letter case): count first, then
    identity, never a literal [Task 10, `5db53669`: now the generator's own listing, identity only]. The fixtures
    are unchanged. Format gate + doc-links: 166 passed (168, less the three
    removed cases, plus the new one); the same 105 real records are checked.
  - **The gate can still fail.** Mutation 1: ADR-001's `## In plain words` line deleted, so 1 failed ("ADR-001 …
    conforms": the record no longer splits) and 133 passed; restored with `git checkout`. Mutation 2: a stray
    `docs/adr/ADR-108.md`, a name the scope pattern misses, so only the new case failed (expected 106, received 105);
    removed. Both runs exited 1.
  - **Anchor re-check** (the plan's pattern, run through `git grep` and through `git ls-files -z | xargs -0 grep`):
    two hits, both inputs to `rewriteDocLinks` unit cases (`apps/landing/tests/regression/sprint-149-doc-links.test.ts:37,127`)
    that name an invented `ADR-083-x.md`. No document links to an anchor inside an ADR, and no ADR holds an in-record
    `](#…)` link, so the heading demotion is link-safe. PR A found the same (0 anchor links into ADRs).
  - **Citation re-check** (*Review focus* 3). Every citation names a number or `§` that exists, with its subject:
    - ADR-106 decision 10 ×6 (`docs/BUGS.md:2921`, `services/community-service/CONTEXT.md:8,855`, `members.ts:202`,
      `sprint-147-direct-add-retired.test.ts:4`, `services/registry.json:192`) → `ADR-106:160,177`;
    - ADR-103 §1, §2 and §3 (`docs/BUGS.md:2733,2753`) → `ADR-103:53,66,83`;
    - ADR-097 §3 and §4 (`scripts/gotcha-registry.js:110`, `tests/regression/sprint-127-gotcha-registry-gate.test.ts:109`)
      → `ADR-097:89,131`;
    - ADR-072 §2 (`services/request-service/CONTEXT.md:3397`) → `ADR-072:75`;
    - ADR-061 §5 (`docs/GITHUB_ACTIONS_SETUP.md:171`) → `ADR-061:62`;
    - ADR-060 §6 (`ADR-091:58`) → `ADR-060:129`;
    - ADR-039 §Phase 2 (`services/cleanup-service/src/jobs/reputationDecayJob.ts:14`) → `ADR-039:136`;
    - ADR-059 rules (`ADR-094:71`: exact package plus advisory identity, high only) → the rule table `ADR-059:207-214`;
    - ADR-098 §3 (`docs/gotchas/git-pathspec-double-star-needs-glob-magic.md:26`) → `ADR-098:167` exists, but the
      defect the gotcha means sits in §4, item 5. ADR-098's numbering is unchanged since PRETRIM (`### 3.` at
      `f32086f3`, now `#### 3.`), so the wrong pointer predates this PR; `docs/IDEAS.md:1636-1638` (*Batch B4b*)
      already logs it.
  - **ADR-107 → Implemented** (`e6b748cd`). Status line: "Implemented (Sprint 149 PR B: all 104 earlier records
    converted; the format gate covers every ADR)". The plain words now say the decision is in place and that no later
    record changed it (gate 178 → 170, equal to the `gate-count.js` dry run; readability clean). The Sprint line,
    decision 6, the Consequences bullet and the implementation-status reference now use the past tense for the
    retired ratchet. `docs/adr/README.md` matches: its scope sentence says the gate covers every record, and the
    index line reads Implemented. The regenerated index holds 105 records: 65 implemented, 36 accepted, 3 proposed
    and 1 superseded.
  - **Concepts index intro** (`apps/landing/src/app/docs/concepts/page.tsx:21`). PR A's "We are rewriting them" (ruling
    T5-b) is now "Every record opens in plain words anyone can follow. The full technical record is one click away,
    at the bottom of each page." 37 words, no sentence over 14 words, no acronym. No other published source still
    says the rewrite is under way.
  - **Readability advisories:** `npm run docs:readability -- docs/adr` reports **0** findings in 107 files (105
    records plus `README.md` and `template.md`; an ADR is checked in its plain section only). The check can still
    fail: a 30-word sentence placed in ADR-001's plain section was flagged ("sentence has 30 words (limit 25)"),
    then restored.
  - **Verification:** landing suite 11 suites, 280 tests passed (format gate and doc-links included); drift +
    trim-audit + license gate 98 passed; `npm run feedback:check` after staging listed the README index and the
    ADR-107 status, both done. `build.json` restored.
  - **Ruling T9-1:** ADR-107's decision 6, Consequences bullet and implementation-status line are reworded in the
    past tense, not left verbatim. Decision 6 already said the final batch replaces the list with every ADR, so no
    decision changes; verbatim text would describe a list that no longer exists. Cost if wrong: Task 10's review asks
    for an amendment block instead, a small edit.
  - **Ruling T9-2** (superseded in Task 10 by `5db53669`: the case now compares with the generator's own listing,
    identity only; see the Task 10 note)**:** the new case asserts identity as well as count. A count can match while a different file is
    missing, and the identity diff names the file. Cost if wrong: none; the count assertion the plan asks for runs
    first.
  - **Ruling T9-3:** the reverse-scope case is removed, not kept. With every record in scope it can never fail; the
    live-listing case now covers the same risk (a record that publishes unchecked). Cost if wrong: one case to
    restore.
- PR B Task 10: the SDLC gates on the full branch diff against `f32086f3`, run by the controller with opus subagents
  (ruling R-32). Fixes in `5db53669` (`/simplify`) and `49c1a71d` (`/code-review`); 39 records' rows above carry a
  Task 10 note and the SHA.
  - **Testing:** `npm test` exited 0 at `efe1e765` (27/27 Turbo tasks, 25 cached). The landing suite ran uncached:
    11 suites, 280 passed, the format gate and doc-links included. The tests workspace passed 1143. No `build.json`
    churn.
  - **`/simplify`** (four reviewers: reuse, simplification, efficiency, altitude). Applied in `5db53669`:
    - Format gate: the every-ADR case compares the in-scope set with `buildDocRoutes().adrs`, the generator's own
      selection (`listAdrFiles`, `scripts/generate-docs.ts:215-218`), instead of a second hand-written,
      case-insensitive listing. This is the live arbiter (`CLAUDE.md` discipline 5). The count assertion went:
      `toEqual` on the sorted arrays fails on any length difference and names the file. The non-empty guard stays.
      `FIRST_ADR_WITH_PLAIN_SECTION` became `FIRST_UNTRIMMED_ADR`; each record is read once in `beforeAll`.
      Mutation: a planted `docs/adr/ADR-108.md` (published, outside the scope pattern) failed the case, and the diff
      named the file (1 failed, 133 skipped); removed. Format gate + doc-links: 166 passed.
    - Plain words, 24 records: Accepted glossed one way, "decided, not marked as in place" (004, 005, 006, 011, 013,
      014, 023, 027, 028, 074, 078, 084; ADR-098 "Proposed: not yet decided"); facts stated twice cut (016, 038,
      040, 055, 074, 103, 011); one term for ADR-047's path-length setting (047, 021, 022, 030); ADR-073 defines its
      sign-in pass; ADR-015's ADR-049 line keeps the reviewed reference-number phrase and drops detail ADR-049's own
      page carries; ADR-016, 038 and 078 close with "We found no later record that changes it."
    - `docs/IDEAS.md`: one upstream fix for each repeated status defect, and a note that the PR B entry's README line
      numbers predate `e6b748cd`.
    - Dismissed, with reasons: ADR-051's personal-trust gloss is ADR-043's own definition (`ADR-043:9`), which
      credits ADR-037, and the neighbour gloss is the right contrast in a dibs record that separates neighbour and
      provider candidates. ADR-094's two dated amendment sentences are clearer than the 8-word-shorter merge, with no
      cap pressure. ADR-012's "the proof that you signed in" is already plain; only ADR-073's "login token" was
      undefined. ADR-009's ", marked Accepted," sits in the first paragraph, which the concepts index shows, and
      carries rule 11 there. ADR-069's "This record is about forgetting." is the rule 15 scope line against ADR-056's
      fading. ADR-106's deploy date adds what the bare status does not. Accepted wordings that already define the
      status (020, 036, 096, 032, 009, 021, 053, 073) and flat closing sentences in untouched records were left;
      changing approved text for wording alone was not worth the churn, and IDEAS logs the page-level fix.
      `spawnSync` without a timeout predates this diff.
  - **`/code-review medium`** (on the diff including `5db53669`): no Important; six nits, all fixed or dismissed.
    - (1) ADR-024's M1 sentence (`f9da9c25`): exactly 25 words, Codex's gloss verbatim, all five safeguards of
      `ADR-024:504-506` kept. The nit that "a completed, verified backup" could read as two list items is fixed in
      `49c1a71d`: "a completed verified backup", the record's own words.
    - (2) Ruling on "service" (B4b Codex note, M3): incidental uses may stay, but where a plain word exists it is
      used. ADR-015, 023 and 064 now say "server program(s)"; ADR-049 uses its own "program" (the dashboard panel,
      the shared logging line). Records whose meaning rests on the word gloss it at first use: ADR-004, 028 and 101
      (ADR-027 already did; ADR-080 glosses the geocoding service). About 15 records still use it in passing; IDEAS
      logs one upstream fix (a glossary page) for them and for the other hand-repeated glosses.
    - (3) The gate change: sound. T9-1 (decision 6 reworded in the past tense) and T9-3 (reverse-scope case removed)
      are confirmed. **T9-2 is superseded** by `5db53669`: the case no longer counts first, and it compares against
      the generator's listing, not a looser hand-written one. T9-2's "cost if wrong: none" was wrong, since the count
      assertion hid the identity diff.
    - ADR-021, 022 and 030 said the path-length setting moves when cycles "agree", dropping the direction
      `ADR-047:41-42` requires. Now "three consecutive same-direction cycles", the record's own words (`ADR-047:53`),
      at equal length.
    - ADR-103 had no Proposed gloss after `5db53669`; it now matches ADR-098. ADR-003 and ADR-010 (Accepted with no
      gloss, noticed by `/simplify`) are glossed in the same commit.
    - **Dismissed:** ADR-107 marked Implemented before the merge. The plan's Task 9 puts the flip in this PR
      (plan line 187). Master receives it only with the merge, and every master merge deploys, so the site never
      shows Implemented before the gate it describes is live. The PR body says so, and Task 12's live check confirms
      it.
  - **Karma gloss** (noticed by `/simplify`, not ruled on by `/code-review`, verified by the controller): "the points
    you earn for helping" and "… when your help is marked complete" were helper-only. ADR-043 defines karma as
    "a points currency earned by giving and receiving help" (`ADR-043:9`). ADR-035's own paragraph applies "its own
    split between helper and requester", and `docs/concepts/what-is-karma.md:17` says both earn it. Fixed in
    `49c1a71d` in 14 records (005, 008, 009, 011, 016, 019, 030, 031, 034, 035, 036, 050, 064, 069) with ADR-041's
    approved gloss "points for giving and getting help", at equal length. ADR-031 stays at the 300 cap by dropping
    "also".
  - **`/security-review`:** no findings. 5,382 added lines were scanned (IPs, emails, keys, connection strings,
    cloud hosts, SSH targets, tokens, role names, host:port); every hit was benign or already at base. The 94
    changed concept JSON files match their sources. Two items were considered and not reported. ADR-098's plain
    words say the demo runs with rate limits off, so sign-in has no limit on repeated password guesses; the builders
    part said this at base (`ADR-098:222-225` at `f32086f3`), and the plain words attribute it to the record. Rate
    limiting is outside the review's scope, and whether the demo still runs that way is a maintainer check (demo
    operations are not authorized here). ADR-092's commit-author table predates this PR and is unchanged.
  - **After the fixes:** gate counts all at most 295 except ADR-005 (299) and ADR-031 (300), neither raised by Task
    10 (ADR-005 went 300 → 299 in `5db53669`; ADR-031 stayed at 300), each equal to its `gate-count.js` dry run;
    `check-applied.js` identical ×26 for `49c1a71d`; readability clean ×24 and ×26; format gate + doc-links 166
    passed; drift + trim-audit + license gate 98 passed. Concept JSON and `concepts.json` regenerated; `build.json`
    restored.
  - **Same-HEAD test run:** `npm test` exited 0 at `bd51a725` (the Task 10 records commit), on a tree that was clean
    before the run: 27/27 Turbo tasks, 24 cached (services, shared, frontend and mobile, which read nothing this
    diff touches); landing 280 passed; tests workspace 1143 and 177 passed. The only change after the run was the
    generator's `build.json` stamp, restored.
  - **process-reviewer** (once, opus, at `bd51a725`): **PASS, ready to open the PR.** Coverage and tiers, docs
    accuracy (CONTEXT and registry N/A: no service, schema, endpoint, event or dependency change), same-HEAD
    evidence and the gates, ledger and handoff all PASS. It found four record inaccuracies, fixed in the records
    commit after `bd51a725`: ADR-005's count was called unchanged (it went 300 → 299); the handoff counted six
    `/simplify` dismissals where the ledger lists eight; the handoff called this review done before it ran; IDEAS said
    13 status glosses converged where `49c1a71d` made it 16. It also asked that this `bd51a725` run be recorded, and
    noted that a lowercase `adr-*.md` is no longer checked; such a file is not published, so the narrowing is
    deliberate (T9-2, superseded).
- PR B Task 11: `bash scripts/pre-commit-check.sh` exited 0 at `2507031e`. The handoff commit `3cd005fd` was pushed
  with hooks (pre-push: unit + regression passed, 27/27 Turbo tasks) and opened as **PR #349** against `master`.
  CI on `3cd005fd`: CI/CD Pipeline run 48168686396 success, 14 jobs (13 passed, Deploy to Demo skipped, as on every
  PR); Tests (48168686000), PR Contract (48168685909) and CodeQL passed.
- PR B, the PR's non-author (Codex) review of #349 at `3cd005fd`, read-only: **no Critical, Important or new Minor;
  no Minor blocks merge.** It was the first non-author review of the Task 10 fixes `5db53669` and `49c1a71d`, and it
  approved them:
  - all 39 changed plain sections are faithful to their builders parts and the records they name;
  - gate counts are at most 295, except ADR-005 (299) and ADR-031 (300);
  - readability: no findings in 107 files;
  - the karma gloss, the service definitions, ADR-024's safeguard list, the status glosses and "same-direction
    cycles" are sound;
  - the format gate compares with the generator's live listing, and sorted-array equality checks both membership
    and count.

  It agreed with each of the eight `/simplify` dismissals, with ADR-107 marked Implemented in this PR, with T9-1 and
  T9-3, and with T9-2's supersession. The bundled PR A records check out: deploy run 47413018980 attempt 2 (14 jobs,
  regeneration, rollback point `d800110c`, healthy services), both public ADR-063 and ADR-083 pages return 200, the
  rewritten link resolves, and the BuildStamp shows `f32086f3`. Its own runs: format gate + doc-links 166 passed,
  drift + trim-audit + license gate 98 passed, and no generated-content mismatch across the 93 changed ADR sources.
  - **Verified by the controller with `review-response`** (no findings, so its state claims were checked):
    - the PR head, `origin/feature/sprint-149-adr-rewrites` and local HEAD are all `3cd005fd`;
    - run 48168686396 is on head `3cd005fd`, success, 14 jobs: 13 success, Deploy to Demo skipped;
    - the scanning-gate log reads "All required analyses present for 3cd005fd…" and "0 open critical/high";
    - run 47413018980 attempt 2: success on `f32086f3`, 14 of 14 jobs succeeded;
    - both public pages return 200, ADR-063 links the ADR-083 page, and both carry the `f32086f3` stamp (read-only
      fetch, 2026-12-08).
  - **Re-run at `3cd005fd`:** format gate + doc-links 166 passed; drift + trim-audit + license gate 98 passed;
    `npm run docs:readability -- docs/adr` no findings in 107 files.
  - Nothing was fixed. No ADR, test or generated file changed after `49c1a71d`. `origin/master` is still
    `f32086f3`. Task 12 (version, the maintainer's merge, deploy, live check, archive) is next.
