import type { IncomingMessage, ServerResponse } from 'http';
import { createApp } from '../src/app';
import { connectDB } from '../src/config/database';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await connectDB();
  return app(req, res);
}
