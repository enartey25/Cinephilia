import { forwardRef, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

/** The one search control, in two sizes: the hero's writing line and the compact navbar field. */
const SearchForm = forwardRef(function SearchForm(
  { size = 'compact', initial = '', placeholder, label = 'Search films', onSubmitted }, ref,
) {
  const [value, setValue] = useState(initial);
  const navigate = useNavigate();

  useEffect(() => setValue(initial), [initial]);

  const submit = (e) => {
    e.preventDefault();
    const q = value.trim();
    if (!q) { ref?.current?.focus(); return; }
    navigate(`/search?q=${encodeURIComponent(q)}`);
    onSubmitted?.(q);
  };

  return (
    <form role="search" className={`search search--${size}`} onSubmit={submit}>
      <label className="visually-hidden" htmlFor={`search-${size}`}>{label}</label>
      <input
        ref={ref}
        id={`search-${size}`}
        type="search"
        enterKeyHint="search"
        placeholder={placeholder}
        value={value}
        maxLength={300}
        onChange={(e) => setValue(e.target.value)}
        autoComplete="off"
        spellCheck="false"
      />
      {value && size === 'compact' && (
        <button type="button" className="search__clear" onClick={() => { setValue(''); ref?.current?.focus(); }} aria-label="Clear search">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      )}
      <button type="submit" className={size === 'hero' ? 'btn btn--primary search__go' : 'search__go search__go--icon'} aria-label={size === 'hero' ? undefined : 'Search'}>
        {size === 'hero' ? 'Find films' : (
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M15.5 15.5L20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        )}
      </button>
    </form>
  );
});

export default SearchForm;
