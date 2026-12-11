// Los viajes representan disparos ya realizados. No reservan ni crean fichas
// en la red de Petri; el jugador puede detener un robot sin alterar el turno.
const punto = (x, y, nombre) => ({ x, y, nombre });
export const MUELLES = {
  deposito: punto(7.65, 11.15, 'Depósito'),
  envases: punto(7.7, 7.65, 'Embotelladora'),
  frio: punto(11.7, 12.7, 'Cuarto frío'),
  cajas: punto(11.45, 8.85, 'Embotelladora'),
  T1: punto(6.65, 2.65, 'Tanque 1'),
  T2: punto(4.65, 6.5, 'Tanque 2'),
  T3: punto(12.4, 3.8, 'Tanque 3')
};

export const ESTACION_ROBOTS = {
  envases: { codigo: 'B-01', nombre: 'Envases', color: 'frio', base: punto(7.65, 10.25) },
  cajas: { codigo: 'C-02', nombre: 'Cajas', color: 'lote', base: punto(10.15, 12.05) }
};

const BASE_ENVASES = ESTACION_ROBOTS.envases.base;
const BASE_CAJAS = ESTACION_ROBOTS.cajas.base;
const PASO_OESTE = punto(6.9, 8.8);
const PASO_SUR = punto(8.0, 11.7);
const PASO_FRIO = punto(11.5, 11.7);
const PASO_ENVASES = punto(7.85, 8.9);
const VIA_TANQUES = {
  T1: [PASO_SUR, PASO_OESTE, punto(6.65, 6.5)],
  T2: [PASO_SUR, PASO_OESTE, punto(6.65, 6.5)],
  T3: [PASO_FRIO, MUELLES.cajas, punto(12.4, 5.8)]
};

const VIA_ENVASES = {
  carga: 'envase', origen: 'deposito', destino: 'envases',
  tramos: [
    [MUELLES.deposito],
    [BASE_ENVASES, PASO_ENVASES, MUELLES.envases],
    [PASO_ENVASES, BASE_ENVASES]
  ]
};
const VIA_EMBOTELLAR = {
  carga: 'lote', origen: 'frio', destino: 'cajas',
  tramos: [
    [MUELLES.frio],
    [PASO_FRIO, MUELLES.cajas],
    [PASO_FRIO, BASE_CAJAS]
  ]
};
const VELOCIDAD_ROBOT = 6; // celdas por segundo de simulación
const TIEMPO_BANDA = 0.75; // segundos de simulación

class Robot {
  constructor(base) {
    this.x = base.x;
    this.y = base.y;
    this.rumbo = 0;
    this.pausado = false;
    this.cola = [];
    this.viaje = null;
    this.tramo = 0;
    this.paso = 0;
  }

  get carga() {
    return this.tramo === 1 ? this.viaje.carga : null;
  }

  avanzar(segundos, logistica) {
    if (this.pausado || (!this.viaje && !this.cola.length)) return false;
    let distancia = segundos * VELOCIDAD_ROBOT;
    while (distancia > 0) {
      this.viaje ??= this.cola.shift() ?? null;
      if (!this.viaje) break;
      const camino = this.viaje.tramos[this.tramo];
      const hasta = camino[this.paso];
      const restante = this.mover(hasta, distancia);
      if (restante > distancia) break;
      distancia -= restante;
      if (++this.paso === camino.length) this.completarTramo(logistica);
    }
    return true;
  }

  mover(hasta, disponible) {
    const dx = hasta.x - this.x;
    const dy = hasta.y - this.y;
    const restante = Math.hypot(dx, dy);
    if (restante > 0) this.rumbo = Math.atan2(dx, dy);
    if (restante <= disponible) {
      this.x = hasta.x;
      this.y = hasta.y;
    } else {
      this.x += dx * disponible / restante;
      this.y += dy * disponible / restante;
    }
    return restante;
  }

  completarTramo(logistica) {
    if (this.tramo === 0) logistica.recoger(this.viaje.origen);
    if (this.tramo === 1) logistica.entregar(this.viaje.destino);
    this.paso = 0;
    if (++this.tramo === this.viaje.tramos.length) {
      this.viaje = null;
      this.tramo = 0;
    }
  }
}

export class Logistica {
  constructor(marcado) {
    this.reiniciar(marcado);
  }

  reiniciar({ cuarto, botellas }) {
    this.robots = { envases: new Robot(BASE_ENVASES), cajas: new Robot(BASE_CAJAS) };
    this.robots.envases.cola.push(VIA_ENVASES);
    this.cajasEnTanque = { T1: 0, T2: 0, T3: 0 };
    this.cajasFrio = cuarto;
    this.cajasEmbotelladora = 0;
    this.envases = 0;
    this.botellas = botellas;
    this.banda = null;
  }

  transicion({ tipo, tanque }) {
    if (tipo === 'descargar') {
      const via = VIA_TANQUES[tanque];
      this.cajasEnTanque[tanque]++;
      this.robots.cajas.cola.push({
        carga: 'lote', origen: tanque, destino: 'frio',
        tramos: [
          [...via, MUELLES[tanque]],
          [...via.slice().reverse(), BASE_CAJAS, MUELLES.frio],
          [BASE_CAJAS]
        ]
      });
    } else if (tipo === 'embotellar') {
      this.robots.cajas.cola.push(VIA_EMBOTELLAR);
      this.robots.envases.cola.push(VIA_ENVASES);
    }
  }

  recoger(origen) {
    if (origen === 'frio') this.cajasFrio--;
    else if (Object.hasOwn(this.cajasEnTanque, origen)) this.cajasEnTanque[origen]--;
  }

  entregar(destino) {
    if (destino === 'frio') this.cajasFrio++;
    else if (destino === 'cajas') this.cajasEmbotelladora++;
    else if (destino === 'envases') this.envases++;
  }

  actualizar(segundos) {
    if (segundos <= 0) return false;
    const movioBanda = this.avanzarBanda(segundos);
    const movioEnvases = this.robots.envases.avanzar(segundos, this);
    const movioCajas = this.robots.cajas.avanzar(segundos, this);
    if (this.banda === null && this.envases > 0 && this.cajasEmbotelladora > 0) {
      this.envases--;
      this.cajasEmbotelladora--;
      this.banda = 0;
      return true;
    }
    return movioBanda || movioEnvases || movioCajas;
  }

  avanzarBanda(segundos) {
    if (this.banda === null) return false;
    this.banda += segundos / TIEMPO_BANDA;
    if (this.banda >= 1) {
      this.banda = null;
      this.botellas++;
    }
    return true;
  }
}
