import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { type DelayHistogram, watchMainThread } from './main-thread-watch';
import { captureLogs } from './test/logs';

function setup() {
    const { lines, main } = captureLogs();

    return { lines, log: main };
}

// A histogram that reports whatever longest delay the test sets.
function fakeHistogram() {
    const histogram = {
        max: 0,
        enable: () => true,
        disable: () => true,
        reset: () => {
            histogram.max = 0;
        }
    } satisfies DelayHistogram;

    return histogram;
}

describe('watchMainThread', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('logs a block longer than the threshold once per interval, with its length', () => {
        vi.useFakeTimers();
        const { lines, log } = setup();
        const histogram = fakeHistogram();
        const stop = watchMainThread(log, { histogram });

        histogram.max = 161e6;
        vi.advanceTimersByTime(1000);
        vi.advanceTimersByTime(1000);
        stop();

        expect(lines).toEqual([
            expect.objectContaining({
                level: 'warn',
                scope: 'main',
                event: 'main.stall',
                durationMs: 161
            })
        ]);
    });

    it('keeps a block that ends when the watch is due', async () => {
        // The real immediate: a fake one runs before the timers that are due.
        vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearInterval'] });
        const { lines, log } = setup();
        const histogram = fakeHistogram();
        // Like Node's: after a reset it has no start to measure the next delay from.
        let measuring = true;
        const reset = vi.spyOn(histogram, 'reset').mockImplementation(() => {
            histogram.max = 0;
            measuring = false;
        });
        const stop = watchMainThread(log, { histogram });

        // Due at the same moment as the watch, and after it.
        setTimeout(() => {
            histogram.max = measuring ? 161e6 : 0;
        }, 1000);
        vi.advanceTimersByTime(1000);
        await new Promise(resolve => setImmediate(resolve));
        stop();

        expect(reset).toHaveBeenCalledOnce();
        expect(lines).toMatchObject([{ event: 'main.stall', durationMs: 161 }]);
    });

    it('stays quiet when every block is within the threshold, 50 ms included', () => {
        vi.useFakeTimers();
        const { lines, log } = setup();
        const histogram = fakeHistogram();
        const stop = watchMainThread(log, { histogram });

        // 50.4 ms rounds to 50, which is not longer than the threshold.
        histogram.max = 50.4e6;
        vi.advanceTimersByTime(1000);
        stop();

        expect(lines).toEqual([]);
    });

    it('stops reading and frees the histogram once stopped', () => {
        vi.useFakeTimers();
        const { lines, log } = setup();
        const histogram = fakeHistogram();
        const disable = vi.spyOn(histogram, 'disable');
        const stop = watchMainThread(log, { histogram, thresholdMs: 10, intervalMs: 100 });

        stop();
        histogram.max = 500e6;
        vi.advanceTimersByTime(1000);

        expect(lines).toEqual([]);
        expect(disable).toHaveBeenCalledOnce();
    });

    it('notices a real block of the main thread', async () => {
        const { lines, log } = setup();
        onTestFinished(watchMainThread(log, { intervalMs: 100 }));
        // The histogram records nothing before its first sample, so let it start.
        await new Promise(resolve => setTimeout(resolve, 50));

        // A loaded machine can log a shorter stall first, and a block just after a reset is lost.
        await vi.waitFor(
            async () => {
                // Blocks the thread four times longer than the threshold.
                const until = performance.now() + 200;
                while (performance.now() < until) {
                    // busy
                }
                await new Promise(resolve => setTimeout(resolve, 150));
                const stalls = lines.filter(line => line['event'] === 'main.stall');
                expect(
                    Math.max(0, ...stalls.map(line => Number(line['durationMs'])))
                ).toBeGreaterThanOrEqual(150);
            },
            { timeout: 5000 }
        );
        // The wait above needs room inside the test's own limit, which is also 5 s by default.
    }, 10_000);
});
