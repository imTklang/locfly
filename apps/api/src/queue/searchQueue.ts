import { Queue } from 'bullmq';
import { redisConnection } from './connection';

export const SEARCH_QUEUE = 'search-run';

export interface SearchJobData {
  searchId: string;
}

export const searchQueue = new Queue<SearchJobData>(SEARCH_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 1, // os scrapers já tentam de novo internamente; repetir a busca inteira só dobraria a espera
    removeOnComplete: { age: 3_600 },
    removeOnFail: { age: 86_400 },
  },
});
