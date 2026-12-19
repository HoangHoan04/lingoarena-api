import { DATA_SOURCE } from '~/common/constants/typeorm';
import { dataSource } from '~/typeorm';

export const databaseProvider = {
  provide: DATA_SOURCE,
  useFactory: async () => {
    if (!dataSource.isInitialized) {
      await dataSource.initialize();
      const runOnStart =
        process.env.RUN_MIGRATIONS_ON_START !== undefined
          ? process.env.RUN_MIGRATIONS_ON_START === 'true'
          : process.env.NODE_ENV === 'production';
      if (runOnStart) {
        // Lỗi migration phải dừng app: chạy tiếp trên schema lệch còn nguy hiểm hơn.
        await dataSource.runMigrations({ transaction: 'each' });
      }
      return dataSource;
    }
  },
};
