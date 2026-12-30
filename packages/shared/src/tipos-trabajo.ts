import { z } from 'zod'
import { TIPOS_GARANTIA, type TerminosGarantia } from './garantia.js'
import { MAX_CONTACTOS } from './prospectos.js'

/** Un tipo de trabajo del catálogo (Tesis, Monografía…). */
export const tipoTrabajoSchema = z
  .object({
  nombre: z
    .string({ error: 'Escribe el nombre' })
    .transform((v) => v.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(2, 'Mínimo 2 caracteres').max(80, 'Máximo 80 caracteres')),
  maxIntegrantes: z.coerce.number('Número no válido').int('Número entero').min(1, 'Mínimo 1').max(MAX_CONTACTOS, `Máximo ${MAX_CONTACTOS}`),
  /** La garantía rige para los contratos que se registren desde ahora; los firmados conservan la suya. */
  garantia: z.enum(TIPOS_GARANTIA).default('por_dias'),
  diasGarantia: z.coerce.number('Número no válido').int('Número entero').min(0, 'No puede ser negativo').max(365, 'Máximo 365 días').default(0),
  mesesSinRespuesta: z.coerce.number('Número no válido').int('Número entero').min(0, 'No puede ser negativo').max(36, 'Máximo 36 meses').default(0),
  /** Lugar en la lista, desde 1 (por defecto, al final). El primero activo sale preseleccionado en los formularios. */
  posicion: z.coerce.number('Número no válido').int('Número entero').min(1, 'Mínimo 1').max(1000).optional(),
})
  .superRefine((d, ctx) => {
    if (d.garantia === 'por_dias' && d.diasGarantia === 0) ctx.addIssue({ code: 'custom', path: ['diasGarantia'], message: 'Mínimo 1 día (o elige «Sin garantía»)' })
    if (d.garantia === 'hasta_aprobacion' && d.mesesSinRespuesta === 0) ctx.addIssue({ code: 'custom', path: ['mesesSinRespuesta'], message: 'Mínimo 1 mes' })
  })
  // Solo se guarda lo que aplica a su tipo de garantía.
  .transform((d) => ({ ...d, diasGarantia: d.garantia === 'por_dias' ? d.diasGarantia : 0, mesesSinRespuesta: d.garantia === 'hasta_aprobacion' ? d.mesesSinRespuesta : 0 }))
export type TipoTrabajoFormulario = z.input<typeof tipoTrabajoSchema>
export type TipoTrabajoDatos = z.output<typeof tipoTrabajoSchema>

export interface TipoTrabajoAdmin extends TerminosGarantia {
  id: string
  nombre: string
  maxIntegrantes: number
  posicion: number
  activo: boolean
  /** Entregables de su plantilla (0 = sin plantilla: se agregan a mano en cada trabajo). */
  entregablesPlantilla: number
  trabajos: number
  prospectos: number
}
