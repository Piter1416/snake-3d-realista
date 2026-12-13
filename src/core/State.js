// Constantes y estado global compartido del juego.
export const GRID = 15;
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
