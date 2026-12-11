import {
  ACTIVIDADES, RUTA_PRODUCCION, agruparVariantes, compararBombasFrio,
  descubrirFlujo, exportarRegistroCsv, extraerCasos, tiempoCicloMedio
} from '../juego/mineriaTurno.js';
import './mineriaTurno.css';

const ESTADOS = {
  conforme: 'Conforme', pendiente: 'Sin terminar', fallido: 'Falló', desviado: 'Desviado'
};
const NAVEGACION = { flujo: 'Descubrimiento', conformidad: 'Conformidad', tiempos: 'Mejoramiento' };
const ESTACIONES = {
  llenar: ['Abrir', 'válvula'],
  iniciar_past: ['Iniciar', 'pasteurización'],
  fin_past: ['Pasar a', 'enfriamiento'],
  descargar: ['Descargar al', 'cuarto frío'],
  embotellar: ['Embotellar', ''],
  fallo: ['Fallo en', 'llenado']
};
const POSICIONES = Object.fromEntries(RUTA_PRODUCCION.map((id, i) => [id, [93 + i * 174, 84]]));
POSICIONES.fallo = [267, 178];
const ANCHO_ESTACION = 128;
const FORMATO = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const segundos = (tiempo) => tiempo === null ? '—' : `${FORMATO.format(tiempo)} s`;

function elemento(tipo, contenido, clase) {
  const nodo = document.createElement(tipo);
  if (contenido != null) nodo.textContent = contenido;
  if (clase) nodo.className = clase;
  return nodo;
}

function tabla(cabeceras, filas) {
  const marco = elemento('div', null, 'mineria-tabla');
  const tablaDatos = elemento('table');
  const encabezado = tablaDatos.createTHead().insertRow();
  for (const etiqueta of cabeceras) {
    const celda = elemento('th', etiqueta);
    celda.scope = 'col';
    encabezado.append(celda);
  }
  const cuerpo = tablaDatos.createTBody();
  for (const fila of filas) {
    const renglon = cuerpo.insertRow();
    fila.forEach((valor) => { renglon.insertCell().textContent = valor; });
  }
  marco.append(tablaDatos);
  return marco;
}

function geometriaArco(desde, hacia) {
  const [x, y] = POSICIONES[desde];
  const [destinoX, destinoY] = POSICIONES[hacia];
  const mitad = ANCHO_ESTACION / 2;
  if (desde === hacia) {
    return { curva: `M${x - 24} ${y - 27} q24 -50 48 0`, x, y: y - 57 };
  }
  const sentido = Math.sign(destinoX - x);
  const inicio = x + sentido * (mitad + 1);
  const fin = destinoX - sentido * (mitad + 8);
  const medio = (inicio + fin) / 2;
  if (y !== destinoY) {
    return { curva: `M${inicio} ${y} C${inicio + 24} ${y}, ${fin - 24} ${destinoY}, ${fin} ${destinoY}`, x: medio - 13, y: (y + destinoY) / 2 - 6 };
  }
  const directo = Math.abs(destinoX - x) === 174;
  return directo ? { curva: `M${inicio} ${y} H${fin}`, x: medio, y: y - 11 }
    : { curva: `M${x} ${y - 27} Q${medio} ${y - 102} ${destinoX} ${y - 32}`, x: medio, y: y - 66 };
}

function grafo(casos) {
  const { actividades, arcos } = descubrirFlujo(casos);
  const figura = elemento('figure', null, 'mineria-grafo');
  const lienzo = elemento('div', null, 'mineria-lienzo');
  const maximo = Math.max(1, ...arcos.map(({ cantidad }) => cantidad));
  const conexiones = arcos.map(({ desde, hacia, cantidad }) => {
    const { curva, x, y } = geometriaArco(desde, hacia);
    const clase = hacia === 'fallo' || desde === 'fallo' ? 'mineria-arco mineria-arco--fallo' : 'mineria-arco';
    return `<g class="${clase}"><title>${ACTIVIDADES[desde]} → ${ACTIVIDADES[hacia]}: ${cantidad}</title>
      <path d="${curva}" stroke-width="${1.5 + 4 * cantidad / maximo}" marker-end="url(#mineria-punta)"/>
      <text x="${x}" y="${y}" class="mineria-arco-n">${cantidad}</text></g>`;
  }).join('');
  const estaciones = [...actividades].map(([id, cantidad]) => {
    const [x, y] = POSICIONES[id];
    const [primera, segunda] = ESTACIONES[id];
    return `<g class="mineria-nodo${id === 'fallo' ? ' mineria-nodo--fallo' : ''}" transform="translate(${x} ${y})">
      <title>${ACTIVIDADES[id]}: ${cantidad} eventos</title>
      <rect x="-64" y="-27" width="128" height="54" rx="5"/>
      <path d="M-63 -17v34" class="mineria-nodo-borde"/>
      <text y="${segunda ? -6 : 1}">${primera}</text><text y="9">${segunda}</text>
      <text class="mineria-nodo-n" y="58">${cantidad} ${cantidad === 1 ? 'evento' : 'eventos'}</text></g>`;
  }).join('');
  // Los nombres, posiciones y trazados vienen del modelo local; las frecuencias son numéricas.
  const vista = actividades.has('fallo') ? 245 : 148;
  lienzo.innerHTML = `<svg viewBox="0 0 882 ${vista}" role="img" aria-label="Grafo de actividades directamente seguidas dentro de cada caso">
    <defs><marker id="mineria-punta" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8"
      markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="context-stroke"/></marker></defs>
    ${conexiones}${estaciones}</svg>`;
  figura.append(lienzo, elemento('figcaption', 'Las flechas cuentan pares de actividades consecutivas del mismo caso. El grosor indica frecuencia.'));
  figura.append(elemento('p', 'Desliza el grafo para ver todas las estaciones.', 'mineria-deslizar'));
  const accesible = elemento('ul', null, 'mineria-lector');
  arcos.forEach(({ desde, hacia, cantidad }) => accesible.append(
    elemento('li', `${ACTIVIDADES[desde]} → ${ACTIVIDADES[hacia]}: ${cantidad}`)));
  figura.append(accesible);
  return figura;
}

