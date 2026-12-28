import { categoriaPorClave, claveDeCategoria } from './categorias.ts'
import { esc } from './html.ts'
import { claveSector, elegirIdioma, localizar, nivel, sectorLocal, esCa } from './idioma.ts'
import { articleData, fecha, riesgos, type Distintivos, type Resumen, type Riesgo } from './registro.ts'
import { de, elegir, limites, porRiesgo } from './textos.ts'

const ordenesEntidades = ['antiguas', 'a-z', 'z-a', 'mas-brechas', 'menos-brechas'] as const
const ordenes = {
  brechas: ['antiguas', 'mayor-riesgo', 'menor-riesgo'],
  empresas: ordenesEntidades,
  instituciones: ordenesEntidades,
} as const
/** Orden de una lista. Sin valor, del aviso más reciente al más antiguo. */
export type Orden = (typeof ordenes)[Vista][number]
/** Cada lista tiene sus columnas: un orden de otra se ignora. */
export const ordenDe = (valor: string | null | undefined, vista: Vista): Orden | undefined =>
  ordenes[vista].find((orden) => orden === valor)

/** Cada combinación de filtros tiene una única URL: /brechas/2026/riesgo-alto/sector-salud/reiteradas/?q=dni */
export interface Filtros {
  anio?: string
  riesgo?: Riesgo
  /** Clave del sector, como «administracion». */
  sector?: string
  /** Clave del dato expuesto, como «dni-o-pasaporte». */
  dato?: string
  reiteradas?: boolean
  q?: string
  orden?: Orden
}
export const vistas = ['brechas', 'empresas', 'instituciones'] as const
export type Vista = (typeof vistas)[number]
export const esVista = (valor?: string): valor is Vista => vistas.includes(valor as Vista)

/** Los organismos públicos tienen su propia lista. Las empresas públicas, como Renfe, van con las demás. */
export const esInstitucion = ({ publica }: Pick<Distintivos, 'publica'>) => publica === 'organismo'

export const clave = (riesgo: Riesgo) => riesgo.toLowerCase().replace(' ', '-')
export { claveSector }
const esSector = (valor?: string | null) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(valor ?? '')
const riesgoDe = (valor?: string | null) => riesgos.find((r) => clave(r) === valor)
const esAnio = (valor?: string | null) => /^20\d\d$/.test(valor ?? '')

export function ruta(
  vista: Vista,
  { anio, riesgo, sector, dato, reiteradas, q, orden }: Filtros = {},
  ca = false,
) {
  const partes = [
    vista,
    anio,
    riesgo && 'riesgo-' + clave(riesgo),
    sector && 'sector-' + sector,
    dato && 'dato-' + dato,
    reiteradas && 'reiteradas',
  ]
  const query = new URLSearchParams()
  if (q) query.set('q', q)
  if (orden) query.set('orden', orden)
  return localizar('/' + partes.filter(Boolean).join('/') + '/', ca) + (query.size ? '?' + query : '')
}

/** Filtros de una URL. Devuelve null si el camino no existe. */
export function leer(
  camino: string | undefined,
  query: URLSearchParams,
  vista: Vista = 'brechas',
): Filtros | null {
  const filtros: Filtros = {
    q: query.get('q')?.trim().slice(0, 100) || undefined,
    orden: ordenDe(query.get('orden'), vista),
  }
  for (const parte of camino?.split('/').filter(Boolean) ?? []) {
    const riesgo = parte.startsWith('riesgo-') && riesgoDe(parte.slice(7))
    const sector = parte.startsWith('sector-') && parte.slice(7)
    const dato = parte.startsWith('dato-') && categoriaPorClave(parte.slice(5))
    if (esAnio(parte) && !filtros.anio) filtros.anio = parte
    else if (riesgo && !filtros.riesgo) filtros.riesgo = riesgo
    else if (sector && esSector(sector) && !filtros.sector) filtros.sector = sector
    else if (dato && !filtros.dato) filtros.dato = claveDeCategoria(dato)
    else if (parte === 'reiteradas' && !filtros.reiteradas) filtros.reiteradas = true
    else return null
  }
  // El formulario envía los filtros como parámetros; la página los redirige a su camino.
  if (esAnio(query.get('anio'))) filtros.anio = query.get('anio')!
  filtros.riesgo = riesgoDe(query.get('riesgo')) ?? filtros.riesgo
  if (esSector(query.get('sector'))) filtros.sector = query.get('sector')!
  const dato = categoriaPorClave(query.get('dato'))
  if (dato) filtros.dato = claveDeCategoria(dato)
  filtros.reiteradas ||= query.has('reiteradas') || undefined
  return filtros
}

