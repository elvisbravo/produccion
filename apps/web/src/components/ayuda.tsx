import { CircleHelp } from 'lucide-react'
import { useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/**
 * Icono de ayuda junto a la etiqueta de un campo: el texto sale al pasar el puntero o al tocarlo (en el celular).
 * No recibe el foco, para no estorbar al llenar el formulario con Tab; los lectores de pantalla leen el texto
 * si el campo apunta a él con `aria-describedby={id}`.
 */
export function Ayuda({ id, texto }: { id: string; texto: string }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <>
      <Tooltip open={abierta} onOpenChange={setAbierta}>
        <TooltipTrigger asChild>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Ayuda"
            className="-m-1 inline-flex cursor-help p-1 text-muted-foreground hover:text-foreground"
            // Por defecto el tooltip se cierra al pulsar; aquí tocar el icono lo abre.
            onPointerDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault()
              setAbierta(true)
            }}
          >
            <CircleHelp className="size-4" />
          </button>
        </TooltipTrigger>
        <TooltipContent>{texto}</TooltipContent>
      </Tooltip>
      <span id={id} className="sr-only">
        {texto}
      </span>
    </>
  )
}
