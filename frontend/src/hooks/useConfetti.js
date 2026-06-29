// useConfetti — fires a brand-colored confetti burst when called.
// Three salvos: center burst, left side cannon, right side cannon.
// Colors match the dark espresso gold palette.

import confetti from "canvas-confetti";

function useConfetti() {
  function fireConfetti() {
    // Main center burst
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#c9963a", "#e8b86d", "#f5ead8", "#2a1c0e", "#ffffff"],
    });

    // Left cannon — slight delay so they overlap nicely
    setTimeout(() => {
      confetti({
        particleCount: 50,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ["#c9963a", "#e8b86d"],
      });
    }, 200);

    // Right cannon
    setTimeout(() => {
      confetti({
        particleCount: 50,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ["#c9963a", "#e8b86d"],
      });
    }, 400);
  }

  return { fireConfetti };
}

export default useConfetti;
