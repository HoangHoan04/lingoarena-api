import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';

/** Bảo đảm một tác vụ định kỳ chỉ chạy ở một tiến trình khi có nhiều bản API. */
@Injectable()
export class JobLockService {
  constructor(@Inject(DATA_SOURCE) private readonly ds: DataSource) {}

  async run(name: string, task: () => Promise<unknown>): Promise<void> {
    const runner = this.ds.createQueryRunner();
    await runner.connect();
    let locked = false;
    try {
      const [row] = await runner.query('SELECT pg_try_advisory_lock(hashtext($1)) AS ok', [name]);
      locked = row.ok;
      if (locked) await task();
    } catch (error: any) {
      console.error(`[job] ${name} lỗi:`, error?.message || error);
    } finally {
      if (locked) await runner.query('SELECT pg_advisory_unlock(hashtext($1))', [name]);
      await runner.release();
    }
  }
}
