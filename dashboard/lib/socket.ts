import { io } from 'socket.io-client';

// Connect to the Backend API Server
const URL = 'http://localhost:3000';

export const socket = io(URL, {
    autoConnect: true,
    transports: ['websocket'],
});
