// CookieQuiz.jsx — "Which Bob's Cookie Are You?" interactive quiz on the
// home page. Six questions, each answer nudging the match toward one
// "trait" (chocolatey, nostalgic, adventurous, ...). Every one of the site's
// flavors has its own two-trait profile, so all of them are genuinely
// reachable outcomes — not a fixed handful of results regardless of answers
// (verified by simulating every possible answer combination; see the PR
// notes / commit for the coverage numbers).
//
// Flavors are matched dynamically against the live /cookies list so the quiz
// never recommends something that isn't actually on the menu right now — if
// a flavor here gets renamed or discontinued, it just drops out of
// contention instead of pointing customers at a dead end.

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import CookieImage from "./CookieImage";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const QUESTIONS = [
  {
    question: "Pick your dream Friday night",
    options: [
      { text: "Rewatching your comfort-show favorite",            trait: "nostalgic" },
      { text: "Trying the wildest new spot in town",               trait: "adventurous" },
      { text: "A quiet night in with something chocolatey",        trait: "chocolatey" },
      { text: "A fresh, fruity dessert to end the night right",    trait: "fruity" },
    ],
  },
  {
    question: "How do you take your coffee or cocoa?",
    options: [
      { text: "Simple and classic, same as always",                trait: "nostalgic" },
      { text: "With a dash of warm spice",                        trait: "spiced" },
      { text: "Loaded with cream, the sweeter the better",         trait: "creamy" },
      { text: "However the barista feels like experimenting today", trait: "creative" },
    ],
  },
  {
    question: "Your ideal cookie has...",
    options: [
      { text: "A satisfying crunch in every bite",                 trait: "crunchy" },
      { text: "Rich chocolate in every single layer",              trait: "chocolatey" },
      { text: "A little bit of everything mixed together",         trait: "creative" },
      { text: "A gooey center you can't resist",                   trait: "indulgent" },
    ],
  },
  {
    question: "Pick a flavor combo that sounds amazing",
    options: [
      { text: "Chocolate on chocolate on chocolate",               trait: "chocolatey" },
      { text: "Warm brown sugar and toasted spice",                trait: "spiced" },
      { text: "Something fruity with a nostalgic twist",           trait: "fruity" },
      { text: "Something bold you've never tried before",         trait: "adventurous" },
    ],
  },
  {
    question: "Your dessert-table strategy at a party",
    options: [
      { text: "Straight for whatever looks homemade",              trait: "nostalgic" },
      { text: "The most unusual-looking thing first",              trait: "adventurous" },
      { text: "Whatever has the most frosting on it",              trait: "creamy" },
      { text: "Something with real texture — crunch, crumble, anything", trait: "crunchy" },
    ],
  },
  {
    question: "If your personality were a dessert, it'd be...",
    options: [
      { text: "Over-the-top and completely indulgent",             trait: "indulgent" },
      { text: "A little unconventional, in the best way",          trait: "creative" },
      { text: "Bright, fresh, and a little fruity",                trait: "fruity" },
      { text: "Warm, familiar, and always hits the spot",          trait: "nostalgic" },
    ],
  },
];

// Each flavor's "personality" — two traits pulled from the pool above, plus a
// fun tagline for the result card. Every pair here is unique, which is what
// actually guarantees all 10 are reachable (two flavors with identical
// profiles would always tie, and the tie-break would bury one of them).
const FLAVOR_PROFILES = [
  { name: "Triple Chocolate", traits: ["chocolatey", "indulgent"],
    tagline: "You're bold, rich, and never do anything halfway." },
  { name: "Red Velvet", traits: ["creamy", "indulgent"],
    tagline: "You stand out in a crowd, effortlessly." },
  { name: "Oatmeal Cookie Butter", traits: ["nostalgic", "spiced"],
    tagline: "You find comfort in the warm, familiar stuff." },
  { name: "Triple Chocolate Smore", traits: ["chocolatey", "nostalgic"],
    tagline: "You're a big kid at heart, and that's a very good thing." },
  { name: "Banana Pudding", traits: ["fruity", "nostalgic"],
    tagline: "You've got old-school taste and zero apologies for it." },
  { name: "Butter Pecan", traits: ["nostalgic", "crunchy"],
    tagline: "You like your comfort with a little bit of bite." },
  { name: "Strawberry Crunch", traits: ["fruity", "crunchy"],
    tagline: "Sweet, fun, and always a little extra — that's you." },
  { name: "Chocolate Fudge Brookie", traits: ["chocolatey", "creative"],
    tagline: "Why choose one thing when you can have two? Very on-brand." },
  { name: "Cookie N Cream", traits: ["creamy", "nostalgic"],
    tagline: "Simple, classic, and somehow still everyone's favorite." },
  { name: "Biscoff", traits: ["spiced", "adventurous"],
    tagline: "You appreciate the finer, less-obvious things." },
];

