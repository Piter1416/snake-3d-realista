// Constantes y estado global compartido del juego.
// Tamaño del tablero (celdas por lado). Es una variable "viva": los módulos que la importan ven el valor actual.
export const CAM_NAMES = { fija: 'Fija (4 flechas)', primera: 'Primera persona (2 flechas)' };
// Cámara fija: 4 posiciones de zoom (1 = todo el mapa … 4 = cerca, siguiendo a la serpiente)
export const ZOOMS = [1, 0.72, 0.5, 0.32];
export const GRID_SIZES = { pequeño: 15, mediano: 25, grande: 35, enorme: 45 };
export let GRID = parseInt(localStorage.getItem('snake3d_grid') || '25', 10);
export function setGrid(n) { GRID = n; localStorage.setItem('snake3d_grid', String(n)); }
export const TICK_EASY = 200, TICK_NORMAL = 140, TICK_HARD = 90;

export const state = {
  segments: [],
  // Posiciones visuales por segmento (interpolación entre ticks)
  vis: { pos: [], prev: [], target: [], tickStart: 0 },
  autoQuality: !localStorage.getItem('snake3d_quality_manual'), // baja la calidad sola si hay pocos FPS
  foodType: localStorage.getItem('snake3d_food') || 'manzana',
  snakeType: localStorage.getItem('snake3d_snake') || 'cascabel',
  dir: { x: 1, y: 0 },
  nextDir: { x: 1, y: 0 },
  camMode: localStorage.getItem('snake3d_cam2') || 'fija',   // 'fija' (principal, 4 flechas) | 'primera' (2 flechas)
  zoomLevel: Math.min(3, Math.max(0, parseInt(localStorage.getItem('snake3d_zoom') || '0', 10))),
  zoom: 1,                 // zoom de la cámara fija (rueda del ratón / pellizco)
  mode: 'campaign',        // 'campaign' (niveles 1–100) | 'free' (modo libre)
  level: 1, goal: 0, eaten: 0, runCoins: 0,
  inputQueue: [],          // giros pendientes (se consume uno por tick)
  food: { x: 0, y: 0 },
  foodMesh: null,
  score: 0,
  highScore: 0,
  tickMs: TICK_NORMAL,
  difficulty: 'Normal',
  inMenu: true,
  running: false,
  paused: false,
  gameOverState: false,
  tickCount: 0,
  lastTick: 0,
  accumulated: 0,
  lastFrame: 0,
  lastEatTime: 0,
  currentTheme: localStorage.getItem('snake3d_theme') || 'bosque',
  timeOfDay: 0.38,        // 0 = medianoche, 0.5 = mediodía
  autoDayNight: true,
  dayLength: 240,         // segundos por día completo
  initDone: false,
};
