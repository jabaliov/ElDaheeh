const P: Record<string, string> = {
  home: 'M4 11.5 12 4l8 7.5M6 10v10h12V10', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  star: 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z', note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.500 8.500h7M8.500 12h4',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M15.500 15.500 20.500 20.500', speech: 'M4 5h16v11H10l-4.500 4v-4H4zM8 9h8M8 12h5',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', check: 'm5 12.500 4.500 4.500L19 7.500', x: 'M6 6l12 12M18 6 6 18',
  chevron: 'm7 10 5 5 5-5', next: 'M15 5l-7 7 7 7', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 8v4.500l3 1.500', book: 'M5 4h13v16H5zM15 4v16',
  play: 'M8 5v14l11-7z', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', down: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14',
  dice: 'M4 4h16v16H4zM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01', back: 'M9 5l7 7-7 7', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', expand: 'M14 4h6v6M20 4l-8 8M10 20H4v-6M4 20l8-8',
};
export const Icon = ({ n, fill }: { n: string; fill?: boolean }) => (
  <svg viewBox="0 0 24 24" width="1.25em" height="1.25em" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={P[n]} /></svg>
);
