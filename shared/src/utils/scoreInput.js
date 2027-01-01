export function handleScoreWheel(event) {
  event.preventDefault();
  event.currentTarget.blur();
}

export function handleScoreKeyDown(event) {
  if (event.key !== 'Enter') return;

  event.preventDefault();
  const inputs = Array.from(event.currentTarget.closest('tbody')?.querySelectorAll('input[data-score-input="true"]') || []);
  const currentIndex = inputs.indexOf(event.currentTarget);
  const nextInput = inputs[currentIndex + 1];

  if (nextInput) {
    nextInput.focus();
    nextInput.select();
  }
}
