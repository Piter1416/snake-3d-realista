// Definición de los 10 tipos de serpiente (radio, colores, patrón, wiggle, cascabel, capucha...).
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
  cobra: {
    nombre: 'Cobra real', radius: 0.3, colorHead: 0x6a5a34, colorTail: 0x3a301c,
    pattern: 'fineBands', accent: 0xd8c890, scaleRepeat: 2,
    wiggle: 1.0, wiggleSpeed: 5.5, rattle: false, head: 'round', pupil: 'round', hood: true,
  },
  anaconda: {
    nombre: 'Anaconda', radius: 0.42, colorHead: 0x5a6a2a, colorTail: 0x34401a,
    pattern: 'ovalSpots', accent: 0x14180a, scaleRepeat: 1, rough: true,
    wiggle: 0.6, wiggleSpeed: 3.8, rattle: false, head: 'round', pupil: 'round',
  },
  mamba: {
    nombre: 'Mamba negra', radius: 0.22, colorHead: 0x4a4e52, colorTail: 0x24272a,
    pattern: 'solid', accent: 0x24272a, scaleRepeat: 2,
    wiggle: 1.5, wiggleSpeed: 8.5, rattle: false, head: 'round', pupil: 'round',
  },
  reticulada: {
    nombre: 'Pitón reticulada', radius: 0.34, colorHead: 0xc9a050, colorTail: 0x8a6a30,
    pattern: 'lattice', accent: 0x2a1c0c, scaleRepeat: 1,
    wiggle: 0.8, wiggleSpeed: 4.2, rattle: false, head: 'round', pupil: 'round',
  },
  liga: {
    nombre: 'Culebra listada', radius: 0.18, colorHead: 0x2a3a22, colorTail: 0x1e2a18,
    pattern: 'stripes', accent: 0xe6dc5a, scaleRepeat: 2,
    wiggle: 1.7, wiggleSpeed: 9.5, rattle: false, head: 'round', pupil: 'round',
  },
};
