/**
 * Every person drawn, graph by graph: the id on each visible dot, or null when it carries none. It runs in the page
 * on every svg there (shoot.ts), so it uses nothing from outside itself. It starts from the dots, not from
 * the ids, because a second dot that lost its id is exactly what must not go unseen. A dashed "no ties" ring is not a
 * person, and an svg without dots at graph size is an icon.
 */
export function peopleDrawn(svgs: Element[]): Array<Array<string | null>> {
  const visible = (el: Element, within: DOMRect) => {
    const box = el.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (!box.width || x < within.left || x > within.right || y < within.top || y > within.bottom) return false;
    for (let at: Element | null = el; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    }
    return true;
  };
  return svgs
    .map((svg) => ({ svg, box: svg.getBoundingClientRect() }))
    .filter(({ box }) => box.width >= 200)
    .map(({ svg, box }) => Array.from(svg.querySelectorAll('circle:not(.iso-ring)'))
      .filter((dot) => visible(dot, box))
      .map((dot) => dot.closest('[data-node-id]')?.getAttribute('data-node-id') || null))
    .filter((ids) => ids.length > 0);
}
