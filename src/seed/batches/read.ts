import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { ContentBatch } from './types';

const DIR = join(__dirname, '../../assets/content');
/** Từ điển trước, rồi tới phần dùng từ điển. */
const ORDER: ContentBatch['kind'][] = ['vocabulary', 'deck', 'grammar', 'unit', 'story', 'exam'];

export function readBatches(dir = DIR): ContentBatch[] {
  return readdirSync(dir)
    .filter(name => name.endsWith('.json'))
    .sort()
    .map(name => JSON.parse(readFileSync(join(dir, name), 'utf8')) as ContentBatch)
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
