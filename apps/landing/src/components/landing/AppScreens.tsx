import type { HowSegment } from '../../lib/landingContent';
import { HEADING_2_CLASS } from './styles';

type ScreensSegment = Extract<HowSegment, { type: 'screens' }>;

/**
 * Real app screens with captions (Sprint 162). Each image is an unedited capture 390 px wide, so one column never
 * draws it larger than it was taken, and the row of three opens only where it can step out past the essay column.
 * The frame has its final shape before the image loads, so nothing on the page moves when it arrives.
 */
export function AppScreens({ segment }: { segment: ScreensSegment }) {
  return (
    <section className="my-12">
      <h2 className={HEADING_2_CLASS}>{segment.heading}</h2>
      <p className="mt-4 text-lg leading-relaxed text-karmyq-brown-700">{segment.intro}</p>
      <div className="mt-8 grid gap-10 lg:grid-cols-3 lg:gap-6 lg:-mx-28 items-start">
        {segment.figures.map(({ file, width, height, show, alt, caption }) => (
          <figure key={file} className="m-0 w-full max-w-[390px] mx-auto">
            <div
              className="relative overflow-hidden rounded-xl border border-karmyq-brown-200"
              style={{ aspectRatio: `${width} / ${show.height}` }}
            >
              <img
                src={`/screens/${file}`}
                width={width}
                height={height}
                alt={alt}
                loading="lazy"
                decoding="async"
                className="absolute left-0 w-full h-auto max-w-none"
                style={{ top: `${(-100 * show.top) / show.height}%` }}
              />
            </div>
            <figcaption className="mt-3 text-base leading-relaxed text-karmyq-brown-700">{caption}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
