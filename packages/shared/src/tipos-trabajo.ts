import { z } from 'zod'
import { MAX_CONTACTOS } from './prospectos.js'

/** Un tipo de trabajo del catálogo (Tesis, Monografía…). */
export const tipoTrabajoSchema = z.object({
  nombre: z
    .string({ error: 'Escribe el nombre' })
    .transform((v) => v.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(2, 'Mínimo 2 caracteres').max(80, 'Máximo 80 caracteres')),
  maxIntegrantes: z.coerce.number('Número no válido').int('Número entero').min(1, 'Mínimo 1').max(MAX_CONTACTOS, `Máximo ${MAX_CONTACTOS}`),
  /** Rige para los contratos que se registren desde ahora; los firmados conservan los suyos. */
  diasGarantia: z.coerce.number('Número no válido').int('Número entero').min(0, 'No puede ser negativo').max(365, 'Máximo 365 días'),
  /** Lugar en la lista, desde 1 (por defecto, al final). El primero activo sale preseleccionado en los formularios. */
  posicion: z.coerce.number('Número no válido').int('Número entero').min(1, 'Mínimo 1').max(1000).optional(),
})
export type TipoTrabajoFormulario = z.input<typeof tipoTrabajoSchema>
export type TipoTrabajoDatos = z.output<typeof tipoTrabajoSchema>

export interface TipoTrabajoAdmin {
  id: string
  nombre: string
  maxIntegrantes: number
  diasGarantia: number
  posicion: number
  activo: boolean
  /** Entregables de su plantilla (0 = sin plantilla: se agregan a mano en cada trabajo). */
  entregablesPlantilla: number
  trabajos: number
  prospectos: number
}
