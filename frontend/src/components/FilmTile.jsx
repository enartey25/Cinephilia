import Poster from './Poster';
import SaveButton from './SaveButton';
import { credits } from '../lib/film';

/** Poster tile used in strips and the season grid. The whole tile opens the film note. */
export default function FilmTile({ movie, onOpen, eager = false }) {
  return (
    <article className="tile">
      <button type="button" className="tile__open" onClick={() => onOpen(movie)}>
        <Poster movie={movie} className="tile__poster" eager={eager} />
        <span className="tile__title">{movie.title}</span>
        <span className="tile__credits">{credits(movie) || ' '}</span>
      </button>
      <div className="tile__save"><SaveButton movie={movie} /></div>
    </article>
  );
}
