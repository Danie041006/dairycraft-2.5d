import { explorar } from '../sed/cobertura.js';
import { RedPetri } from '../sed/redPetri.js';

export const HORIZONTE_RADAR = 3;

export const NOMBRES_DISPARO = {
  t_iniciar_past: 'Pasteurizar',
  t_fin_past: 'Pasar a enfriado',
  t_fin_enfr: 'Descargar',
  t_embotellar: 'Embotellar',
  t_parar_emb: 'Parar embotelladora',
  t_arrancar_emb: 'Arrancar embotelladora'
};

export function esInterbloqueoCircular(red, M = red.M) {
  const tokens = (id) => M[red.idxLugar.get(id)];
  return tokens('cuarto') >= red.lugares[red.idxLugar.get('cuarto')].k
    && tokens('emb_parada') === 1
    && tokens('lote_past') + tokens('lote_enfr') >= 2
    && tokens('vapor') === 0
    && tokens('frio') === 0
    && red.esMuerto(M);
}

export function analizarRiesgo(red, M = red.M) {
  const radio = explorar(red, M, HORIZONTE_RADAR);
  const muertosCirc = radio.muertos.filter((n) => esInterbloqueoCircular(red, n.marcado));
  return {
    ...radio,
    muertosCirc,
    color: esInterbloqueoCircular(red, M) ? 'rojo' : muertosCirc.length ? 'amarillo' : 'verde',
    clave: M.join(','),
    monitor: red.monitorActivo
  };
}

export function rutaAlInterbloqueo(radio) {
  let nodo = radio.muertosCirc[0];
  if (!nodo) return [];
  const niveles = new Map(radio.nodos.map((n) => [n.id, n]));
  const ruta = [];
  // Solo arcos que avanzan un nivel desde la raíz: hay ciclos en la red.
  while (nodo.nivel > 0) {
    const arco = radio.aristas.find((a) => a.a === nodo.id && niveles.get(a.de).nivel === nodo.nivel - 1);
    ruta.unshift(arco.transicion);
    nodo = niveles.get(arco.de);
  }
  return ruta;
}

export function copiarMarcado(red, M = red.M, monitorActivo = red.monitorActivo) {
  const copia = new RedPetri(red.json, { monitorActivo });
  copia.M = [...M];
  return copia;
}

export function sugerirPrevencion(red) {
  if (!red.monitorActivo) {
    const copia = copiarMarcado(red).setMonitor(true);
    if (analizarRiesgo(copia).color === 'verde') return 'Activa Cupo: la ruta desaparece del radar.';
  }
  for (const id of ['t_arrancar_emb', 't_embotellar']) {
    const M = red.resultado(id);
    if (M && analizarRiesgo(red, M).color === 'verde') {
      return id === 't_embotellar'
        ? 'Deja que se embotelle para hacer espacio.'
        : 'Arranca la embotelladora mientras haya vapor.';
    }
  }
  return 'Cupo no libera los lotes ya en proceso.';
}
