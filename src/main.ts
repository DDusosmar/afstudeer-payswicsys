import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: 'http://localhost:5173', // Of het adres waar jouw frontend op draait
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  // Fix voor Prisma BigInt JSON-serialisatie
  (BigInt.prototype as any).toJSON = function () {
    return this.toString();
  };
  await app.listen(3000);
}
bootstrap();