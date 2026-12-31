# Round 156 research - 1.98.0

Date: 2026-12-31.

This round improves the repo agent. The design uses the shared repo agent
spec, the repo code and a short web search about exploration and recency
weights.

## Sources

- Shared repo agent spec (`agent_spec.md`, 2026-12-29), section "Every round
  after the first".
- Round 155 agent code (`src/agent.js`) and tests (`tests/round155.test.js`).
- Lattimore and Szepesvari, "Bandit Algorithms", chapter 7, Upper Confidence
  Bound: https://tor-lattimore.com/downloads/book/book.pdf
- "The Upper Confidence Bound Algorithm", Bandit Algorithms blog:
  https://banditalgs.com/2016/09/18/the-upper-confidence-bound-algorithm/
- Sutton and Barto, "Reinforcement Learning: An Introduction", section 2.5
  (recency-weighted averages): http://incompleteideas.net/book/RLbook2020.pdf
- "Off-policy learning based on weighted importance sampling with linear
  computational complexity" (recency weighting):
  https://auai.org/~w-auai/uai2015/proceedings/papers/165.pdf

## Notes

- The web sources support two small steps: explore actions with few tries
  when the top action is well tried, and use a faster recency-weighted
  average when the agent needs to react to recent results.
- The agent already had the 7 day half-life learned rate and a 2-try
  low-confidence rule. The new `fastRate` uses alpha 0.6 over the newest 5
  outcomes, so a recent win or loss moves the fast rate more than the older
  rate, and `status` shows both.
- The new single-try rule only runs after the untried and low-confidence
  rules. It needs 8 or more tries on the top action, one try on the other
  action, a base of 0.55 or more, a past success (`fast_rate` 0.5 or more)
  and a score of at least 50% of the top score. Blocked actions stay out.
- `package_metadata` and `dependabot_config` check real repo files. The real
  repo has `"license": "MIT"` and `"private": true` in `package.json`, and
  this round adds `.github/dependabot.yml` with weekly npm updates. The
  repo has no runtime dependencies, so the config is quiet.
- The score formula and the existing learning rules are unchanged.
