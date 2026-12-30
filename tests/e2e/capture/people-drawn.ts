/**
 * Every person drawn, graph by graph: the id on each visible dot, or null when it carries none. It runs in the page
 * on every svg there (shoot.ts), so it uses nothing from outside itself. It starts from the dots, not from
 * the ids, because a second dot that lost its id is exactly what must not go unseen. A dashed "no ties" ring is not a
 * person.
 *
 * An svg is a graph by what it holds, not by how wide it is: a dot with a person's id, or one in a group with a title,
 * which is how every renderer draws a person (Sprint 162, Codex round 2: a second graph under 200 px was left out).
 * Dots with neither still count in anything bigger than an icon, on either side.
 *
 * `minWidth` is for a caller that asks whether a graph is drawn at a size to photograph; one that counts leaves it out.
 *
 * It reads where dots are, not what they look like. It marks each dot it counts (PERSON_DOT), and `painted`
 * (painted.ts) then says from the picture itself whether a person can see it (Codex round 3).
 */
export const PERSON_DOT = 'circle[data-person-drawn]';

export function peopleDrawn(svgs: Element[], minWidth = 0): Array<Array<string | null>> {
  const ICON = 48; // px: the largest icon in the app, h-12
  const visible = (el: Element, within: DOMRect) => {
    const box = el.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (!box.width || x < within.left || x > within.right || y < within.top || y > within.bottom) return false;
    let opacity = 1;
    for (let at: Element | null = el; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.display === 'none' || (at === el && style.visibility !== 'visible' && style.visibility !== '')) return false;
      opacity *= style.opacity === '' ? 1 : Number(style.opacity);
    }
    return opacity > 0.05;
  };
  const idOf = (dot: Element) => dot.closest('[data-node-id]')?.getAttribute('data-node-id')
    || dot.closest('[data-person-id]')?.getAttribute('data-person-id') || null;
  const titled = (dot: Element) => Array.from(dot.parentElement?.children ?? []).some((child) => child.tagName.toLowerCase() === 'title');
  for (const svg of svgs) svg.querySelectorAll('[data-person-drawn]').forEach((dot) => dot.removeAttribute('data-person-drawn'));
  return svgs
    .map((svg) => ({ svg, box: svg.getBoundingClientRect() }))
    .filter(({ box }) => box.width >= minWidth)
    .map(({ svg, box }) => {
      const dots = Array.from(svg.querySelectorAll('circle:not(.iso-ring)')).filter((dot) => visible(dot, box));
      const isGraph = box.width > ICON || box.height > ICON || dots.some((dot) => idOf(dot) || titled(dot));
      if (!isGraph) return [];
      dots.forEach((dot) => dot.setAttribute('data-person-drawn', idOf(dot) ?? ''));
      return dots.map(idOf);
    })
    .filter((ids) => ids.length > 0);
}
