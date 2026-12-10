import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Cpu, MessageSquare, NotebookPen, ShieldCheck, Sparkles } from "lucide-react";
import { Logo } from "../components/ui";
import LeafSpecimen from "../components/LeafSpecimen";

const STEPS = [
  ["01", "Photograph one leaf", "Close up, in daylight, showing the spots or discoloration. A phone camera is enough."],
  ["02", "A vision model reads it", "It looks at the leaf the way an agronomist would and names what it sees: disease, pest or deficiency. There's no fixed list it has to choose from."],
  ["03", "Act on a clear plan", "Cause, symptoms, organic and chemical options, and how to stop it coming back, with every scan saved to your history."],
];

const FEATURES = [
  [Cpu, "Runs on your own machine", "Both models run locally. Your photos never leave your computer."],
  [Sparkles, "No fixed disease list", "Any crop, any problem. Diseases, pests and nutrient deficiencies are described in plain words, never forced into the nearest preset label."],
  [MessageSquare, "Ask follow-up questions", "\"Can I still eat the fruit?\" Each scan has its own conversation, saved with it."],
  [NotebookPen, "Field notes and reports", "Add notes to a scan, such as the plot, the date you sprayed or what happened next, and print a clean report."],
  [BookOpen, "Reference library", "Symptoms, causes and treatments for common crop diseases, to read alongside your results."],
  [ShieldCheck, "Honest about doubt", "Low-confidence results are labelled as such and you're asked for a better photo, not handed a guess."],
];

export default function Landing() {
  return (
    <div className="landing">
      <nav className="lnav">
        <Logo />
        <div className="lnav-links">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <Link to="/login" className="lnav-signin">Sign in</Link>
          <Link to="/register" className="btn btn-primary btn-sm">Create account</Link>
        </div>
      </nav>

      <header className="hero">
        <div className="hero-text">
          <p className="eyebrow">Leaf diagnostics for growers</p>
          <h1>Know what's wrong with your crop <em>before it spreads.</em></h1>
          <p className="hero-lede">
            Upload a photo of a sick leaf. Plant Doctor names the disease, tells you how sure it is,
            and gives you a treatment plan you can act on today.
          </p>
          <div className="hero-cta">
            <Link to="/register" className="btn btn-primary btn-lg">Start diagnosing <ArrowRight size={18} /></Link>
            <Link to="/login" className="btn btn-ghost btn-lg">I have an account</Link>
          </div>
          <dl className="hero-facts">
            <div><dt>Any</dt><dd>crop or condition</dd></div>
            <div><dt>0</dt><dd>preset labels</dd></div>
            <div><dt>100%</dt><dd>on your own machine</dd></div>
          </dl>
        </div>

        <figure className="hero-figure">
          <div className="plate">
            <div className="plate-head">
              <span>Specimen 0142</span>
              <span>Tomato · lower canopy</span>
            </div>
            <LeafSpecimen />
            <div className="plate-result">
              <p className="plate-kicker">Diagnosis</p>
              <p className="plate-title">Early blight</p>
              <p className="plate-sub"><i>Alternaria solani</i> · 97% confidence</p>
              <ul>
                <li><span>Remove</span> infected lower leaves and bag them</li>
                <li><span>Spray</span> copper or chlorothalonil every 7–10 days in wet weather</li>
                <li><span>Prevent</span> by watering at the base and rotating crops</li>
              </ul>
            </div>
          </div>
        </figure>
      </header>

      <section className="crops-strip" aria-label="Examples">
        <span>Leaf spot</span><span>Blight</span><span>Rust</span><span>Mildew</span><span>Mosaic virus</span>
        <span>Spider mites</span><span>Nitrogen deficiency</span><span>Scab</span><span>Wilt</span><span>and whatever else you find</span>
      </section>

      <section id="how" className="section">
        <div className="section-head">
          <p className="eyebrow">How it works</p>
          <h2>From photo to treatment plan in under a minute</h2>
        </div>
        <ol className="steps">
          {STEPS.map(([n, t, d]) => (
            <li key={n}>
              <span className="step-n">{n}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="features" className="section section-alt">
        <div className="section-head">
          <p className="eyebrow">What you get</p>
          <h2>Built for the field, not the demo</h2>
        </div>
        <div className="features">
          {FEATURES.map(([Icon, t, d]) => (
            <div key={t} className="feature">
              <Icon size={20} strokeWidth={1.7} />
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cta-band">
        <h2>Your next scan could save the whole row.</h2>
        <Link to="/register" className="btn btn-light btn-lg">Create a free account <ArrowRight size={18} /></Link>
      </section>

      <footer className="lfoot">
        <Logo />
        <p>Diagnoses are suggestions. Confirm with a local agronomist before applying chemicals, and always follow the product label.</p>
      </footer>
    </div>
  );
}
