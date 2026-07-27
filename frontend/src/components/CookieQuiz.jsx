// CookieQuiz.jsx — "Which Bob's Cookie Are You?" interactive quiz on the
// home page. Three questions, each answer tagged with a personality "type";
// whichever type gets the most answers (PRIORITY breaks ties) decides the
// recommended cookie.

import { useState } from "react";
import { Link } from "react-router-dom";

const QUESTIONS = [
  {
    question: "What's your vibe right now?",
    options: [
      { text: "🍫 Full chocolate mode", type: "chocolate" },
      { text: "🌹 Fancy and bold",      type: "bold" },
      { text: "🍪 Classic comfort",     type: "classic" },
      { text: "✨ Something different", type: "different" },
    ],
  },
  {
    question: "Pick your ideal dessert moment:",
    options: [
      { text: "After a long study session",    type: "classic" },
      { text: "Treating yourself just because", type: "bold" },
      { text: "Sharing with friends",           type: "mixed" },
      { text: "Late night craving",             type: "chocolate" },
    ],
  },
  {
    question: "How do you feel about chocolate?",
    options: [
      { text: "The more the better",         type: "chocolate" },
      { text: "Only if it's interesting",    type: "different" },
      { text: "Mixed with something crunchy", type: "classic" },
      { text: "I like variety",              type: "mixed" },
    ],
  },
];

// Tie-break order when two types end up with equal votes.
const PRIORITY = ["chocolate", "bold", "classic", "different", "mixed"];

const RESULTS = {
  chocolate: {
    name: "Triple Chocolate",
    description: "You're bold, rich, and never do anything halfway. The Triple Chocolate was made for you.",
  },
  bold: {
    name: "Red Velvet Oreo",
    description: "You stand out in a crowd. The Red Velvet Oreo matches your energy — striking and unforgettable.",
  },
  classic: {
    name: "Cookies & Cream",
    description: "You know what you like and you like it good. The Cookies & Cream is your perfect match.",
  },
  different: {
    name: "Biscoff Dream",
    description: "You appreciate the finer things. The Biscoff Dream is for people with taste.",
  },
  mixed: {
    name: "Brookie",
    description: "Why choose one thing when you can have two? The Brookie — half brownie, half cookie, all you.",
  },
};

const BLANK_TALLY = { chocolate: 0, bold: 0, classic: 0, different: 0, mixed: 0 };

function CookieQuiz() {
  const [step, setStep]   = useState(0);            // 0..QUESTIONS.length-1, then "result"
  const [tally, setTally] = useState(BLANK_TALLY);

  const isResult = step >= QUESTIONS.length;

  function answer(type) {
    setTally(prev => ({ ...prev, [type]: prev[type] + 1 }));
    setStep(s => s + 1);
  }

  function retake() {
    setTally(BLANK_TALLY);
    setStep(0);
  }

  function getResult() {
    let best = PRIORITY[0];
    for (const type of PRIORITY) {
      if (tally[type] > tally[best]) best = type;
    }
    return RESULTS[best];
  }

  return (
    <section className="quiz-section">
      <h2 className="quiz-heading">Which Bob's Cookie Are You?</h2>
      <p className="quiz-subheading">Answer three quick questions and find your match</p>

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
                  <button key={i} className="quiz-option-btn" onClick={() => answer(opt.type)}>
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
              <h3 className="quiz-result-name">{result.name}</h3>
              <p className="quiz-result-description">{result.description}</p>
              <Link to="/order" className="cotm-order-btn quiz-order-btn">Order Now 🍪</Link>
              <button className="quiz-retake-btn" onClick={retake}>Retake Quiz</button>
            </div>
          );
        })()}
      </div>
    </section>
  );
}

export default CookieQuiz;
