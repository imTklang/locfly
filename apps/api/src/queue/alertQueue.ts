import { Queue } from 'bullmq';
import { redisConnection } from './connection';

export const ALERT_QUEUE = 'price-alerts';
export const alertQueue = new Queue(ALERT_QUEUE, { connection: redisConnection });
