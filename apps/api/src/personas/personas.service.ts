import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  NOMBRE_TIPO_DOCUMENTO,
  formatearContacto,
  type CoincidenciaPersona,
  type ContactoDatos,
  type ContactoPersonaDatos,
  type PersonaResumen,
} from '@grupoes/shared';
import { contieneDigitos, contieneTodas, digitosDe, palabrasDe } from '../common/busqueda.js';
import { AuditoriaService } from '../common/auditoria.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PermisosService } from '../permisos/permisos.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const CAMPOS_PERSONA = {
  id: true,
  celular: true,
  usuarioWhatsapp: true,
  nombres: true,
  apellidos: true,
  email: true,
  tipoDocumento: true,
  numeroDocumento: true,
} as const satisfies Prisma.PersonaSelect;

/** Primera palabra del apellido, sin tildes ni mayúsculas (para comparar si dos registros parecen la misma persona). */
const primerApellido = (v: string | null | undefined) =>
  (v ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().split(/\s+/)[0];

const nombreDe = (p: { nombres: string | null; apellidos: string | null }) => [p.nombres, p.apellidos].filter(Boolean).join(' ') || 'otra persona';

/** Datos de un contacto; el celular y el usuario pueden faltar si la persona ya se conoce. */
type DatosPersona = Omit<ContactoDatos, 'celular' | 'usuarioWhatsapp'> & Partial<Pick<ContactoDatos, 'celular' | 'usuarioWhatsapp'>>;

@Injectable()
export class PersonasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permisos: PermisosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Busca por celular o usuario de WhatsApp para avisar de duplicados al registrar un contacto. */
  async coincidencia(por: { celular: string } | { usuarioWhatsapp: string }): Promise<CoincidenciaPersona | null> {
    const persona = await this.prisma.persona.findFirst({
      where: { ...por, eliminadoEn: null },
      select: {
        ...CAMPOS_PERSONA,
        prospectos: {
          where: { prospecto: { eliminadoEn: null } },
          orderBy: { prospecto: { creadoEn: 'desc' } },
          take: 5,
          select: {
            prospecto: {
              select: { id: true, codigo: true, etapa: { select: { nombre: true, clase: true } }, tipoTrabajo: { select: { nombre: true } } },
            },
          },
        },
      },
    });
    if (!persona) return null;

    const { prospectos, ...datos } = persona;
    return {
      persona: datos,
      prospectos: prospectos.map(({ prospecto: p }) => ({
        id: p.id,
        codigo: p.codigo,
        etapa: p.etapa.nombre,
        abierto: p.etapa.clase === 'abierta',
        tipoTrabajo: p.tipoTrabajo.nombre,
      })),
    };
  }

  async obtener(id: string): Promise<PersonaResumen> {
    const p = await this.prisma.persona.findFirst({ where: { id, eliminadoEn: null }, select: CAMPOS_PERSONA });
    if (!p) throw new NotFoundException('Persona no encontrada');
    return p;
  }

  /** Búsqueda por nombre (sin distinguir tildes), celular, usuario de WhatsApp o documento, para el campo "referido por". */
  async buscar(q: string, limite = 10, soloClientes = false): Promise<PersonaResumen[]> {
    const digitos = digitosDe(q);
    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM persona
      WHERE eliminado_en IS NULL
        ${soloClientes ? Prisma.sql`AND EXISTS (SELECT 1 FROM trabajo_integrante ti JOIN trabajo t ON t.id = ti.trabajo_id WHERE ti.persona_id = persona.id AND t.eliminado_en IS NULL)` : Prisma.empty}
        AND (
        ${contieneTodas([Prisma.sql`nombres`, Prisma.sql`apellidos`, Prisma.sql`usuario_whatsapp`], palabrasDe(q))}
        OR ${contieneDigitos(Prisma.sql`celular`, digitos)}
        OR ${contieneDigitos(Prisma.sql`numero_documento`, digitos)}
      )
      LIMIT ${limite}`;
    return this.prisma.persona.findMany({
      where: { id: { in: ids.map((f) => f.id) } },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
      select: CAMPOS_PERSONA,
    });
  }

  /**
   * Agrega o corrige el celular y el usuario de WhatsApp; lo que llega vacío se quita (siempre queda al menos uno).
   * Pueden hacerlo quienes editan trabajos o prospectos, con las personas de los suyos según su alcance.
   */
  async cambiarContacto(id: string, datos: ContactoPersonaDatos, actor: { usuarioId: string; ip: string | null }): Promise<PersonaResumen> {
    const { usuarioId } = actor;
    const efectivos = await this.permisos.efectivos(usuarioId);
    if (!('trabajos.editar' in efectivos) && !('prospectos.editar' in efectivos)) throw new ForbiddenException('No tienes permiso para cambiar el contacto');
    const alcances = [efectivos['trabajos.editar'], efectivos['prospectos.editar']];
    const suyos: Prisma.PersonaWhereInput[] = [
      ...('prospectos.editar' in efectivos ? [{ prospectos: { some: { prospecto: { responsableId: usuarioId, eliminadoEn: null } } } }] : []),
      ...('trabajos.editar' in efectivos ? [{ trabajos: { some: { trabajo: { eliminadoEn: null, equipo: { some: { usuarioId, hasta: null } } } } } }] : []),
    ];

    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.persona.findFirst({ where: { id, eliminadoEn: null, ...(!alcances.includes('todos') && { OR: suyos }) }, select: CAMPOS_PERSONA });
      if (!antes) throw new NotFoundException('Persona no encontrada');
      const nuevo = { celular: datos.celular ?? null, usuarioWhatsapp: datos.usuarioWhatsapp ?? null };
      if (nuevo.celular === antes.celular && nuevo.usuarioWhatsapp === antes.usuarioWhatsapp) return antes;

      const otra = await tx.persona.findFirst({
        where: { id: { not: id }, OR: [...(nuevo.celular ? [{ celular: nuevo.celular }] : []), ...(nuevo.usuarioWhatsapp ? [{ usuarioWhatsapp: nuevo.usuarioWhatsapp }] : [])] },
        select: CAMPOS_PERSONA,
      });
      if (otra) {
        const que = nuevo.celular && otra.celular === nuevo.celular ? 'Este celular' : 'Este usuario de WhatsApp';
        throw new ConflictException(`${que} ya pertenece a ${nombreDe(otra)} (${formatearContacto(otra)})`);
      }
      const persona = await tx.persona.update({ where: { id }, data: { ...nuevo, actualizadoPor: usuarioId }, select: CAMPOS_PERSONA });
      await this.auditoria.registrar(
        { usuarioId, accion: 'editar_contacto', entidad: 'persona', entidadId: id, antes: { celular: antes.celular, usuarioWhatsapp: antes.usuarioWhatsapp }, despues: nuevo, ip: actor.ip },
        tx,
      );
      return persona;
    });
  }

  /**
   * Crea la persona o reutiliza la existente con ese celular, usuario de WhatsApp o documento. Los datos nuevos
   * completan o corrigen los existentes; un campo vacío no borra lo que ya había.
   * Si los datos señalan a personas distintas se rechaza: nunca se mezclan dos registros.
   * @param personaId la persona ya se conoce (p. ej. al convertir un prospecto): solo se actualizan sus datos.
   */
  async resolver(tx: Prisma.TransactionClient, contacto: DatosPersona, usuarioId: string, personaId?: string): Promise<{ id: string }> {
    const { celular, usuarioWhatsapp, nombres, apellidos, email, tipoDocumento, numeroDocumento } = contacto;
    const conDocumento = tipoDocumento && numeroDocumento ? { tipoDocumento, numeroDocumento } : null;

    const buscar = (where: Prisma.PersonaWhereInput | false | null | undefined | '') => (where ? tx.persona.findFirst({ where, select: CAMPOS_PERSONA }) : null);
    const conocida = await buscar(personaId && { id: personaId });
    const porCelular = await buscar(celular && { celular });
    const porUsuario = await buscar(usuarioWhatsapp && { usuarioWhatsapp });
    const porDocumento = await buscar(conDocumento);
    const persona = conocida ?? porCelular ?? porUsuario ?? porDocumento;

    const otroCelular = (p: PersonaResumen) => Boolean(celular && p.celular && p.celular !== celular);
    const otroUsuario = (p: PersonaResumen) => Boolean(usuarioWhatsapp && p.usuarioWhatsapp && p.usuarioWhatsapp !== usuarioWhatsapp);
    if (porDocumento && conDocumento) {
      // Reconocida solo por el documento: puede ser un número mal escrito, así que lo demás debe cuadrar.
      const soloDocumento = !conocida && !porCelular && !porUsuario;
      const cuadra = !otroCelular(porDocumento) && !otroUsuario(porDocumento) && Boolean(apellidos) && primerApellido(apellidos) === primerApellido(porDocumento.apellidos);
      if (porDocumento.id !== persona!.id || (soloDocumento && !cuadra)) {
        throw new ConflictException(
          `El ${NOMBRE_TIPO_DOCUMENTO[conDocumento.tipoDocumento]} ${conDocumento.numeroDocumento} ya pertenece a otra persona (${nombreDe(porDocumento)}, ${formatearContacto(porDocumento)})`,
        );
      }
    }
    if (porUsuario) {
      // Un usuario se puede liberar y volver a tomar: si el celular o el documento no coinciden, es otra persona.
      const soloUsuario = persona!.id === porUsuario.id && !conocida && !porCelular;
      const otroDocumento = conDocumento && porUsuario.numeroDocumento && porDocumento?.id !== porUsuario.id;
      if (porUsuario.id !== persona!.id || (soloUsuario && (otroCelular(porUsuario) || otroDocumento))) {
        throw new ConflictException(`El usuario de WhatsApp @${usuarioWhatsapp} ya pertenece a otra persona (${nombreDe(porUsuario)}${porUsuario.celular ? `, ${formatearContacto(porUsuario)}` : ''})`);
      }
    }

    const cambios = {
      ...(celular && { celular }),
      ...(usuarioWhatsapp && { usuarioWhatsapp }),
      ...(nombres && { nombres }),
      ...(apellidos && { apellidos }),
      ...(email && { email }),
      ...conDocumento,
    };
    return persona
      ? tx.persona.update({ where: { id: persona.id }, data: { ...cambios, eliminadoEn: null, actualizadoPor: usuarioId }, select: { id: true } })
      : tx.persona.create({ data: { ...cambios, creadoPor: usuarioId }, select: { id: true } });
  }
}
