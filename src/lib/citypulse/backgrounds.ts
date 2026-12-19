// The three Sahiwal photos live in public/backgrounds/. They are shown with object-cover and no blur filter.
// top/bottom set the dark scrim for each photo (bright sky or lawn needs a stronger one) so text stays readable.
export const slides = [
  { src: '/backgrounds/sahiwal-highway.jpg', top: 0.5, bottom: 0.7, pos: 'center' },
  { src: '/backgrounds/sahiwal-lawn.jpg', top: 0.58, bottom: 0.76, pos: 'center 62%' },
  { src: '/backgrounds/sahiwal-monument.jpg', top: 0.55, bottom: 0.78, pos: 'center 38%' },
];
// Form, inspection and data pages keep one still photo so nothing moves behind the work.
// The overview and the login page run the slideshow.
const still: Record<string, number> = {
  '/map': 0, '/issues': 0, '/maintenance': 0,
  '/report': 1, '/detection': 1, '/settings': 1,
  '/analytics': 2, '/assistant': 2,
};
export const sceneFor = (path: string): { still: number | null } => ({ still: path in still ? still[path] : null });
