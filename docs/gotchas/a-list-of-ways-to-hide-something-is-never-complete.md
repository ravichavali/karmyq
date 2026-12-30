# A list of ways to hide something is never complete

A browser check that decides from styles whether something can be seen passes on the next style that it doesn't know.
In Sprint 162 three reviews in a row found one.

## What happened

The public site's browser test and the capture suite asked, in turn, whether a thing had a box, then whether it was
hidden, see-through or covered at its middle (`elementFromPoint`). Still missed: a cover with `pointer-events: none`, which
`elementFromPoint` looks through; a link whose words sit in an inner element with no color; an svg dot with
`fill-opacity: 0`; words in the color behind them.

## What to do

- Ask the picture: `painted` (`tests/e2e/capture/painted.ts`) takes a screenshot with and without the thing. No difference
  means that nobody can see it, whatever the reason. It takes words and svg dots, from any Playwright locator. For a
  picture, `showsPicture` compares its frame with the file.
- Change nothing on the page but the paint you take away. Our first version inverted a picture with a filter, and that
  replaced the `opacity(0)` filter which had hidden it. Making the window taller did the same to a height rule.
- Wait until what fades in has finished. A menu whose panel is tall enough can still be see-through, and a test that looks
  then fails now and then.
- Scroll to each thing in a visitor's window. In a full-page picture a fixed header lands wherever the page was scrolled to.
- Give a check like this its own examples, some seen and some not (`tests/regression/sprint-162-landing-rendered.test.ts`).
