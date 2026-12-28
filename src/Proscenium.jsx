import React from 'react';

const STUDIO = 'http://127.0.0.1:8792';
const PARTS = [
  ['Mind', 'Working in text', 'Remembers each client and says she is an AI when asked.'],
  ['Live acting', 'Testing in text', 'Plays a scene on request, takes notes between takes and stops on "cut".'],
  ['Voice', 'Tested on its own', 'Not connected to live conversation yet.'],
  ['Face and body', 'Not connected yet', 'Next in line after voice.'],
];

// Proscenium-1 is its own project. This page only says what it is and opens its studio.
export default function Proscenium() {
  return (
    <section className="gpuadmin" aria-label="Proscenium-1">
      <div className="gpuhead">
        <h2>Proscenium-1</h2>
        <p className="note">Highclere staff, live, who can perform and take direction. A separate project from Kizzy Set.</p>
        <p><a className="toggle" href={STUDIO} target="_blank" rel="noreferrer noopener">Open the studio</a></p>
        <p className="note">The studio runs only on TJ's computer, and it has to be started there first.</p>
      </div>
      <div className="gpugrid">{PARTS.map(([name, state, text]) => <div className="gpucard" key={name}><h3 style={{ marginTop: 0 }}>{name}</h3><b>{state}</b><p className="note">{text}</p></div>)}</div>
    </section>
  );
}
