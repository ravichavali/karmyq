# Editing a frontend API call re-raises a code-scanning alert

Every request in `apps/frontend/src/lib/api.ts` builds its address from a host fixed at build time. CodeQL still reports
some of them as server-side request forgery (`js/request-forgery`, critical). Those alerts were dismissed as false
positives, each with a reason (ADR-060). GitHub matches a dismissal to the text of the flagged lines, so changing
those lines opens a new alert, and the CodeQL check and the Code Scanning Gate go red.

## What happened

Sprint 162 moved the session refresh request into a loop and renamed the variable in its body. The address did not
change, but the pull request got "1 new alert including 1 critical". Sprints 118, 133 and 135 met the same thing. Sprint 163 met it in a test
file: adding a header to four `axios.get` calls opened four critical alerts, and a default header left the calls as they were.

## What to do

- Leave the line that sends a request as it is, and put new logic before or after it.
- If the call has to change, read what the alert says about the address first. Encode a path value with
  `encodeURIComponent`. Dismissing an alert is the maintainer's step, with a written reason.
- Agents' tokens can't list alerts. The CodeQL check run's annotations name the file and line.
