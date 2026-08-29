import { io } from 'socket.io-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export const planningSocket = io(`${API_URL}/planning`, {
  withCredentials: true,
  autoConnect: false,
});
