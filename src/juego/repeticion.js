import { analizarRiesgo, copiarMarcado, HORIZONTE_RADAR, NOMBRES_DISPARO } from './riesgo.js';
import { DEMANDA } from './demandaLeche.js';

const NOMBRES_FOTOGRAMA = {
  inicio: 'Inicio del turno',
  llegada_leche: 'Llegó leche al silo',
  llenar: 'Válvula abierta',
  iniciar_CIP: 'Inicio del lavado CIP',
  CIP_ok: 'Receta CIP validada',
  reintento: 'Reintento desde el último verde'
};

export function describirFotograma(foto) {
  if (foto.pasoDemanda) {
    const { hacia, lotes } = foto.pasoDemanda;
    return `Demanda ${DEMANDA.estados[hacia]} · +${lotes} ${lotes === 1 ? 'lote' : 'lotes'}`;
  }
  let titulo = NOMBRES_DISPARO[foto.transicion] ?? NOMBRES_FOTOGRAMA[foto.tipo];
  if (foto.tipo === 'fallo') titulo = foto.evento === 'contaminacion' ? 'Contaminación' : 'Pérdida de temperatura';
  if (foto.tipo === 'fin') titulo = foto.motivo === 'deadlock' ? 'Interbloqueo confirmado' : 'Fin del turno';
  if (foto.tipo === 'cupo') titulo = `Cupo ${foto.monitorActivo ? 'activado' : 'desactivado'}`;
  if (foto.tipo === 'bloqueo') titulo = 'Intento bloqueado';
  return foto.tanque ? `${foto.tanque} · ${titulo}` : titulo;
}

export function primerRiesgo(red, traza) {
  const copia = copiarMarcado(red);
  return traza.findIndex((foto) => {
    if (copia.monitorActivo !== foto.monitorActivo) copia.setMonitor(foto.monitorActivo);
    return analizarRiesgo(copia, foto.M).color !== 'verde';
  });
}

export class RamaPetri {
  constructor(red, traza, indice) {
    this.traza = traza;
    this.indice = indice;
    const foto = traza[indice];
    this.red = copiarMarcado(red, foto.M, foto.monitorActivo);
  }

  disparar(id) {
    if (this.red.disparos.length >= HORIZONTE_RADAR) return 'Ya probaste tres disparos. Reinicia la rama para probar otro orden.';
    const razon = this.red.razonNoHabilitada(id);
    if (!razon.habilitada) return razon.texto;
    this.red.disparar(id);
    return null;
  }

  referencia() {
    const pasos = this.red.disparos.length;
    if (pasos === 0) return { foto: this.traza[this.indice], pasos: 0 };
    let contados = 0;
    for (let i = this.indice + 1; i < this.traza.length; i++) {
      const foto = this.traza[i];
      if (foto.transicion && ++contados === pasos) return { foto, pasos: contados };
    }
    return { foto: this.traza.at(-1), pasos: contados };
  }
}