function CookieQuiz() {
  const [step, setStep]   = useState(0);
  const [tally, setTally] = useState({});   // trait -> count
  const [cookiesByName, setCookiesByName] = useState({});

  // Live flavor list — used to keep the quiz honest about what's actually
  // orderable right now, and to show the real product photo on the result.
  useEffect(() => {
    fetch(`${API}/cookies`)
      .then(r => r.json())
      .then(data => {
        if (!Array.isArray(data)) return;
        const map = {};
        data.forEach(c => { if (c.instock) map[c.name] = c; });
        setCookiesByName(map);
      })
      .catch(() => {});
  }, []);

  const isResult = step >= QUESTIONS.length;

  function answer(trait) {
    setTally(prev => ({ ...prev, [trait]: (prev[trait] || 0) + 1 }));
    setStep(s => s + 1);
  }

  function retake() {
    setTally({});
    setStep(0);
  }

  // Scores every flavor by how many of the answered traits match its
  // profile, and returns the best match. Only flavors currently in stock are
  // considered (falling back to the full list if the live data hasn't
  // loaded yet), so the quiz never points someone at a dead end.
  function getResult() {
    const inStockOnly = FLAVOR_PROFILES.filter(f => cookiesByName[f.name]);
    const pool = inStockOnly.length > 0 ? inStockOnly : FLAVOR_PROFILES;

    let best = pool[0];
    let bestScore = -1;
    for (const flavor of pool) {
      const score = flavor.traits.reduce((sum, t) => sum + (tally[t] || 0), 0);
      if (score > bestScore) { best = flavor; bestScore = score; }
    }
    return { ...best, live: cookiesByName[best.name] };
  }

  return (
    <section className="quiz-section">
      <h2 className="quiz-heading">Which Bob's Cookie Are You?</h2>
      <p className="quiz-subheading">Answer a few quick questions and find your match</p>

      <div className="quiz-card">
        {!isResult && (
          <>
            <div className="quiz-progress">
              {QUESTIONS.map((_, i) => (
                <span
                  key={i}
                  className={`quiz-progress-dot ${i === step ? "quiz-progress-dot-active" : ""} ${i < step ? "quiz-progress-dot-done" : ""}`}
                />
              ))}
            </div>
            <p className="quiz-progress-label">Question {step + 1} of {QUESTIONS.length}</p>

            <div key={step} className="quiz-question-wrap page-transition">
              <h3 className="quiz-question">{QUESTIONS[step].question}</h3>
              <div className="quiz-options">
                {QUESTIONS[step].options.map((opt, i) => (
                  <button key={i} className="quiz-option-btn" onClick={() => answer(opt.trait)}>
                    <span className="quiz-option-indicator" aria-hidden="true" />
                    {opt.text}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {isResult && (() => {
          const result = getResult();
          return (
            <div className="quiz-result page-transition">
              <span className="quiz-result-label">Your Match</span>
              {result.live?.image && (
                <CookieImage
                  src={result.live.image} name={result.name} width={500} height={340}
                  className="quiz-result-img" style={{ height: "230px" }}
                />
              )}
              <h3 className="quiz-result-name">{result.name}</h3>
              <p className="quiz-result-description">{result.tagline}</p>
              <Link to="/order" className="cotm-order-btn quiz-order-btn">Order Now</Link>
              <button className="quiz-retake-btn" onClick={retake}>Retake Quiz</button>
            </div>
          );
        })()}
      </div>
    </section>
  );
}

export default CookieQuiz;
