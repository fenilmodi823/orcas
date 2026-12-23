import type { AboutInfo } from '../data/body-facts.js';
import './ObjectAbout.css';

export interface ObjectAboutProps {
  readonly about: AboutInfo | null;
}

/**
 * Concise, source-attributed description for the selected object or body.
 * Renders directly under the top readout strip and above the detail groups;
 * returns `null` when omitted (generic debris, rocket bodies, TBA objects).
 */
export function ObjectAbout({ about }: ObjectAboutProps) {
  if (about === null) return null;
  return (
    <section className="object-about" aria-label="About">
      <p className="object-about__text">{about.text}</p>
      <p className="object-about__source">Source: {about.source}</p>
    </section>
  );
}
