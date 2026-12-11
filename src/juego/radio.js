import { CONFIG } from '../config.js';
import { rutaAlInterbloqueo, HORIZONTE_RADAR } from './riesgo.js';

const mensaje = (fuente, claro, tecnico, tono = 'normal') => ({ fuente, claro, tecnico, tono });

export function mensajeDeRadio(sim, seleccionado) {
  const red = sim.red;
  const radar = sim.radar();
  const M = red.marcadoObj();
  const frio = sim.tanques.find((t) => t.automata.estado === 'Enfriando');
  const vapor = sim.tanques.find((t) => t.automata.estado === 'Pasteurizando');
  const lavado = sim.tanques.find((t) => t.automata.estado === 'Lavado_CIP');
  const tanque = sim.tanque(seleccionado);
  const fallo = tanque?.automata.estado === 'Fallo' ? tanque : sim.tanques.find((t) => t.automata.estado === 'Fallo');

  if (radar.color === 'rojo') return mensaje('Control de planta',
    'La planta se quedó sin salida. Revisa en Autopsia dónde se cerró el círculo.',
    'M es un marcado muerto: no hay transiciones habilitadas.', 'fallo');
  if (radar.color === 'amarillo') {
    const pasos = rutaAlInterbloqueo(radar).length;
    return mensaje('Control de planta',
      'Hay una ruta que atasca la planta. Abre Hilo Rojo para ver qué decisiones la cierran.',
      `Desde M se alcanza un marcado muerto en ${pasos} disparo${pasos === 1 ? '' : 's'}. El radar explora hasta ${HORIZONTE_RADAR}.`, 'espera');
  }
  if (fallo) {
    const evento = sim.eventosHUD(fallo.id).find((ev) => ev.id === 'iniciar_CIP');
    return mensaje('Mantenimiento', lavado
      ? `${lavado.nombre} ocupa el único circuito de lavado. ${fallo.nombre} debe esperar.`
      : `${fallo.nombre} necesita un lavado CIP. Abre su panel para iniciar la reparación.`,
    `${fallo.id} · Supervisor CIP: ${evento.razon}.`, 'fallo');
  }
  if (lavado) return mensaje('Mantenimiento',
    `${lavado.nombre} está en limpieza. La consola te muestra qué letra puedes introducir ahora.`,
    `${lavado.id} en Lavado_CIP · Circuito_CIP ocupado · L = P(SE)⁺AEZ.`);

  const capacidad = red.lugares[red.idxLugar.get('cuarto')].k;
  if (M.cuarto >= capacidad) return mensaje('Cuarto frío', M.emb_lista
    ? 'El cuarto frío está lleno. La embotelladora puede sacar un lote y liberar espacio.'
    : 'El cuarto frío está lleno. Arranca la embotelladora en cuanto haya vapor.',
  `Cuarto_frio = ${M.cuarto}/${capacidad} · t_fin_enfr produciría ${M.cuarto + 1} lotes.`, 'espera');
  if (M.emb_parada && !M.vapor) return mensaje('Embotelladora',
    `${vapor?.nombre ?? 'Otro lote'} tiene el vapor. La embotelladora lo necesita para volver a arrancar.`,
    `t_arrancar_emb: ${red.razonNoHabilitada('t_arrancar_emb').texto}.`, 'espera');
  if (vapor?.esperandoFrio && !M.frio) return mensaje('Bomba de frío',
    `${vapor.nombre} terminó de calentar. Espera que ${frio?.nombre ?? 'el lote en enfriado'} devuelva el frío al descargar.`,
    `t_fin_past: ${red.razonNoHabilitada('t_fin_past').texto}.`, 'espera');
  if (M.emb_parada) return mensaje('Embotelladora',
    'Hay vapor disponible. Puedes arrancar la embotelladora para que el cuarto frío siga drenando.',
    'Emb_parada = 1 · t_arrancar_emb habilitada por el marcado.');

  if (tanque?.automata.estado === 'Llenando') {
    const evento = sim.eventosHUD(tanque.id).find((ev) => ev.id === 'iniciar_past');
    const llenando = sim.reloj.tiempo < tanque.llenadoEn + CONFIG.TIEMPOS.llenado;
    const causa = red.razonNoHabilitada('t_iniciar_past').faltan[0]?.lugar;
    const mensajes = {
      Leche_cruda: 'Espera la próxima llegada de leche al silo.',
      Tanque_libre: 'Descarga un lote para liberar un tanque.',
      Vapor_disp: 'Espera a que se libere el vapor.',
      Cupo_frio: 'Embotella un lote para recuperar cupo.'
    };
    return mensaje(tanque.nombre, evento.habilitado ? 'El llenado terminó. Ya puedes pasteurizar.'
      : llenando ? 'Deja que termine de llenarse antes de pasteurizar.'
        : mensajes[causa] ?? 'Espera a que estén disponibles los recursos para pasteurizar.',
    `δ(Llenando, p): ${evento.razon}`, evento.habilitado ? 'normal' : 'espera');
  }
  if (frio) {
    const evento = sim.eventosHUD(frio.id).find((ev) => ev.id === 'descargar');
    return mensaje(frio.nombre, evento.habilitado ? 'Ya puedes descargar este lote. Al hacerlo devuelves el frío.'
      : 'Este lote está enfriándose. Descárgalo cuando termine para devolver el frío.',
    `δ(Enfriando, d): ${evento.razon}`);
  }
  if (vapor) return mensaje('Caldera',
    `${vapor.nombre} está usando el vapor. El lote necesita frío para pasar a la siguiente etapa.`,
    'Lote_past = 1 · Vapor_disp = 0 · t_fin_past requiere Frio_disp.');
  if (M.cuarto) return mensaje('Embotelladora',
    'Hay lotes esperando en el cuarto frío. La embotelladora los saca de uno en uno.',
    `Cuarto_frio = ${M.cuarto}/${capacidad} · t_embotellar requiere Emb_lista.`);
  return mensaje('Control de planta',
    'Selecciona un tanque y abre su válvula para empezar un lote.',
    `Leche_cruda = ${M.leche} · Vapor_disp = ${M.vapor} · δ(Vacio, a) = Llenando.`);
}
