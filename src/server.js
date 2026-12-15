import { buildApp } from './app.js';
import { createPool } from './data/db.js';
import { migrate } from './data/migrate.js';
import { createVerifier } from './api/auth.js';
import { createKafka, createPublisher } from './events/kafka.js';
import { relayOutbox } from './events/relay.js';
import { startConsumer } from './events/consumer.js';
import { handlers } from './events/handlers.js';
import { every } from './jobs/scheduler.js';

const env = process.env;
const required = (name) => {
  if (!env[name]) throw new Error(`${name} is required`);
  return env[name];
};
// "5s" would be NaN, a ~1 ms interval
const seconds = (name, fallback) => {
  const value = Number(env[name] || fallback);
  if (!(value >= 1)) throw new Error(`${name} must be a number >= 1`);
  return value * 1000;
};

// pg silently falls back to localhost
required('DATABASE_URL');
required('DATABASE_MIGRATION_URL');

const db = createPool();
const app = buildApp({
  db,
  verifyToken: createVerifier({
    jwksUrl: required('TENANT_CONTEXT_JWKS_URL'),
    issuer: required('TENANT_CONTEXT_ISSUER'),
    audience: required('TENANT_CONTEXT_AUDIENCE'),
  }),
  logger: { level: env.LOG_LEVEL ?? 'info' },
});

const kafka = createKafka({
  brokers: required('KAFKA_BROKERS').split(','),
  clientId: env.KAFKA_CLIENT_ID || 'service-access',
  saslMechanism: env.KAFKA_SASL_MECHANISM || undefined,
  username: env.KAFKA_USERNAME,
  password: env.KAFKA_PASSWORD,
});
const publisher = createPublisher(kafka);

await migrate(app.log);
await app.listen({ port: Number(env.PORT ?? 3002), host: '0.0.0.0' });

const relay = every('outbox-relay', seconds('OUTBOX_RELAY_INTERVAL_SECONDS', 2), () => relayOutbox({ db, publisher }), app.log);
relay.runNow();
const consumer = await startConsumer({
  kafka,
  groupId: required('KAFKA_GROUP_ID'),
  topics: required('KAFKA_CONSUME_TOPICS').split(','),
  dltTopic: required('KAFKA_DLT_TOPIC'),
  db,
  handlers,
  publisher,
  logger: app.log,
});

const shutdown = async () => {
  relay.stop();
  await consumer.disconnect();
  await app.close();
  await publisher.close();
  await db.end();
  process.exit(0);
};
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
