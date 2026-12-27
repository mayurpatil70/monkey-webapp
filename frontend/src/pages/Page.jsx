import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { pages } from '../content.js';

/** Turns our simple text format into headings (##), lists (-) and paragraphs. */
export function Body({ text }) {
  return text.trim().split(/\n\s*\n/).map((block, i) => {
    const b = block.trim();
    if (b.startsWith('## ')) return <h2 key={i}>{b.slice(3)}</h2>;
    if (b.startsWith('- ')) return <ul key={i}>{b.split('\n').map((l) => <li key={l}>{l.trim().slice(2)}</li>)}</ul>;
    return <p key={i}>{b}</p>;
  });
}

export default function Page() {
  const { page } = useParams();
  const p = Object.hasOwn(pages, page ?? '') ? pages[page] : null;
  useEffect(() => { document.title = p?.title ?? 'Page not found'; }, [p]);
  if (!p) {
    return <article className="prose"><h1>Page not found</h1><p>The address may be mistyped. <Link to="/">Go to the home page</Link>.</p></article>;
  }
  return <article className="prose"><h1>{p.title}</h1><Body text={p.body} /></article>;
}