function dibujarFlujo(contenido, casos, variantes) {
  contenido.append(elemento('h3', 'Así se movieron tus lotes'));
  const etiqueta = elemento('label', 'Ruta en el mapa', 'mineria-selector');
  const selector = elemento('select');
  selector.append(new Option(`Todas las variantes · ${casos.length} casos`, 'todas'));
  variantes.forEach(({ casos: agrupados }, i) =>
    selector.append(new Option(`Variante ${i + 1} · ${agrupados.length} ${agrupados.length === 1 ? 'caso' : 'casos'}`, String(i))));
  etiqueta.append(selector);
  const mapa = elemento('div');
  const actualizar = () => {
    const seleccion = selector.value === 'todas' ? casos : variantes[Number(selector.value)].casos;
    mapa.replaceChildren(grafo(seleccion));
  };
  selector.addEventListener('change', actualizar);
  actualizar();
  contenido.append(etiqueta, mapa, elemento('h3', 'Variantes observadas'));
  contenido.append(tabla(['Variante', 'Secuencia de actividades', 'Casos'], variantes.map(({ secuencia, casos: agrupados }, i) =>
    [`${i + 1} · ${agrupados.length} ${agrupados.length === 1 ? 'caso' : 'casos'}`,
      secuencia.map((id) => ACTIVIDADES[id]).join(' → '), agrupados.map(({ id }) => id).join(', ')])));
}

function dibujarConformidad(contenido, casos) {
  const totales = Object.keys(ESTADOS).map((estado) => casos.filter((caso) => caso.estado === estado).length);
  contenido.append(elemento('h3', 'Ruta esperada de un lote embotellado'));
  contenido.append(elemento('p', RUTA_PRODUCCION.map((id) => ACTIVIDADES[id]).join(' → '), 'mineria-ruta'));
  contenido.append(elemento('p', `Conformes: ${totales[0]} · Sin terminar: ${totales[1]} · Fallidos: ${totales[2]} · Desviados: ${totales[3]}`));
  contenido.append(elemento('p', 'Un lote puede quedar sin terminar cuando cierra el turno. Un fallo es una alternativa prevista por el autómata.', 'mineria-nota'));
  const lista = elemento('div', null, 'mineria-casos');
  for (const caso of casos) {
    const detalle = elemento('details');
    const resumen = elemento('summary');
    resumen.append(elemento('strong', `${caso.id}${caso.tanque ? ` · ${caso.tanque}` : ''}`),
      elemento('span', ESTADOS[caso.estado], `mineria-estado mineria-estado--${caso.estado}`),
      elemento('span', caso.motivo));
    detalle.append(resumen, tabla(['Caso', 'Actividad', 'Tiempo sim.', 'Recurso'],
      caso.eventos.map(({ actividad, tiempo, recurso }) => [caso.id, ACTIVIDADES[actividad], segundos(tiempo), recurso || '—'])));
    lista.append(detalle);
  }
  contenido.append(lista);
}

function dibujarTiempos(contenido, casos) {
  const media = tiempoCicloMedio(casos);
  const arcos = descubrirFlujo(casos).arcos.sort((a, b) => b.media - a.media);
  contenido.append(elemento('h3', '¿En qué tramo pasó más tiempo el lote?'));
  contenido.append(elemento('p', media === null ? 'Todavía no hay un ciclo completo para calcular la duración media.'
    : `Ciclo medio de los lotes conformes: ${segundos(media)}.`, 'mineria-ruta'));
  if (arcos.length) {
    contenido.append(tabla(['Tramo observado', 'Media', 'Muestras'], arcos.map(({ desde, hacia, media: promedio, cantidad }) =>
      [`${ACTIVIDADES[desde]} → ${ACTIVIDADES[hacia]}`, segundos(promedio), cantidad])));
  } else {
    contenido.append(elemento('p', 'Registra dos actividades del mismo caso para medir el primer intervalo.'));
  }
  contenido.append(elemento('p', 'Los intervalos se miden entre hitos; pueden mezclar tiempo de operación y espera.', 'mineria-nota'));
  dibujarComparacion(contenido, compararBombasFrio(casos));
}

