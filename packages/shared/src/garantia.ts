import { z } from 'zod'
import { diaEnLima, sumarDias, sumarMeses } from './fechas.js'

export const TIPOS_GARANTIA = ['hasta_aprobacion', 'por_dias', 'sin_garantia'] as const
export type TipoGarantia = (typeof TIPOS_GARANTIA)[number]
export const NOMBRE_TIPO_GARANTIA: Record<TipoGarantia, string> = {
  hasta_aprobacion: 'Hasta la aprobación',
  por_dias: 'Por días',
  sin_garantia: 'Sin garantía',
}

/** Lo que pacta el contrato (se copia del tipo de trabajo al registrarlo). */
export interface TerminosGarantia {
  garantia: TipoGarantia
  /** Solo «por días»: días desde la entrega final. */
  diasGarantia: number
  /** Solo «hasta la aprobación»: termina si el cliente no responde durante estos meses. */
  mesesSinRespuesta: number
}

/** Garantía del trabajo; no existe si el contrato no la da. */
export interface GarantiaTrabajo {
  tipo: Exclude<TipoGarantia, 'sin_garantia'>
  dias: number
  mesesSinRespuesta: number
  /** Último día cubierto; nulo si aún no se hizo la entrega final o si la espera es nuestra (hay observaciones por atender). */
  hasta: string | null
  /** Terminó (o terminará) porque aprobaron el trabajo, no por el plazo. */
  porAprobacion: boolean
}

export interface HechosGarantia {
  /** Primera entrega de cada entregable final (nula si aún no se entrega). */
  primerasEntregasFinales: (Date | null)[]
  /** Entregas y conformidades (le toca al cliente) y observaciones (nos toca a nosotros). */
  movimientos: { fecha: Date; leToca: 'cliente' | 'empresa' }[]
  /** Día en que aprobaron el trabajo. */
  aprobado: string | null
}

/**
 * Por días: corre desde la primera vez que se entregó el entregable final (o el último, si hay varios); las correcciones no la renuevan.
 * Hasta la aprobación: dura hasta que se registra, salvo que el cliente deje de responder los meses pactados. Ese plazo se
 * reinicia con cada entrega o respuesta y no corre mientras tengamos observaciones por atender; una vez vencido, no revive.
 */
export function garantiaDe(terminos: TerminosGarantia, hechos: HechosGarantia): GarantiaTrabajo | null {
  const { garantia: tipo, diasGarantia: dias, mesesSinRespuesta } = terminos
  if (tipo === 'sin_garantia' || (tipo === 'por_dias' && dias <= 0)) return null
  const fechas = hechos.primerasEntregasFinales.filter((f): f is Date => f !== null)
  const inicio = fechas.length > 0 && fechas.length === hechos.primerasEntregasFinales.length ? new Date(Math.max(...fechas.map((f) => f.getTime()))) : null
  const base = { tipo, dias, mesesSinRespuesta }
  if (tipo === 'por_dias') return { ...base, hasta: inicio ? sumarDias(diaEnLima(inicio), dias) : null, porAprobacion: false }

  let limite = inicio && sumarMeses(diaEnLima(inicio), mesesSinRespuesta)
  if (inicio) {
    for (const m of hechos.movimientos.filter((x) => x.fecha > inicio).sort((a, b) => a.fecha.getTime() - b.fecha.getTime())) {
      const dia = diaEnLima(m.fecha)
      if (limite && dia > limite) break
      limite = m.leToca === 'cliente' ? sumarMeses(dia, mesesSinRespuesta) : null
    }
  }
  const porAprobacion = hechos.aprobado !== null && (!limite || hechos.aprobado <= limite)
  return { ...base, hasta: porAprobacion ? hechos.aprobado : limite, porAprobacion }
}

/** Días que pasaron desde que terminó la garantía; 0 si está vigente, si aún no corre o si no hay. */
export function diasFueraDeGarantia(garantia: GarantiaTrabajo | null, dia: string): number {
  if (!garantia?.hasta || dia <= garantia.hasta) return 0
  return Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${garantia.hasta}T12:00:00Z`)) / 86_400_000)
}

/** Texto de la cláusula de garantía del contrato. */
export function clausulaGarantia({ garantia, diasGarantia, mesesSinRespuesta }: TerminosGarantia): string {
  if (garantia === 'sin_garantia') return ''
  if (garantia === 'por_dias') return `Luego de la entrega final, LA EMPRESA atenderá sin costo adicional las observaciones sobre lo entregado durante ${diasGarantia} ${diasGarantia === 1 ? 'día' : 'días'} calendario.`
  return [
    'LA EMPRESA atenderá sin costo adicional las observaciones del asesor o del jurado sobre lo entregado, hasta la aprobación final del trabajo por el jurado.',
    'No están incluidos los cambios de tema, de objetivos o de universidad ni los pedidos nuevos, que se cotizarán aparte.',
    `La garantía termina con esa aprobación, o si EL CLIENTE no responde durante ${mesesSinRespuesta} ${mesesSinRespuesta === 1 ? 'mes' : 'meses'} desde la última entrega o comunicación.`,
  ].join('\n')
}

/** El jurado aprobó el trabajo: termina la garantía. */
export const aprobacionSchema = z.object({
  fecha: z.string().min(1, 'Elige la fecha').pipe(z.iso.date('Fecha no válida')),
  nota: z
    .string()
    .trim()
    .max(500, 'Máximo 500 caracteres')
    .transform((v) => v || undefined)
    .optional(),
})
export type AprobacionFormulario = z.input<typeof aprobacionSchema>
export type AprobacionDatos = z.output<typeof aprobacionSchema>
