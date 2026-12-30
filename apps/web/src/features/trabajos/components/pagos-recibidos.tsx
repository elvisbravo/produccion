import { diaEnLima, METODOS_PAGO, NOMBRE_METODO_PAGO, type PagoFormulario } from '@grupoes/shared'
import { Plus, Trash2 } from 'lucide-react'
import { Controller, useFieldArray, useFormContext, type FieldErrors } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/** Pagos hechos antes de registrar el trabajo. Va dentro de un formulario react-hook-form con el campo `pagos`. */
export function PagosRecibidos({ quien }: { quien: 'cliente' | 'proveedor' }) {
  const { control, register, formState } = useFormContext<{ pagos: PagoFormulario[] }>()
  const pagos = useFieldArray({ control, name: 'pagos' })
  const hoy = diaEnLima()
  const errores = formState.errors.pagos as (FieldErrors<PagoFormulario>[] & { root?: { message?: string }; message?: string }) | undefined
  const errorGeneral = errores?.root?.message ?? errores?.message
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle>Pagos ya recibidos</CardTitle>
          <CardDescription>Lo que el {quien} ya pagó, con su fecha real. Se genera su recibo y se descuenta del saldo.</CardDescription>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => pagos.append({ monto: '' as unknown as number, fecha: hoy, metodo: 'yape', numeroOperacion: '', observaciones: '' })}>
          <Plus />
          Agregar pago
        </Button>
      </CardHeader>
      {pagos.fields.length > 0 && (
        <CardContent className="flex flex-col gap-3">
          {pagos.fields.map((f, i) => {
            const ep = errores?.[i]
            return (
              <div key={f.id} className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
                <Field data-invalid={Boolean(ep?.monto)}>
                  <FieldLabel htmlFor={`pg-${i}-monto`}>Monto (S/)</FieldLabel>
                  <Input id={`pg-${i}-monto`} type="number" inputMode="decimal" step="0.01" aria-invalid={Boolean(ep?.monto)} {...register(`pagos.${i}.monto`)} />
                  <FieldError errors={[ep?.monto]} />
                </Field>
                <Field data-invalid={Boolean(ep?.fecha)}>
                  <FieldLabel htmlFor={`pg-${i}-fecha`}>Fecha</FieldLabel>
                  <Input id={`pg-${i}-fecha`} type="date" max={hoy} aria-invalid={Boolean(ep?.fecha)} {...register(`pagos.${i}.fecha`)} />
                  <FieldError errors={[ep?.fecha]} />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`pg-${i}-metodo`}>Método</FieldLabel>
                  <Controller
                    control={control}
                    name={`pagos.${i}.metodo`}
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={`pg-${i}-metodo`} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {METODOS_PAGO.map((m) => (
                            <SelectItem key={m} value={m}>
                              {NOMBRE_METODO_PAGO[m]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`pg-${i}-op`}>N.º de operación</FieldLabel>
                  <Input id={`pg-${i}-op`} {...register(`pagos.${i}.numeroOperacion`)} />
                </Field>
                <Button type="button" variant="ghost" size="icon-sm" className="mt-7" aria-label={`Quitar el pago ${i + 1}`} onClick={() => pagos.remove(i)}>
                  <Trash2 />
                </Button>
              </div>
            )
          })}
          {errorGeneral && <p className="text-sm text-destructive">{errorGeneral}</p>}
        </CardContent>
      )}
    </Card>
  )
}
