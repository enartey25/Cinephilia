/* Shared helpers for presenting a film. */

export const movieKey = (m) => (m?.id != null ? `id:${m.id}` : `t:${m?.title}`);

export function credits(movie) {
  return [movie.release_year, movie.director].filter(Boolean).join(' · ');
}

export function matchPercent(movie) {
  return movie.final_score != null ? Math.round(movie.final_score * 100) : null;
}

/** One line on why a recommendation fits the films the query matched. */
export function whyItMatched(movie, seeds) {
  if (!seeds?.length) {
    const genres = (movie.genres || []).slice(0, 2).join(' and ').toLowerCase();
    return genres ? `A ${genres} story close to what you described` : 'Close to what you described';
  }
  const seed = seeds[0];
  if (movie.director && seeds.some((s) => s.director === movie.director)) {
    return `Also directed by ${movie.director}`;
  }
  const sharedCast = (movie.cast || []).find((c) => seeds.some((s) => (s.cast || []).includes(c)));
  if (sharedCast) return `${sharedCast} appears in both`;
  const shared = (movie.genres || []).filter((g) => (seed.genres || []).includes(g));
  if (shared.length) return `${shared.slice(0, 2).join(' and ')}, in the spirit of ${seed.title}`;
  return `In the spirit of ${seed.title}`;
}

/** Stable warm-toned placeholder for films without a poster, keyed by title. */
const PLACEHOLDER_TONES = ['#3a2228', '#2c2a20', '#232a2c', '#2f2433', '#33281c', '#26302a'];
export function placeholderTone(title = '') {
  let h = 0;
  for (let i = 0; i < title.length; i += 1) h = (h * 31 + title.charCodeAt(i)) >>> 0;
  return PLACEHOLDER_TONES[h % PLACEHOLDER_TONES.length];
}