export const esCanonica = (url: URL, vista: Vista, filtros: Filtros) => {
  const destino = ruta(vista, filtros, esCa(url.pathname))
  const corte = destino.indexOf('?')
  return (
    url.pathname === (corte < 0 ? destino : destino.slice(0, corte)) &&
    !['anio', 'riesgo', 'sector', 'dato', 'reiteradas'].some((campo) => url.searchParams.has(campo)) &&
    url.searchParams.get('q') !== ''
  )
}

/** Recibe la lista de la más reciente a la más antigua: con el mismo riesgo se conserva ese orden. */
export function ordenar<T extends { fecha: string; riesgo: Riesgo }>(brechas: T[], orden?: Orden): T[] {
  if (!orden) return brechas
  if (orden === 'antiguas') return [...brechas].reverse()
  const sentido = orden === 'mayor-riesgo' ? 1 : -1
  return [...brechas].sort((a, b) => sentido * (riesgos.indexOf(a.riesgo) - riesgos.indexOf(b.riesgo)))
}

const alfabetico = /* @__PURE__ */ new Intl.Collator('es').compare
const alfabeticoCa = /* @__PURE__ */ new Intl.Collator('ca').compare

/** Recibe las entidades según su último aviso, primero el más reciente: en los empates se conserva. */
export function ordenarEntidades<T extends { nombre: string; brechas: number }>(
  entidades: T[],
  orden?: Orden,
  ca = false,
): T[] {
  if (!orden) return entidades
  if (orden === 'antiguas') return entidades.toReversed()
  if (orden === 'mas-brechas') return entidades.toSorted((a, b) => b.brechas - a.brechas)
  if (orden === 'menos-brechas') return entidades.toSorted((a, b) => a.brechas - b.brechas)
  const comparar = ca ? alfabeticoCa : alfabetico
  const sentido = orden === 'z-a' ? -1 : 1
  return entidades.toSorted((a, b) => sentido * comparar(a.nombre, b.nombre))
}

interface Columna {
  nombre: string
  /** Los dos órdenes de la columna, con su descripción. El primero es el que se aplica al elegirla. */
  sentidos: [orden: Orden | undefined, detalle: string][]
  /** El que lleva la flecha hacia arriba. */
  ascendente: Orden
}

/** Título de una columna que ordena la lista y, si ya lo hace, le da la vuelta. */
function titular(
  vista: Vista,
  filtros: Filtros,
  { nombre, sentidos, ascendente }: Columna,
  ca: boolean,
) {
  const t = elegirIdioma(ca)
  const actual = sentidos.findIndex(([orden]) => orden === filtros.orden)
  const [siguiente, detalle] = sentidos[actual === 0 ? 1 : 0]
  const etiqueta =
    actual < 0
      ? `${t('Ordenar por', 'Ordena per')} ${nombre.toLowerCase()}, ${detalle}`
      : `${nombre}, ${sentidos[actual][1]}. ${t('Cambiar orden', 'Canvia l’ordre')}`
  const clases = actual < 0 ? '' : filtros.orden === ascendente ? ' activo asc' : ' activo'
  return `<a class="orden${clases}" href="${esc(ruta(vista, { ...filtros, orden: siguiente }, ca))}" aria-label="${etiqueta}">${nombre} <span class="ic ic-down ic-14" aria-hidden="true"></span></a>`
}

/** Cabecera de la lista de brechas, la misma en las páginas y en el buscador del navegador. */
export function cabecera(filtros: Filtros, ca = false) {
  const t = elegirIdioma(ca)
  const fecha: Columna = {
    nombre: t('Fecha', 'Data'),
    sentidos: [
      [undefined, t('más recientes primero', 'les més recents primer')],
      ['antiguas', t('más antiguas primero', 'les més antigues primer')],
    ],
    ascendente: 'antiguas',
  }
  const riesgo: Columna = {
    nombre: t('Riesgo', 'Risc'),
    sentidos: [
      ['mayor-riesgo', t('de mayor a menor', 'de més alt a més baix')],
      ['menor-riesgo', t('de menor a mayor', 'de més baix a més alt')],
    ],
    ascendente: 'menor-riesgo',
  }
  // El botón abre AyudaRiesgo.astro, que queda fuera de la lista porque el buscador la reescribe.
  return `<div class="head grid">${titular('brechas', filtros, fecha, ca)}<span>Empresa</span><span class="data">${t('Datos afectados', 'Dades afectades')}</span><span class="col-riesgo">${titular('brechas', filtros, riesgo, ca)}<button type="button" class="ayuda" popovertarget="ayuda-riesgo" aria-label="${t('Qué significa el riesgo', 'Què significa el risc')}">?</button></span></div>`
}

