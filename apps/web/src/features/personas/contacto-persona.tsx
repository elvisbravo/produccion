import {
  contactoPersonaSchema,
  formatearCelular,
  type ContactoPersonaDatos,
  type ContactoPersonaFormulario,
  type PersonaResumen,
} from '@grupoes/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Copy, Loader2, MessageCircle, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Ayuda } from '@/components/ayuda'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { usePermiso } from '@/lib/permisos'
import { api } from '@/lib/api'
import { nombreCompleto } from '@/lib/formato'
import { aplicarErroresApi } from '@/lib/formularios'
import { EnlaceWhatsapp } from './enlace-whatsapp'

/** Celular y usuario de WhatsApp de una persona, con el acceso al chat y el botón para agregarlos o corregirlos. */
export function ContactoPersona({ persona }: { persona: PersonaResumen }) {
  const editaTrabajos = usePermiso('trabajos.editar')
  const editaProspectos = usePermiso('prospectos.editar')
  const [abierto, setAbierto] = useState(false)
  const nombre = nombreCompleto(persona) ?? 'este contacto'
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      {persona.celular ? (
        <span className="inline-flex items-center gap-1 font-mono whitespace-nowrap">
          {formatearCelular(persona.celular)}
          <Button variant="ghost" size="icon-xs" asChild>
            <EnlaceWhatsapp persona={persona} title="Abrir WhatsApp" aria-label={`Abrir WhatsApp de ${nombre}`}>
              <MessageCircle />
            </EnlaceWhatsapp>
          </Button>
        </span>
      ) : (
        <Badge variant="outline" className="border-amber-400 text-amber-800 dark:border-amber-800 dark:text-amber-300">
          Falta celular
        </Badge>
      )}
      {persona.usuarioWhatsapp && (
        <span className="inline-flex min-w-0 items-center gap-1 font-mono break-all">
          @{persona.usuarioWhatsapp}
          <Button variant="ghost" size="icon-xs" asChild>
            <EnlaceWhatsapp persona={{ celular: null, usuarioWhatsapp: persona.usuarioWhatsapp }}>
              <Copy />
            </EnlaceWhatsapp>
          </Button>
        </span>
      )}
      {(editaTrabajos || editaProspectos) && (
        <Button type="button" variant="ghost" size="icon-xs" title="Editar contacto" aria-label={`Editar el celular o usuario de WhatsApp de ${nombre}`} onClick={() => setAbierto(true)}>
          <Pencil />
        </Button>
      )}
      {abierto && <DialogoContacto persona={persona} onCerrar={() => setAbierto(false)} />}
    </span>
  )
}

function DialogoContacto({ persona, onCerrar }: { persona: PersonaResumen; onCerrar: () => void }) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const guardar = useMutation({
    mutationFn: (datos: ContactoPersonaDatos) => api<PersonaResumen>(`/personas/${persona.id}/contacto`, { method: 'PUT', body: datos }),
    // El contacto se ve en casi todas las pantallas (fichas, entregas, agenda, cobranza…).
    onSuccess: () => queryClient.invalidateQueries(),
  })
  const form = useForm<ContactoPersonaFormulario, unknown, ContactoPersonaDatos>({
    resolver: zodResolver(contactoPersonaSchema),
    defaultValues: { celular: persona.celular ? formatearCelular(persona.celular) : '', usuarioWhatsapp: persona.usuarioWhatsapp ? `@${persona.usuarioWhatsapp}` : '' },
  })
  const e = form.formState.errors
  const enviar = form.handleSubmit(async (datos) => {
    setError(null)
    try {
      await guardar.mutateAsync(datos)
      toast.success('Contacto actualizado')
      onCerrar()
    } catch (err) {
      setError(aplicarErroresApi(err, form.setError, ['celular', 'usuarioWhatsapp']))
    }
  })
  return (
    <Dialog open onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(ev) => {
            ev.stopPropagation()
            void enviar(ev)
          }}
        >
          <DialogHeader>
            <DialogTitle>Contacto de {nombreCompleto(persona) ?? 'la persona'}</DialogTitle>
            <DialogDescription>Se actualiza en todos sus trabajos y prospectos. Debe quedar al menos uno de los dos.</DialogDescription>
          </DialogHeader>
          {error && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={Boolean(e.celular)}>
            <FieldLabel htmlFor="ctp-celular">Celular (WhatsApp)</FieldLabel>
            <Input id="ctp-celular" inputMode="tel" autoComplete="off" placeholder="987 654 321" className="font-mono" aria-invalid={Boolean(e.celular)} {...form.register('celular')} />
            <FieldError errors={[e.celular]} />
          </Field>
          <Field data-invalid={Boolean(e.usuarioWhatsapp)}>
            <div className="flex items-center gap-1.5">
              <FieldLabel htmlFor="ctp-usuario">Usuario de WhatsApp</FieldLabel>
              <Ayuda id="ctp-usuario-ayuda" texto="El cliente puede cambiarlo: si no lo encuentras en WhatsApp, pídeselo de nuevo." />
            </div>
            <Input id="ctp-usuario" aria-describedby="ctp-usuario-ayuda" autoComplete="off" autoCapitalize="none" placeholder="@maria.lopez" className="font-mono" aria-invalid={Boolean(e.usuarioWhatsapp)} {...form.register('usuarioWhatsapp')} />
            <FieldError errors={[e.usuarioWhatsapp]} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
