import { CONFIG } from '../config.js';

export const ACTIVIDADES = Object.freeze({
  llenar: 'Abrir válvula',
  iniciar_past: 'Iniciar pasteurización',
  fin_past: 'Pasar a enfriamiento',
  descargar: 'Descargar al cuarto frío',
  embotellar: 'Embotellar',
  fallo: 'Fallo en llenado'
});

export const RUTA_PRODUCCION = Object.freeze(['llenar', 'iniciar_past', 'fin_past', 'descargar', 'embotellar']);

export function extraerCasos(traza) {
  const casos = [];
  const enTanque = new Map();
  const enCuarto = [];

  traza.forEach(({ tipo, tanque, tiempo, evento }, orden) => {
    if (tipo === 'reintento') {
      for (const caso of enTanque.values()) {
        if (caso.eventos.at(-1).actividad === 'iniciar_past') caso.pasteurizacionDesde = tiempo;
      }
    }
    if (!Object.hasOwn(ACTIVIDADES, tipo)) return;
    let caso;
    if (tipo === 'embotellar') {
      // El marcado del cuarto es anónimo. Se asocian casos por orden de descarga.
      caso = enCuarto.shift() ?? nuevoCaso(casos);
    } else {
      const abierto = enTanque.get(tanque);
      caso = tipo === 'llenar' || !abierto ? nuevoCaso(casos, tanque) : abierto;
      enTanque.set(tanque, caso);
      if (tipo === 'descargar') enCuarto.push(caso);
      if (tipo === 'descargar' || tipo === 'fallo') enTanque.delete(tanque);
    }
    if (tipo === 'iniciar_past') caso.pasteurizacionDesde = tiempo;
    const solicitudFrio = tipo === 'fin_past' && caso.pasteurizacionDesde != null
      ? caso.pasteurizacionDesde + CONFIG.TIEMPOS.pasteurizacion : null;
    caso.eventos.push({
      actividad: tipo, tiempo, orden, recurso: tipo === 'embotellar' ? 'Embotelladora' : (tanque ?? ''),
      detalle: evento ?? '', solicitudFrio
    });
  });

  return casos.map(({ id, tanque, eventos }) => ({ id, tanque, eventos, ...comprobarSecuencia(eventos) }));
}

function nuevoCaso(casos, tanque = null) {
  const caso = { id: `L${String(casos.length + 1).padStart(2, '0')}`, tanque, eventos: [] };
  casos.push(caso);
  return caso;
}

function comprobarSecuencia(eventos) {
  const incidencia = eventos.length === 2 && eventos[0].actividad === 'llenar' && eventos[1].actividad === 'fallo';
  if (incidencia) return { estado: 'fallido', motivo: 'El fallo en llenado interrumpió la ruta de producción.' };
  const diferencia = eventos.findIndex(({ actividad }, i) => actividad !== RUTA_PRODUCCION[i]);
  if (diferencia !== -1) {
    const esperada = ACTIVIDADES[RUTA_PRODUCCION[diferencia]];
    const observada = ACTIVIDADES[eventos[diferencia].actividad];
    const motivo = esperada ? `Se esperaba «${esperada}» y aparece «${observada}».`
      : `«${observada}» aparece después del fin de la ruta.`;
    return { estado: 'desviado', motivo };
  }
  if (eventos.length < RUTA_PRODUCCION.length) {
    return { estado: 'pendiente', motivo: `El turno cerró antes de «${ACTIVIDADES[RUTA_PRODUCCION[eventos.length]]}».` };
  }
  return { estado: 'conforme', motivo: 'La secuencia observada coincide con la ruta de producción.' };
}

export function agruparVariantes(casos) {
  const variantes = new Map();
  for (const caso of casos) {
    const secuencia = caso.eventos.map(({ actividad }) => actividad);
    const clave = secuencia.join('>');
    if (!variantes.has(clave)) variantes.set(clave, { secuencia, casos: [] });
    variantes.get(clave).casos.push(caso);
  }
  return [...variantes.values()].sort((a, b) => b.casos.length - a.casos.length);
}

export function descubrirFlujo(casos) {
  const actividades = new Map();
  const arcos = new Map();
  for (const { eventos } of casos) {
    eventos.forEach(({ actividad, tiempo }, i) => {
      actividades.set(actividad, (actividades.get(actividad) ?? 0) + 1);
      if (i === 0) return;
      const anterior = eventos[i - 1];
      const clave = `${anterior.actividad}>${actividad}`;
      if (!arcos.has(clave)) {
        arcos.set(clave, { desde: anterior.actividad, hacia: actividad, cantidad: 0, total: 0 });
      }
      const arco = arcos.get(clave);
      arco.cantidad++;
      arco.total += tiempo - anterior.tiempo;
    });
  }
  return {
    actividades,
    arcos: [...arcos.values()].map(({ desde, hacia, cantidad, total }) => ({ desde, hacia, cantidad, media: total / cantidad }))
  };
}

export function tiempoCicloMedio(casos) {
  const tiempos = casos.filter(({ estado }) => estado === 'conforme')
    .map(({ eventos }) => eventos.at(-1).tiempo - eventos[0].tiempo);
  return tiempos.length ? tiempos.reduce((suma, tiempo) => suma + tiempo, 0) / tiempos.length : null;
}

export function compararBombasFrio(casos) {
  const solicitudes = [];
  for (const { eventos } of casos) {
    for (let i = 1; i < eventos.length; i++) {
      const anterior = eventos[i - 1];
      const actual = eventos[i];
      if (anterior.solicitudFrio != null && actual.actividad === 'descargar') {
        solicitudes.push({ llegada: anterior.solicitudFrio, ocupacion: actual.tiempo - anterior.tiempo });
      }
    }
  }
  if (!solicitudes.length) return null;
  solicitudes.sort((a, b) => a.llegada - b.llegada);
  return {
    cantidad: solicitudes.length,
    una: procesarCola(solicitudes, 1),
    dos: procesarCola(solicitudes, 2)
  };
}

function procesarCola(solicitudes, capacidad) {
  const libre = Array(capacidad).fill(0);
  let esperaTotal = 0;
  let ocupacionTotal = 0;
  for (const { llegada, ocupacion } of solicitudes) {
    const maquina = libre.indexOf(Math.min(...libre));
    const inicio = Math.max(llegada, libre[maquina]);
    esperaTotal += inicio - llegada;
    ocupacionTotal += ocupacion;
    libre[maquina] = inicio + ocupacion;
  }
  return { espera: esperaTotal / solicitudes.length, permanencia: (esperaTotal + ocupacionTotal) / solicitudes.length };
}

export function exportarRegistroCsv(casos) {
  const origen = Date.UTC(2000, 0, 1);
  const filas = casos.flatMap(({ id, estado, eventos }) => eventos.map((evento) => ({ ...evento, id, estado })))
    .sort((a, b) => a.orden - b.orden);
  const cabecera = 'caso,actividad,timestamp,tiempo_sim_s,orden,recurso,estado_caso,detalle';
  const campoCsv = (valor) => `"${String(valor).replaceAll('"', '""')}"`;
  return [cabecera, ...filas.map(({ id, actividad, tiempo, orden, recurso, estado, detalle }) =>
    [id, ACTIVIDADES[actividad], new Date(origen + Math.round(tiempo * 1000)).toISOString(), tiempo, orden, recurso, estado, detalle]
      .map(campoCsv).join(','))].join('\r\n');
}
