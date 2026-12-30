import { describe, expect, it } from 'vitest'
import { contactoPersonaSchema, enlaceWhatsapp, formatearCelular, formatearContacto, normalizarCelular, normalizarUsuarioWhatsapp } from './celular.js'
import { prospectoSchema } from './prospectos.js'

describe('normalizarCelular', () => {
  it.each([
    ['987654321', '+51987654321'],
    ['987 654 321', '+51987654321'],
    ['+51 987-654-321', '+51987654321'],
    ['51987654321', '+51987654321'],
    ['0051987654321', '+51987654321'],
    ['(+1) 415 555 0100', '+14155550100'],
  ])('%s → %s', (entrada, esperado) => {
    expect(normalizarCelular(entrada)).toBe(esperado)
  })

  it.each(['12345', '887654321', 'abc', ''])('rechaza "%s"', (entrada) => {
    expect(normalizarCelular(entrada)).toBeNull()
  })

  it('formatea y arma el enlace de WhatsApp', () => {
    expect(formatearCelular('+51987654321')).toBe('+51 987 654 321')
    expect(enlaceWhatsapp('+51987654321', 'Hola Lucía')).toBe('https://wa.me/51987654321?text=Hola%20Luc%C3%ADa')
  })
})

describe('prospectoSchema', () => {
  const ids = {
    tipoTrabajoId: '0199a1b2-0000-7000-8000-000000000001',
    prioridadId: '0199a1b2-0000-7000-8000-000000000002',
    origenId: '0199a1b2-0000-7000-8000-000000000003',
  }

  it('acepta solo el celular y convierte los textos vacíos en undefined', () => {
    const r = prospectoSchema.parse({
      ...ids,
      contactos: [{ celular: '987 654 321', esPrincipal: true, nombres: '  ', email: '', tipoDocumento: '', numeroDocumento: '' }],
      titulo: '',
      linkDrive: '',
      temperatura: '',
    })
    expect(r.contactos[0]).toEqual({ celular: '+51987654321', esPrincipal: true })
    expect(r.titulo).toBeUndefined()
    expect(r.temperatura).toBeUndefined()
  })

  it('exige tipo y número de documento juntos y con el formato correcto', () => {
    const r = prospectoSchema.safeParse({
      ...ids,
      contactos: [
        { celular: '987654321', esPrincipal: true, tipoDocumento: 'DNI', numeroDocumento: '1234' },
        { celular: '987654322', esPrincipal: false, numeroDocumento: '12345678' },
      ],
    })
    expect(r.success).toBe(false)
    expect(r.error?.issues.map((i) => i.path.join('.'))).toEqual(['contactos.0.numeroDocumento', 'contactos.1.tipoDocumento'])
  })

  it('el usuario de WhatsApp sirve en lugar del celular, pero hay que indicar uno', () => {
    const uuid = '01920000-0000-7000-8000-000000000001'
    const minimo = { tipoTrabajoId: uuid, prioridadId: uuid, origenId: uuid }
    const con = (c: object) => prospectoSchema.safeParse({ ...minimo, contactos: [{ esPrincipal: true, ...c }] })
    expect(con({ celular: '', usuarioWhatsapp: ' @Maria.Lopez ' }).data?.contactos[0]).toEqual({ usuarioWhatsapp: 'maria.lopez', esPrincipal: true })
    // El aviso sale junto con los demás errores, y no se repite si el celular está mal escrito
    expect(con({ email: 'x' }).error?.issues.map((i) => i.path.join('.')).sort()).toEqual(['contactos.0.celular', 'contactos.0.email'])
    expect(con({ celular: '123' }).error?.issues).toHaveLength(1)
    const repetido = prospectoSchema.safeParse({ ...minimo, contactos: [{ usuarioWhatsapp: 'ana_1', esPrincipal: true }, { usuarioWhatsapp: '@ANA_1', esPrincipal: false }] })
    expect(repetido.error?.issues.map((i) => i.path.join('.'))).toEqual(['contactos.1.usuarioWhatsapp'])
    expect(contactoPersonaSchema.safeParse({ celular: ' ', usuarioWhatsapp: '' }).success).toBe(false)
  })

  it('normaliza el usuario de WhatsApp con sus reglas', () => {
    expect(normalizarUsuarioWhatsapp('@Maria.Lopez_9')).toBe('maria.lopez_9')
    for (const malo of ['ab', '987654321', '.maria', 'maria.', 'ma..ria', 'www.maria', 'maría', 'maria lopez', 'a@correo.com', 'x'.repeat(36)]) expect(normalizarUsuarioWhatsapp(malo)).toBeNull()
    expect(formatearContacto({ celular: '+51987654321', usuarioWhatsapp: 'maria' })).toBe('+51 987 654 321')
    expect(formatearContacto({ celular: null, usuarioWhatsapp: 'maria' })).toBe('@maria')
  })

  it('exige exactamente un contacto principal y celulares distintos', () => {
    const r = prospectoSchema.safeParse({
      ...ids,
      contactos: [
        { celular: '987654321', esPrincipal: false },
        { celular: '+51 987 654 321', esPrincipal: false },
      ],
    })
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Marca un contacto como principal', 'Este celular ya está en otro contacto'])
  })

  it('solo acepta enlaces http(s) y fechas reales', () => {
    const r = prospectoSchema.safeParse({
      ...ids,
      contactos: [{ celular: '987654321', esPrincipal: true }],
      linkDrive: 'javascript:alert(1)',
      fechaEntregaTentativa: '2027-02-30',
    })
    expect(r.error?.issues.map((i) => i.path.join('.'))).toEqual(['fechaEntregaTentativa', 'linkDrive'])
  })
})
