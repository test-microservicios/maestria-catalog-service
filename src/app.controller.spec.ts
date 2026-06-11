import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { CatalogService } from './catalog.service';

// AppController injects CatalogService (Prisma-backed). The default
// `useValue: {}` provider is enough to satisfy DI for the shape tests
// below — none of the gRPC methods are actually invoked, so we don't
// need a real PrismaClient connection in the unit suite.
describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: CatalogService,
          useValue: {},
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('gRPC controller shape', () => {
    it('should be defined', () => {
      expect(appController).toBeDefined();
    });
  });
});