function dibujarComparacion(contenido, comparacion) {
  const seccion = elemento('section', null, 'mineria-experimento');
  seccion.append(elemento('h3', '¿Y si hubiera dos bombas de frío?'));
  if (!comparacion) {
    seccion.append(elemento('p', 'Descarga al menos un lote al cuarto frío para poder simular las dos alternativas.'));
  } else {
    const { cantidad, una, dos } = comparacion;
    seccion.append(elemento('p', `Se simulan ${cantidad} solicitudes de frío en orden de llegada. Cada lote conserva el tiempo observado entre conseguir frío y descargar.`));
    seccion.append(tabla(['Escenario', 'Espera media por frío', 'Media hasta la descarga'], [
      ['1 bomba de frío', segundos(una.espera), segundos(una.permanencia)],
      ['2 bombas de frío', segundos(dos.espera), segundos(dos.permanencia)]
    ]));
    const ahorro = una.permanencia - dos.permanencia;
    seccion.append(elemento('p', ahorro > 0 ? `En este escenario el segundo equipo ahorra ${segundos(ahorro)} por lote.`
      : 'Con estas llegadas, el segundo equipo no reduce la espera media.', 'mineria-hallazgo'));
    seccion.append(elemento('p', 'Experimento aislado: usa los lotes que llegaron a descargar. No recalcula el vapor, la capacidad del cuarto frío ni los bloqueos.', 'mineria-nota'));
  }
  contenido.append(seccion);
}

function descargarCsv(casos) {
  const csv = new Blob([exportarRegistroCsv(casos)], { type: 'text/csv;charset=utf-8' });
  const enlace = elemento('a');
  enlace.href = URL.createObjectURL(csv);
  enlace.download = 'dairycraft-registro-del-turno.csv';
  enlace.click();
  const url = enlace.href;
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function crearNavegacion(contenido, casos, variantes) {
  const nav = elemento('nav', null, 'mineria-navegacion');
  nav.setAttribute('aria-label', 'Análisis del turno');
  const vistas = { flujo: () => dibujarFlujo(contenido, casos, variantes),
    conformidad: () => dibujarConformidad(contenido, casos), tiempos: () => dibujarTiempos(contenido, casos) };
  const cambiar = (id) => {
    for (const control of nav.children) control.setAttribute('aria-pressed', String(control.dataset.vista === id));
    contenido.replaceChildren();
    contenido.parentElement.scrollTop = 0;
    vistas[id]();
  };
  for (const [id, etiqueta] of Object.entries(NAVEGACION)) {
    const control = elemento('button', etiqueta);
    control.dataset.vista = id;
    control.addEventListener('click', () => cambiar(id));
    nav.append(control);
  }
  return { nav, mostrar: () => cambiar('flujo') };
}

export function abrirMineriaTurno(traza) {
  if (document.querySelector('.mineria-turno[open]')) return;
  const casos = extraerCasos(traza);
  const variantes = agruparVariantes(casos);
  const dialogo = elemento('dialog', null, 'mineria-turno');
  dialogo.setAttribute('aria-labelledby', 'mineria-titulo');
  dialogo.innerHTML = `<header class="mineria-cabecera">
    <div><h2 id="mineria-titulo">Minería del turno</h2>
    <p>Registro de producción de tu partida · tiempos de simulación</p></div>
    <button type="button" class="mineria-cerrar" autofocus>Cerrar <span>Esc</span></button>
  </header>
  <div class="mineria-barra"><p class="mineria-resumen"></p><button type="button" class="mineria-exportar">Descargar CSV</button></div>
  <div class="mineria-desplazamiento"><section class="mineria-contenido" aria-label="Detalle del análisis"></section></div>`;
  const total = casos.reduce((suma, caso) => suma + caso.eventos.length, 0);
  dialogo.querySelector('.mineria-resumen').textContent = `${casos.length} casos · ${total} eventos · ${variantes.length} variantes`;
  const exportar = dialogo.querySelector('.mineria-exportar');
  exportar.disabled = !total;
  exportar.addEventListener('click', () => descargarCsv(casos));
  dialogo.querySelector('.mineria-cerrar').addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('close', () => dialogo.remove(), { once: true });
  const contenido = dialogo.querySelector('.mineria-contenido');
  if (casos.length) {
    const navegacion = crearNavegacion(contenido, casos, variantes);
    contenido.parentElement.before(navegacion.nav);
    navegacion.mostrar();
  } else {
    contenido.append(elemento('h3', 'Todavía no hay casos en el registro'),
      elemento('p', 'Abre la válvula de un tanque en el próximo turno para crear el primer caso. Cada actividad quedará en su traza.'));
  }
  document.body.append(dialogo);
  dialogo.showModal();
}
