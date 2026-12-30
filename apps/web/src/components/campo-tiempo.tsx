import { Input } from '@/components/ui/input'

/** Un tiempo en minutos que se escribe en horas y minutos. Vacío = ''. Los campos se llaman `<id>-horas` y `<id>-minutos`. */
export function CampoTiempo({ id, valor, onCambio, invalido }: { id: string; valor: unknown; onCambio: (minutos: number | '') => void; invalido?: boolean }) {
  const vacio = valor === '' || valor === undefined || valor === null
  const horas = vacio ? '' : String(Math.floor(Number(valor) / 60))
  const minutos = vacio ? '' : String(Number(valor) % 60)
  const cambiar = (h: string, m: string) => onCambio(h === '' && m === '' ? '' : (Number(h) || 0) * 60 + (Number(m) || 0))
  return (
    <div className="flex items-center gap-2">
      <Input id={`${id}-horas`} type="number" inputMode="numeric" min={0} max={999} placeholder="0" className="w-20" value={horas} onChange={(ev) => cambiar(ev.target.value, minutos)} aria-invalid={invalido} />
      <span className="text-sm text-muted-foreground">h</span>
      <Input id={`${id}-minutos`} type="number" inputMode="numeric" min={0} max={59} step={5} placeholder="0" className="w-20" value={minutos} onChange={(ev) => cambiar(horas, ev.target.value)} aria-label="Minutos" aria-invalid={invalido} />
      <span className="text-sm text-muted-foreground">min</span>
    </div>
  )
}
