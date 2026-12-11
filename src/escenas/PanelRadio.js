import { PALETA, hex } from '../arte/paleta.js';
import { mensajeDeRadio } from '../juego/radio.js';
import { boton, FUENTE, FUENTE_TECNICA, MONO, panel, texto } from './estilos.js';

const TONOS = { normal: PALETA.frio, espera: PALETA.espera, fallo: 0xff8a81 };

export class PanelRadio {
  constructor(escena) {
    this.escena = escena;
    this.sim = escena.sim;
    this.visible = false;
    this.formal = false;
    this.voz = false;
    this.siguienteLectura = 0;
    this.sintesis = window.speechSynthesis;
    this.fondo = panel(escena, 277, 431, 406, 101, 0.98, PALETA.frio);
    this.bloqueo = escena.add.zone(480, 482, 406, 101).setInteractive();
    this.emisora = texto(escena, 294, 440, 'Radio', {
      fontFamily: FUENTE_TECNICA, fontSize: '15px', fontStyle: 'bold', color: hex(PALETA.frio)
    });
    this.mensaje = texto(escena, 294, 466, '', {
      fontSize: '12px', wordWrap: { width: 371 }, lineSpacing: 1
    });
    [4, 7, 10, 6, 3].forEach((alto, i) => {
      this.fondo.fillStyle(PALETA.frio, 0.65).fillRect(294 + i * 4, 523 - alto, 2, alto);
    });
    this.canales = texto(escena, 321, 514, 'Canal en vivo', {
      fontSize: '9px', fontFamily: MONO, color: hex(PALETA.textoSuave)
    });
    this.idioma = boton(escena, 550, 449, 93, 24, 'Modo: claro', () => {
      this.formal = !this.formal;
      this.idioma.setLabel(this.formal ? 'Modo: técnico' : 'Modo: claro');
      this.leer(false);
    });
    this.audio = boton(escena, 634, 449, 70, 24, 'Voz: no', () => {
      this.voz = !this.voz;
      this.audio.setLabel(this.voz ? 'Voz: sí' : 'Voz: no');
      if (this.voz) this.leer(true);
      else this.sintesis?.cancel();
    });
    this.mostrar(false);
    this.audio.setEnabled(Boolean(this.sintesis && window.SpeechSynthesisUtterance));
    const silenciar = () => { if (this.voz) this.sintesis.cancel(); };
    escena.events.on('pause', silenciar);
    escena.events.once('shutdown', () => {
      silenciar();
      escena.events.off('pause', silenciar);
    });
  }

  mostrar(visible) {
    this.visible = visible;
    for (const obj of [this.fondo, this.bloqueo, this.emisora, this.mensaje, this.canales,
      this.idioma.fondo, this.idioma.label, this.audio.fondo, this.audio.label]) obj.setVisible(visible);
    if (visible) this.leer(false);
    else if (this.voz) this.sintesis.cancel();
  }

  actualizar(tiempo) {
    if (!this.visible || tiempo < this.siguienteLectura) return;
    this.siguienteLectura = tiempo + 2000;
    this.leer(true);
  }

  leer(conVoz) {
    const planta = this.escena.scene.get('Planta');
    const m = mensajeDeRadio(this.sim, planta.tanqueSeleccionado);
    const linea = this.formal ? m.tecnico : m.claro;
    this.emisora.setText(m.fuente).setColor(hex(TONOS[m.tono]));
    this.mensaje.setText(linea).setFontFamily(this.formal ? MONO : FUENTE);
    const clave = `${m.fuente}|${linea}`;
    if (!conVoz || !this.voz || this.hablado === clave || this.sintesis.speaking || document.hidden) return;
    const frase = new SpeechSynthesisUtterance(linea);
    frase.lang = 'es';
    this.hablado = clave;
    const voz = this.sintesis.getVoices().find((v) => v.localService && /^es\b/i.test(v.lang));
    if (voz) frase.voice = voz;
    this.sintesis.speak(frase);
  }
}