/** Cabecera de las listas de empresas y de instituciones. */
export function cabeceraEntidades(vista: Vista, filtros: Filtros, ca = false) {
  const t = elegirIdioma(ca)
  const columnas: Columna[] = [
    {
      nombre: t('Nombre', 'Nom'),
      sentidos: [
        ['a-z', 'de la A a la Z'],
        ['z-a', 'de la Z a la A'],
      ],
      ascendente: 'a-z',
    },
    {
      nombre: t('Brechas', 'Bretxes'),
      sentidos: [
        ['mas-brechas', t('de más a menos', 'de més a menys')],
        ['menos-brechas', t('de menos a más', 'de menys a més')],
      ],
      ascendente: 'menos-brechas',
    },
    {
      nombre: t('Último aviso', 'Darrer avís'),
      sentidos: [
        [undefined, t('más recientes primero', 'els més recents primer')],
        ['antiguas', t('más antiguos primero', 'els més antics primer')],
      ],
      ascendente: 'antiguas',
    },
  ]
  return `<div class="head grid">${columnas.map((columna) => titular(vista, filtros, columna, ca)).join('')}</div>`
}

/** Los nombres de los sectores permiten escribirlos con sus tildes y mayúsculas. */
export function describir(
  { anio, riesgo, sector, dato, reiteradas }: Filtros,
  vista: Vista,
  sectores: string[],
  ca = false,
) {
  const nombre = sector && (sectores.find((s) => claveSector(s) === sector) ?? sector)
  const categoria = categoriaPorClave(dato)
  if (ca)
    return [
      riesgo && 'de risc ' + nivel(riesgo, ca).toLowerCase(),
      anio && 'del ' + anio,
      nombre && 'del sector ' + sectorLocal(nombre, ca),
      categoria && 'amb ' + categoria.conCa,
      reiteradas && (vista === 'brechas' ? 'en entitats amb diversos casos' : 'en més d’una ocasió'),
    ]
      .filter(Boolean)
      .join(' ')
  return [
    riesgo && 'de riesgo ' + riesgo.toLowerCase(),
    anio && (riesgo ? 'en ' : 'de ') + anio,
    nombre && 'del sector ' + nombre,
    categoria && 'con ' + categoria.conEs,
    reiteradas && (vista === 'brechas' ? 'en entidades con varios casos' : 'en más de una ocasión'),
  ]
    .filter(Boolean)
    .join(' ')
}

export interface Recuento {
  brechas: number
  empresas: number
  instituciones: number
}

/** Cuántas brechas hay en la lista y cuántas empresas e instituciones distintas aparecen en ellas. */
export function contar(brechas: (Pick<Distintivos, 'publica'> & { empresa: string })[]): Recuento {
  const empresas = new Set<string>()
  const instituciones = new Set<string>()
  for (const b of brechas) (esInstitucion(b) ? instituciones : empresas).add(b.empresa)
  return { brechas: brechas.length, empresas: empresas.size, instituciones: instituciones.size }
}

const enumerar = /* @__PURE__ */ new Intl.ListFormat('es')

const enumerarCa = /* @__PURE__ */ new Intl.ListFormat('ca')
const singular = { brechas: 'brecha', empresas: 'empresa', instituciones: 'institución' }
const singularCa = { brechas: 'bretxa', empresas: 'empresa', instituciones: 'institució' }
const pluralCa = { brechas: 'bretxes', empresas: 'empreses', instituciones: 'institucions' }
export const sustantivo = (vista: Vista, ca: boolean, una = false) =>
  una ? (ca ? singularCa : singular)[vista] : ca ? pluralCa[vista] : vista
export const cuantas = (n: number, vista: Vista, ca: boolean) => n + ' ' + sustantivo(vista, ca, n === 1)

