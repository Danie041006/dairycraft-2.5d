export const GESTOS_TANQUE = {
  derecha: { evento: 'abrir_valvula', flecha: '→' },
  arriba: { evento: 'iniciar_past', flecha: '↑' },
  abajo: { evento: 'descargar', flecha: '↓' },
  izquierda: { evento: 'iniciar_CIP', flecha: '←' }
};

const CONFIRMAR_MS = { pausa: 65, cupo: 420, camara: 140 };
const CONTACTO_CLARO = 0.30;
const CERRAR_PINZA = 0.52;
const ABRIR_PINZA = 0.62;
const ANTICIPAR_PINZA = 0.58;
// Los bordes se alcanzan con la palma aún visible y con espacio para la muñeca.
const IZQUIERDA = 0.23;
const ARRIBA = 0.29;
const ANCHO = 0.54;
const ALTO = 0.34;
const PERDIDA_MS = 120;
const CORTE_MS = 400;

const limitar = (valor) => Math.max(0, Math.min(1, valor));
function mapearEje(posicion, margen, recorrido) {
  const eje = 2 * limitar((posicion - margen) / recorrido) - 1;
  // Menos ganancia en el centro sin perder el acceso a los bordes.
  return 0.5 + 0.5 * eje * (0.82 + 0.18 * eje * eje);
}
const mapear = (palma) => ({
  x: mapearEje(palma.x, IZQUIERDA, ANCHO),
  y: mapearEje(palma.y, ARRIBA, ALTO)
});

function centroPalma(mano) {
  const [indice, medio, anular, menor] = [mano[5], mano[9], mano[13], mano[17]];
  return {
    x: 1 - (indice.x + medio.x + anular.x + menor.x) / 4,
    y: (indice.y + medio.y + anular.y + menor.y) / 4
  };
}

function dedoExtendido(medir, base) {
  const medio = base + 1;
  const punta = base + 3;
  return medir(base, punta) > (medir(base, medio) + medir(medio, punta)) * 0.88
    && medir(0, punta) > medir(0, medio) * 1.13;
}

function leerMano(mano, aspecto, mundo) {
  // Los puntos en 3D no acortan la palma al girarla. La proyección de pantalla
  // se usa solo para el cursor y para distinguir un pulgar vertical.
  const puntos = mundo ?? mano;
  const escalaX = mundo ? 1 : aspecto;
  const medir = (a, b) => Math.hypot(
    (puntos[a].x - puntos[b].x) * escalaX,
    puntos[a].y - puntos[b].y,
    mundo ? puntos[a].z - puntos[b].z : 0
  );
  const largo = medir(0, 9);
  const ancho = Math.max(medir(5, 17), largo * 0.68, 0.008);
  const pinza = medir(4, 8) / ancho;
  const dedos = [5, 9, 13, 17].map((base) => dedoExtendido(medir, base));
  const pulgarArriba = mano[3].y - mano[4].y > 0.14 * Math.abs(mano[0].y - mano[9].y)
    && mano[5].y > mano[4].y
    && medir(5, 4) > ancho * 0.64;
  const fueraDePalma = medir(0, 8) > largo * 0.92 && medir(9, 8) > ancho * 0.48
    && medir(9, 4) > ancho * 0.40;

  let forma = 'apuntar';
  if (dedos.every((extendido) => !extendido)) forma = pulgarArriba ? 'cupo' : 'pausa';
  else if (dedos.every(Boolean)) forma = 'camara';
  else if (dedos[0] && dedos[1] && !dedos[2] && !dedos[3]) forma = 'barrido';
  return { forma, pinza, puedePulsar: fueraDePalma && forma !== 'cupo', palma: centroPalma(mano) };
}

export class ReconocerGestos {
  constructor() {
    this.reiniciar();
  }

  reiniciar() {
    this.limpiarSeguimiento();
    this.ordenSostenida = null;
  }

