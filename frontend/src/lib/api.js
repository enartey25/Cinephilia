import axios from 'axios';
import { supabase } from './supabase';

// In dev, VITE_API_URL is empty — Vite proxy forwards /api → localhost:8000
// In production, set VITE_API_URL to your deployed backend URL (no trailing slash)
const BASE_URL = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : '/api';

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Send the signed-in user's access token (refreshed by supabase-js) with every request.
api.interceptors.request.use(async (config) => {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/* ---------------------------------------------------------------------------
   Warm-up tracking. The free backend sleeps when idle and takes ~30-60s to
   wake; requests made meanwhile are retried quietly while the UI shows the
   film-leader countdown instead of an error.
   --------------------------------------------------------------------------- */

const listeners = new Set();
let warmingCount = 0;

export const warmup = {
  get active() { return warmingCount > 0; },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

function setWarming(delta) {
  warmingCount = Math.max(0, warmingCount + delta);
  listeners.forEach((fn) => fn(warmingCount > 0));
}

const RETRY_DELAYS = [1500, 3000, 5000, 8000, 10000, 12000, 15000, 15000];

function isWakeUpError(err) {
  if (!err.response) return true;                 // network error / timeout / CORS during boot
  return [502, 503, 504].includes(err.response.status);
}

async function withRetry(request) {
  let warming = false;
  try {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await request();
      } catch (err) {
        if (!isWakeUpError(err) || attempt >= RETRY_DELAYS.length) throw err;
        if (!warming) { warming = true; setWarming(1); }
        await new Promise((r) => setTimeout(r, RETRY_DELAYS[attempt]));
      }
    }
  } finally {
    if (warming) setWarming(-1);
  }
}

/** Human-readable message for a failed request. */
export function describeError(err) {
  if (!err?.response) {
    return "We couldn't reach the film library. Check your connection and try again.";
  }
  const detail = err.response.data?.detail;
  if ([400, 401, 404, 409].includes(err.response.status) && typeof detail === 'string') return detail;
  return 'Something went wrong on our side while finding films. Please try again.';
}

const get = (url) => withRetry(() => api.get(url)).then((r) => r.data);

export const checkHealth = () => get('/health');

export const getRecommendations = (query) =>
  withRetry(() => api.post('/recommend', { query })).then((r) => r.data);

export const getTrending = (limit = 20) => get(`/trending?limit=${limit}`);

export const getTopRated = (limit = 20) => get(`/top-rated?limit=${limit}`);

export const getBrowse = (page, seed, limit = 12) =>
  get(`/browse?page=${page}&limit=${limit}&seed=${encodeURIComponent(seed)}`);

// --- Accounts ---
export const getMe = () => get('/me');
export const saveProfile = (profile) => withRetry(() => api.put('/me', profile)).then((r) => r.data);
export const getOptions = () => get('/options');
export const searchFilms = (q) => get(`/films/search?q=${encodeURIComponent(q)}`);
export const getPickable = (limit = 30) => get(`/films/popular?limit=${limit}`);
export const getFeed = (page, limit = 12) => get(`/feed?page=${page}&limit=${limit}`);
export const getRandom = (mode, exclude = []) =>
  get(`/random?mode=${mode}&exclude=${exclude.slice(-40).join(',')}`);

// --- Watchlist (Supabase-backed via backend) ---
export const getWatchlist = (userId) => get(`/watchlist?user_id=${userId}`);

export const addToWatchlist = (userId, movie) =>
  api.post('/watchlist', { user_id: userId, movie }).then((r) => r.data);

export const removeFromWatchlist = (userId, movieTitle) =>
  api.delete(`/watchlist/${encodeURIComponent(movieTitle)}?user_id=${userId}`).then((r) => r.data);

export default api;
export const exportMyData = () => get('/me/export');
export const deleteMyAccount = () => api.delete('/me').then((r) => r.data);
