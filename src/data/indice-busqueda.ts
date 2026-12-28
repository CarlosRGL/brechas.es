// El índice de /datos/busqueda.json: se crea al compilar y el navegador recupera de él el texto de cada ficha.
import { frases, normalizar } from './busqueda.ts'

export interface IndiceBusqueda {
  /** La misma que en /datos/registro.json: las fichas se citan por su posición en ese archivo. */
  v: string
  /** Palabras, una por línea. */
  p: string
  /** Fichas de cada palabra, en el mismo orden: la distancia desde la anterior, en base 36. */
  f: string
}

/** Lo que se busca y ya está en /datos/registro.json. El índice no lo repite. */
export const cabecera = (nombre: string, id: string, resumen: string) =>
  normalizar(`${nombre} ${id} ${resumen}`)

// Corta por donde lo hace `palabras`, así que nada de lo que se busca queda partido entre dos.
const trocear = (texto: string) =>
  new Set(
    texto
      .split(/[\s,;]+/)
      .map((p) => p.replace(/^[.:()«»"'“”¡!¿?…]+|[.:()«»"'“”¡!¿?…]+$/g, ''))
      .filter(Boolean),
  )

/** Los textos llegan normalizados y en el orden de las fichas. */
export function indexar(fichas: [cabecera: string, resto: string][]): Omit<IndiceBusqueda, 'v'> {
  const apariciones = new Map<string, number[]>()
  fichas.forEach(([inicio, resto], i) => {
    const conocidas = trocear(inicio)
    const nuevas = [...trocear(resto)].filter((p) => !conocidas.has(p))
    for (const p of [...nuevas, ...frases(inicio + ' ' + resto)]) {
      const lista = apariciones.get(p)
      if (lista) lista.push(i)
      else apariciones.set(p, [i])
    }
  })
  // En orden alfabético se comprime mejor.
  const palabras = [...apariciones.keys()].sort()
  const saltos = (lista: number[]) => lista.map((ficha, i) => (ficha - (lista[i - 1] ?? 0)).toString(36))
  return {
    p: palabras.join('\n'),
    f: palabras.map((p) => saltos(apariciones.get(p)!).join(' ')).join('\n'),
  }
}

/** Las palabras de cada ficha, cada una en su línea para que dos sueltas no parezcan una frase. */
export function expandir({ p, f }: IndiceBusqueda, total: number) {
  const textos: string[] = new Array(total).fill('')
  const fichas = f.split('\n')
  p.split('\n').forEach((palabra, i) => {
    let ficha = 0
    for (const salto of fichas[i].split(' ')) textos[(ficha += parseInt(salto, 36))] += '\n' + palabra
  })
  return textos
}