/** Párrafo que resume una lista: riesgo, caso más reciente y entidades con más casos. */
export function resumirLista(
  vista: Vista,
  lista: Pick<Resumen, 'empresa' | 'nombre' | 'fecha' | 'riesgo' | 'publica'>[],
  ca = false,
) {
  const brechas =
    vista === 'brechas' ? lista : lista.filter((b) => esInstitucion(b) === (vista === 'instituciones'))
  if (!brechas.length) return ''
  let [ultima] = brechas
  const casos = new Map<string, { nombre: string; total: number }>()
  for (const b of brechas) {
    if (b.fecha > ultima.fecha) ultima = b
    const entidad = casos.get(b.empresa)
    if (entidad) entidad.total++
    else casos.set(b.empresa, { nombre: b.nombre, total: 1 })
  }
  const reciente = ca
    ? `${de(ultima.nombre, ca)}, amb avís ${articleData(ultima.fecha, 'de')}${fecha(ultima.fecha, false, ca)}`
    : `${de(ultima.nombre)}, del ${fecha(ultima.fecha)}`
  if (ca && brechas.length === 1)
    return `Aquesta llista recull 1 bretxa de risc ${nivel(ultima.riesgo, ca).toLowerCase()}: la ${reciente}.`
  if (brechas.length === 1)
    return `Esta lista recoge 1 brecha de riesgo ${ultima.riesgo.toLowerCase()}: la ${reciente}.`
  const mayores = [...casos.values()]
    .filter(({ total }) => total > 1)
    .sort((a, b) => b.total - a.total)
    .slice(0, 3)
    .map(({ nombre, total }) => `${nombre} (${total})`)
  if (ca)
    return (
      `Aquesta llista recull ${brechas.length} bretxes: ${porRiesgo(brechas, ca)}. La més recent és la ${reciente}.` +
      (mayores.length > 1 ? ` Les entitats amb més casos són ${enumerarCa.format(mayores)}.` : '')
    )
  return (
    `Esta lista recoge ${brechas.length} brechas: ${porRiesgo(brechas)}. La más reciente es la ${reciente}.` +
    (mayores.length > 1 ? ` Las entidades con más casos son ${enumerar.format(mayores)}.` : '')
  )
}

/**
 * Título, recuento y descripción de una lista, iguales en las páginas y en el buscador del navegador.
 * `pagina` es el título para los buscadores: añade el país, que en la página se da por sabido.
 */
export function textosListado(
  vista: Vista,
  filtros: Filtros,
  sectores: string[],
  recuento: Recuento,
  ca = false,
) {
  const t = elegirIdioma(ca)
  const detalle = describir(filtros, vista, sectores, ca)
  const titulo =
    (vista === 'brechas'
      ? detalle
        ? t('Brechas de seguridad', 'Bretxes de seguretat')
        : t('Todas las brechas de seguridad', 'Totes les bretxes de seguretat')
      : (vista === 'empresas' ? t('Empresas', 'Empreses') : t('Instituciones', 'Institucions')) +
        t(' con brechas de seguridad', ' amb bretxes de seguretat')) +
    (detalle && ' ' + detalle) +
    (filtros.q ? ` ${t('con', 'amb')} «${filtros.q}»` : '')
  const entidades = (['empresas', 'instituciones'] as const)
    .filter((tipo) => recuento[tipo])
    .map((tipo) => cuantas(recuento[tipo], tipo, ca))
    .join(t(' y ', ' i '))
  const total =
    vista === 'brechas'
      ? cuantas(recuento.brechas, vista, ca) + (entidades && t(' en ', ' a ') + entidades)
      : cuantas(recuento[vista], vista, ca)
  const inicio = `${titulo}: ${total}${t(' en España', ' a Espanya')}`
  const descripcion = elegir(
    limites.descripcion,
    `${inicio}, ${t('con', 'amb')} ${vista === 'brechas' ? t('los datos afectados, la fecha y las fuentes de cada caso', 'les dades afectades, la data i les fonts de cada cas') : t('el número de casos y la fecha del último aviso de cada una', 'el nombre de casos i la data del darrer avís de cadascuna')}.`,
    `${inicio}, ${t('con', 'amb')} ${vista === 'brechas' ? t('los datos afectados y las fuentes', 'les dades afectades i les fonts') : t('el número de casos y el último aviso', 'el nombre de casos i el darrer avís')}.`,
  )
  const enEspana = titulo + t(' en España', ' a Espanya')
  const pagina =
    filtros.q || (filtros.anio && filtros.riesgo) || enEspana.length > limites.titulo ? titulo : enEspana
  if (vista === 'brechas' && !detalle && !filtros.q) {
    const anio = new Date().getFullYear()
    return {
      titulo,
      pagina: t(
        `Últimas brechas de seguridad en España (${anio})`,
        `Últimes bretxes de seguretat a Espanya (${anio})`,
      ),
      total,
      descripcion,
    }
  }
  if ((filtros.sector || filtros.dato) && pagina.length > limites.titulo) {
    return {
      titulo,
      pagina: pagina.replace(t(' de seguridad', ' de seguretat'), ''),
      total,
      descripcion,
    }
  }
  return { titulo, pagina, total, descripcion }
}
