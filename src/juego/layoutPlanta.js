// Posiciones de las máquinas en la rejilla 14 x 14. Las comparten la vista
// 2.5D de Phaser y la vista 3D de Three.js para que ambas cuenten la misma
// planta.
export const CELDAS = {
  silo: { x: 1, y: 7 },
  t1: { x: 5, y: 2 },
  t2: { x: 3, y: 6 },
  t3: { x: 12, y: 2 },
  caldera: { x: 2, y: 9 },
  chiller: { x: 5, y: 10 },
  embotelladora: { x: 9, y: 7 },
  cuarto: { x: 13, y: 11 }
};

export const NOMBRES_MAQUINA = {
  silo: 'Silo',
  t1: 'Tanque 1',
  t2: 'Tanque 2',
  t3: 'Tanque 3',
  caldera: 'Caldera',
  chiller: 'Bomba de frío',
  embotelladora: 'Embotelladora',
  cuarto: 'Cuarto frío'
};
