// Constantes y estado global compartido del juego.
// Tamaño del tablero (celdas por lado). Es una variable "viva": los módulos que la importan ven el valor actual.
export const CAM_NAMES = { fija: 'Fija (4 flechas)', primera: 'Primera persona (2 flechas)' };
// Cámara fija: zoom libre (1 = todo el mapa; menor = más cerca). Se guarda y se mantiene entre niveles y sesiones.
export const ZOOM_MIN = 0.3, ZOOM_MAX = 1.4;
export const GRID_SIZES = { pequeño: 15, mediano: 25, grande: 35, enorme: 45 };
export let GRID = parseInt(localStorage.getItem('snake3d_grid') || '25', 10);
// persist=false: tamaño temporal (la campaña fija el tablero por nivel sin tocar tu preferencia del modo libre)
export function setGrid(n, persist = true) { GRID = n; if (persist) localStorage.setItem('snake3d_grid', String(n)); }
export const savedGrid = () => parseInt(localStorage.getItem('snake3d_grid') || '25', 10);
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
  zoom: Math.min(1.4, Math.max(0.3, parseFloat(localStorage.getItem('snake3d_zoomv') || '1'))),   // zoom de la cámara fija
  touchPad: localStorage.getItem('snake3d_pad') || 'dpad',   // controles táctiles: 'dpad' (cruceta) | 'swipe' (solo deslizar)
  mode: 'campaign',        // 'campaign' (niveles 1–100) | 'free' (modo libre)
  level: 1, goal: 0, eaten: 0, runCoins: 0,
  inputQueue: [],          // giros pendientes (se consume uno por tick)
  food: { x: 0, y: 0 },
  foodMesh: null,
  score: 0,
  highScore: 0,
  tickMs: TICK_NORMAL,
  difficulty: 'Normal',
  group: 'camino',   // grupo de niveles: 'camino' | 'maravillas'
  camExt: 0,         // alcance total (con monumentos al fondo) para encuadrar la cámara fija
  ring: 0,           // alcance del recinto de la maravilla activa (0 = ninguno)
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
