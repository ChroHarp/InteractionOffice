export const VIRTUAL_H = 270;
export const GROUND_Y = 237;
export const STOP_SPACING = 960; // Exact 2x multiple of 480px corridor tile

export const STOPS = [
  {
    id: 'hero',
    index: '00',
    kind: 'hero',
    name: '星火石門',
    sceneLabel: '環狀遺跡入口',
    tagline: '奇幻遺跡環廊・53 項教學與研究工具起點',
    x: STOP_SPACING * 0,
    scene: './assets/ruins/scene-hero.png',
    standOffsetX: -108,
    accentColor: '#e8a85a',
    ambientTint: [18, 22, 46, 0.08],
    lights: [
      { dx: -128, dy: 148, radius: 42, color: '#ffbe66', flickerSpeed: 2.4, flickerAmp: 0.09 },
      { dx: 128, dy: 102, radius: 54, color: '#ffc86b', flickerSpeed: 2.1, flickerAmp: 0.08 },
      { dx: 204, dy: 128, radius: 48, color: '#ffc86b', flickerSpeed: 2.6, flickerAmp: 0.08 },
      { dx: 138, dy: 188, radius: 64, color: '#ff8a3d', flickerSpeed: 4.2, flickerAmp: 0.16 }
    ]
  },
  {
    id: 'admin',
    index: '01',
    kind: 'category',
    name: '行政業務',
    sceneLabel: '星紋書記亭',
    tagline: '堆滿卷軸與木箱的星紋書記亭',
    x: STOP_SPACING * 1,
    scene: './assets/ruins/scene-admin.png',
    standOffsetX: -108,
    accentColor: '#ffd973',
    ambientTint: [22, 20, 44, 0.08],
    lights: [
      { dx: -125, dy: 146, radius: 44, color: '#ffbe66', flickerSpeed: 1.6, flickerAmp: 0.16 },
      { dx: 30, dy: 126, radius: 52, color: '#ffd078', flickerSpeed: 1.4, flickerAmp: 0.18 },
      { dx: 90, dy: 152, radius: 74, color: '#ffe18a', flickerSpeed: 1.2, flickerAmp: 0.2 },
      { dx: 154, dy: 126, radius: 52, color: '#ffd078', flickerSpeed: 1.7, flickerAmp: 0.16 }
    ]
  },
  {
    id: 'games',
    index: '02',
    kind: 'category',
    name: '互動教具與遊戲',
    sceneLabel: '巨架圖書遺跡',
    tagline: '巨型古書架遺跡與互動桌遊閱覽台',
    x: STOP_SPACING * 2,
    scene: './assets/ruins/scene-games.png',
    standOffsetX: -108,
    accentColor: '#ff8078',
    ambientTint: [24, 18, 38, 0.08],
    lights: [
      { dx: -125, dy: 148, radius: 42, color: '#ffbe66', flickerSpeed: 2.2, flickerAmp: 0.08 },
      { dx: 34, dy: 120, radius: 48, color: '#ffc86e', flickerSpeed: 2.4, flickerAmp: 0.08 },
      { dx: 114, dy: 96, radius: 66, color: '#ffd076', flickerSpeed: 2.1, flickerAmp: 0.1 }
    ]
  },
  {
    id: 'math',
    index: '03',
    kind: 'category',
    name: '數學與研究工具',
    sceneLabel: '群星觀測遺跡',
    tagline: '星象觀測台與幾何石碑群',
    x: STOP_SPACING * 3,
    scene: './assets/ruins/scene-math.png',
    standOffsetX: -108,
    accentColor: '#8cf0ff',
    ambientTint: [10, 22, 50, 0.1],
    lights: [
      { dx: -125, dy: 148, radius: 42, color: '#ffbe66', flickerSpeed: 2.2, flickerAmp: 0.07 },
      { dx: 104, dy: 100, radius: 68, color: '#ffd27a', flickerSpeed: 1.8, flickerAmp: 0.08 },
      { dx: 174, dy: 112, radius: 52, color: '#7ee8ff', flickerSpeed: 1.6, flickerAmp: 0.12 },
      { dx: 192, dy: 148, radius: 42, color: '#ffbe66', flickerSpeed: 2.3, flickerAmp: 0.07 }
    ]
  },
  {
    id: 'class',
    index: '04',
    kind: 'category',
    name: '班級系統',
    sceneLabel: '徽章石碑聖壇',
    tagline: '榮譽石碑迴廊與翠綠旗幟公告牆',
    x: STOP_SPACING * 4,
    scene: './assets/ruins/scene-class.png',
    standOffsetX: -108,
    accentColor: '#63a682',
    ambientTint: [12, 26, 38, 0.08],
    lights: [
      { dx: -64, dy: 136, radius: 56, color: '#ffca72', flickerSpeed: 1.5, flickerAmp: 0.18 },
      { dx: 64, dy: 158, radius: 48, color: '#82d9a5', flickerSpeed: 1.2, flickerAmp: 0.14 },
      { dx: 182, dy: 136, radius: 56, color: '#ffca72', flickerSpeed: 1.7, flickerAmp: 0.18 }
    ]
  },
  {
    id: 'ai',
    index: '05',
    kind: 'category',
    name: 'AI 教學與備課',
    sceneLabel: '以太魔導實驗室',
    tagline: '宏偉魔導實驗室、浮空水晶核心與鍊金書案',
    x: STOP_SPACING * 5,
    scene: './assets/ruins/scene-ai.png',
    standOffsetX: -108,
    accentColor: '#c49eff',
    ambientTint: [22, 14, 48, 0.1],
    lights: [
      { dx: -125, dy: 146, radius: 42, color: '#ffbe66', flickerSpeed: 2.1, flickerAmp: 0.08 },
      { dx: -82, dy: 112, radius: 48, color: '#ffca70', flickerSpeed: 2.3, flickerAmp: 0.08 },
      { dx: 52, dy: 118, radius: 92, color: '#b78eff', flickerSpeed: 1.8, flickerAmp: 0.14 },
      { dx: -54, dy: 184, radius: 52, color: '#7ce8ff', flickerSpeed: 1.9, flickerAmp: 0.12 },
      { dx: 160, dy: 184, radius: 52, color: '#c49eff', flickerSpeed: 2.1, flickerAmp: 0.12 },
      { dx: 188, dy: 112, radius: 48, color: '#ffca70', flickerSpeed: 2.2, flickerAmp: 0.08 }
    ]
  },
  {
    id: 'automation',
    index: '06',
    kind: 'category',
    name: '自動化與開發工具',
    sceneLabel: '古齒輪水車遺構',
    tagline: '黃銅發條齒輪與乙太導流管線',
    x: STOP_SPACING * 6,
    scene: './assets/ruins/scene-automation.png',
    standOffsetX: -108,
    accentColor: '#3aa3bf',
    ambientTint: [10, 24, 46, 0.09],
    lights: [
      { dx: -125, dy: 148, radius: 42, color: '#ffbe66', flickerSpeed: 2.3, flickerAmp: 0.08 },
      { dx: 114, dy: 146, radius: 64, color: '#4ad8f5', flickerSpeed: 3.1, flickerAmp: 0.14 },
      { dx: 160, dy: 146, radius: 48, color: '#ffbe66', flickerSpeed: 2.2, flickerAmp: 0.08 },
      { dx: 186, dy: 96, radius: 50, color: '#4ad8f5', flickerSpeed: 3.4, flickerAmp: 0.14 }
    ]
  },
  {
    id: 'hardware',
    index: '07',
    kind: 'category',
    name: '硬體與 3D 設計',
    sceneLabel: '地火鍛造石窟',
    tagline: '矮人古窯熔爐與多面體設計工作台',
    x: STOP_SPACING * 7,
    scene: './assets/ruins/scene-hardware.png',
    standOffsetX: -108,
    accentColor: '#de9128',
    ambientTint: [30, 16, 20, 0.09],
    lights: [
      { dx: -125, dy: 148, radius: 42, color: '#ffbe66', flickerSpeed: 2.2, flickerAmp: 0.08 },
      { dx: 77, dy: 162, radius: 82, color: '#ff8a34', flickerSpeed: 5.2, flickerAmp: 0.15 },
      { dx: 188, dy: 134, radius: 52, color: '#ffc96e', flickerSpeed: 2.4, flickerAmp: 0.08 }
    ]
  }
];

