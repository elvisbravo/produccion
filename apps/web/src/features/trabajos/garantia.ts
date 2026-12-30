import { diaEnLima, diasFueraDeGarantia, type GarantiaTrabajo } from '@grupoes/shared'
import { formatearFecha } from '@/lib/formato'

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Por qué y cuándo terminó la garantía. */
export function finDeGarantia(g: GarantiaTrabajo): string {
  const fecha = formatearFecha(g.hasta!)
  if (g.porAprobacion) return `el trabajo se aprobó el ${fecha}`
  return g.tipo === 'por_dias' ? `venció el ${fecha}` : `venció el ${fecha} porque el cliente no respondió en ${cuantos(g.mesesSinRespuesta, 'mes', 'meses')}`
}

/** La garantía en una línea, para la ficha del trabajo. */
export function resumenGarantia(g: GarantiaTrabajo): string {
  if (g.tipo === 'por_dias') {
    const base = `garantía de ${cuantos(g.dias, 'día', 'días')}`
    if (!g.hasta) return `${base} desde la entrega final`
    return diasFueraDeGarantia(g, diaEnLima()) > 0 ? `${base}, venció el ${formatearFecha(g.hasta)}` : `${base}, hasta el ${formatearFecha(g.hasta)}`
  }
  if (g.porAprobacion) return `garantía terminada: ${finDeGarantia(g)}`
  if (g.hasta && diasFueraDeGarantia(g, diaEnLima()) > 0) return `garantía hasta la aprobación, ${finDeGarantia(g)}`
  return 'garantía hasta la aprobación'
}
