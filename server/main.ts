import { startServer } from './server.ts';

// Start with `npm run server`. Node runs these TypeScript files directly, with no build step.
// A host can set PORT and ALLOWED_ORIGINS (separated by commas); the defaults are for your own computer.
const port = Number(process.env.PORT ?? 8787);
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://localhost:4173,http://localhost:4318').split(',');

const server = await startServer({ port, allowedOrigins });
console.log(`Race server on ws://localhost:${server.port}, open to ${allowedOrigins.join(', ')}`);
