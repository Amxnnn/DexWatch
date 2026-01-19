/**
 * API Server Module
 * 
 * Serves REST endpoints for the dashboard and handles Real-Time WebSockets.
 */

import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import { getConfig } from '../config';
import logger from '../logger';
import { getUserStrategies, saveStrategy } from '../strategies/strategyStore';
// import { getDb } from '../db/mongo';

let io: SocketIOServer | null = null;

export async function initApi() {
    const config = getConfig();
    const app = express();
    const server = http.createServer(app);

    // Middleware
    app.use(cors({ origin: '*' })); // Allow all for dev
    app.use(express.json());

    // --- Endpoints ---

    // Health Check
    app.get('/api/status', (_req, res) => {
        res.json({ status: 'ok', connections: io?.engine.clientsCount || 0 });
    });

    // Strategies
    app.get('/api/strategies', async (req, res) => {
        const userId = req.query.userId as string || config.telegramChatId;
        const strategies = await getUserStrategies(userId);
        res.json(strategies);
    });

    app.post('/api/strategies', async (req, res) => {
        const { userId, name, rules } = req.body;
        const targetUserId = userId || config.telegramChatId;

        if (!name || !rules) {
            res.status(400).json({ error: 'Missing name or rules' });
            return;
        }

        const success = await saveStrategy(targetUserId, name, rules);
        if (success) {
            res.json({ success: true });
        } else {
            res.status(500).json({ error: 'Failed to save strategy' });
        }
    });

    // History / Signals (Mock for now or query DB)
    app.get('/api/history', (_req, res) => {
        // TODO: Query past alerts from DB if we store them
        // For now return empty or mock
        res.json([]);
    });

    // --- Socket.IO ---
    io = new SocketIOServer(server, {
        cors: {
            origin: "*",
            methods: ["GET", "POST"]
        }
    });

    io.on('connection', (socket) => {
        logger.info(`Dashboard client connected: ${socket.id}`);
    });

    // Start Server
    const PORT = 3000;
    server.listen(PORT, () => {
        logger.info(`✓ API Server running on port ${PORT}`);
    });
}

/**
 * Broadcasts a new signal to all connected dashboard clients.
 */
export function broadcastSignal(signalData: any) {
    if (io) {
        io.emit('signal', {
            timestamp: new Date(),
            data: signalData
        });
        logger.debug('Broadcasted signal to dashboard');
    }
}