export const RING_LEN = STOPS.length * STOP_SPACING;

// Interleaved 8-gap ring bridges: stone colonnade on gaps 2, 4, 6; unique anchor-matched forest bridges on 0, 1, 3, 5, 7
export const GAP_BRIDGES = [
  {
    id: 'bridge-00-01',
    x: STOP_SPACING * 0 + STOP_SPACING * 0.5,
    src: './assets/ruins/bridge-00-01.png',
    normal: './assets/ruins/maps/bridge-00-01-normal.png',
    mat: './assets/ruins/maps/bridge-00-01-mat.png',
    lanterns: []
  },
  {
    id: 'bridge-01-02',
    x: STOP_SPACING * 1 + STOP_SPACING * 0.5,
    src: './assets/ruins/bridge-01-02.png',
    normal: './assets/ruins/maps/bridge-01-02-normal.png',
    mat: './assets/ruins/maps/bridge-01-02-mat.png',
    lanterns: []
  },
  {
    id: 'corridor-ruins-2',
    x: STOP_SPACING * 2 + STOP_SPACING * 0.5,
    src: './assets/ruins/corridor-ruins.png',
    normal: './assets/ruins/maps/corridor-ruins-normal.png',
    mat: './assets/ruins/maps/corridor-ruins-mat.png',
    lanterns: [
      { dx: -123, dy: 148, radius: 48, color: '#ffbe63' },
      { dx: 120, dy: 148, radius: 48, color: '#ffbe63' }
    ]
  },
  {
    id: 'bridge-03-04',
    x: STOP_SPACING * 3 + STOP_SPACING * 0.5,
    src: './assets/ruins/bridge-03-04.png',
    normal: './assets/ruins/maps/bridge-03-04-normal.png',
    mat: './assets/ruins/maps/bridge-03-04-mat.png',
    lanterns: []
  },
  {
    id: 'corridor-ruins-4',
    x: STOP_SPACING * 4 + STOP_SPACING * 0.5,
    src: './assets/ruins/corridor-ruins.png',
    normal: './assets/ruins/maps/corridor-ruins-normal.png',
    mat: './assets/ruins/maps/corridor-ruins-mat.png',
    lanterns: [
      { dx: -123, dy: 148, radius: 48, color: '#ffbe63' },
      { dx: 120, dy: 148, radius: 48, color: '#ffbe63' }
    ]
  },
  {
    id: 'bridge-05-06',
    x: STOP_SPACING * 5 + STOP_SPACING * 0.5,
    src: './assets/ruins/bridge-05-06.png',
    normal: './assets/ruins/maps/bridge-05-06-normal.png',
    mat: './assets/ruins/maps/bridge-05-06-mat.png',
    lanterns: []
  },
  {
    id: 'corridor-ruins-6',
    x: STOP_SPACING * 6 + STOP_SPACING * 0.5,
    src: './assets/ruins/corridor-ruins.png',
    normal: './assets/ruins/maps/corridor-ruins-normal.png',
    mat: './assets/ruins/maps/corridor-ruins-mat.png',
    lanterns: [
      { dx: -123, dy: 148, radius: 48, color: '#ffbe63' },
      { dx: 120, dy: 148, radius: 48, color: '#ffbe63' }
    ]
  },
  {
    id: 'bridge-07-00',
    x: STOP_SPACING * 7 + STOP_SPACING * 0.5,
    src: './assets/ruins/bridge-07-00.png',
    normal: './assets/ruins/maps/bridge-07-00-normal.png',
    mat: './assets/ruins/maps/bridge-07-00-mat.png',
    lanterns: []
  }
];

export function wrapX(x) {
  return ((x % RING_LEN) + RING_LEN) % RING_LEN;
}

export function ringDelta(fromX, toX) {
  let d = wrapX(toX) - wrapX(fromX);
  if (d > RING_LEN * 0.5) d -= RING_LEN;
  if (d < -RING_LEN * 0.5) d += RING_LEN;
  return d;
}

export function ringDist(a, b) {
  return Math.abs(ringDelta(a, b));
}

export function getStopById(id) {
  return STOPS.find(s => s.id === id) || null;
}
