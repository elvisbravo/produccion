/**
 * Pruebas e2e del catálogo de tipos de trabajo (base produccion_test).
 */
import type { CatalogosProspecto, TipoTrabajoAdmin } from '@grupoes/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configurarApp } from '../src/app.setup.js';
import { hashPassword } from '../src/auth/password.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const sufijo = Date.now().toString().slice(-6);
const PASSWORD = 'Prueba-e2e-123';

describe('Catálogo de tipos de trabajo (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let ordenInicial: { id: string; orden: number }[];
  let tipo: TipoTrabajoAdmin;
  const nombre = `E2E Tipo ${sufijo}`;

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${tokens[q]}` });
  const listar = async () => (await http().get('/api/catalogos/tipos-trabajo').set(como('admin')).expect(200)).body as TipoTrabajoAdmin[];
  const ofrecidos = async () => ((await http().get('/api/catalogos/prospecto').set(como('admin')).expect(200)).body as CatalogosProspecto).tiposTrabajo.map((t) => t.id);

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configurarApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    ordenInicial = await prisma.tipoTrabajo.findMany({ select: { id: true, orden: true } });
    for (const [q, codigo] of [['admin', 'ADMIN'], ['aux', 'AUXILIAR']] as const) {
      const email = `e2e.tipos.${q}.${sufijo}@grupoes.local`;
      const r = await prisma.rol.findUniqueOrThrow({ where: { codigo } });
      ids[q] = (await prisma.usuario.create({ data: { nombres: `E2E ${q}`, apellidos: 'Tipos', email, passwordHash: await hashPassword(PASSWORD), roles: { create: { rolId: r.id } } } })).id;
      tokens[q] = (await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200)).body.accessToken;
    }
  });

  afterAll(async () => {
    await prisma.prospecto.deleteMany({ where: { creadoPor: ids.admin } });
    await prisma.persona.deleteMany({ where: { celular: { startsWith: `+519${sufijo}` } } });
    await prisma.tipoTrabajo.deleteMany({ where: { nombre: { startsWith: 'E2E Tipo ' + sufijo } } });
    for (const t of ordenInicial) await prisma.tipoTrabajo.update({ where: { id: t.id }, data: { orden: t.orden } });
    await prisma.usuario.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await app.close();
  });

  it('exige permiso y datos válidos', async () => {
    await http().get('/api/catalogos/tipos-trabajo').set(como('aux')).expect(403);
    await http().post('/api/catalogos/tipos-trabajo').set(como('aux')).send({ nombre, maxIntegrantes: 1, diasGarantia: 5 }).expect(403);
    const r = await http().post('/api/catalogos/tipos-trabajo').set(como('admin')).send({ nombre: ' ', maxIntegrantes: 6, diasGarantia: -1 }).expect(400);
    expect(r.body.errores.map((e: { campo: string }) => e.campo).sort()).toEqual(['diasGarantia', 'maxIntegrantes', 'nombre']);
  });

  it('crea al final, sin plantilla, y se ofrece enseguida; no admite nombres repetidos', async () => {
    tipo = (await http().post('/api/catalogos/tipos-trabajo').set(como('admin')).send({ nombre: `  ${nombre}  `, maxIntegrantes: 2, diasGarantia: 20 }).expect(201)).body;
    expect(tipo).toMatchObject({ nombre, maxIntegrantes: 2, diasGarantia: 20, activo: true, entregablesPlantilla: 0, trabajos: 0, prospectos: 0, posicion: ordenInicial.length + 1 });
    expect((await ofrecidos()).at(-1)).toBe(tipo.id);
    // Sin distinguir mayúsculas ni tildes
    await http().post('/api/catalogos/tipos-trabajo').set(como('admin')).send({ nombre: `é2E tipo ${sufijo}`, maxIntegrantes: 1, diasGarantia: 5 }).expect(400);
  });

  it('la garantía puede ser hasta la aprobación o no existir, y guarda solo su plazo', async () => {
    const poner = (g: object, estado = 200) => http().put(`/api/catalogos/tipos-trabajo/${tipo.id}`).set(como('admin')).send({ nombre, maxIntegrantes: 2, ...g }).expect(estado);
    expect((await poner({ garantia: 'hasta_aprobacion', diasGarantia: 20, mesesSinRespuesta: 6 })).body).toMatchObject({ garantia: 'hasta_aprobacion', diasGarantia: 0, mesesSinRespuesta: 6 });
    expect((await poner({ garantia: 'sin_garantia' })).body).toMatchObject({ garantia: 'sin_garantia', diasGarantia: 0, mesesSinRespuesta: 0 });
    expect((await poner({ garantia: 'por_dias', diasGarantia: 0 }, 400)).body.errores[0].campo).toBe('diasGarantia');
  });

  it('edita y cambia de lugar: la lista se numera de nuevo', async () => {
    const editado = (await http().put(`/api/catalogos/tipos-trabajo/${tipo.id}`).set(como('admin')).send({ nombre: `${nombre} B`, maxIntegrantes: 1, diasGarantia: 45, posicion: 1 }).expect(200)).body as TipoTrabajoAdmin;
    expect(editado).toMatchObject({ nombre: `${nombre} B`, maxIntegrantes: 1, diasGarantia: 45, posicion: 1 });
    const lista = await listar();
    expect(lista[0].id).toBe(tipo.id);
    expect((await prisma.tipoTrabajo.findMany({ orderBy: { orden: 'asc' } })).map((t) => t.orden)).toEqual(lista.map((_, i) => i + 1));
    // Una posición fuera de la lista lo deja al final
    expect((await http().put(`/api/catalogos/tipos-trabajo/${tipo.id}`).set(como('admin')).send({ nombre, maxIntegrantes: 1, diasGarantia: 45, posicion: 900 }).expect(200)).body.posicion).toBe(lista.length);
  });

  it('desactivado no se ofrece ni se admite en uno nuevo, pero el prospecto que ya lo usa se puede editar', async () => {
    const c = (await http().get('/api/catalogos/prospecto').set(como('admin')).expect(200)).body as CatalogosProspecto;
    const datos = (n: number) => ({ contactos: [{ celular: `9${sufijo}0${n}`, esPrincipal: true }], tipoTrabajoId: tipo.id, prioridadId: c.prioridades[0].id, origenId: c.origenes.find((o) => !o.esReferido)!.id });
    const p = (await http().post('/api/prospectos').set(como('admin')).send(datos(1)).expect(201)).body as { id: string };
    const inactivo = (await http().post(`/api/catalogos/tipos-trabajo/${tipo.id}/desactivar`).set(como('admin')).expect(201)).body as TipoTrabajoAdmin;
    expect(inactivo).toMatchObject({ activo: false, prospectos: 1 });
    expect(await ofrecidos()).not.toContain(tipo.id);
    await http().post('/api/prospectos').set(como('admin')).send(datos(2)).expect(400);
    await http().patch(`/api/prospectos/${p.id}`).set(como('admin')).send({ ...datos(1), titulo: 'Editado' }).expect(200);
    await http().post(`/api/catalogos/tipos-trabajo/${tipo.id}/activar`).set(como('admin')).expect(201);
    expect(await ofrecidos()).toContain(tipo.id);
    expect(await prisma.auditoria.count({ where: { entidad: 'tipo_trabajo', entidadId: tipo.id } })).toBe(7);
  });
});
