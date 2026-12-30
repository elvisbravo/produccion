import { NOMBRE_TIPO_GARANTIA, TIPOS_GARANTIA, tipoTrabajoSchema, type TipoTrabajoAdmin, type TipoTrabajoDatos, type TipoTrabajoFormulario } from '@grupoes/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Loader2, Pencil, Plus, Power } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Ayuda } from '@/components/ayuda'
import { Requerido } from '@/components/requerido'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { aplicarErroresApi } from '@/lib/formularios'
import { usePermiso } from '@/lib/permisos'
import { tiposTrabajoQuery, useCambiarTipoActivo, useGuardarTipoTrabajo } from '../api'

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Tipos de trabajo: cuántos integrantes admiten, su garantía y en qué orden salen en los formularios. */
export function TiposTrabajo() {
  const { data, isError } = useQuery(tiposTrabajoQuery)
  const puedeCrear = usePermiso('catalogos.crear')
  const puedeEditar = usePermiso('catalogos.editar')
  const puedeDesactivar = usePermiso('catalogos.desactivar')
  const cambiar = useCambiarTipoActivo()
  const [editando, setEditando] = useState<TipoTrabajoAdmin | 'nuevo' | null>(null)

  const alternar = async (t: TipoTrabajoAdmin) => {
    try {
      await cambiar.mutateAsync({ id: t.id, activo: !t.activo })
      toast.success(t.activo ? `${t.nombre} desactivado: ya no se ofrece en los formularios` : `${t.nombre} activado`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Lo que se ofrece al registrar un prospecto o un trabajo. En los formularios de trabajos, el primero activo sale preseleccionado. Al desactivar uno, los trabajos que ya lo usan no cambian.
        </p>
        {puedeCrear && data && (
          <Button onClick={() => setEditando('nuevo')}>
            <Plus />
            Nuevo tipo de trabajo
          </Button>
        )}
      </div>

      {isError ? (
        <p className="text-sm text-destructive">No se pudieron cargar los tipos de trabajo.</p>
      ) : !data ? (
        <Skeleton className="h-72" />
      ) : (
        <Card className="py-0">
          <CardContent className="p-0">
            <Table className="min-w-[44rem]">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">N.º</TableHead>
                  <TableHead>Tipo de trabajo</TableHead>
                  <TableHead className="w-32">Integrantes</TableHead>
                  <TableHead className="w-40">Garantía</TableHead>
                  <TableHead className="w-40">Plantilla</TableHead>
                  <TableHead className="w-40">En uso</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((t) => (
                  <TableRow key={t.id} className={t.activo ? undefined : 'opacity-60'}>
                    <TableCell className="text-muted-foreground">{t.posicion}</TableCell>
                    <TableCell className="font-medium whitespace-normal">
                      {t.nombre}
                      {!t.activo && (
                        <Badge variant="secondary" className="ml-2">
                          Inactivo
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{t.maxIntegrantes === 1 ? 'Solo 1' : `Hasta ${t.maxIntegrantes}`}</TableCell>
                    <TableCell>{t.garantia === 'por_dias' ? plural(t.diasGarantia, 'día', 'días') : NOMBRE_TIPO_GARANTIA[t.garantia]}</TableCell>
                    <TableCell>
                      {t.entregablesPlantilla > 0 ? (
                        plural(t.entregablesPlantilla, 'entregable', 'entregables')
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <Badge variant="outline" className="border-amber-400 text-amber-800 dark:border-amber-800 dark:text-amber-300">
                            Sin plantilla
                          </Badge>
                          <Ayuda id={`tipo-${t.id}-plantilla`} texto="Se puede usar, pero no se genera el plan solo: los entregables se agregan a mano en cada trabajo." />
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm whitespace-normal text-muted-foreground">
                      {[t.trabajos > 0 && plural(t.trabajos, 'trabajo', 'trabajos'), t.prospectos > 0 && plural(t.prospectos, 'prospecto', 'prospectos')].filter(Boolean).join(' · ') || '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {puedeEditar && (
                          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${t.nombre}`} title="Editar" onClick={() => setEditando(t)}>
                            <Pencil />
                          </Button>
                        )}
                        {puedeDesactivar && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t.activo ? `Desactivar ${t.nombre}` : `Activar ${t.nombre}`}
                            title={t.activo ? 'Desactivar' : 'Activar'}
                            disabled={cambiar.isPending}
                            onClick={() => void alternar(t)}
                          >
                            <Power />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {editando && data && <DialogoTipoTrabajo tipo={editando === 'nuevo' ? null : editando} total={data.length} onCerrar={() => setEditando(null)} />}
    </div>
  )
}

function DialogoTipoTrabajo({ tipo, total, onCerrar }: { tipo: TipoTrabajoAdmin | null; total: number; onCerrar: () => void }) {
  const guardar = useGuardarTipoTrabajo(tipo?.id ?? null)
  const [error, setError] = useState<string | null>(null)
  const ultima = tipo ? total : total + 1
  const form = useForm<TipoTrabajoFormulario, unknown, TipoTrabajoDatos>({
    resolver: zodResolver(tipoTrabajoSchema),
    defaultValues: { nombre: tipo?.nombre ?? '', maxIntegrantes: tipo?.maxIntegrantes ?? 1, garantia: tipo?.garantia ?? 'hasta_aprobacion', diasGarantia: tipo?.diasGarantia || 30, mesesSinRespuesta: tipo?.mesesSinRespuesta || 6, posicion: tipo?.posicion ?? ultima },
  })
  const e = form.formState.errors
  const garantia = useWatch({ control: form.control, name: 'garantia' })
  const enviar = form.handleSubmit(async (datos) => {
    setError(null)
    try {
      await guardar.mutateAsync(datos)
      toast.success(tipo ? 'Tipo de trabajo actualizado' : 'Tipo de trabajo creado')
      onCerrar()
    } catch (err) {
      setError(aplicarErroresApi(err, form.setError, ['nombre', 'maxIntegrantes', 'garantia', 'diasGarantia', 'mesesSinRespuesta', 'posicion']))
    }
  })
  return (
    <Dialog open onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{tipo ? 'Editar tipo de trabajo' : 'Nuevo tipo de trabajo'}</DialogTitle>
            <DialogDescription>
              {tipo ? 'El nombre cambia en todos los trabajos y prospectos que lo usan.' : 'Se podrá elegir enseguida. Como aún no tiene plantilla, sus entregables se agregan a mano en cada trabajo.'}
            </DialogDescription>
          </DialogHeader>
          {error && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={Boolean(e.nombre)}>
            <FieldLabel htmlFor="tt-nombre">
              <span>
                Nombre <Requerido />
              </span>
            </FieldLabel>
            <Input id="tt-nombre" autoComplete="off" maxLength={80} aria-invalid={Boolean(e.nombre)} {...form.register('nombre')} />
            <FieldError errors={[e.nombre]} />
          </Field>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field data-invalid={Boolean(e.maxIntegrantes)}>
              <FieldLabel htmlFor="tt-max">Máx. integrantes</FieldLabel>
              <Input id="tt-max" type="number" min={1} max={5} aria-invalid={Boolean(e.maxIntegrantes)} {...form.register('maxIntegrantes')} />
              <FieldError errors={[e.maxIntegrantes]} />
            </Field>
            <Field data-invalid={Boolean(e.posicion)}>
              <FieldLabel htmlFor="tt-posicion">Lugar en la lista</FieldLabel>
              <Input id="tt-posicion" type="number" min={1} max={ultima} aria-invalid={Boolean(e.posicion)} {...form.register('posicion')} />
              <FieldError errors={[e.posicion]} />
            </Field>
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field className={garantia === 'sin_garantia' ? 'sm:col-span-2' : undefined}>
              <div className="flex items-center gap-1.5">
                <FieldLabel htmlFor="tt-garantia">Garantía</FieldLabel>
                <Ayuda id="tt-garantia-ayuda" texto="Vale para los contratos que se registren desde ahora; los ya registrados conservan la suya. El contrato impreso cambia su cláusula según lo que elijas." />
              </div>
              <Controller
                control={form.control}
                name="garantia"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="tt-garantia" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIPOS_GARANTIA.map((g) => (
                        <SelectItem key={g} value={g}>
                          {NOMBRE_TIPO_GARANTIA[g]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            {garantia === 'por_dias' && (
              <Field data-invalid={Boolean(e.diasGarantia)}>
                <FieldLabel htmlFor="tt-dias">Días desde la entrega final</FieldLabel>
                <Input id="tt-dias" type="number" min={1} max={365} aria-invalid={Boolean(e.diasGarantia)} {...form.register('diasGarantia')} />
                <FieldError errors={[e.diasGarantia]} />
              </Field>
            )}
            {garantia === 'hasta_aprobacion' && (
              <Field data-invalid={Boolean(e.mesesSinRespuesta)}>
                <div className="flex items-center gap-1.5">
                  <FieldLabel htmlFor="tt-meses">Meses sin respuesta</FieldLabel>
                  <Ayuda id="tt-meses-ayuda" texto="La garantía termina si el cliente no responde durante este tiempo desde la última entrega o comunicación." />
                </div>
                <Input id="tt-meses" type="number" min={1} max={36} aria-invalid={Boolean(e.mesesSinRespuesta)} {...form.register('mesesSinRespuesta')} />
                <FieldError errors={[e.mesesSinRespuesta]} />
              </Field>
            )}
          </div>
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
