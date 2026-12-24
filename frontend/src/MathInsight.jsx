import { useState } from 'react';
import { ChevronDown, ChevronUp, Sigma } from 'lucide-react';

export default function MathInsight({ title, equation, explanation, variables, substitution }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="insight">
      <button className="insight-heading" type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="insight-mark"><Sigma size={17} /></span>
        <span><small>PLAIN-LANGUAGE GUIDE</small><strong>{title}</strong></span>
        {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
      </button>
      {open && <div className="insight-content">
        <div className="equation">{equation}</div>
        <p>{explanation}</p>
        {substitution && <div className="substitution"><small>YOUR MODEL</small><code>{substitution}</code></div>}
        <div className="insight-variables">{variables.map(([key, value]) => <span key={key}><b>{key}</b> {value}</span>)}</div>
      </div>}
    </section>
  );
}
