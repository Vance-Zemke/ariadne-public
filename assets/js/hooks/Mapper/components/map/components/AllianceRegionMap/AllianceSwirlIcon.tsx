// 24 Nov 2026: the icon of the region map's "Show known wormholes" button: a dark middle with curved arms
// turning round it, drawn in the button's own text colour
// 24 Nov 2026 (later): the svg sits inside a span that is built like the other buttons' font icons (same font, one
// unseen character), so the button lines up with its neighbours in a row that is aligned on the text line
export const AllianceSwirlIcon = () => (
  <span
    className="p-button-icon p-button-icon-left pi"
    style={{ position: 'relative', display: 'inline-block', width: 22 }}
    aria-hidden="true"
  >
    {'\u200b'}
    <svg
      style={{ position: 'absolute', left: 0, top: '50%', width: 22, height: 22, transform: 'translateY(-50%)' }}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none" />
      <path d="M15.60 12.00L16.36 13.22L16.66 14.83L16.36 16.65L15.37 18.48L13.69 20.05L11.40 21.13L8.66 21.50L5.69 21.01M14.55 14.55L14.22 15.94L13.30 17.29L11.79 18.37L9.80 18.96L7.51 18.89L5.12 18.03L2.92 16.36L1.17 13.91M12.00 15.60L10.78 16.36L9.17 16.66L7.35 16.36L5.52 15.37L3.95 13.69L2.87 11.40L2.50 8.66L2.99 5.69M9.45 14.55L8.06 14.22L6.71 13.30L5.63 11.79L5.04 9.80L5.11 7.51L5.97 5.12L7.64 2.92L10.09 1.17M8.40 12.00L7.64 10.78L7.34 9.17L7.64 7.35L8.63 5.52L10.31 3.95L12.60 2.87L15.34 2.50L18.31 2.99M9.45 9.45L9.78 8.06L10.70 6.71L12.21 5.63L14.20 5.04L16.49 5.11L18.88 5.97L21.08 7.64L22.83 10.09M12.00 8.40L13.22 7.64L14.83 7.34L16.65 7.64L18.48 8.63L20.05 10.31L21.13 12.60L21.50 15.34L21.01 18.31M14.55 9.45L15.94 9.78L17.29 10.70L18.37 12.21L18.96 14.20L18.89 16.49L18.03 18.88L16.36 21.08L13.91 22.83" />
    </svg>
  </span>
);
