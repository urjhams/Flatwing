// The marks the official check of the challenge looks for on our own question box.
const MARKS = [["#q", "input"], ["#go", "send"]];

export const markQuestionBox = (root) => {
  for (const [selector, mark] of MARKS) root.querySelector(selector)?.setAttribute?.("data-agent-check", mark);
};
