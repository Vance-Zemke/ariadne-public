// Alliance Map theme — bug 89 (4 Nov 2026): the storm icon, like the agreed picture (a cloud with a red warning
// triangle in front) but without the lightning bolt. The cloud takes the storm type's colour; a weak storm is paler.
// Works inside the region map's <svg> (pass x / y / width / height) and on the wormhole map cards (className).
import { SVGProps } from 'react';
import { STORM_COLOUR, StormType, lightOf } from './allianceStorms';

const EDGE = '#34465a';

export const AllianceStormIcon = ({
  type,
  strong,
  ...rest
}: { type: StormType; strong: boolean } & SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 32 30" {...rest} opacity={strong ? 1 : 0.7}>
    <path
      d="M8.5 21C4.5 21 3 18.5 3 16.5C3 13.8 5.2 11.8 7.8 12C8.3 8 11.6 5 15.6 5C19.4 5 22.5 7.6 23.3 11.2C26.6 11.1 29 13.6 29 16.3C29 19 27 21 24 21Z"
      fill={lightOf(STORM_COLOUR[type], strong ? 0.45 : 0.7)}
      stroke={EDGE}
      strokeWidth={1.8}
      strokeLinejoin="round"
    />
    <path d="M16 11.5L25.5 27.6H6.5Z" fill="#e8735a" stroke={EDGE} strokeWidth={1.8} strokeLinejoin="round" />
    <path d="M16 16.4V21.6" stroke={EDGE} strokeWidth={2.2} strokeLinecap="round" />
    <circle cx={16} cy={24.6} r={1.25} fill={EDGE} />
  </svg>
);
