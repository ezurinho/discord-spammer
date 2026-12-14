(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_RUNNER = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // The scheduling loop lives here, away from the panel DOM, so a test can
  // drive it with fake sends and a fake clock. Every effect (wait, send, stop,
  // paint) arrives through the context, which keeps the UI wiring unchanged.
  //
  // Context:
  //   id, cfg, queue, index, sent, failed
  //   isActive()        true while this run still owns the token
  //   isRunning()       state is running (not paused/error)
  //   isPaused()
  //   wait(ms)          resolves false when the run is no longer active
  //   sleep(ms)
  //   nextGap(cfg, i)
  //   sameChannel()     the page is still on the run's channel
  //   direct()          the current channel is a DM
  //   stop(reason)      ends the run and records why
  //   log(kind, text)
  //   paint()
  //   eta(text)
  //   sendNext(item, meta) -> { ok, dry, error, text, skipped }
  //   progress({ index, sent, failed })
  //   setRunning()
  async function run(ctx) {
    const { id, cfg, queue } = ctx;
    let index = Number(ctx.index) || 0;
    let sent = Number(ctx.sent) || 0;
    let failed = Number(ctx.failed) || 0;
    const active = () => ctx.isActive(id);

    const report = () => ctx.progress({ index, sent, failed });

    try {
      if (cfg.startDelay) {
        const ok = await ctx.wait(cfg.startDelay * 1000, id);
        if (!ok) return { index, sent, failed, stopped: true };
      }
      if (!active()) return { index, sent, failed, stopped: true };
      ctx.setRunning();
      while (active()
        && (cfg.infinite || (index < queue.length && sent < cfg.maxSends))) {
        // An infinite run wraps its one built queue and keeps going. Only
        // the user's stop, a channel change or three failures end it.
        if (cfg.infinite && index >= queue.length) index = 0;
        // The first message of a wrapped infinite lap still waits: index
        // resets to zero, and without sent the gap disappeared at the seam.
        if (index > 0 || sent > 0) {
          const ok = await ctx.wait(ctx.nextGap(cfg, index), id);
          if (!ok) return { index, sent, failed, stopped: true };
        }
        while (ctx.isPaused() && active()) await ctx.sleep(150);
        if (!active() || !ctx.isRunning()) return { index, sent, failed, stopped: true };
        // The page watcher runs every 1.2 s. A channel change between two
        // sends used to count as a failed send and retry the next item;
        // stop as soon as the run is no longer in its own channel.
        if (!ctx.sameChannel()) {
          ctx.stop('Channel changed. Run stopped.');
          return { index, sent, failed, stopped: true };
        }
        if (ctx.direct()) {
          ctx.stop('Direct messages are blocked. Run stopped.');
          return { index, sent, failed, stopped: true };
        }
        const item = queue[index];
        const outcome = await ctx.sendNext(item, {
          index,
          total: queue.length,
          cycle: item.cycle,
        });
        if (!active()) return { index, sent, failed, stopped: true };
        if (outcome && outcome.skipped) {
          failed += 1;
          ctx.log('err', 'Empty message skipped.');
          index += 1;
        } else if (outcome && outcome.ok) {
          index += 1;
          sent += 1;
          ctx.log('ok', (outcome.dry ? '[dry] ' : '') + outcome.text);
        } else {
          failed += 1;
          ctx.log('err', (outcome && outcome.error) || 'Send failed.');
          if (failed >= 3) {
            report();
            ctx.stop('Stopped after 3 failed sends.');
            return { index, sent, failed, stopped: true };
          }
        }
        report();
        ctx.paint();
      }
      if (active()) {
        // An infinite run only leaves the loop through stop(); calling stop
        // again here would overwrite the reason with a plain finish.
        if (cfg.infinite) return { index, sent, failed, stopped: true };
        if (index >= queue.length) ctx.stop();
        else if (sent >= cfg.maxSends) ctx.stop('Run limit reached.');
        else ctx.stop();
      }
      return { index, sent, failed, stopped: !active() };
    } finally {
      report();
    }
  }

  return { run };
});
