import { diaEnLima, sumarDias } from './fechas.js'

/** Garantía del trabajo: nula si el contrato no da garantía; `hasta` es nulo mientras no se haga la entrega final. */
export interface GarantiaTrabajo {
  dias: number
  hasta: string | null
}

/**
 * Se cuenta desde la primera vez que se entregó el entregable final: las entregas de correcciones no la renuevan.
 * Si hay varios finales, desde que se entregó el último de ellos.
 */
export function garantiaDe(dias: number, primerasEntregasFinales: (Date | null)[]): GarantiaTrabajo | null {
  if (dias <= 0) return null
  const fechas = primerasEntregasFinales.filter((f): f is Date => f !== null)
  const completa = fechas.length > 0 && fechas.length === primerasEntregasFinales.length
  return { dias, hasta: completa ? sumarDias(diaEnLima(new Date(Math.max(...fechas.map((f) => f.getTime())))), dias) : null }
}

/** Días que pasaron desde que venció la garantía; 0 si está vigente, si aún no corre o si no hay. */
export function diasFueraDeGarantia(garantia: GarantiaTrabajo | null, dia: string): number {
  if (!garantia?.hasta || dia <= garantia.hasta) return 0
  return Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${garantia.hasta}T12:00:00Z`)) / 86_400_000)
}
