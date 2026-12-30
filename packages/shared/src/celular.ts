import { z } from 'zod'

/**
 * Normaliza un celular al formato internacional (+51987654321).
 * Acepta espacios, guiones y paréntesis. Un número peruano de 9 dígitos
 * que empieza con 9 recibe el prefijo +51. Devuelve null si no es válido.
 */
export function normalizarCelular(valor: string): string | null {
  let v = valor.trim().replace(/[\s\-().]/g, '')
  if (v.startsWith('00')) v = `+${v.slice(2)}`
  if (/^9\d{8}$/.test(v)) v = `+51${v}`
  else if (/^519\d{8}$/.test(v)) v = `+${v}`
  return /^\+\d{8,15}$/.test(v) ? v : null
}

/** Formato de lectura: +51 987 654 321 (los números extranjeros quedan igual). */
export function formatearCelular(celular: string): string {
  const peru = /^\+51(\d{3})(\d{3})(\d{3})$/.exec(celular)
  return peru ? `+51 ${peru[1]} ${peru[2]} ${peru[3]}` : celular
}

/** Enlace para abrir un chat de WhatsApp (el mensaje es opcional). */
export function enlaceWhatsapp(celular: string, mensaje?: string): string {
  const numero = celular.replace(/^\+/, '')
  return `https://wa.me/${numero}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`
}

/**
 * Normaliza un usuario de WhatsApp: sin la @ inicial y en minúsculas. Reglas de WhatsApp: de 3 a 35 caracteres,
 * letras sin tilde, números, punto y guion bajo, con al menos una letra. Devuelve null si no es válido.
 */
export function normalizarUsuarioWhatsapp(valor: string): string | null {
  const v = valor.trim().replace(/^@/, '').toLowerCase()
  if (!/^[a-z0-9._]{3,35}$/.test(v) || !/[a-z]/.test(v)) return null
  return v.startsWith('.') || v.endsWith('.') || v.includes('..') || v.startsWith('www.') ? null : v
}

/** Cómo contactar a una persona: tiene celular, usuario de WhatsApp o ambos. */
export interface MedioContacto {
  celular: string | null
  /** Sin la @. */
  usuarioWhatsapp: string | null
}

/** El celular o, si no se conoce, el usuario de WhatsApp (@usuario). */
export function formatearContacto(p: MedioContacto): string {
  if (p.celular) return formatearCelular(p.celular)
  return p.usuarioWhatsapp ? `@${p.usuarioWhatsapp}` : '—'
}

/** Campos «celular» y «usuario de WhatsApp» de un formulario: los dos opcionales, pero hay que indicar al menos uno (`refinarContacto`). */
export const camposContacto = {
  celular: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v?.trim()) return undefined
      const normalizado = normalizarCelular(v)
      if (!normalizado) {
        ctx.addIssue({ code: 'custom', message: 'Celular no válido (ej. 987 654 321 o +51 987 654 321)' })
        return z.NEVER
      }
      return normalizado
    }),
  usuarioWhatsapp: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v?.trim()) return undefined
      const normalizado = normalizarUsuarioWhatsapp(v)
      if (!normalizado) {
        ctx.addIssue({ code: 'custom', message: 'Usuario no válido: de 3 a 35 letras, números, puntos o guiones bajos (ej. @maria.lopez)' })
        return z.NEVER
      }
      return normalizado
    }),
}

type ConContacto = { celular?: string; usuarioWhatsapp?: string }

/** Argumentos de `.refine(...)` para exigir celular o usuario. Se evalúa aunque haya errores en otros campos. */
export const exigirContacto: [(c: ConContacto) => boolean, { path: PropertyKey[]; message: string; when: (p: z.core.ParsePayload) => boolean }] = [
  (c: ConContacto) => Boolean(c.celular || c.usuarioWhatsapp),
  {
    path: ['celular'],
    message: 'Ingresa el celular o el usuario de WhatsApp',
    when: ({ value, issues }) =>
      typeof value === 'object' && value !== null && !issues.some((i) => i.path?.[0] === 'celular' || i.path?.[0] === 'usuarioWhatsapp'),
  },
]

/** Corregir o completar el contacto de una persona: lo que queda vacío se quita. */
export const contactoPersonaSchema = z.object(camposContacto).refine(...exigirContacto)
export type ContactoPersonaFormulario = z.input<typeof contactoPersonaSchema>
export type ContactoPersonaDatos = z.output<typeof contactoPersonaSchema>
