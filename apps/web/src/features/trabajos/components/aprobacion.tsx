import { aprobacionSchema, diaEnLima, diasFueraDeGarantia, type AprobacionDatos, type AprobacionFormulario, type TrabajoDetalle } from '@grupoes/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, BadgeCheck, Hourglass, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Can } from '@/components/can'
import { Requerido } from '@/components/requerido'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatearFecha, nombreCompleto } from '@/lib/formato'
import { aplicarErroresApi } from '@/lib/formularios'
import { useAnularAprobacion, useRegistrarAprobacion } from '../api'
import { finDeGarantia } from '../garantia'

/** Trabajo terminado que espera la aprobación del jurado, o ya aprobado. */
export function AvisoAprobacion({ t }: { t: TrabajoDetalle }) {
  const [dialogo, setDialogo] = useState<'registrar' | 'anular' | null>(null)
  if (t.aprobacion) {
    return (
      <>
        <Alert className="border-green-300 bg-green-50 dark:border-green-900 dark:bg-green-950/40">
          <BadgeCheck />
          <AlertTitle>Aprobado el {formatearFecha(t.aprobacion.fecha)}</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            {t.aprobacion.nota && <p>{t.aprobacion.nota}</p>}
            {t.aprobacion.por && <p className="text-xs">Lo registró {nombreCompleto(t.aprobacion.por)}.</p>}
            <Can permiso="entregables.registrar_entrega">
              <Button size="sm" variant="ghost" className="-ml-2.5 w-fit" onClick={() => setDialogo('anular')}>
                Se registró por error
              </Button>
            </Can>
          </AlertDescription>
        </Alert>
        {dialogo === 'anular' && <DialogoAnular t={t} onCerrar={() => setDialogo(null)} />}
      </>
    )
  }
  if (!t.porAprobar) return null
  const g = t.garantia
  const vencida = diasFueraDeGarantia(g, diaEnLima()) > 0
  return (
    <>
      <Alert className="border-teal-300 bg-teal-50 dark:border-teal-900 dark:bg-teal-950/40">
        <Hourglass />
        <AlertTitle>En espera de aprobación</AlertTitle>
        <AlertDescription className="flex flex-col gap-2">
          <p>
            {vencida
              ? `La garantía ${finDeGarantia(g!)}. Lo que pida ahora se cobra aparte, salvo que decidan cubrirlo.`
              : `El cliente está conforme; falta que el jurado lo apruebe. Si vuelve con observaciones, regístralas en su entregable.${g?.hasta ? ` Si no responde, la garantía termina el ${formatearFecha(g.hasta)}.` : ''}`}
          </p>
          <Can permiso="entregables.registrar_entrega">
            <Button size="sm" variant="outline" className="w-fit bg-background" onClick={() => setDialogo('registrar')}>
              <BadgeCheck />
              Registrar aprobación
            </Button>
          </Can>
        </AlertDescription>
      </Alert>
      {dialogo === 'registrar' && <DialogoAprobacion t={t} onCerrar={() => setDialogo(null)} />}
    </>
  )
}

function DialogoAprobacion({ t, onCerrar }: { t: TrabajoDetalle; onCerrar: () => void }) {
  const registrar = useRegistrarAprobacion(t.id)
  const [error, setError] = useState<string | null>(null)
  const form = useForm<AprobacionFormulario, unknown, AprobacionDatos>({ resolver: zodResolver(aprobacionSchema), defaultValues: { fecha: diaEnLima(), nota: '' } })
  const e = form.formState.errors
  const enviar = form.handleSubmit(async (datos) => {
    setError(null)
    try {
      await registrar.mutateAsync(datos)
      toast.success(`${t.codigo} aprobado: termina la garantía`)
      onCerrar()
    } catch (err) {
      setError(aplicarErroresApi(err, form.setError, ['fecha', 'nota']))
    }
  })
  return (
    <Dialog open onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Registrar aprobación de {t.codigo}</DialogTitle>
            <DialogDescription>Es la aprobación final del jurado. Desde el día siguiente, lo que pida el cliente queda fuera de garantía.</DialogDescription>
          </DialogHeader>
          {error && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={Boolean(e.fecha)}>
            <FieldLabel htmlFor="apr-fecha">
              <span>
                Fecha de aprobación <Requerido />
              </span>
            </FieldLabel>
            <Input id="apr-fecha" type="date" max={diaEnLima()} aria-invalid={Boolean(e.fecha)} {...form.register('fecha')} />
            <FieldError errors={[e.fecha]} />
          </Field>
          <Field data-invalid={Boolean(e.nota)}>
            <FieldLabel htmlFor="apr-nota">Nota</FieldLabel>
            <Textarea id="apr-nota" rows={2} maxLength={500} placeholder="Ej.: aprobado por unanimidad en la sustentación" {...form.register('nota')} />
            <FieldError errors={[e.nota]} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
              Registrar aprobación
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DialogoAnular({ t, onCerrar }: { t: TrabajoDetalle; onCerrar: () => void }) {
  const anular = useAnularAprobacion(t.id)
  const confirmar = async () => {
    try {
      await anular.mutateAsync()
      toast.success('Aprobación anulada: el trabajo vuelve a esperar la aprobación')
      onCerrar()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo anular')
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>¿Anular la aprobación de {t.codigo}?</DialogTitle>
          <DialogDescription>El trabajo vuelve a esperar la aprobación y su garantía sigue abierta. Queda en el historial.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={anular.isPending} onClick={() => void confirmar()}>
            {anular.isPending && <Loader2 className="animate-spin" />}
            Anular la aprobación
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
