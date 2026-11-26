import { useEffect, useState } from 'react';

/**
 * Academy-leader countdown (5 … 1, looping). The loading and warm-up state.
 * Under reduced motion the sweep stops and the number holds still.
 */
export default function Leader({ label, detail, size = 'md' }) {
  const [n, setN] = useState(5);

  useEffect(() => {
    const t = setInterval(() => setN((v) => (v <= 1 ? 5 : v - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className={`leader leader--${size}`} role="status" aria-live="polite">
      <div className="leader__frame" aria-hidden="true">
        <svg viewBox="0 0 100 100" className="leader__marks">
          <circle cx="50" cy="50" r="44" />
          <circle cx="50" cy="50" r="36" />
          <line x1="50" y1="0" x2="50" y2="100" />
          <line x1="0" y1="50" x2="100" y2="50" />
        </svg>
        <div className="leader__sweep" key={n} />
        <span className="leader__digit">{n}</span>
      </div>
      {label && <p className="leader__label">{label}</p>}
      {detail && <p className="leader__detail">{detail}</p>}
    </div>
  );
}
