import { describe, expect, it } from 'vitest'
import { PLANTILLAS_POR_DEFECTO, bloquesPlantilla, quitarParrafosCon } from './documentos.js'
import { diasFueraDeGarantia, garantiaDe } from './garantia.js'

describe('garantía', () => {
  it('corre desde la entrega final, en días de Lima, y sin días no hay garantía', () => {
    // 03:00 UTC del 2 de marzo todavía es 1 de marzo en Lima
    expect(garantiaDe(30, [new Date('2026-03-02T03:00:00Z')])).toEqual({ dias: 30, hasta: '2026-03-31' })
    expect(garantiaDe(30, [])).toEqual({ dias: 30, hasta: null })
    expect(garantiaDe(30, [new Date('2026-03-01T15:00:00Z'), null])).toEqual({ dias: 30, hasta: null })
    expect(garantiaDe(5, [new Date('2026-03-01T15:00:00Z'), new Date('2026-03-10T15:00:00Z')])?.hasta).toBe('2026-03-15')
    expect(garantiaDe(0, [new Date()])).toBeNull()
  })
  it('el último día todavía cuenta', () => {
    const g = { dias: 30, hasta: '2026-03-31' }
    expect(diasFueraDeGarantia(g, '2026-03-31')).toBe(0)
    expect(diasFueraDeGarantia(g, '2026-04-02')).toBe(2)
    expect(diasFueraDeGarantia({ dias: 30, hasta: null }, '2026-04-02')).toBe(0)
    expect(diasFueraDeGarantia(null, '2026-04-02')).toBe(0)
  })
})

describe('quitarParrafosCon', () => {
  const quitar = (t: string) => quitarParrafosCon(t, 'dias_garantia')
  it('quita la cláusula del contrato por defecto y numera de nuevo las siguientes', () => {
    const original = PLANTILLAS_POR_DEFECTO.contrato
    const texto = quitar(original)
    expect(texto).not.toContain('garantía')
    const titulos = bloquesPlantilla(texto).flatMap((b) => (b.tipo === 'titulo' ? [b.texto] : []))
    expect(titulos.slice(-2)).toEqual(['Cuarta: obligaciones del cliente', 'Quinta: confidencialidad'])
    expect(texto).toContain('En señal de conformidad')
  })
  it('conserva el título si a la cláusula le queda otro párrafo', () => {
    expect(quitar('# Primera: garantía\nSon {dias_garantia} días.\n\nNo cubre cambios de tema.\n\n# Segunda: otra\nTexto')).toBe('# Primera: garantía\n\nNo cubre cambios de tema.\n\n# Segunda: otra\nTexto')
  })
  it('si es la última cláusula, no se lleva el cierre', () => {
    expect(quitar('# Primera: objeto\nTexto\n\n# Segunda: garantía\nSon {dias_garantia} días.\n\nFirman las partes.')).toBe('# Primera: objeto\nTexto\n\nFirman las partes.')
  })
  it('en una lista quita solo ese punto, y sin la variable no toca nada', () => {
    expect(quitar('# Condiciones\n- Uno\n- Garantía de {dias_garantia} días\n- Dos')).toBe('# Condiciones\n- Uno\n- Dos')
    expect(quitar('# Quinta: x\nTexto')).toBe('# Quinta: x\nTexto')
  })
})
