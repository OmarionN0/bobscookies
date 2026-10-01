// Comments.jsx — "Leave a Little Love" customer comment feature.
// No account required to submit (matches Contact/Catering, the site's other
// guest-facing forms). New comments are saved as "pending" server-side and
// only ever appear in the public list below once an admin approves them —
// see AdminComments.jsx for that queue.

import { useState, useEffect } from "react";
import Icon from "./Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const NAME_MIN = 2, NAME_MAX = 50;
const COMMENT_MIN = 3, COMMENT_MAX = 500;

function Stars({ value, size = 14 }) {
  return (
    <span className="comment-stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map(n => (
        <Icon key={n} name="star-filled" size={size} className={n <= value ? "comment-star-filled" : "comment-star-empty"} />
      ))}
    </span>
  );
}

function Comments() {
  const [approved, setApproved] = useState([]);
  const [name, setName]         = useState("");
  const [comment, setComment]   = useState("");
  const [rating, setRating]     = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult]     = useState(null); // { ok, message }

  useEffect(() => {
    fetch(`${API}/comments`)
      .then(r => r.json())
      .then(d => setApproved(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);
    fetch(`${API}/comments`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ name: name.trim(), comment: comment.trim(), rating: rating || null }),
    })
      .then(r => r.json())
      .then(d => {
        if (d.error) { setResult({ ok: false, message: d.error }); return; }
        setResult({ ok: true, message: d.message });
        setName(""); setComment(""); setRating(0);
      })
      .catch(() => setResult({ ok: false, message: "Could not connect to the server. Please try again." }))
      .finally(() => setSubmitting(false));
  }

  const nameValid    = name.trim().length >= NAME_MIN && name.trim().length <= NAME_MAX;
  const commentValid = comment.trim().length >= COMMENT_MIN && comment.trim().length <= COMMENT_MAX;
  const canSubmit     = nameValid && commentValid && !submitting;

  return (
    <section className="comments-section">

      {/* ── Public approved comments — only shown once at least one exists ── */}
      {approved.length > 0 && (
        <div className="comments-public">
          <span className="comments-eyebrow">Cookie Love</span>
          <h2 className="comments-heading">What People Are Saying</h2>
          <div className="comments-list">
            {approved.slice(0, 6).map(c => (
              <div key={c.id} className="comment-card">
                {c.rating ? <Stars value={c.rating} /> : null}
                <p className="comment-text">&ldquo;{c.comment}&rdquo;</p>
                <span className="comment-author">— {c.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Submission form ── */}
      <div className="comments-form-block">
        <span className="comments-eyebrow">Leave A Little Love</span>
        <h2 className="comments-heading">Tried Bob's Cookies? Tell us what you thought.</h2>

        {result?.ok ? (
          <p className="comments-success">{result.message}</p>
        ) : (
          <form className="comments-form" onSubmit={handleSubmit}>
            <div className="comments-field">
              <label htmlFor="comment-name">Name</label>
              <input
                id="comment-name" type="text" value={name} maxLength={NAME_MAX}
                onChange={e => setName(e.target.value)} placeholder="Your name"
              />
            </div>

            <div className="comments-field">
              <label htmlFor="comment-text">Comment</label>
              <textarea
                id="comment-text" value={comment} maxLength={COMMENT_MAX} rows={3}
                onChange={e => setComment(e.target.value)} placeholder="What did you think?"
              />
              <span className="comments-char-count">{comment.length}/{COMMENT_MAX}</span>
            </div>

            <div className="comments-rating-row">
              <span className="comments-rating-label">Rating (optional)</span>
              <div className="comments-rating-stars">
                {[1, 2, 3, 4, 5].map(n => (
                  <button
                    key={n} type="button" className="comments-rating-star-btn"
                    aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={rating === n}
                    onClick={() => setRating(r => (r === n ? 0 : n))}
                  >
                    <Icon name="star-filled" size={20} className={n <= rating ? "comment-star-filled" : "comment-star-empty"} />
                  </button>
                ))}
              </div>
            </div>

            {result && !result.ok && <p className="comments-error">{result.message}</p>}

            <button type="submit" className="comments-submit-btn" disabled={!canSubmit}>
              {submitting ? "Submitting..." : "Submit Comment"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

export default Comments;
