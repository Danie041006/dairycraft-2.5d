import { Arranque } from './escenas/Arranque.js';
import { Titulo } from './escenas/Titulo.js';
import { Planta } from './escenas/Planta.js';
import { HUDJuego } from './escenas/HUDJuego.js';
import { HUDMaquina } from './escenas/HUDMaquina.js';
import { Inspector } from './escenas/Inspector.js';
import { Resultados } from './escenas/Resultados.js';
import { VistaPetri } from './escenas/VistaPetri.js';
import { Autopsia } from './escenas/Autopsia.js';
import { MesaTokens } from './escenas/MesaTokens.js';
import { PanelMarkov } from './escenas/PanelMarkov.js';
import { ANCHO_JUEGO, ALTO_JUEGO, WEBGL_ACELERADO } from './vista/calidad.js';

// Phaser 4.2.1 se carga por CDN en index.html; aquí se usa el objeto global.
const config = {
  type: WEBGL_ACELERADO ? Phaser.AUTO : Phaser.CANVAS,
  width: ANCHO_JUEGO,
  height: ALTO_JUEGO,
  parent: 'game-container',
  transparent: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  render: {
    antialias: true,
    roundPixels: false,
    powerPreference: 'high-performance'
  },
  scene: [Arranque, Titulo, Planta, HUDJuego, HUDMaquina, VistaPetri, Inspector, Resultados, Autopsia, MesaTokens, PanelMarkov]
};

// Se expone para depuración en la consola del navegador.
window.game = new Phaser.Game(config);