  limpiarSeguimiento() {
    this.ultima = null;
    this.lado = null;
    this.ladoPendiente = null;
    this.puntero = null;
    this.pose = null;
    this.pinzaLista = false;
    this.presionado = false;
    this.descansoDesde = null;
  }

  actualizar(manos, tiempo, aspecto, { mundo, lado, pausaMaxima = CORTE_MS } = {}) {
    if (!manos.length) return this.perderMano(tiempo);
    const mano = leerMano(manos[0], aspecto, mundo);
    const dt = this.ultima ? tiempo - this.ultima.tiempo : 0;
    const salto = this.ultima && Math.hypot(
      mano.palma.x - this.ultima.palma.x, mano.palma.y - this.ultima.palma.y
    ) > 0.38;
    const estabaPresionado = this.presionado;
    if (salto) this.limpiarSeguimiento();
    else if (dt > pausaMaxima) this.descartarCuadro();
    if (estabaPresionado && !this.presionado) return null;
    if (lado && this.lado && lado !== this.lado) {
      // Una lectura dudosa no rompe el arrastre. Dos seguidas de la otra
      // mano cancelan la pulsación anterior antes de volver a armarla.
      if (lado === this.ladoPendiente) {
        this.limpiarSeguimiento();
        return null;
      }
      this.ladoPendiente = lado;
      return this.perderMano(tiempo);
    }
    this.ladoPendiente = null;
    this.lado ??= lado;
    this.ultima = { palma: mano.palma, tiempo };
    if (this.presionado) {
      this.rearmarOrden('pinza', tiempo);
      return this.arrastrar(mano, dt);
    }
    if (mano.pinza >= ABRIR_PINZA && mano.forma !== 'pausa') this.pinzaLista = true;
    if (this.pinzaLista && mano.puedePulsar && mano.pinza < ANTICIPAR_PINZA) return this.leerPinza(mano, tiempo);
    return this.leerPose(mano, tiempo, dt);
  }

  perderMano(tiempo) {
    this.descansoDesde = null;
    if (!this.ultima || tiempo - this.ultima.tiempo >= PERDIDA_MS) {
      this.limpiarSeguimiento();
      return null;
    }
    this.pose = this.presionado ? this.pose : null;
    return this.lectura('buscando');
  }

  descartarCuadro() {
    // Un cuadro viejo no aporta evidencia de pose ni de que la mano se fue.
    if (this.presionado) {
      this.limpiarSeguimiento();
      return;
    }
    this.pose = null;
    this.descansoDesde = null;
  }

  anotarPose(forma, palma, tiempo) {
    if (this.pose?.forma !== forma) {
      this.pose = { forma, palma, desde: tiempo, muestras: 0, ejecutada: false };
    }
    this.pose.muestras++;
    return this.pose;
  }

  leerPinza(mano, tiempo) {
    const pose = this.anotarPose('pinza', mano.palma, tiempo);
    this.puntero ??= mapear(mano.palma);
    this.rearmarOrden('pinza', tiempo);
    // Una pinza inequívoca pulsa de inmediato; una dudosa necesita dos lecturas.
    pose.cierres = mano.pinza <= CERRAR_PINZA ? (pose.cierres ?? 0) + 1 : 0;
    if (mano.pinza <= CONTACTO_CLARO || pose.cierres >= 2) {
      this.presionado = true;
      this.pinzaLista = false;
      pose.punteroInicial = this.puntero;
      pose.palma = mano.palma;
    }
    return this.lectura('pinza', { progreso: this.presionado ? 1 : pose.cierres / 2 });
  }

  arrastrar(mano, dt) {
    if (mano.pinza >= ABRIR_PINZA) {
      this.presionado = false;
      this.pinzaLista = true;
      this.pose = null;
      return this.lectura('apuntar');
    }
    const { palma, punteroInicial } = this.pose;
    this.seguir({
      x: limitar(punteroInicial.x + (mano.palma.x - palma.x) / ANCHO),
      y: limitar(punteroInicial.y + (mano.palma.y - palma.y) / ALTO)
    }, dt);
    return this.lectura('pinza', { progreso: 1 });
  }

