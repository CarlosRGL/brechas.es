import { beforeAll, expect, test } from 'bun:test'
import { $, abrir, delServidor, escribir, hasta } from './navegador'

const filas = (raiz: ParentNode = document) =>
  [...raiz.querySelectorAll('#resultados a.row')].map((a) => a.getAttribute('href'))
const pestania = (vista: string) => $<HTMLAnchorElement>(`#vistas a[href^="/${vista}/"]`)

beforeAll(() => abrir('/empresas/'))

test('las empresas y las instituciones salen en listas distintas', async () => {
  const empresas = filas()
  const instituciones = filas(await delServidor('/instituciones/'))
  expect(empresas).toContain('/empresa/iberdrola/')
  expect(instituciones).toContain('/empresa/elejido/')
  expect(empresas.filter((href) => instituciones.includes(href))).toEqual([])
  expect($('span', pestania('empresas')).textContent).toBe(String(empresas.length))
  expect($('span', pestania('instituciones')).textContent).toBe(String(instituciones.length))
})

test('una institución buscada entre las empresas enlaza a su lista', async () => {
  escribir($<HTMLInputElement>('#buscar'), 'ejido')
  const enlace = await hasta(() => document.querySelector('#empty .sugerencia a'))
  expect(enlace.getAttribute('href')).toBe('/instituciones/?q=ejido')
  const servidor = await delServidor('/empresas/?q=ejido')
  expect($('#empty').textContent).toBe($('#empty', servidor).textContent)

  pestania('instituciones').click()
  await hasta(() => location.pathname === '/instituciones/')
  expect(filas()).toEqual(['/empresa/elejido/'])
  expect(pestania('instituciones').getAttribute('aria-current')).toBe('true')
})

test('al quitar los filtros salen las brechas que se anuncian, aunque sean de la otra lista', async () => {
  const enlace = $('#empty .sugerencia a', await delServidor('/empresas/2025/?q=ejido'))
  expect(enlace.parentElement!.textContent).toBe('Quitar los filtros y ver 1 brecha')
  expect(filas(await delServidor(enlace.getAttribute('href')!))).toHaveLength(1)
})

const datos = (raiz: ParentNode = document) =>
  [...raiz.querySelectorAll('#empresas a.row')].map((fila) => ({
    nombre: $('strong', fila).textContent!,
    brechas: parseInt(fila.children[1].textContent!),
    aviso: $('time', fila).getAttribute('datetime')!,
  }))
const columna = (nombre: string) =>
  [...document.querySelectorAll<HTMLAnchorElement>('#empresas .orden')].find((a) =>
    a.textContent!.startsWith(nombre),
  )!
const ordenado = <T>(valores: T[], comparar: (a: T, b: T) => number) =>
  expect(valores).toEqual(valores.toSorted(comparar))
const alfabetico = new Intl.Collator('es').compare

test('las empresas se ordenan por nombre, brechas y último aviso, igual que en el servidor', async () => {
  $('#borrar').click()
  await hasta(() => !location.search)
  pestania('empresas').click()
  await hasta(() => location.pathname === '/empresas/' && $('#empresas'))
  const total = datos().length
  expect(filas()).toEqual(filas(await delServidor('/empresas/')))
  ordenado(
    datos().map((e) => e.aviso),
    (a, b) => (a < b ? 1 : a > b ? -1 : 0),
  )
  expect(columna('Último aviso').classList.contains('activo')).toBe(true)

  for (const [nombre, orden, comprobar] of [
    [
      'Nombre',
      'a-z',
      () =>
        ordenado(
          datos().map((e) => e.nombre),
          alfabetico,
        ),
    ],
    [
      'Nombre',
      'z-a',
      () =>
        ordenado(
          datos().map((e) => e.nombre),
          (a, b) => alfabetico(b, a),
        ),
    ],
    [
      'Brechas',
      'mas-brechas',
      () =>
        ordenado(
          datos().map((e) => e.brechas),
          (a, b) => b - a,
        ),
    ],
    [
      'Brechas',
      'menos-brechas',
      () =>
        ordenado(
          datos().map((e) => e.brechas),
          (a, b) => a - b,
        ),
    ],
    [
      'Último aviso',
      '',
      () =>
        ordenado(
          datos().map((e) => e.aviso),
          (a, b) => (a < b ? 1 : a > b ? -1 : 0),
        ),
    ],
    [
      'Último aviso',
      'antiguas',
      () =>
        ordenado(
          datos().map((e) => e.aviso),
          (a, b) => (a < b ? -1 : a > b ? 1 : 0),
        ),
    ],
  ] as const) {
    columna(nombre).click()
    await hasta(() => (new URLSearchParams(location.search).get('orden') ?? '') === orden)
    expect(datos()).toHaveLength(total)
    comprobar()
    const servidor = await delServidor(location.pathname + location.search)
    expect(filas()).toEqual(filas(servidor))
    expect($('#empresas .head').innerHTML).toBe($('#empresas .head', servidor).innerHTML)
    expect(columna(nombre).classList.contains('activo')).toBe(true)
  }
})

test('el orden se conserva al cambiar de lista solo si existe en ella', async () => {
  expect(pestania('brechas').getAttribute('href')).toBe('/brechas/?orden=antiguas')
  columna('Nombre').click()
  await hasta(() => location.search === '?orden=a-z')
  expect(pestania('brechas').getAttribute('href')).toBe('/brechas/')
  expect(pestania('instituciones').getAttribute('href')).toBe('/instituciones/?orden=a-z')
  // Al buscar tampoco se pierde.
  escribir($<HTMLInputElement>('#buscar'), 'a')
  await hasta(() => new URLSearchParams(location.search).get('q') === 'a')
  expect(new URLSearchParams(location.search).get('orden')).toBe('a-z')

  const conOtro = await delServidor('/empresas/?orden=mayor-riesgo')
  expect(filas(conOtro)).toEqual(filas(await delServidor('/empresas/')))
  expect(conOtro.querySelector('input[name="orden"]')).toBeNull()
})
