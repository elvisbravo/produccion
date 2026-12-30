-- Algunos clientes usan WhatsApp con un nombre de usuario y no se conoce su número.
ALTER TABLE "persona" ALTER COLUMN "celular" DROP NOT NULL,
ADD COLUMN "usuario_whatsapp" VARCHAR(35);

-- CreateIndex
CREATE UNIQUE INDEX "persona_usuario_whatsapp_key" ON "persona"("usuario_whatsapp");

-- Siempre debe haber una forma de contactar a la persona.
ALTER TABLE "persona" ADD CONSTRAINT "persona_contacto_chk" CHECK ("celular" IS NOT NULL OR "usuario_whatsapp" IS NOT NULL);