  seguir(objetivo, dt) {
    if (!this.puntero) {
      this.puntero = objetivo;
      return;
    }
    const dx = objetivo.x - this.puntero.x;
    const dy = objetivo.y - this.puntero.y;
    const recorrido = Math.hypot(dx, dy);
    if (recorrido < 0.004) return;
    // Un solo filtro: ignora el temblor en reposo y alcanza rápido un
    // desplazamiento deliberado, aunque cambie la frecuencia de la cámara.
    const tau = 6 + 18 * (1 - limitar(recorrido / 0.065));
    const avance = 1 - Math.exp(-Math.max(dt, 1) / tau);
    const x = this.puntero.x + dx * avance;
    const y = this.puntero.y + dy * avance;
    this.puntero = {
      x: (objetivo.x === 0 || objetivo.x === 1) && Math.abs(objetivo.x - x) < 0.004 ? objetivo.x : x,
      y: (objetivo.y === 0 || objetivo.y === 1) && Math.abs(objetivo.y - y) < 0.004 ? objetivo.y : y
    };
  }

  leerPose(mano, tiempo, dt) {
    const { forma, palma } = mano;
    const pose = this.anotarPose(forma, palma, tiempo);
    this.rearmarOrden(forma, tiempo);
    if (forma === 'apuntar') {
      this.seguir(mapear(palma), dt);
      return this.lectura(forma);
    }
    this.puntero ??= mapear(palma);
    if (forma === 'barrido') return this.lectura(forma, { accion: this.barrer(pose, palma, tiempo) });
    const confirmado = pose.muestras > 1 && tiempo - pose.desde >= CONFIRMAR_MS[forma];
    if (forma === 'camara') return this.lectura(forma, { accion: this.orbitar(pose, palma, confirmado) });
    if (!confirmado || pose.ejecutada || this.ordenSostenida === forma) return this.lectura(forma);
    pose.ejecutada = true;
    this.ordenSostenida = forma;
    return this.lectura(forma, { accion: { tipo: forma } });
  }

  rearmarOrden(forma, tiempo) {
    if (!this.ordenSostenida) return;
    if (forma === this.ordenSostenida) {
      this.descansoDesde = null;
    } else {
      this.descansoDesde ??= tiempo;
      if (tiempo - this.descansoDesde >= 85) {
        this.ordenSostenida = null;
        this.descansoDesde = null;
      }
    }
  }

  orbitar(pose, palma, confirmado) {
    const dx = palma.x - pose.palma.x;
    const dy = palma.y - pose.palma.y;
    if (confirmado && pose.ejecutada && Math.hypot(dx, dy) < 0.005) return null;
    pose.palma = palma;
    const accion = confirmado && pose.ejecutada ? { tipo: 'camara', dx: dx * 500, dy: dy * 400 } : null;
    pose.ejecutada = confirmado;
    return accion;
  }

  barrer(pose, palma, tiempo) {
    if (pose.ejecutada) return null;
    if (tiempo - pose.desde > 300) {
      pose.desde = tiempo;
      pose.palma = palma;
      return null;
    }
    const dx = palma.x - pose.palma.x;
    const dy = palma.y - pose.palma.y;
    let direccion;
    if (Math.abs(dx) >= 0.14 && Math.abs(dx) > Math.abs(dy) * 1.4) direccion = dx > 0 ? 'derecha' : 'izquierda';
    if (Math.abs(dy) >= 0.13 && Math.abs(dy) > Math.abs(dx) * 1.4) direccion = dy < 0 ? 'arriba' : 'abajo';
    if (!direccion) return null;
    pose.ejecutada = true;
    return { tipo: 'barrido', direccion };
  }

  lectura(forma, { progreso = 0, accion = null } = {}) {
    return { puntero: this.puntero, presionado: this.presionado, progreso, forma, pinzaLista: this.pinzaLista, accion };
  }
}
