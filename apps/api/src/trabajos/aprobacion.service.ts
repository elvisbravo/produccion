import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { diaEnLima, type AprobacionDatos, type TrabajoDetalle } from '@grupoes/shared';
import { AuditoriaService } from '../common/auditoria.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TrabajosService, type ActorTrabajo } from './trabajos.service.js';

const errorFecha = (mensaje: string) => new BadRequestException({ message: 'Datos inválidos', errores: [{ campo: 'fecha', mensaje }] });

/** La aprobación del jurado: con ella termina la garantía de los trabajos que se atienden «hasta la aprobación». */
@Injectable()
export class AprobacionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trabajos: TrabajosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  private async trabajo(id: string, usuarioId: string) {
    await this.trabajos.verificarVisible(id, usuarioId);
    const t = await this.prisma.trabajo.findFirst({ where: { id, eliminadoEn: null }, select: { estado: true, fechaInicio: true, aprobadoEn: true, contrato: { select: { garantia: true } } } });
    if (!t) throw new NotFoundException('Trabajo no encontrado');
    return t;
  }

  async registrar(id: string, datos: AprobacionDatos, actor: ActorTrabajo): Promise<TrabajoDetalle> {
    const t = await this.trabajo(id, actor.usuarioId);
    if (t.contrato?.garantia !== 'hasta_aprobacion') throw new BadRequestException('La garantía de este trabajo no depende de la aprobación');
    if (t.aprobadoEn) throw new ConflictException('La aprobación ya está registrada');
    if (t.estado !== 'finalizado') throw new BadRequestException('Primero cierra todos los entregables con la conformidad del cliente');
    if (datos.fecha > diaEnLima()) throw errorFecha('No puede ser una fecha futura');
    if (datos.fecha < t.fechaInicio.toISOString().slice(0, 10)) throw errorFecha('No puede ser anterior al inicio del trabajo');
    await this.prisma.$transaction(async (tx) => {
      await tx.trabajo.update({ where: { id }, data: { aprobadoEn: new Date(`${datos.fecha}T00:00:00Z`), aprobacionNota: datos.nota ?? null, aprobacionPorId: actor.usuarioId, actualizadoPor: actor.usuarioId } });
      await tx.trabajoEvento.create({ data: { trabajoId: id, tipo: 'estado', detalle: `Trabajo aprobado el ${datos.fecha.split('-').reverse().join('/')}: termina la garantía${datos.nota ? ` (${datos.nota})` : ''}`, usuarioId: actor.usuarioId } });
      await this.auditoria.registrar({ usuarioId: actor.usuarioId, accion: 'registrar_aprobacion', entidad: 'trabajo', entidadId: id, despues: datos, ip: actor.ip }, tx);
    });
    return this.trabajos.obtener(id, actor.usuarioId);
  }

  /** Si se registró por error: el trabajo vuelve a esperar la aprobación. */
  async anular(id: string, actor: ActorTrabajo): Promise<TrabajoDetalle> {
    const t = await this.trabajo(id, actor.usuarioId);
    if (!t.aprobadoEn) throw new BadRequestException('Este trabajo no tiene una aprobación registrada');
    await this.prisma.$transaction(async (tx) => {
      await tx.trabajo.update({ where: { id }, data: { aprobadoEn: null, aprobacionNota: null, aprobacionPorId: null, actualizadoPor: actor.usuarioId } });
      await tx.trabajoEvento.create({ data: { trabajoId: id, tipo: 'estado', detalle: 'Se anuló la aprobación registrada', usuarioId: actor.usuarioId } });
      await this.auditoria.registrar({ usuarioId: actor.usuarioId, accion: 'anular_aprobacion', entidad: 'trabajo', entidadId: id, antes: { fecha: t.aprobadoEn!.toISOString().slice(0, 10) }, ip: actor.ip }, tx);
    });
    return this.trabajos.obtener(id, actor.usuarioId);
  }
}
