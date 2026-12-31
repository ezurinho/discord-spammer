# Round 157 research - 1.99.0

Date: 2026-12-31.

This round improves the repo agent. The design uses the shared repo agent
spec, the repo code and a short web search about exploration by confidence.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first".
- Round 156 agent code (`src/agent.js`) and tests (`tests/round156.test.js`).
- Russo et al., "A Tutorial on Thompson Sampling":
  https://web.stanford.edu/~bvr/pubs/TS_Tutorial.pdf
- Lattimore and Szepesvari, "Bandit Algorithms":
  https://tor-lattimore.com/downloads/book/book.pdf
- "The Upper Confidence Bound Algorithm", Bandit Algorithms blog:
  https://banditalgs.com/2016/09/18/the-upper-confidence-bound-algorithm/
- Sutton and Barto, "Reinforcement Learning: An Introduction":
  http://incompleteideas.net/book/RLbook2020.pdf
- "Off-policy learning based on weighted importance sampling with linear
  computational complexity" (recency weighting):
  https://auai.org/~w-auai/uai2015/proceedings/papers/165.pdf
- "Thompson sampling":
  https://en.wikipedia.org/wiki/Thompson_sampling

## Notes

- The sources support two small steps: try actions with medium confidence
  when the top action is well tried, and keep exploration rates honest as
  time passes.
- The agent already had untried, low-confidence and single-try rules. The
  3 to 7 try band was empty after 12 tries on the top action, so the new
  `medium_confidence_action` rule fills that gap with clear guards: base 0.6
  or more, fast rate 0.75 or more, score at least 50% of the top score and
  not blocked.
- `status` now takes an optional `now` clock. `contextStats`, `summary` and
  `status` pass it to `emaRate` and `fastRate`, so old results fade with the
  7 day half-life just like the decision score. Without a clock the output
  stays the same for saved reports and old tests.
- `readme_install` checks the real README install steps that a new user
  needs. The real repo README has the section, so the real check passes, and
  the action repairs missing or weak sections on any repo copy.
- The score formula and the existing learning rules are unchanged.
