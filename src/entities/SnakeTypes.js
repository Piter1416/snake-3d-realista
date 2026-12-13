// Definición de los tipos de serpiente (radio, colores, patrón, wiggle, cascabel...).
export const SNAKE_TYPES = {
  piton: {
    nombre: 'Pitón verde', radius: 0.36, colorHead: 0x7a9a2a, colorTail: 0x3b5a1a,
    pattern: 'blotches', accent: 0x2a3d12, scaleRepeat: 1,
    wiggle: 0.8, wiggleSpeed: 4.5, rattle: false, head: 'round', pupil: 'round',
  },
  cascabel: {
    nombre: 'Cascabel', radius: 0.3, colorHead: 0x9a7240, colorTail: 0x5a4226,
    pattern: 'bands', accent: 0xe8d8b0, scaleRepeat: 2,
    wiggle: 1.0, wiggleSpeed: 6.5, rattle: true, head: 'round', pupil: 'round',
  },
  coral: {
    nombre: 'Serpiente coral', radius: 0.2, colorHead: 0xd62828, colorTail: 0xd62828,
    pattern: 'coral', accent: 0x151515, scaleRepeat: 2,
    wiggle: 1.6, wiggleSpeed: 9, rattle: false, head: 'round', pupil: 'round',
  },
  vibora: {
    nombre: 'Víbora', radius: 0.28, colorHead: 0x8a9460, colorTail: 0x4a5330,
    pattern: 'zigzag', accent: 0x25291a, scaleRepeat: 2, rough: true,
    wiggle: 1.1, wiggleSpeed: 6, rattle: false, head: 'triangular', pupil: 'vertical',
  },
  magica: {
    nombre: 'Serpiente mágica', radius: 0.3, colorHead: 0x35e0c0, colorTail: 0x6a3df0,
    pattern: 'glow', accent: 0xffffff, scaleRepeat: 2,
    wiggle: 1.2, wiggleSpeed: 5, rattle: false, head: 'round', pupil: 'round',
    emissive: 0x2a9a88, trail: true,
  },
};
