import diorama from '../arte/portada/diorama.webp';
import fuenteTecnica from '../arte/portada/chakra-petch-bold.woff2';
import { PALETA, hex } from '../arte/paleta.js';
import { NOMBRE_FUENTE_TECNICA, texto } from './estilos.js';
import { configurarCamara } from './camara.js';

export class Arranque extends Phaser.Scene {
  constructor() {
    super('Arranque');
  }

  preload() {
    configurarCamara(this).setBackgroundColor('#070d12');
    texto(this, 480, 233, 'DairyCraft 2.5D', {
      fontSize: '32px', fontStyle: 'bold', color: hex(PALETA.acento)
    }).setOrigin(0.5);
    texto(this, 480, 271, 'Cargando la planta…', {
      fontSize: '12px', color: hex(PALETA.textoSuave)
    }).setOrigin(0.5);

    this.add.rectangle(350, 293, 260, 3, PALETA.panelBorde).setOrigin(0);
    const barra = this.add.rectangle(350, 293, 260, 3, PALETA.frio).setOrigin(0).setScale(0, 1);
    const dibujar = (progreso) => barra.setScale(progreso, 1);
    this.load.on('progress', dibujar);
    this.load.once('complete', () => this.load.off('progress', dibujar));
    this.load.image('diorama-portada', diorama);
    this.load.font(NOMBRE_FUENTE_TECNICA, fuenteTecnica, 'woff2', { weight: '700' });
  }

  create() {
    this.scene.start('Titulo');
  }
}
