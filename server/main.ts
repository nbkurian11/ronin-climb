import { startServer } from './server.ts';

// Start with `npm run server`. Node runs these TypeScript files directly, with no build step.
// A host can set PORT and ALLOWED_ORIGINS (separated by commas). Without them, only pages on
// this computer can connect.
const port = Number(process.env.PORT ?? 8787);
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') ?? 'localhost';

const server = await startServer({ port, allowedOrigins });
console.log(`Race server is running on port ${server.port}. Press Ctrl+C to stop it.`);
