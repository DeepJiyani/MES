import axios from 'axios';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const baseURL = apiBaseUrl.endsWith('/api/v1') ? apiBaseUrl : `${apiBaseUrl.replace(/\/+$/, '')}/api/v1`;

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});
