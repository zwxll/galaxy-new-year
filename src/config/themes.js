/**
 * 2027 新年星辰花树主题预设与画质档位配置
 * 每个主题包含 5 组 HDR 调色板颜色（对应星辰花树繁花层次）、
 * 年份立体数字色、星冠光晕色、宇宙背景渐变、地面薄雾、极光与星云色彩。
 */

export const THEMES = {
  pinkGold: {
    id: 'pinkGold',
    name: '绯樱流金',
    swatch: 'linear-gradient(135deg, #ffd89b 0%, #f79ac0 50%, #8ec5fc 100%)',
    accent: '#f9b8cf',
    accentSoft: 'rgba(249, 184, 207, 0.24)',
    palette: [
      [2.38, 1.08, 1.56], // 0: 绯樱玫瑰粉
      [2.65, 1.92, 1.12], // 1: 香槟流金
      [1.18, 1.88, 2.75], // 2: 星河冰蓝
      [2.68, 1.48, 2.12], // 3: 柔霞浅粉
      [3.05, 2.86, 3.05], // 4: 霜雪珍珠白
    ],
    ageColor: [3.65, 2.65, 1.58],
    starBody: [3.85, 2.25, 1.05],
    starCore: [10.0, 9.2, 6.2],
    skyBase: [0.005, 0.004, 0.010],
    skyGlow: [0.014, 0.008, 0.020],
    floorHaze: [0.020, 0.011, 0.026],
    auroraA: [0.12, 0.50, 0.72],
    auroraB: [0.58, 0.18, 0.58],
    nebulaA: [0.78, 0.22, 0.56],
    nebulaB: [0.78, 0.50, 0.18],
    ribbonColor: [2.85, 2.20, 2.55],
    textColor: '#fdeef4',
    textShadow: '0 1px 2px #000, 0 0 6px #f7bfd6, 0 0 18px #e48bb0',
    sparkColors: [
      [3.9, 3.0, 1.5],
      [3.8, 2.0, 3.0],
      [2.1, 3.4, 4.1],
    ],
  },
  classicEmerald: {
    id: 'classicEmerald',
    name: '经典绿金',
    swatch: 'linear-gradient(135deg, #ffd866 0%, #34e0a1 35%, #48a8ff 70%, #cf7bff 100%)',
    accent: '#f8d47b',
    accentSoft: 'rgba(248, 212, 123, 0.24)',
    palette: [
      [3.45, 2.25, 0.38], // 0: 炽热流金
      [0.28, 2.85, 1.72], // 1: 翡翠极光绿
      [0.35, 1.85, 3.65], // 2: 璀璨星海蓝
      [2.55, 0.62, 3.35], // 3: 霓虹紫罗兰
      [3.55, 3.35, 3.15], // 4: 璀璨星钻白
    ],
    ageColor: [3.85, 2.92, 1.12],
    starBody: [3.65, 2.35, 0.72],
    starCore: [9.8, 8.9, 6.5],
    skyBase: [0.003, 0.006, 0.011],
    skyGlow: [0.010, 0.018, 0.038],
    floorHaze: [0.022, 0.032, 0.056],
    auroraA: [0.08, 0.55, 0.48],
    auroraB: [0.34, 0.24, 0.78],
    nebulaA: [0.16, 0.46, 0.72],
    nebulaB: [0.62, 0.34, 0.16],
    ribbonColor: [2.95, 2.48, 1.48],
    textColor: '#fdf2d6',
    textShadow: '0 1px 2px #000, 0 0 6px #f6d37b, 0 0 18px #d78a35',
    sparkColors: [
      [4.3, 2.9, 0.7],
      [0.8, 2.6, 4.5],
      [0.7, 3.9, 2.4],
      [3.6, 1.3, 4.4],
    ],
  },
  auroraIce: {
    id: 'auroraIce',
    name: '星河冰蓝',
    swatch: 'linear-gradient(135deg, #b8f6ff 0%, #5e9bff 100%)',
    accent: '#9eeeff',
    accentSoft: 'rgba(158, 238, 255, 0.24)',
    palette: [
      [0.38, 1.38, 3.25], // 0: 深空星海蓝
      [0.45, 2.35, 3.55], // 1: 冰川晶蓝
      [0.42, 2.85, 2.25], // 2: 极光青翠
      [3.35, 2.28, 0.62], // 3: 香槟暖金
      [2.95, 3.22, 3.55], // 4: 霜雪银白
    ],
    ageColor: [2.75, 3.65, 4.05],
    starBody: [1.95, 3.05, 3.95],
    starCore: [9.0, 9.8, 10.6],
    skyBase: [0.003, 0.006, 0.012],
    skyGlow: [0.006, 0.014, 0.024],
    floorHaze: [0.009, 0.024, 0.040],
    auroraA: [0.06, 0.64, 0.82],
    auroraB: [0.18, 0.36, 0.86],
    nebulaA: [0.14, 0.50, 0.84],
    nebulaB: [0.12, 0.68, 0.62],
    ribbonColor: [1.92, 2.95, 3.45],
    textColor: '#e6f7ff',
    textShadow: '0 1px 2px #000, 0 0 6px #9ae8ff, 0 0 18px #58a6ff',
    sparkColors: [
      [1.9, 3.5, 4.2],
      [1.6, 3.9, 3.2],
      [3.9, 4.2, 4.5],
    ],
  },
  violetNebula: {
    id: 'violetNebula',
    name: '紫霞星梦',
    swatch: 'linear-gradient(135deg, #c9a0ff 0%, #ff7ec9 60%, #ffd48e 100%)',
    accent: '#dbb6ff',
    accentSoft: 'rgba(219, 182, 255, 0.24)',
    palette: [
      [1.42, 0.82, 2.35], // 0: 深空靛紫
      [2.05, 1.24, 2.72], // 1: 梦幻紫罗兰
      [2.55, 1.22, 2.38], // 2: 绯樱洋红
      [2.65, 2.02, 1.55], // 3: 香槟柔金
      [3.15, 2.86, 3.45], // 4: 月光淡紫
    ],
    ageColor: [3.65, 2.25, 3.05],
    starBody: [3.15, 2.25, 3.75],
    starCore: [9.6, 9.0, 10.4],
    skyBase: [0.006, 0.004, 0.012],
    skyGlow: [0.015, 0.007, 0.024],
    floorHaze: [0.024, 0.011, 0.036],
    auroraA: [0.60, 0.18, 0.84],
    auroraB: [0.80, 0.20, 0.58],
    nebulaA: [0.54, 0.18, 0.82],
    nebulaB: [0.82, 0.26, 0.62],
    ribbonColor: [2.68, 2.02, 3.25],
    textColor: '#f4eaff',
    textShadow: '0 1px 2px #000, 0 0 6px #d6a4ff, 0 0 18px #a15eff',
    sparkColors: [
      [3.4, 2.2, 4.2],
      [3.9, 2.0, 3.4],
      [4.1, 3.5, 2.2],
    ],
  },
};

export const THEME_ORDER = ['classicEmerald', 'pinkGold', 'auroraIce', 'violetNebula'];

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: '流畅',
    scaleDesktop: 0.16,
    scaleMobile: 0.12,
    maxDpr: 1.0,
    maxDim: 1280,
    sizeBoost: 1.24,
  },
  medium: {
    id: 'medium',
    label: '标准',
    scaleDesktop: 0.30,
    scaleMobile: 0.20,
    maxDpr: 1.25,
    maxDim: 1600,
    sizeBoost: 1.14,
  },
  high: {
    id: 'high',
    label: '精细',
    scaleDesktop: 0.56,
    scaleMobile: 0.35,
    maxDpr: 1.5,
    maxDim: 1920,
    sizeBoost: 1.04,
  },
};
