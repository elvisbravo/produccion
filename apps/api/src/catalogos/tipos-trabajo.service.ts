import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { TipoTrabajoAdmin, TipoTrabajoDatos } from '@grupoes/shared';
import { AuditoriaService } from '../common/auditoria.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

interface Actor {
  usuarioId: string;
  ip: string | null;
}

const EN_ORDEN = [{ orden: 'asc' }, { nombre: 'asc' }] as const satisfies Prisma.TipoTrabajoOrderByWithRelationInput[];

/** Catálogo de tipos de trabajo: nombre, integrantes, garantía y orden. No se borran: se desactivan. */
@Injectable()
export class TiposTrabajoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(): Promise<TipoTrabajoAdmin[]> {
    const tipos = await this.prisma.tipoTrabajo.findMany({
      orderBy: [...EN_ORDEN],
      include: {
        plantilla: { select: { _count: { select: { entregables: true } } } },
        _count: { select: { trabajos: { where: { eliminadoEn: null } }, prospectos: { where: { eliminadoEn: null, clienteDirecto: false } } } },
      },
    });
    return tipos.map((t, i) => ({
      id: t.id,
      nombre: t.nombre,
      maxIntegrantes: t.maxIntegrantes,
      garantia: t.garantia,
      diasGarantia: t.diasGarantia,
      mesesSinRespuesta: t.mesesSinRespuesta,
      posicion: i + 1,
      activo: t.activo,
      entregablesPlantilla: t.plantilla?._count.entregables ?? 0,
      trabajos: t._count.trabajos,
      prospectos: t._count.prospectos,
    }));
  }

  crear(datos: TipoTrabajoDatos, actor: Actor): Promise<TipoTrabajoAdmin> {
    return this.guardar(null, datos, actor);
  }

  editar(id: string, datos: TipoTrabajoDatos, actor: Actor): Promise<TipoTrabajoAdmin> {
    return this.guardar(id, datos, actor);
  }

  private async guardar(idActual: string | null, { posicion, ...campos }: TipoTrabajoDatos, actor: Actor): Promise<TipoTrabajoAdmin> {
    const id = await this.prisma.$transaction(async (tx) => {
      const antes = idActual ? await tx.tipoTrabajo.findUnique({ where: { id: idActual }, select: { nombre: true, maxIntegrantes: true, garantia: true, diasGarantia: true, mesesSinRespuesta: true } }) : null;
      if (idActual && !antes) throw new NotFoundException('Tipo de trabajo no encontrado');
      const [repetido] = await tx.$queryRaw<{ id: string; activo: boolean }[]>`
        SELECT id, activo FROM tipo_trabajo WHERE lower(f_unaccent(nombre)) = lower(f_unaccent(${campos.nombre})) AND id IS DISTINCT FROM ${idActual}::uuid LIMIT 1`;
      if (repetido) {
        const mensaje = repetido.activo ? 'Ya existe un tipo de trabajo con ese nombre' : 'Ya existe un tipo de trabajo con ese nombre, pero está inactivo: actívalo en la lista';
        throw new BadRequestException({ message: 'Datos inválidos', errores: [{ campo: 'nombre', mensaje }] });
      }
      const guardado = idActual
        ? await tx.tipoTrabajo.update({ where: { id: idActual }, data: campos, select: { id: true } })
        : await tx.tipoTrabajo.create({ data: { ...campos, orden: 100_000 }, select: { id: true } });

      // Se coloca en su posición y se numera la lista de nuevo.
      const lista = await tx.tipoTrabajo.findMany({ orderBy: [...EN_ORDEN], select: { id: true, orden: true } });
      if (posicion !== undefined) {
        const [movido] = lista.splice(
          lista.findIndex((t) => t.id === guardado.id),
          1,
        );
        lista.splice(posicion - 1, 0, movido);
      }
      for (const [i, t] of lista.entries()) if (t.orden !== i + 1) await tx.tipoTrabajo.update({ where: { id: t.id }, data: { orden: i + 1 } });

      await this.auditoria.registrar(
        { usuarioId: actor.usuarioId, accion: idActual ? 'editar' : 'crear', entidad: 'tipo_trabajo', entidadId: guardado.id, antes: antes ?? undefined, despues: { ...campos, posicion }, ip: actor.ip },
        tx,
      );
      return guardado.id;
    });
    return this.uno(id);
  }

  async cambiarActivo(id: string, activo: boolean, actor: Actor): Promise<TipoTrabajoAdmin> {
    await this.prisma.$transaction(async (tx) => {
      const tipo = await tx.tipoTrabajo.findUnique({ where: { id }, select: { id: true } });
      if (!tipo) throw new NotFoundException('Tipo de trabajo no encontrado');
      if (!activo && !(await tx.tipoTrabajo.count({ where: { activo: true, id: { not: id } } }))) throw new ConflictException('Debe quedar al menos un tipo de trabajo activo');
      await tx.tipoTrabajo.update({ where: { id }, data: { activo } });
      await this.auditoria.registrar({ usuarioId: actor.usuarioId, accion: activo ? 'activar' : 'desactivar', entidad: 'tipo_trabajo', entidadId: id, ip: actor.ip }, tx);
    });
    return this.uno(id);
  }

  private async uno(id: string): Promise<TipoTrabajoAdmin> {
    return (await this.listar()).find((t) => t.id === id)!;
  }
}
