import { describe, expect, it } from 'vitest'
import { ajustarGarantia, PLANTILLAS_POR_DEFECTO, bloquesPlantilla, quitarParrafosCon, rellenarPlantilla } from './documentos.js'
import { sumarMeses } from './fechas.js'
import { clausulaGarantia, diasFueraDeGarantia, garantiaDe, type HechosGarantia, type TerminosGarantia } from './garantia.js'
import { tipoTrabajoSchema } from './tipos-trabajo.js'

const dias = (n: number): TerminosGarantia => ({ garantia: 'por_dias', diasGarantia: n, mesesSinRespuesta: 0 })
const APROBACION: TerminosGarantia = { garantia: 'hasta_aprobacion', diasGarantia: 0, mesesSinRespuesta: 6 }
const el = (dia: string) => new Date(`${dia}T15:00:00Z`)
const hechos = (h: Partial<HechosGarantia> = {}): HechosGarantia => ({ primerasEntregasFinales: [el('2026-01-10')], movimientos: [], aprobado: null, ...h })

describe('garantía por días', () => {
  it('corre desde la entrega final, en días de Lima, y sin días no hay garantía', () => {
    const hasta = (n: number, f: (Date | null)[]) => garantiaDe(dias(n), hechos({ primerasEntregasFinales: f }))?.hasta
    // 03:00 UTC del 2 de marzo todavía es 1 de marzo en Lima
    expect(hasta(30, [new Date('2026-03-02T03:00:00Z')])).toBe('2026-03-31')
    expect(hasta(30, [])).toBeNull()
    expect(hasta(30, [el('2026-03-01'), null])).toBeNull()
    expect(hasta(5, [el('2026-03-01'), el('2026-03-10')])).toBe('2026-03-15')
    expect(garantiaDe(dias(0), hechos())).toBeNull()
    expect(garantiaDe({ garantia: 'sin_garantia', diasGarantia: 30, mesesSinRespuesta: 6 }, hechos())).toBeNull()
  })
  it('el último día todavía cuenta', () => {
    const g = garantiaDe(dias(30), hechos({ primerasEntregasFinales: [el('2026-03-01')] }))
    expect(diasFueraDeGarantia(g, '2026-03-31')).toBe(0)
    expect(diasFueraDeGarantia(g, '2026-04-02')).toBe(2)
    expect(diasFueraDeGarantia(null, '2026-04-02')).toBe(0)
  })
})

describe('garantía hasta la aprobación', () => {
  const de = (h: Partial<HechosGarantia> = {}) => garantiaDe(APROBACION, hechos(h))
  const cliente = (dia: string) => ({ fecha: el(dia), leToca: 'cliente' as const })
  const empresa = (dia: string) => ({ fecha: el(dia), leToca: 'empresa' as const })
  it('suma meses sin pasarse del fin de mes', () => {
    expect(sumarMeses('2026-08-31', 6)).toBe('2027-02-28')
    expect(sumarMeses('2026-01-10', 6)).toBe('2026-07-10')
  })
  it('termina con la aprobación', () => {
    expect(de({ aprobado: '2026-03-05' })).toMatchObject({ hasta: '2026-03-05', porAprobacion: true })
    expect(diasFueraDeGarantia(de({ aprobado: '2026-03-05' }), '2026-03-06')).toBe(1)
  })
  it('sin aprobación, vence si el cliente no responde; cada entrega o respuesta reinicia el plazo', () => {
    expect(de({ primerasEntregasFinales: [null] })?.hasta).toBeNull()
    expect(de()).toMatchObject({ hasta: '2026-07-10', porAprobacion: false })
    expect(de({ movimientos: [cliente('2026-02-01')] })?.hasta).toBe('2026-08-01')
  })
  it('no corre mientras nos toca corregir, aunque demoremos', () => {
    expect(de({ movimientos: [empresa('2026-02-01')] })?.hasta).toBeNull()
    expect(de({ movimientos: [cliente('2026-10-01'), empresa('2026-02-01')] })?.hasta).toBe('2027-04-01')
  })
  it('una vez vencida no revive si el cliente vuelve o aprueban después', () => {
    expect(de({ movimientos: [empresa('2026-09-01'), cliente('2026-09-10')] })?.hasta).toBe('2026-07-10')
    expect(de({ aprobado: '2026-09-01' })).toMatchObject({ hasta: '2026-07-10', porAprobacion: false })
  })
})

describe('cláusula de garantía del contrato', () => {
  const texto = (plantilla: string, t: TerminosGarantia) => rellenarPlantilla(ajustarGarantia(plantilla, t.garantia), { garantia: clausulaGarantia(t), dias_garantia: String(t.diasGarantia) })
  const vieja = '# Primera: garantía\nSe atiende gratis {dias_garantia} días.\n\n# Segunda: otra\nTexto'
  it('sale según lo pactado', () => {
    expect(texto(PLANTILLAS_POR_DEFECTO.contrato, dias(30))).toContain('durante 30 días calendario')
    expect(texto(PLANTILLAS_POR_DEFECTO.contrato, dias(1))).toContain('durante 1 día calendario')
    expect(texto(PLANTILLAS_POR_DEFECTO.contrato, APROBACION)).toMatch(/hasta la aprobación final[^]*no responde durante 6 meses/)
  })
  it('una plantilla escrita para días también sirve para la aprobación y para la que no da garantía', () => {
    expect(texto(vieja, dias(15))).toContain('gratis 15 días')
    const conAprobacion = texto(vieja, APROBACION)
    expect(conAprobacion).toMatch(/^# Primera: garantía\n+LA EMPRESA atenderá/)
    expect(conAprobacion).not.toContain('0 días')
    expect(conAprobacion).toContain('# Segunda: otra')
    expect(texto(vieja, { garantia: 'sin_garantia', diasGarantia: 0, mesesSinRespuesta: 0 })).toBe('# Primera: otra\nTexto')
  })
})

describe('tipoTrabajoSchema', () => {
  it('exige el plazo que corresponde y guarda solo ese', () => {
    const base = { nombre: 'Tesis', maxIntegrantes: 2 }
    expect(tipoTrabajoSchema.parse({ ...base, garantia: 'hasta_aprobacion', diasGarantia: 30, mesesSinRespuesta: 6 })).toMatchObject({ diasGarantia: 0, mesesSinRespuesta: 6 })
    expect(tipoTrabajoSchema.parse({ ...base, garantia: 'sin_garantia', diasGarantia: 30, mesesSinRespuesta: 6 })).toMatchObject({ diasGarantia: 0, mesesSinRespuesta: 0 })
    expect(tipoTrabajoSchema.safeParse({ ...base, garantia: 'por_dias', diasGarantia: 0 }).success).toBe(false)
    expect(tipoTrabajoSchema.safeParse({ ...base, garantia: 'hasta_aprobacion' }).success).toBe(false)
  })
})

describe('quitarParrafosCon', () => {
  const quitar = (t: string) => quitarParrafosCon(t, 'dias_garantia')
  it('quita la cláusula del contrato por defecto y numera de nuevo las siguientes', () => {
    const original = PLANTILLAS_POR_DEFECTO.contrato
    const texto = quitarParrafosCon(original, 'garantia')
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
