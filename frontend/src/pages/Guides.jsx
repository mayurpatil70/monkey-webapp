import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import AdSlot from '../AdSlot.jsx';
import Icon from '../Icon.jsx';
import { guides } from '../content.js';
import Page, { Body } from './Page.jsx';

export function Guides() {
  useEffect(() => { document.title = 'Guides to talking with strangers'; }, []);
  return (
    <section className="guide-list">
      <h1>Guides</h1>
      <ul className="rows">
        {guides.map((g) => (
          <li key={g.slug}><Link to={`/guides/${g.slug}`}><div><h2>{g.title}</h2><p>{g.summary}</p></div><Icon name="chevron" size={18} /></Link></li>
        ))}
      </ul>
    </section>
  );
}

export function Guide() {
  const { slug } = useParams();
  const g = guides.find((x) => x.slug === slug);
  useEffect(() => { if (g) document.title = g.title; }, [g]);
  if (!g) return <Page />;
  return (
    <article className="prose">
      <h1>{g.title}</h1>
      <Body text={g.body} />
      <AdSlot key={slug} place="guide" />
      <p><a className="btn" href="/chat">Start a video call</a></p>
    </article>
  );
}
