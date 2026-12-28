import { expect, test } from 'bun:test'
import { $, abrir, hasta } from './navegador'

test('en la lista completa marca las nuevas, pero no la cuenta como visita', async () => {
  const altas = (await (
    await fetch(new URL('/ca/datos/novedades.json', process.env.E2E_URL))
  ).json()) as [number, string][]
  const [anterior] = altas.find(([anadida]) => anadida < altas[6][0])!
  const guardada = JSON.stringify({ anterior, ultima: Date.now() })
  localStorage.setItem('novedades', guardada)
  await abrir('/ca/bretxes/')
  await hasta(() => $('.nueva'))
  expect(
    [...document.querySelectorAll('a.row:has(.nueva)')].map((a) => a.getAttribute('href')!).toSorted(),
  ).toEqual(
    altas
      .filter(([anadida]) => anadida > anterior)
      .map(([, fila]) => /href="(.*?)"/.exec(fila)![1])
      .toSorted(),
  )
  expect(localStorage.getItem('novedades')).toBe(guardada)
})
