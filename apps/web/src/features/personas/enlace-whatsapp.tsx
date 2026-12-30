import { enlaceWhatsapp, type MedioContacto } from '@grupoes/shared'
import type { ComponentProps, MouseEvent } from 'react'
import { toast } from 'sonner'

type Props = Omit<ComponentProps<'a'>, 'href' | 'target' | 'rel'> & {
  persona: MedioContacto
  /** Mensaje ya escrito (solo cuando se abre el chat por número). */
  mensaje?: string
}

/**
 * Abre el chat de WhatsApp. Si solo se conoce el usuario lo copia, para buscarlo en WhatsApp:
 * WhatsApp no documenta un enlace oficial por nombre de usuario. Sirve como hijo de `<Button asChild>`.
 */
export function EnlaceWhatsapp({ persona, mensaje, children, onClick, 'aria-label': etiqueta, ...props }: Props) {
  if (persona.celular) {
    return (
      <a {...props} href={enlaceWhatsapp(persona.celular, mensaje)} target="_blank" rel="noreferrer" aria-label={etiqueta} onClick={onClick}>
        {children}
      </a>
    )
  }
  if (!persona.usuarioWhatsapp) return null
  const usuario = `@${persona.usuarioWhatsapp}`
  const copiar = async (e: MouseEvent<HTMLElement>) => {
    onClick?.(e as MouseEvent<HTMLAnchorElement>)
    try {
      await navigator.clipboard.writeText(usuario)
      toast.success(`${usuario} copiado: búscalo en WhatsApp`)
    } catch {
      toast.error(`No se pudo copiar. Busca ${usuario} en WhatsApp`)
    }
  }
  return (
    <button {...(props as ComponentProps<'button'>)} type="button" title={`Copiar ${usuario}`} aria-label={`Copiar el usuario de WhatsApp ${usuario}`} onClick={(e) => void copiar(e)}>
      {children}
    </button>
  )
}
