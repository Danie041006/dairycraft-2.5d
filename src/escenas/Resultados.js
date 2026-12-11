import { PALETA, hex } from '../arte/paleta.js';
import { texto, boton, chip, panel, separar, formatoTiempo, FUENTE_TECNICA, MONO } from './estilos.js';
import { configurarCamara } from './camara.js';
import { DEMANDA } from '../juego/demandaLeche.js';
import { abrirMineriaTurno } from './mineriaTurno.js';

export class Resultados extends Phaser.Scene {
  constructor() {
    super('Resultados');
  }

  init(data) {
    this.sim = data.simulador;
    this.datos = data.data;
    this.resumen = this.datos.resumen;
  }

  create() {
    configurarCamara(this);
    this.scene.bringToTop('Resultados');
    this.scene.stop('HUDMaquina');
    this.scene.stop('Inspector');
    this.scene.stop('VistaPetri');
    if (this.scene.isActive('HUDJuego')) {
      this.scene.setVisible(false, 'HUDJuego');
      this.scene.pause('HUDJuego');
    }

    this.add.rectangle(0, 0, 960, 540, 0x000000, 0.58).setOrigin(0).setInteractive();
    panel(this, 80, 30, 800, 480);

    const deadlock = this.datos.motivo === 'deadlock';
    const exito = this.datos.exito;
    const colorTitulo = deadlock ? PALETA.fallo : exito ? PALETA.operacion : PALETA.espera;

    this.add.rectangle(110, 55, 3, 10, PALETA.acento).setOrigin(0);
    texto(this, 121, 48, deadlock ? 'GAME OVER POR INTERBLOQUEO' : exito ? 'TURNO COMPLETADO · VICTORIA' : 'TURNO COMPLETADO', {
      fontFamily: FUENTE_TECNICA,
      fontSize: '24px',
      color: hex(colorTitulo),
      fontStyle: 'bold',
      letterSpacing: 2
    });
    if (this.sim.demanda) {
      boton(this, 785, 61, 130, 30, 'Ver demanda', () => {
        this.scene.launch('PanelMarkov', { simulador: this.sim, escenas: ['Resultados'], resultado: true });
      }, { color: 0x403166, borde: PALETA.demanda[2], fontSize: '13px' });
    }
    const abrirMineria = () => abrirMineriaTurno(this.datos.traza);
    boton(this, this.sim.demanda ? 645 : 785, 61, 138, 30, 'Minería del turno', abrirMineria, {
      color: 0x624329, borde: PALETA.acento, fontSize: '13px'
    });
    this.input.keyboard?.on('keydown-N', (evento) => {
      if (evento.repeat || evento.altKey || evento.ctrlKey || evento.metaKey || this.scene.isActive('VistaPetri')) return;
      abrirMineria();
    });
    texto(this, 110, 80, deadlock
      ? 'El marcado actual no habilita ninguna transición: espera circular entre vapor, frío y cuarto frío.'
      : exito
        ? 'La planta cumplió la meta de producción sin deadlock.'
        : 'El turno terminó; no se alcanzaron los 6 lotes embotellados.', {
      fontSize: '10px',
      color: hex(PALETA.textoSuave),
      wordWrap: { width: 740 }
    });

    const regla = this.add.graphics();
    regla.lineStyle(1, PALETA.metal, 0.32);
    regla.lineBetween(110, 97, 849, 97);
    regla.lineBetween(444, 110, 444, 328);
    regla.fillStyle(PALETA.acento, 0.85);
    regla.fillRect(110, 96, 30, 2);

    // Bloque izquierdo: puntaje y estadísticas
    chip(this, 110, 110, 'PUNTAJE', { fontSize: '9px', color: PALETA.textoSuave });
    texto(this, 110, 124, separar(this.resumen.puntuacion), {
      fontSize: '34px',
      color: hex(PALETA.acento),
      fontFamily: MONO,
      fontStyle: 'bold'
    });
    const e = this.resumen.estadisticas;
    const filas = [
      ['Lotes embotellados', `${e.botellas}  (meta ${6})`],
      ['Fallos de máquina', String(e.fallos)],
      ['Reparaciones CIP', `${e.reparaciones} válidas · ${e.reparacionesFallidas} inválidas`],
      ['Intentos bloqueados', String(e.intentosBloqueados)],
      ['Desbordes del silo', String(e.desbordes)],
      ['Deadlocks evitados', String(e.deadlocksEvitados)],
      ['Tiempo de simulación', `${formatoTiempo(this.resumen.tiempo)} / 03:00`]
    ];
    filas.forEach(([k, v], i) => {
      texto(this, 110, 180 + i * 24, k, { fontSize: '10px', color: hex(PALETA.textoSuave) });
      texto(this, 300, 180 + i * 24, v, { fontSize: '10px', color: hex(PALETA.texto) });
    });

    // Bloque derecho: logros
    chip(this, 470, 110, 'LOGROS', { fontSize: '9px', color: PALETA.textoSuave });
    this.resumen.logros.forEach((l, i) => {
      const y = 128 + i * 33;
      texto(this, 470, y, l.ganado ? '✓' : '○', {
        fontSize: '14px',
        color: hex(l.ganado ? PALETA.operacion : PALETA.textoSuave),
        fontFamily: MONO
      });
      texto(this, 492, y, l.nombre, {
        fontSize: '11px',
        color: hex(l.ganado ? PALETA.leche : PALETA.textoSuave)
      });
      texto(this, 492, y + 13, l.descripcion, {
        fontSize: '8px',
        color: hex(PALETA.textoSuave),
        wordWrap: { width: 330 }
      });
    });
    if (this.sim.demanda) {
      const { estado, pasos } = this.sim.demanda;
      texto(this, 470, 324, `Demanda final: ${DEMANDA.estados[estado]} · ${pasos.length} pasos registrados`, {
        color: hex(PALETA.demanda[estado]), fontSize: '10px'
      });
    }

    // Bloque inferior: deadlock o resumen
    if (deadlock) {
      const obj = this.datos.marcadoObj ?? {};
      const marcado = Object.entries(obj)
        .map(([k, v]) => `${k}=${v}`)
        .join(' · ');
      chip(this, 110, 340, 'Marcado muerto', { fontSize: '9px', color: PALETA.fallo });
      texto(this, 110, 354, `[${marcado}]`, {
        fontSize: '8px',
        color: hex(PALETA.texto),
        fontFamily: MONO,
        wordWrap: { width: 740 }
      });
      chip(this, 110, 378, 'Secuencia de disparos', { fontSize: '9px', color: PALETA.acento });
      texto(this, 110, 392, `últimos ${Math.min(12, (this.datos.secuencia ?? []).length)}: ${(this.datos.secuencia ?? []).slice(-12).join(' → ') || '—'}`, {
        fontSize: '8px',
        color: hex(PALETA.textoSuave),
        fontFamily: MONO,
        wordWrap: { width: 740 }
      });
      texto(this, 110, 424, `Prevención: ${this.datos.prevencion}`, {
        fontSize: '8px',
        color: hex(PALETA.espera),
        wordWrap: { width: 740 }
      });
    } else {
      chip(this, 110, 340, 'Conformidad con el modelo', { fontSize: '9px', color: PALETA.acento });
      texto(this, 110, 356, `Cada lote salió por δ y por el disparo de una transición. El monitor Cupo_frio quedó ${this.resumen.monitorActivo ? 'activo' : 'inactivo'}; el radar cerró en ${this.resumen.radar?.color ?? '—'}.`, {
        fontSize: '9px',
        color: hex(PALETA.textoSuave),
        wordWrap: { width: 740 }
      });
      texto(this, 110, 390, `Meta: ${6} lotes · logrados: ${e.botellas} · ${exito ? 'victoria' : 'sin victoria'} · tiempo restante: ${formatoTiempo(this.resumen.tiempoRestante)}`, {
        fontSize: '9px',
        color: hex(PALETA.texto)
      });
      texto(this, 110, 414, 'Prueba el modo de prevención: activa Cupo_frio antes de llenar el cuarto frío y observa el radar.', {
        fontSize: '8px',
        color: hex(PALETA.espera)
      });
    }

    // Botones
    const reintento = deadlock && this.datos.puntoSeguro;
    boton(this, reintento ? 180 : 190, 478, 138, 34, 'Jugar otro turno', () => this.otroTurno(), {
      color: PALETA.operacion,
      hover: 0x38b86c,
      fontSize: '11px',
      textoColor: PALETA.leche
    });
    if (reintento) {
      boton(this, 334, 478, 158, 34, 'Reintentar desde el verde', () => this.reintentarSeguro(), {
        color: PALETA.mantenimiento,
        hover: 0x4f92ea,
        fontSize: '10px',
        textoColor: PALETA.leche
      });
    }
    boton(this, reintento ? 492 : 394, 478, 144, 34, 'Autopsia del turno', () => {
      this.scene.launch('Autopsia', { simulador: this.sim, traza: this.datos.traza });
      this.scene.bringToTop('Autopsia');
    }, { color: 0x286273, borde: PALETA.frio, fontSize: '12px' });
    boton(this, reintento ? 640 : 582, 478, 132, 34, 'Ver red de Petri', () => {
      this.scene.launch('VistaPetri', { simulador: this.sim });
      this.scene.bringToTop('VistaPetri');
    }, {
      color: PALETA.panelBorde,
      hover: PALETA.metalOscuro,
      fontSize: '11px'
    });
    boton(this, 779, 478, 132, 34, 'Volver al título', () => this.volverTitulo(), {
      color: PALETA.metalOscuro,
      hover: PALETA.panelBorde,
      fontSize: '10px'
    });
  }

  otroTurno() {
    this.scene.stop('HUDMaquina');
    this.scene.stop('Inspector');
    this.scene.stop('HUDJuego');
    const planta = this.scene.get('Planta');
    planta.scene.restart({ modoMarkov: Boolean(this.sim.demanda) });
    this.scene.stop();
  }

  reintentarSeguro() {
    this.scene.stop('HUDMaquina');
    this.scene.stop('Inspector');
    this.scene.setVisible(true, 'HUDJuego');
    this.scene.resume('HUDJuego');
    this.scene.resume('Planta');
    this.sim.reintentarSeguro();
    this.scene.stop();
  }

  volverTitulo() {
    this.scene.stop('HUDMaquina');
    this.scene.stop('Inspector');
    this.scene.stop('HUDJuego');
    this.scene.stop('Planta');
    this.scene.start('Titulo');
    this.scene.stop();
  }
}
